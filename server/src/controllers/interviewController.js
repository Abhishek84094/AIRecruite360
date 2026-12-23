import mongoose from 'mongoose';
import { Application } from '../models/Application.js';
import { Interview } from '../models/Interview.js';
import { recordActivity } from '../services/activityService.js';
import {
  buildInterviewEmailDraft,
  isSmtpConfigured,
  sendEmail,
} from '../services/email/emailService.js';
import { INTERVIEW_ROUNDS, INTERVIEW_STATUSES } from '../utils/constants.js';
import { AppError, asyncHandler, parsePagination, sendSuccess } from '../utils/http.js';
import {
  createInterviewSchema,
  interviewFeedbackSchema,
  updateInterviewSchema,
  updateInterviewStatusSchema,
} from '../validators/schemas.js';

async function checkInterviewerConflict({ interviewerEmail, startAt, endAt, excludeId = null }) {
  const query = {
    interviewerEmail: interviewerEmail.toLowerCase(),
    status: { $in: ['Scheduled', 'Rescheduled'] },
    startAt: { $lt: endAt },
    endAt: { $gt: startAt },
  };
  if (excludeId) {
    query._id = { $ne: excludeId };
  }
  return Interview.findOne(query)
    .populate({
      path: 'application',
      select: 'candidate job',
      populate: [
        { path: 'candidate', select: 'fullName' },
        { path: 'job', select: 'title' },
      ],
    })
    .lean();
}

export const listInterviews = asyncHandler(async (req, res) => {
  const { status, applicationId, from, to, round } = req.query;
  const { page, limit, skip } = parsePagination(req.query, 50, 200);

  const filter = {};
  if (status !== undefined && status !== 'All' && status !== '') {
    if (typeof status !== 'string' || !INTERVIEW_STATUSES.includes(status)) {
      throw new AppError('Invalid interview status filter.', 400);
    }
    filter.status = status;
  }
  if (round !== undefined && round !== 'All' && round !== '') {
    if (typeof round !== 'string' || !INTERVIEW_ROUNDS.includes(round)) {
      throw new AppError('Invalid interview round filter.', 400);
    }
    filter.round = round;
  }
  if (applicationId !== undefined && applicationId !== 'All' && applicationId !== '') {
    if (typeof applicationId !== 'string' || !mongoose.isValidObjectId(applicationId)) {
      throw new AppError('Invalid application ID filter.', 400);
    }
    filter.application = applicationId;
  }
  if (from || to) {
    filter.startAt = {};
    if (from) {
      const fromDate = new Date(from);
      if (Number.isNaN(fromDate.getTime())) throw new AppError('Invalid "from" date.', 400);
      filter.startAt.$gte = fromDate;
    }
    if (to) {
      const toDate = new Date(to);
      if (Number.isNaN(toDate.getTime())) throw new AppError('Invalid "to" date.', 400);
      filter.startAt.$lte = toDate;
    }
  }

  const [interviews, total] = await Promise.all([
    Interview.find(filter)
      .populate({
        path: 'application',
        select: 'stage referenceCode candidate job',
        populate: [
          { path: 'candidate', select: 'fullName email' },
          { path: 'job', select: 'title department location' },
        ],
      })
      .populate('feedback.submittedBy', 'name')
      .sort({ startAt: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Interview.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    interviews,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

export const createInterview = asyncHandler(async (req, res) => {
  const input = createInterviewSchema.parse(req.body);
  if (!mongoose.isValidObjectId(input.applicationId)) {
    throw new AppError('Invalid application ID.', 400);
  }

  const application = await Application.findById(input.applicationId)
    .populate('candidate', 'fullName email')
    .populate('job', 'title');

  if (!application) {
    throw new AppError('Application not found.', 404);
  }
  if (['Hired', 'Rejected', 'Withdrawn'].includes(application.stage)) {
    throw new AppError(`Cannot schedule an interview for a ${application.stage} application.`, 400);
  }

  const conflict = await checkInterviewerConflict({
    interviewerEmail: input.interviewerEmail,
    startAt: input.startAt,
    endAt: input.endAt,
  });
  if (conflict) {
    const who = conflict.application?.candidate?.fullName || 'another candidate';
    throw new AppError(
      `Interviewer ${input.interviewerEmail} already has an overlapping interview (${who}) during that time slot.`,
      409,
      [{ field: 'startAt', message: 'Overlapping interview detected for this interviewer' }]
    );
  }

  const interview = await Interview.create({
    application: application._id,
    round: input.round,
    interviewerName: input.interviewerName,
    interviewerEmail: input.interviewerEmail,
    startAt: input.startAt,
    endAt: input.endAt,
    timezone: input.timezone,
    meetingLink: input.meetingLink,
    notes: input.notes,
    status: 'Scheduled',
    createdBy: req.user._id,
  });

  // Advance application to Interview stage automatically if earlier in pipeline
  if (['Applied', 'Screening', 'Shortlisted'].includes(application.stage)) {
    application.stage = 'Interview';
    application.stageHistory.push({
      stage: 'Interview',
      changedAt: new Date(),
      changedBy: req.user._id,
      note: `${input.round} interview scheduled with ${input.interviewerName}`,
    });
    await application.save();
  }

  await recordActivity({
    actor: req.user,
    action: 'interview.scheduled',
    category: 'interview',
    entityType: 'Interview',
    entityId: interview._id,
    summary: `Scheduled ${input.round} interview for ${
      application.candidate?.fullName || 'Candidate'
    } (${application.job?.title || 'Job'}) with ${input.interviewerName}.`,
    metadata: { round: input.round, startAt: input.startAt.toISOString() },
  });

  let emailNotification = null;
  if (input.notifyCandidate) {
    if (!application.candidate?.email) {
      emailNotification = {
        attempted: false,
        sent: false,
        configured: isSmtpConfigured(),
        reason: 'Candidate has no email address on record.',
      };
    } else {
      const defaultDraft = buildInterviewEmailDraft({
        candidateName: application.candidate.fullName,
        jobTitle: application.job?.title,
        round: input.round,
        startAt: input.startAt,
        endAt: input.endAt,
        timezone: input.timezone,
        interviewerName: input.interviewerName,
        meetingLink: input.meetingLink,
        referenceCode: application.referenceCode,
        isReschedule: false,
        organizationName: req.user.organizationName,
      });
      emailNotification = await sendEmail({
        to: application.candidate.email,
        subject: input.emailSubject || defaultDraft.subject,
        text: input.emailMessage || defaultDraft.message,
        replyTo: req.user.email,
      });
      if (emailNotification.sent) {
        await recordActivity({
          actor: req.user,
          action: 'email.interview_invite_sent',
          category: 'interview',
          entityType: 'Interview',
          entityId: interview._id,
          summary: `Sent ${input.round} interview invitation email to ${application.candidate.fullName}.`,
        });
      }
    }
  }

  await interview.populate({
    path: 'application',
    select: 'stage referenceCode candidate job',
    populate: [
      { path: 'candidate', select: 'fullName email' },
      { path: 'job', select: 'title department' },
    ],
  });

  return sendSuccess(
    res,
    { interview, emailNotification },
    'Interview scheduled successfully',
    201
  );
});

export const updateInterview = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid interview ID.', 400);
  }
  const { notifyCandidate, emailSubject, emailMessage, ...interviewFields } =
    updateInterviewSchema.parse(req.body);
  const interview = await Interview.findById(id).populate({
    path: 'application',
    select: 'referenceCode candidate job',
    populate: [
      { path: 'candidate', select: 'fullName email' },
      { path: 'job', select: 'title' },
    ],
  });

  if (!interview) {
    throw new AppError('Interview not found.', 404);
  }

  const nextStart = interviewFields.startAt || interview.startAt;
  const nextEnd = interviewFields.endAt || interview.endAt;
  const nextEmail = interviewFields.interviewerEmail || interview.interviewerEmail;
  const nextStatus = interviewFields.status || interview.status;

  if (nextEnd <= nextStart) {
    throw new AppError('End time must be after start time.', 400, [
      { field: 'endAt', message: 'End time must be after start time' },
    ]);
  }

  if (['Scheduled', 'Rescheduled'].includes(nextStatus)) {
    const conflict = await checkInterviewerConflict({
      interviewerEmail: nextEmail,
      startAt: nextStart,
      endAt: nextEnd,
      excludeId: interview._id,
    });
    if (conflict) {
      throw new AppError(
        `Interviewer ${nextEmail} already has an overlapping interview during that time slot.`,
        409
      );
    }
  }

  const timeChanged =
    (interviewFields.startAt && interviewFields.startAt.getTime() !== interview.startAt.getTime()) ||
    (interviewFields.endAt && interviewFields.endAt.getTime() !== interview.endAt.getTime());

  Object.assign(interview, interviewFields);
  if (timeChanged && !interviewFields.status && interview.status === 'Scheduled') {
    interview.status = 'Rescheduled';
  }
  await interview.save();

  await recordActivity({
    actor: req.user,
    action: timeChanged ? 'interview.rescheduled' : 'interview.updated',
    category: 'interview',
    entityType: 'Interview',
    entityId: interview._id,
    summary: `${timeChanged ? 'Rescheduled' : 'Updated'} ${interview.round} interview for ${
      interview.application?.candidate?.fullName || 'Candidate'
    }.`,
  });

  let emailNotification = null;
  if (notifyCandidate) {
    const cand = interview.application?.candidate;
    if (!cand?.email) {
      emailNotification = {
        attempted: false,
        sent: false,
        configured: isSmtpConfigured(),
        reason: 'Candidate has no email address on record.',
      };
    } else {
      const defaultDraft = buildInterviewEmailDraft({
        candidateName: cand.fullName,
        jobTitle: interview.application?.job?.title,
        round: interview.round,
        startAt: interview.startAt,
        endAt: interview.endAt,
        timezone: interview.timezone,
        interviewerName: interview.interviewerName,
        meetingLink: interview.meetingLink,
        referenceCode: interview.application?.referenceCode,
        isReschedule: true,
        organizationName: req.user.organizationName,
      });
      emailNotification = await sendEmail({
        to: cand.email,
        subject: emailSubject || defaultDraft.subject,
        text: emailMessage || defaultDraft.message,
        replyTo: req.user.email,
      });
      if (emailNotification.sent) {
        await recordActivity({
          actor: req.user,
          action: 'email.interview_update_sent',
          category: 'interview',
          entityType: 'Interview',
          entityId: interview._id,
          summary: `Sent updated ${interview.round} interview details to ${cand.fullName}.`,
        });
      }
    }
  }

  return sendSuccess(res, { interview, emailNotification }, 'Interview updated successfully');
});

export const updateInterviewStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid interview ID.', 400);
  }
  const { status } = updateInterviewStatusSchema.parse(req.body);
  const interview = await Interview.findById(id).populate({
    path: 'application',
    select: 'candidate job',
    populate: [
      { path: 'candidate', select: 'fullName' },
      { path: 'job', select: 'title' },
    ],
  });

  if (!interview) {
    throw new AppError('Interview not found.', 404);
  }

  interview.status = status;
  await interview.save();

  await recordActivity({
    actor: req.user,
    action: `interview.${status.toLowerCase().replace(/[^a-z]/g, '_')}`,
    category: 'interview',
    entityType: 'Interview',
    entityId: interview._id,
    summary: `Marked ${interview.round} interview for ${
      interview.application?.candidate?.fullName || 'Candidate'
    } as ${status}.`,
  });

  return sendSuccess(res, { interview }, `Interview status updated to ${status}`);
});

export const submitInterviewFeedback = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid interview ID.', 400);
  }
  const input = interviewFeedbackSchema.parse(req.body);
  const interview = await Interview.findById(id).populate({
    path: 'application',
    select: 'candidate job',
    populate: [
      { path: 'candidate', select: 'fullName' },
      { path: 'job', select: 'title' },
    ],
  });

  if (!interview) {
    throw new AppError('Interview not found.', 404);
  }

  interview.feedback = {
    rating: input.rating,
    recommendation: input.recommendation,
    comments: input.comments,
    submittedBy: req.user._id,
    submittedAt: new Date(),
  };
  if (interview.status === 'Scheduled' || interview.status === 'Rescheduled') {
    interview.status = 'Completed';
  }
  await interview.save();
  await interview.populate('feedback.submittedBy', 'name');

  await recordActivity({
    actor: req.user,
    action: 'interview.feedback_submitted',
    category: 'interview',
    entityType: 'Interview',
    entityId: interview._id,
    summary: `Recorded ${input.recommendation} feedback (${input.rating}/5) for ${
      interview.application?.candidate?.fullName || 'Candidate'
    }.`,
  });

  return sendSuccess(res, { interview }, 'Interview feedback saved');
});
