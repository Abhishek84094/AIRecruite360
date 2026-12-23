import { Activity } from '../models/Activity.js';
import { Application } from '../models/Application.js';
import { Evaluation } from '../models/Evaluation.js';
import { Interview } from '../models/Interview.js';
import { Job } from '../models/Job.js';
import { Offer } from '../models/Offer.js';
import { ACTIVE_PIPELINE_STAGES, APPLICATION_STAGES, FUNNEL_ORDER } from '../utils/constants.js';
import { asyncHandler, sendSuccess } from '../utils/http.js';

export function computeFunnelFromApplications(applications) {
  // Rank order so each application is counted AT MOST ONCE per reached funnel stage
  const stageRank = {
    Applied: 0,
    Screening: 0,
    Shortlisted: 1,
    Interview: 2,
    Offer: 3,
    Hired: 4,
  };

  const reachedSets = {
    Applied: new Set(),
    Shortlisted: new Set(),
    Interview: new Set(),
    Offer: new Set(),
    Hired: new Set(),
  };

  for (const app of applications) {
    const id = app._id.toString();
    // Every submitted application entered the Applications stage
    reachedSets.Applied.add(id);

    const visitedStages = new Set([app.stage]);
    for (const h of app.stageHistory || []) {
      visitedStages.add(h.stage);
    }

    let highestRank = 0;
    for (const s of visitedStages) {
      if (s in stageRank && stageRank[s] > highestRank) {
        highestRank = stageRank[s];
      }
    }

    for (let i = 0; i < FUNNEL_ORDER.length; i += 1) {
      if (highestRank >= i) {
        reachedSets[FUNNEL_ORDER[i]].add(id);
      }
    }
  }

  return FUNNEL_ORDER.map((stage, idx) => {
    const count = reachedSets[stage].size;
    const prevCount = idx === 0 ? count : reachedSets[FUNNEL_ORDER[idx - 1]].size;
    const conversionFromPrev =
      idx === 0 || prevCount === 0 ? (idx === 0 ? (count > 0 ? 100 : 0) : 0) : Math.round((count / prevCount) * 100);
    const dropOffFromPrev = idx === 0 || prevCount === 0 ? 0 : Math.max(0, 100 - conversionFromPrev);
    return {
      stage: stage === 'Applied' ? 'Applications' : stage === 'Interview' ? 'Interviews' : stage === 'Offer' ? 'Offers' : stage === 'Hired' ? 'Hires' : stage,
      key: stage,
      count,
      conversionFromPrev,
      dropOffFromPrev,
    };
  });
}

export const getDashboardSummary = asyncHandler(async (_req, res) => {
  const now = new Date();
  const startOfWeek = new Date(now);
  startOfWeek.setHours(0, 0, 0, 0);
  const endOfWeek = new Date(startOfWeek);
  endOfWeek.setDate(endOfWeek.getDate() + 7);

  const [
    activeJobs,
    totalJobs,
    pipelineCount,
    totalApplications,
    interviewsThisWeek,
    openOffers,
    stageAgg,
  ] = await Promise.all([
    Job.countDocuments({ status: 'Active' }),
    Job.countDocuments({}),
    Application.countDocuments({ stage: { $in: ACTIVE_PIPELINE_STAGES } }),
    Application.countDocuments({}),
    Interview.countDocuments({
      startAt: { $gte: startOfWeek, $lt: endOfWeek },
      status: { $in: ['Scheduled', 'Rescheduled', 'Completed'] },
    }),
    Offer.countDocuments({ status: { $in: ['Draft', 'Sent'] } }),
    Application.aggregate([{ $group: { _id: '$stage', count: { $sum: 1 } } }]),
  ]);

  const stageCounts = {};
  for (const s of APPLICATION_STAGES) stageCounts[s] = 0;
  for (const row of stageAgg) {
    if (row._id in stageCounts) stageCounts[row._id] = row.count;
  }

  return sendSuccess(res, {
    kpis: {
      activeJobs,
      totalJobs,
      candidatesInPipeline: pipelineCount,
      totalApplications,
      interviewsThisWeek,
      openOffers,
      screenedCount: stageCounts.Screening,
      interviewedCount: stageCounts.Interview,
      hiredCount: stageCounts.Hired,
    },
    stageCounts,
  });
});

export const getDashboardFunnel = asyncHandler(async (_req, res) => {
  const applications = await Application.find({})
    .select('_id stage stageHistory')
    .lean();

  const funnel = computeFunnelFromApplications(applications);
  return sendSuccess(res, {
    funnel,
    totalApplications: applications.length,
    methodology:
      'Each application is counted at most once per funnel stage based on its highest reached stage across current status and stageHistory.',
  });
});

export const getUpcomingInterviews = asyncHandler(async (req, res) => {
  const limit = Math.min(20, Math.max(1, Number.parseInt(req.query.limit, 10) || 6));
  const now = new Date();
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);

  const interviews = await Interview.find({
    startAt: { $gte: startOfDay },
    status: { $in: ['Scheduled', 'Rescheduled'] },
  })
    .populate({
      path: 'application',
      select: 'stage candidate job',
      populate: [
        { path: 'candidate', select: 'fullName email' },
        { path: 'job', select: 'title department' },
      ],
    })
    .sort({ startAt: 1 })
    .limit(limit)
    .lean();

  return sendSuccess(res, { interviews });
});

export const getRecentActivity = asyncHandler(async (req, res) => {
  const limit = Math.min(30, Math.max(1, Number.parseInt(req.query.limit, 10) || 8));
  const activities = await Activity.find({})
    .populate('actor', 'name')
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  return sendSuccess(res, { activities });
});

export const getTopMatches = asyncHandler(async (req, res) => {
  const limit = Math.min(10, Math.max(1, Number.parseInt(req.query.limit, 10) || 3));

  const evaluations = await Evaluation.find({
    status: 'Completed',
    matchScore: { $ne: null },
  })
    .sort({ matchScore: -1, evaluatedAt: -1 })
    .limit(limit)
    .populate({
      path: 'application',
      select: 'stage candidate job submittedAt',
      populate: [
        { path: 'candidate', select: 'fullName email' },
        { path: 'job', select: 'title department' },
      ],
    })
    .lean();

  const matches = evaluations
    .filter((ev) => ev.application && ev.application.candidate && ev.application.job)
    .map((ev) => ({
      evaluationId: ev._id,
      applicationId: ev.application._id,
      candidateId: ev.application.candidate._id,
      candidateName: ev.application.candidate.fullName,
      jobTitle: ev.application.job.title,
      stage: ev.application.stage,
      matchScore: ev.matchScore,
      provider: ev.provider,
      matchedSkills: ev.matchedSkills || [],
    }));

  return sendSuccess(res, { matches });
});
