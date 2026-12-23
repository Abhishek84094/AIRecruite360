import fs from 'node:fs';
import mongoose from 'mongoose';
import { Application } from '../models/Application.js';
import { Candidate } from '../models/Candidate.js';
import { Evaluation } from '../models/Evaluation.js';
import { Interview } from '../models/Interview.js';
import { Job } from '../models/Job.js';
import { Offer } from '../models/Offer.js';
import { removeFilesQuietly } from '../middleware/errorHandler.js';
import { resolveSafeUploadPath, validateUploadedFile } from '../middleware/upload.js';
import { recordActivity } from '../services/activityService.js';
import {
  buildStageEmailDraft,
  buildSubmissionConfirmationEmail,
  isSmtpConfigured,
  sendEmail,
} from '../services/email/emailService.js';
import { ALLOWED_STAGE_TRANSITIONS, APPLICATION_STAGES } from '../utils/constants.js';
import { AppError, asyncHandler, escapeRegex, parsePagination, sendSuccess } from '../utils/http.js';
import {
  generateApplicationReference,
  generateStatusToken,
  hashToken,
  safeEqualHex,
} from '../utils/tokens.js';
import { publicApplicationSchema, updateStageSchema } from '../validators/schemas.js';

export const submitApplication = asyncHandler(async (req, res) => {
  const resumeRaw = req.files?.resume?.[0] || null;
  const projectRaw = req.files?.project?.[0] || null;
  const uploadedPaths = [resumeRaw?.path, projectRaw?.path].filter(Boolean);

  try {
    const input = publicApplicationSchema.parse(req.body);

    if (!mongoose.isValidObjectId(input.jobId)) {
      throw new AppError('Invalid job ID.', 400, [
        { field: 'jobId', message: 'Invalid job reference' },
      ]);
    }

    const job = await Job.findById(input.jobId);
    if (!job || job.status !== 'Active') {
      throw new AppError('This job is no longer accepting applications.', 404, [
        { field: 'jobId', message: 'Job is not open for applications' },
      ]);
    }

    if (job.deadline && job.deadline < new Date()) {
      throw new AppError('The application deadline for this role has passed.', 400, [
        { field: 'jobId', message: 'Application deadline passed' },
      ]);
    }

    if (!resumeRaw) {
      throw new AppError('Please upload your resume in PDF or DOCX format.', 400, [
        { field: 'resume', message: 'Resume file is required' },
      ]);
    }

    const resumeMeta = await validateUploadedFile(resumeRaw, 'resume');
    const projectMeta = projectRaw ? await validateUploadedFile(projectRaw, 'project') : null;

    // Upsert candidate profile (one candidate record across multiple job applications)
    let candidate = await Candidate.findOne({ email: input.email });
    if (!candidate) {
      candidate = await Candidate.create({
        fullName: input.fullName,
        email: input.email,
        phone: input.phone,
        location: input.location,
        linkedinUrl: input.linkedinUrl,
        githubUrl: input.githubUrl,
        portfolioUrl: input.portfolioUrl,
        resumeFile: resumeMeta,
        skills: input.skills,
      });
    } else {
      // Prevent duplicate active applications for the same candidate and job
      const existingActive = await Application.findOne({
        candidate: candidate._id,
        job: job._id,
        stage: { $in: ['Applied', 'Screening', 'Shortlisted', 'Interview', 'Offer', 'Hired'] },
      });
      if (existingActive) {
        throw new AppError(
          'You already have an active application for this position.',
          409,
          [{ field: 'email', message: 'Duplicate active application detected' }]
        );
      }

      // Keep latest supplied profile contact details & resume
      candidate.fullName = input.fullName;
      if (input.phone) candidate.phone = input.phone;
      if (input.location) candidate.location = input.location;
      if (input.linkedinUrl) candidate.linkedinUrl = input.linkedinUrl;
      if (input.githubUrl) candidate.githubUrl = input.githubUrl;
      if (input.portfolioUrl) candidate.portfolioUrl = input.portfolioUrl;
      if (input.skills?.length) {
        const merged = new Set([...(candidate.skills || []), ...input.skills]);
        candidate.skills = Array.from(merged).slice(0, 50);
      }
      candidate.resumeFile = resumeMeta;
      await candidate.save();
    }

    const referenceCode = generateApplicationReference();
    const rawStatusToken = generateStatusToken();
    const statusTokenHash = hashToken(rawStatusToken);
    const now = new Date();

    const application = await Application.create({
      candidate: candidate._id,
      job: job._id,
      referenceCode,
      statusTokenHash,
      stage: 'Applied',
      source: input.source || 'Career Portal',
      coverLetter: input.coverLetter,
      resumeFile: resumeMeta,
      projectFile: projectMeta,
      submittedAt: now,
      stageHistory: [
        {
          stage: 'Applied',
          changedAt: now,
          changedBy: null,
          note: 'Application submitted via public career portal',
        },
      ],
    });

    await recordActivity({
      actor: null,
      actorLabel: 'Candidate Portal',
      action: 'application.submitted',
      category: 'application',
      entityType: 'Application',
      entityId: application._id,
      summary: `New application received for ${job.title} (${referenceCode}).`,
      metadata: { jobId: job._id.toString(), referenceCode },
    });

    let emailConfirmation = { attempted: false, sent: false, configured: isSmtpConfigured() };
    if (isSmtpConfigured() && candidate.email) {
      const draft = buildSubmissionConfirmationEmail({
        candidateName: candidate.fullName,
        jobTitle: job.title,
        referenceCode,
        statusToken: rawStatusToken,
      });
      emailConfirmation = await sendEmail({
        to: candidate.email,
        subject: draft.subject,
        text: draft.message,
      });
    }

    return sendSuccess(
      res,
      {
        applicationId: application._id,
        referenceCode,
        statusToken: rawStatusToken,
        stage: application.stage,
        submittedAt: application.submittedAt,
        jobTitle: job.title,
        emailConfirmationSent: Boolean(emailConfirmation.sent),
      },
      'Application submitted successfully',
      201
    );
  } catch (err) {
    await removeFilesQuietly(uploadedPaths);
    throw err;
  }
});

export const listApplications = asyncHandler(async (req, res) => {
  const { stage, jobId, search } = req.query;
  const { page, limit, skip } = parsePagination(req.query, 20, 100);

  const filter = {};
  if (stage && stage !== 'All') {
    if (!APPLICATION_STAGES.includes(stage)) {
      throw new AppError('Invalid application stage filter.', 400);
    }
    filter.stage = stage;
  }
  if (jobId && jobId !== 'All') {
    if (!mongoose.isValidObjectId(jobId)) {
      throw new AppError('Invalid job filter ID.', 400);
    }
    filter.job = new mongoose.Types.ObjectId(jobId);
  }
  if (search && String(search).trim()) {
    const rx = new RegExp(escapeRegex(String(search).trim()), 'i');
    const matchingCandidates = await Candidate.distinct('_id', {
      $or: [{ fullName: rx }, { email: rx }],
    });
    filter.$or = [{ candidate: { $in: matchingCandidates } }, { referenceCode: rx }];
  }

  const [applications, total, stageCounts] = await Promise.all([
    Application.find(filter)
      .populate('candidate', 'fullName email phone skills resumeFile')
      .populate('job', 'title department location')
      .sort({ submittedAt: -1 })
      .skip(skip)
      .limit(limit),
    Application.countDocuments(filter),
    Application.aggregate([{ $group: { _id: '$stage', count: { $sum: 1 } } }]),
  ]);

  const appIds = applications.map((a) => a._id);
  const evaluations = appIds.length
    ? await Evaluation.find({ application: { $in: appIds } })
        .select('application matchScore status llmStatus')
        .lean()
    : [];
  const evalMap = new Map(evaluations.map((e) => [e.application.toString(), e]));

  const summary = { All: 0 };
  for (const s of APPLICATION_STAGES) summary[s] = 0;
  for (const row of stageCounts) {
    if (row._id in summary) {
      summary[row._id] = row.count;
      summary.All += row.count;
    }
  }

  return sendSuccess(res, {
    applications: applications.map((app) => {
      const ev = evalMap.get(app._id.toString());
      return {
        ...app.toJSON(),
        matchScore: ev?.matchScore ?? null,
        evaluationStatus: ev?.status ?? null,
      };
    }),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
    stageSummary: summary,
  });
});

export const getApplication = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid application ID.', 400);
  }

  const application = await Application.findById(id)
    .populate('candidate')
    .populate('job')
    .populate('stageHistory.changedBy', 'name email');

  if (!application) {
    throw new AppError('Application not found.', 404);
  }

  const [evaluation, interviews, offers] = await Promise.all([
    Evaluation.findOne({ application: application._id }).lean(),
    Interview.find({ application: application._id })
      .populate('feedback.submittedBy', 'name')
      .sort({ startAt: -1 })
      .lean(),
    Offer.find({ application: application._id }).sort({ createdAt: -1 }).lean(),
  ]);

  return sendSuccess(res, {
    application: application.toJSON(),
    evaluation: evaluation || null,
    interviews,
    offers,
    allowedNextStages: ALLOWED_STAGE_TRANSITIONS[application.stage] || [],
  });
});

export const updateApplicationStage = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid application ID.', 400);
  }
  const { stage: nextStage, note, notifyCandidate, emailSubject, emailMessage } =
    updateStageSchema.parse(req.body);

  const application = await Application.findById(id)
    .populate('candidate', 'fullName email')
    .populate('job', 'title');

  if (!application) {
    throw new AppError('Application not found.', 404);
  }

  const currentStage = application.stage;
  if (currentStage === nextStage) {
    return sendSuccess(res, { application: application.toJSON() }, 'Application is already in that stage');
  }

  const allowed = ALLOWED_STAGE_TRANSITIONS[currentStage] || [];
  if (!allowed.includes(nextStage)) {
    throw new AppError(
      `Invalid stage transition from "${currentStage}" to "${nextStage}". Allowed next stages: ${
        allowed.length ? allowed.join(', ') : 'none (terminal stage)'
      }.`,
      400,
      [{ field: 'stage', message: `Cannot transition from ${currentStage} to ${nextStage}` }]
    );
  }

  application.stage = nextStage;
  application.stageHistory.push({
    stage: nextStage,
    changedAt: new Date(),
    changedBy: req.user._id,
    note: note || `Moved from ${currentStage} to ${nextStage}`,
  });
  await application.save();

  await recordActivity({
    actor: req.user,
    action: 'application.stage_changed',
    category: 'stage',
    entityType: 'Application',
    entityId: application._id,
    summary: `Moved ${application.candidate?.fullName || 'Candidate'} (${
      application.job?.title || 'Job'
    }) from ${currentStage} to ${nextStage}.`,
    metadata: { from: currentStage, to: nextStage },
  });

  let emailNotification = null;
  if (notifyCandidate) {
    if (!application.candidate?.email) {
      emailNotification = {
        attempted: false,
        sent: false,
        configured: isSmtpConfigured(),
        reason: 'Candidate has no email address on record.',
      };
    } else {
      const defaultDraft = buildStageEmailDraft({
        candidateName: application.candidate.fullName,
        jobTitle: application.job?.title,
        stage: nextStage,
        referenceCode: application.referenceCode,
        note,
        organizationName: req.user.organizationName,
      });
      emailNotification = await sendEmail({
        to: application.candidate.email,
        subject: emailSubject || defaultDraft.subject,
        text: emailMessage || defaultDraft.message,
        replyTo: req.user.email,
      });
      if (emailNotification.sent) {
        await recordActivity({
          actor: req.user,
          action: 'email.stage_notification_sent',
          category: 'stage',
          entityType: 'Application',
          entityId: application._id,
          summary: `Emailed ${application.candidate.fullName} regarding stage update (${nextStage}).`,
          metadata: { stage: nextStage },
        });
      }
    }
  }

  await application.populate('stageHistory.changedBy', 'name email');

  return sendSuccess(
    res,
    {
      application: application.toJSON(),
      allowedNextStages: ALLOWED_STAGE_TRANSITIONS[application.stage] || [],
      emailNotification,
    },
    `Application moved to ${nextStage}`
  );
});

export const lookupApplicationStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const email = String(req.query.email || '').trim().toLowerCase();
  const token = String(req.query.token || '').trim();

  if (!email && !token) {
    throw new AppError(
      'Please provide either your status token or the email address used to apply.',
      400
    );
  }

  const query = mongoose.isValidObjectId(id)
    ? { _id: id }
    : { referenceCode: String(id).trim().toUpperCase() };

  const application = await Application.findOne(query)
    .select('+statusTokenHash')
    .populate('candidate', 'fullName email')
    .populate('job', 'title department location workMode');

  if (!application) {
    throw new AppError('No matching application found with the provided details.', 404);
  }

  let verified = false;
  if (token) {
    verified = safeEqualHex(hashToken(token), application.statusTokenHash);
  } else if (email && application.candidate?.email) {
    verified = application.candidate.email.toLowerCase() === email;
  }

  if (!verified) {
    throw new AppError('No matching application found with the provided details.', 404);
  }

  const [interviews, offers] = await Promise.all([
    Interview.find({ application: application._id })
      .select('round interviewerName startAt endAt timezone meetingLink status')
      .sort({ startAt: 1 })
      .lean(),
    Offer.find({
      application: application._id,
      status: { $in: ['Sent', 'Accepted', 'Declined', 'Expired', 'Withdrawn'] },
    })
      .select('status issuedAt expiresAt joiningDate')
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  // Return strictly safe non-sensitive status information (no notes, ratings, or internal files)
  return sendSuccess(res, {
    status: {
      referenceCode: application.referenceCode,
      candidateName: application.candidate?.fullName || '',
      jobTitle: application.job?.title || 'Position',
      department: application.job?.department || '',
      location: application.job?.location || '',
      currentStage: application.stage,
      submittedAt: application.submittedAt,
      updatedAt: application.updatedAt,
      timeline: application.stageHistory.map((h) => ({
        stage: h.stage,
        changedAt: h.changedAt,
      })),
      interviews: interviews.map((iv) => ({
        _id: iv._id,
        round: iv.round,
        interviewerName: iv.interviewerName,
        startAt: iv.startAt,
        endAt: iv.endAt,
        timezone: iv.timezone,
        status: iv.status,
        meetingLink: ['Scheduled', 'Rescheduled'].includes(iv.status) ? iv.meetingLink || '' : '',
      })),
      offers: offers.map((o) => ({
        _id: o._id,
        status: o.status,
        issuedAt: o.issuedAt,
        expiresAt: o.expiresAt,
        joiningDate: o.joiningDate,
      })),
    },
  });
});

export const downloadApplicationFile = asyncHandler(async (req, res) => {
  const { id, kind } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid application ID.', 400);
  }
  if (kind !== 'resume' && kind !== 'project') {
    throw new AppError('Invalid file kind.', 400);
  }

  const application = await Application.findById(id).populate('candidate', 'resumeFile').lean();
  if (!application) {
    throw new AppError('Application not found.', 404);
  }

  const fileMeta =
    kind === 'project'
      ? application.projectFile
      : application.resumeFile || application.candidate?.resumeFile;

  if (!fileMeta?.storageKey) {
    throw new AppError(`No ${kind} file attached to this application.`, 404);
  }

  const filePath = resolveSafeUploadPath(fileMeta.storageKey);
  if (!fs.existsSync(filePath)) {
    throw new AppError('Requested file is missing from storage.', 404);
  }

  const safeName = fileMeta.originalName.replace(/[^\w.\-() ]+/g, '_');
  res.setHeader('Content-Type', fileMeta.mimeType || 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.sendFile(filePath);
});
