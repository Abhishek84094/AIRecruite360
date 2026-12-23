import fs from 'node:fs';
import mongoose from 'mongoose';
import { Application } from '../models/Application.js';
import { Candidate } from '../models/Candidate.js';
import { Evaluation } from '../models/Evaluation.js';
import { Interview } from '../models/Interview.js';
import { Offer } from '../models/Offer.js';
import { resolveSafeUploadPath } from '../middleware/upload.js';
import { recordActivity } from '../services/activityService.js';
import { APPLICATION_STAGES } from '../utils/constants.js';
import { AppError, asyncHandler, escapeRegex, parsePagination, sendSuccess } from '../utils/http.js';
import { candidateNoteSchema, updateCandidateSchema } from '../validators/schemas.js';

export const listCandidates = asyncHandler(async (req, res) => {
  const { search, jobId, stage } = req.query;
  const { page, limit, skip } = parsePagination(req.query, 20, 100);

  const candidateFilter = {};
  if (search !== undefined && search !== '') {
    if (typeof search !== 'string') {
      throw new AppError('Invalid search query.', 400);
    }
    if (search.trim()) {
      const rx = new RegExp(escapeRegex(search.trim()), 'i');
      candidateFilter.$or = [{ fullName: rx }, { email: rx }, { skills: rx }];
    }
  }

  // If filtering by jobId or stage, resolve matching candidate IDs from applications
  if ((jobId && jobId !== 'All') || (stage !== undefined && stage !== 'All' && stage !== '')) {
    const appFilter = {};
    if (jobId && jobId !== 'All') {
      if (typeof jobId !== 'string' || !mongoose.isValidObjectId(jobId)) {
        throw new AppError('Invalid job filter ID.', 400);
      }
      appFilter.job = new mongoose.Types.ObjectId(jobId);
    }
    if (stage !== undefined && stage !== 'All' && stage !== '') {
      if (typeof stage !== 'string' || !APPLICATION_STAGES.includes(stage)) {
        throw new AppError('Invalid stage filter.', 400);
      }
      appFilter.stage = stage;
    }
    const matchingCandidateIds = await Application.distinct('candidate', appFilter);
    candidateFilter._id = { $in: matchingCandidateIds };
  }

  const [candidates, total] = await Promise.all([
    Candidate.find(candidateFilter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Candidate.countDocuments(candidateFilter),
  ]);

  const candidateIds = candidates.map((c) => c._id);
  const applications = candidateIds.length
    ? await Application.find({ candidate: { $in: candidateIds } })
        .populate('job', 'title department location')
        .sort({ submittedAt: -1 })
    : [];

  const appIds = applications.map((a) => a._id);
  const evaluations = appIds.length
    ? await Evaluation.find({ application: { $in: appIds } })
        .select('application matchScore status')
        .lean()
    : [];

  const evalByAppId = new Map(evaluations.map((e) => [e.application.toString(), e]));
  const appsByCandidate = new Map();
  for (const app of applications) {
    const key = app.candidate.toString();
    if (!appsByCandidate.has(key)) appsByCandidate.set(key, []);
    const evaluation = evalByAppId.get(app._id.toString());
    appsByCandidate.get(key).push({
      ...app.toJSON(),
      matchScore: evaluation?.matchScore ?? null,
      evaluationStatus: evaluation?.status ?? null,
    });
  }

  const items = candidates.map((candidate) => {
    const cApps = appsByCandidate.get(candidate._id.toString()) || [];
    return {
      ...candidate.toJSON(),
      applicationCount: cApps.length,
      latestApplication: cApps[0] || null,
    };
  });

  return sendSuccess(res, {
    candidates: items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

export const getCandidate = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid candidate ID.', 400);
  }

  const candidate = await Candidate.findById(id).populate('notes.author', 'name email');
  if (!candidate) {
    throw new AppError('Candidate not found.', 404);
  }

  const applications = await Application.find({ candidate: candidate._id })
    .populate('job', 'title department location workMode employmentType requiredSkills niceToHaveSkills status')
    .populate('stageHistory.changedBy', 'name email')
    .sort({ submittedAt: -1 });

  const appIds = applications.map((a) => a._id);
  const [evaluations, interviews, offers] = await Promise.all([
    Evaluation.find({ application: { $in: appIds } }).lean(),
    Interview.find({ application: { $in: appIds } })
      .populate('feedback.submittedBy', 'name')
      .sort({ startAt: -1 })
      .lean(),
    Offer.find({ application: { $in: appIds } }).sort({ createdAt: -1 }).lean(),
  ]);

  const evalMap = new Map(evaluations.map((e) => [e.application.toString(), e]));

  return sendSuccess(res, {
    candidate: candidate.toJSON(),
    applications: applications.map((app) => ({
      ...app.toJSON(),
      evaluation: evalMap.get(app._id.toString()) || null,
    })),
    interviews,
    offers,
  });
});

export const updateCandidate = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid candidate ID.', 400);
  }
  const input = updateCandidateSchema.parse(req.body);
  const candidate = await Candidate.findById(id);
  if (!candidate) {
    throw new AppError('Candidate not found.', 404);
  }

  Object.assign(candidate, input);
  await candidate.save();

  await recordActivity({
    actor: req.user,
    action: 'candidate.updated',
    category: 'application',
    entityType: 'Candidate',
    entityId: candidate._id,
    summary: `Updated profile details for candidate ${candidate.fullName}.`,
  });

  return sendSuccess(res, { candidate: candidate.toJSON() }, 'Candidate updated successfully');
});

export const addCandidateNote = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid candidate ID.', 400);
  }
  const { content } = candidateNoteSchema.parse(req.body);
  const candidate = await Candidate.findById(id);
  if (!candidate) {
    throw new AppError('Candidate not found.', 404);
  }

  candidate.notes.push({
    content,
    author: req.user._id,
    createdAt: new Date(),
  });
  await candidate.save();
  await candidate.populate('notes.author', 'name email');

  return sendSuccess(
    res,
    { notes: candidate.toJSON().notes },
    'Note added successfully',
    201
  );
});

export const downloadCandidateResume = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid candidate ID.', 400);
  }
  const candidate = await Candidate.findById(id).lean();
  if (!candidate || !candidate.resumeFile?.storageKey) {
    throw new AppError('Resume file not found for this candidate.', 404);
  }

  const filePath = resolveSafeUploadPath(candidate.resumeFile.storageKey);
  if (!fs.existsSync(filePath)) {
    throw new AppError('Resume file is missing from storage.', 404);
  }

  const safeName = candidate.resumeFile.originalName.replace(/[^\w.\-() ]+/g, '_');
  res.setHeader('Content-Type', candidate.resumeFile.mimeType || 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.sendFile(filePath);
});
