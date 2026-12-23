import mongoose from 'mongoose';
import { Application } from '../models/Application.js';
import { Job } from '../models/Job.js';
import { recordActivity } from '../services/activityService.js';
import { EMPLOYMENT_TYPES, JOB_STATUSES, WORK_MODES } from '../utils/constants.js';
import { AppError, asyncHandler, escapeRegex, parsePagination, sendSuccess } from '../utils/http.js';
import { createJobSchema, updateJobSchema, updateJobStatusSchema } from '../validators/schemas.js';

export const listJobs = asyncHandler(async (req, res) => {
  const isRecruiter = Boolean(req.user);
  const { search, status, department, location, workMode, employmentType } = req.query;
  const { page, limit, skip } = parsePagination(req.query, 20, 100);

  const filter = {};
  if (!isRecruiter) {
    filter.status = 'Active';
  } else if (status !== undefined && status !== 'All' && status !== '') {
    if (typeof status !== 'string' || !JOB_STATUSES.includes(status)) {
      throw new AppError('Invalid job status filter.', 400);
    }
    filter.status = status;
  }

  if (department !== undefined && department !== 'All' && department !== '') {
    if (typeof department !== 'string') {
      throw new AppError('Invalid department filter.', 400);
    }
    filter.department = new RegExp(`^${escapeRegex(department)}$`, 'i');
  }
  if (location !== undefined && location !== 'All' && location !== '') {
    if (typeof location !== 'string') {
      throw new AppError('Invalid location filter.', 400);
    }
    filter.location = new RegExp(escapeRegex(location), 'i');
  }
  if (workMode !== undefined && workMode !== 'All' && workMode !== '') {
    if (typeof workMode !== 'string' || !WORK_MODES.includes(workMode)) {
      throw new AppError('Invalid work mode filter.', 400);
    }
    filter.workMode = workMode;
  }
  if (employmentType !== undefined && employmentType !== 'All' && employmentType !== '') {
    if (typeof employmentType !== 'string' || !EMPLOYMENT_TYPES.includes(employmentType)) {
      throw new AppError('Invalid employment type filter.', 400);
    }
    filter.employmentType = employmentType;
  }
  if (search !== undefined && search !== '') {
    if (typeof search !== 'string') {
      throw new AppError('Invalid search query.', 400);
    }
    if (search.trim()) {
      const rx = new RegExp(escapeRegex(search.trim()), 'i');
      filter.$or = [{ title: rx }, { department: rx }, { location: rx }, { requiredSkills: rx }];
    }
  }

  const [jobs, total, departments, locations, statusCounts] = await Promise.all([
    Job.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Job.countDocuments(filter),
    Job.distinct('department', isRecruiter ? {} : { status: 'Active' }),
    Job.distinct('location', isRecruiter ? {} : { status: 'Active' }),
    isRecruiter
      ? Job.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }])
      : Promise.resolve([]),
  ]);

  let appCountsByJob = new Map();
  if (isRecruiter && jobs.length > 0) {
    const jobIds = jobs.map((j) => j._id);
    const counts = await Application.aggregate([
      { $match: { job: { $in: jobIds } } },
      { $group: { _id: '$job', count: { $sum: 1 } } },
    ]);
    appCountsByJob = new Map(counts.map((c) => [c._id.toString(), c.count]));
  }

  const enriched = jobs.map((job) => ({
    ...job,
    ...(isRecruiter ? { applicationCount: appCountsByJob.get(job._id.toString()) || 0 } : {}),
  }));

  const statusSummary = { All: 0, Active: 0, Draft: 0, Closed: 0 };
  for (const row of statusCounts) {
    if (row._id in statusSummary) {
      statusSummary[row._id] = row.count;
      statusSummary.All += row.count;
    }
  }

  return sendSuccess(res, {
    jobs: enriched,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
    facets: {
      departments: departments.sort(),
      locations: locations.sort(),
      ...(isRecruiter ? { statusSummary } : {}),
    },
  });
});

export const getJob = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid job ID.', 400);
  }
  const job = await Job.findById(id).lean();
  if (!job) {
    throw new AppError('Job not found.', 404);
  }
  if (!req.user && job.status !== 'Active') {
    throw new AppError('Job is not publicly available.', 404);
  }

  const payload = { job };
  if (req.user) {
    const [applicationCount, stageBreakdown] = await Promise.all([
      Application.countDocuments({ job: job._id }),
      Application.aggregate([
        { $match: { job: job._id } },
        { $group: { _id: '$stage', count: { $sum: 1 } } },
      ]),
    ]);
    payload.job.applicationCount = applicationCount;
    payload.stageBreakdown = stageBreakdown.reduce((acc, row) => {
      acc[row._id] = row.count;
      return acc;
    }, {});
  }

  return sendSuccess(res, payload);
});

export const createJob = asyncHandler(async (req, res) => {
  const input = createJobSchema.parse(req.body);
  const job = await Job.create({
    ...input,
    createdBy: req.user._id,
  });

  await recordActivity({
    actor: req.user,
    action: job.status === 'Active' ? 'job.published' : 'job.created',
    category: 'job',
    entityType: 'Job',
    entityId: job._id,
    summary: `${job.status === 'Active' ? 'Published' : 'Created draft'} job: ${job.title}`,
    metadata: { department: job.department, status: job.status },
  });

  return sendSuccess(res, { job }, 'Job created successfully', 201);
});

export const updateJob = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid job ID.', 400);
  }
  const input = updateJobSchema.parse(req.body);
  const job = await Job.findById(id);
  if (!job) {
    throw new AppError('Job not found.', 404);
  }

  const nextMin = input.experienceMin !== undefined ? input.experienceMin : job.experienceMin;
  const nextMax = input.experienceMax !== undefined ? input.experienceMax : job.experienceMax;
  if (nextMin !== null && nextMax !== null && nextMax < nextMin) {
    throw new AppError('Maximum experience must be greater than or equal to minimum experience.', 400, [
      { field: 'experienceMax', message: 'Must be >= minimum experience' },
    ]);
  }

  const nextStatus = input.status !== undefined ? input.status : job.status;
  const nextDeadline = input.deadline !== undefined ? input.deadline : job.deadline;
  if (nextStatus === 'Active' && nextDeadline) {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    if (new Date(nextDeadline) < startOfToday) {
      throw new AppError(
        'Cannot publish job with a past application deadline. Update the deadline first.',
        400,
        [{ field: 'deadline', message: 'Deadline is in the past' }]
      );
    }
  }

  Object.assign(job, input);
  await job.save();

  await recordActivity({
    actor: req.user,
    action: 'job.updated',
    category: 'job',
    entityType: 'Job',
    entityId: job._id,
    summary: `Updated job: ${job.title}`,
    metadata: { department: job.department, status: job.status },
  });

  return sendSuccess(res, { job }, 'Job updated successfully');
});

export const updateJobStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid job ID.', 400);
  }
  const { status } = updateJobStatusSchema.parse(req.body);
  const job = await Job.findById(id);
  if (!job) {
    throw new AppError('Job not found.', 404);
  }

  if (status === 'Active' && job.deadline) {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    if (job.deadline < startOfToday) {
      throw new AppError(
        'Cannot publish job with a past application deadline. Update the deadline first.',
        400,
        [{ field: 'deadline', message: 'Deadline is in the past' }]
      );
    }
  }

  const previousStatus = job.status;
  job.status = status;
  await job.save();

  const verb = status === 'Active' ? 'Published' : status === 'Closed' ? 'Closed' : 'Moved to Draft';
  await recordActivity({
    actor: req.user,
    action: status === 'Active' ? 'job.published' : status === 'Closed' ? 'job.closed' : 'job.updated',
    category: 'job',
    entityType: 'Job',
    entityId: job._id,
    summary: `${verb} job: ${job.title}`,
    metadata: { from: previousStatus, to: status },
  });

  return sendSuccess(res, { job }, `Job status updated to ${status}`);
});

export const duplicateJob = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid job ID.', 400);
  }
  const source = await Job.findById(id).lean();
  if (!source) {
    throw new AppError('Job not found.', 404);
  }

  const copy = await Job.create({
    title: `${source.title} (Copy)`,
    department: source.department,
    location: source.location,
    workMode: source.workMode,
    employmentType: source.employmentType,
    experienceMin: source.experienceMin,
    experienceMax: source.experienceMax,
    description: source.description,
    requiredSkills: source.requiredSkills,
    niceToHaveSkills: source.niceToHaveSkills,
    openings: source.openings,
    deadline: null,
    status: 'Draft',
    createdBy: req.user._id,
  });

  await recordActivity({
    actor: req.user,
    action: 'job.duplicated',
    category: 'job',
    entityType: 'Job',
    entityId: copy._id,
    summary: `Duplicated job "${source.title}" as draft.`,
  });

  return sendSuccess(res, { job: copy }, 'Job duplicated as draft', 201);
});

export const deleteJob = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid job ID.', 400);
  }
  const job = await Job.findById(id);
  if (!job) {
    throw new AppError('Job not found.', 404);
  }

  const appCount = await Application.countDocuments({ job: job._id });
  if (appCount > 0) {
    job.status = 'Closed';
    await job.save();
    await recordActivity({
      actor: req.user,
      action: 'job.closed',
      category: 'job',
      entityType: 'Job',
      entityId: job._id,
      summary: `Closed job "${job.title}" instead of deleting because ${appCount} application(s) exist.`,
    });
    return sendSuccess(
      res,
      { job, archived: true },
      'Job has existing applications, so it was closed safely instead of deleted.'
    );
  }

  await job.deleteOne();
  await recordActivity({
    actor: req.user,
    action: 'job.deleted',
    category: 'job',
    entityType: 'Job',
    entityId: job._id,
    summary: `Deleted draft job: ${job.title}`,
  });

  return sendSuccess(res, { deleted: true }, 'Job deleted successfully');
});
