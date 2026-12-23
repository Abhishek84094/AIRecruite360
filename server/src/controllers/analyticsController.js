import { Application } from '../models/Application.js';
import { Job } from '../models/Job.js';
import { Offer } from '../models/Offer.js';
import { APPLICATION_STAGES } from '../utils/constants.js';
import { asyncHandler, sendSuccess } from '../utils/http.js';
import { computeFunnelFromApplications } from './dashboardController.js';

export const getAnalyticsOverview = asyncHandler(async (req, res) => {
  const daysParam = req.query.range || '30d';
  const now = new Date();
  let startDate = null;

  if (daysParam === '7d') {
    startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  } else if (daysParam === '30d') {
    startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  } else if (daysParam === '90d') {
    startDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
  } else if (daysParam === 'all') {
    startDate = null;
  } else {
    startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  }

  const appFilter = startDate ? { submittedAt: { $gte: startDate } } : {};
  const offerFilter = startDate ? { createdAt: { $gte: startDate } } : {};

  const [applications, offers, jobs] = await Promise.all([
    Application.find(appFilter).populate('job', 'title department').lean(),
    Offer.find(offerFilter).lean(),
    Job.find({}).select('title department status openings').lean(),
  ]);

  const totalApplications = applications.length;
  const hiredApplications = applications.filter((a) => a.stage === 'Hired');
  const hiringConversionRate =
    totalApplications > 0
      ? Number(((hiredApplications.length / totalApplications) * 100).toFixed(1))
      : 0;

  // Average time to hire (only from real applications that have both submittedAt and a Hired stageHistory timestamp)
  const hireDurationsDays = [];
  for (const app of hiredApplications) {
    const hiredEntry = [...(app.stageHistory || [])]
      .reverse()
      .find((h) => h.stage === 'Hired');
    if (app.submittedAt && hiredEntry?.changedAt) {
      const diffMs = new Date(hiredEntry.changedAt).getTime() - new Date(app.submittedAt).getTime();
      if (diffMs >= 0) {
        hireDurationsDays.push(diffMs / (1000 * 60 * 60 * 24));
      }
    }
  }
  const avgTimeToHireDays =
    hireDurationsDays.length > 0
      ? Number((hireDurationsDays.reduce((s, d) => s + d, 0) / hireDurationsDays.length).toFixed(1))
      : null;

  // Offer acceptance rate = Accepted / (Accepted + Declined) or decided offers
  const acceptedOffers = offers.filter((o) => o.status === 'Accepted').length;
  const decidedOffers = offers.filter((o) => ['Accepted', 'Declined', 'Expired', 'Withdrawn'].includes(o.status)).length;
  const offerAcceptanceRate =
    decidedOffers > 0 ? Number(((acceptedOffers / decidedOffers) * 100).toFixed(1)) : null;

  // Applications by stage
  const stageMap = new Map(APPLICATION_STAGES.map((s) => [s, 0]));
  for (const app of applications) {
    stageMap.set(app.stage, (stageMap.get(app.stage) || 0) + 1);
  }
  const applicationsByStage = APPLICATION_STAGES.map((stage) => ({
    stage,
    count: stageMap.get(stage) || 0,
  }));

  // Applications by job
  const jobCountMap = new Map();
  for (const app of applications) {
    const title = app.job?.title || 'Unassigned';
    jobCountMap.set(title, (jobCountMap.get(title) || 0) + 1);
  }
  const applicationsByJob = Array.from(jobCountMap.entries())
    .map(([jobTitle, count]) => ({ jobTitle, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  // Hiring trend grouped by ISO date (day or week depending on range)
  const trendMap = new Map();
  for (const app of applications) {
    const d = new Date(app.submittedAt || app.createdAt);
    const key = d.toISOString().slice(0, 10);
    if (!trendMap.has(key)) trendMap.set(key, { date: key, applications: 0, hires: 0 });
    const row = trendMap.get(key);
    row.applications += 1;
    if (app.stage === 'Hired') row.hires += 1;
  }
  const hiringTrend = Array.from(trendMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  // Source breakdown
  const sourceMap = new Map();
  for (const app of applications) {
    const src = app.source || 'Career Portal';
    sourceMap.set(src, (sourceMap.get(src) || 0) + 1);
  }
  const sourceBreakdown = Array.from(sourceMap.entries())
    .map(([source, count]) => ({
      source,
      count,
      percentage: totalApplications > 0 ? Math.round((count / totalApplications) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  const funnel = computeFunnelFromApplications(applications);

  return sendSuccess(res, {
    range: daysParam,
    metrics: {
      totalApplications,
      hiredCount: hiredApplications.length,
      hiringConversionRate,
      avgTimeToHireDays,
      offerAcceptanceRate,
      totalOffers: offers.length,
      decidedOffers,
      acceptedOffers,
      activeJobs: jobs.filter((j) => j.status === 'Active').length,
    },
    funnel,
    applicationsByStage,
    applicationsByJob,
    hiringTrend,
    sourceBreakdown,
    definitions: {
      hiringConversionRate: '(Applications in Hired stage / Total applications in range) × 100',
      avgTimeToHireDays: 'Mean days between submittedAt and Hired stageHistory timestamp (null when no hires exist)',
      offerAcceptanceRate: '(Accepted offers / Decided offers [Accepted, Declined, Expired, Withdrawn]) × 100 (null when zero decided offers)',
      funnel: 'Unique applications reaching each pipeline stage based on stageHistory and current stage',
    },
  });
});
