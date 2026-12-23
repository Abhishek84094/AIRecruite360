import fs from 'node:fs';
import mongoose from 'mongoose';
import { Application } from '../models/Application.js';
import { Candidate } from '../models/Candidate.js';
import { Evaluation } from '../models/Evaluation.js';
import { Interview } from '../models/Interview.js';
import { Job } from '../models/Job.js';
import { Offer } from '../models/Offer.js';
import { resolveSafeUploadPath } from '../middleware/upload.js';
import { recordActivity } from '../services/activityService.js';
import {
  answerRecruitmentQuestion,
  generateDropoffHypotheses,
  generateEvaluationNarrative,
  isGroqConfigured,
} from '../services/ai/groqService.js';
import { computeDeterministicMatch } from '../services/matching/matcher.js';
import { inspectProjectZip } from '../services/resume/projectZipAnalyzer.js';
import {
  extractResumeText,
  extractStructuredResumeFields,
} from '../services/resume/resumeParser.js';
import { APPLICATION_STAGES } from '../utils/constants.js';
import { AppError, asyncHandler, sendSuccess } from '../utils/http.js';
import { assistantQuerySchema } from '../validators/schemas.js';
import { computeFunnelFromApplications } from './dashboardController.js';

export const getAiStatus = asyncHandler(async (_req, res) => {
  return sendSuccess(res, {
    groqConfigured: isGroqConfigured(),
    deterministicMatchingAvailable: true,
    resumeParsingAvailable: true,
    projectZipInspectionAvailable: true,
    message: isGroqConfigured()
      ? 'Groq AI narrative and assistant features are configured on the server.'
      : 'GROQ_API_KEY is not configured. Deterministic resume extraction, skill matching, and funnel drop-off math remain available; LLM chat and narrative explanations are disabled.',
  });
});

export const runEvaluation = asyncHandler(async (req, res) => {
  const { applicationId } = req.params;
  if (!mongoose.isValidObjectId(applicationId)) {
    throw new AppError('Invalid application ID.', 400);
  }

  const application = await Application.findById(applicationId)
    .populate('candidate')
    .populate('job');

  if (!application) {
    throw new AppError('Application not found.', 404);
  }

  let evaluation = await Evaluation.findOne({ application: application._id });
  if (!evaluation) {
    evaluation = new Evaluation({
      application: application._id,
      status: 'Queued',
    });
  } else {
    evaluation.status = 'Queued';
    evaluation.errorMessage = '';
  }
  await evaluation.save();

  evaluation.status = 'Processing';
  await evaluation.save();

  try {
    const resumeMeta = application.resumeFile || application.candidate?.resumeFile;
    let resumeText = '';
    if (resumeMeta?.storageKey) {
      const resumePath = resolveSafeUploadPath(resumeMeta.storageKey);
      if (fs.existsSync(resumePath)) {
        resumeText = await extractResumeText(resumePath, resumeMeta.mimeType, resumeMeta.originalName);
      }
    }

    const jobSkills = [
      ...(application.job?.requiredSkills || []),
      ...(application.job?.niceToHaveSkills || []),
    ];
    const structured = extractStructuredResumeFields(resumeText, jobSkills);

    // Inspect optional project ZIP safely without executing code
    let projectAnalysis = null;
    if (application.projectFile?.storageKey) {
      const projectPath = resolveSafeUploadPath(application.projectFile.storageKey);
      if (fs.existsSync(projectPath)) {
        try {
          projectAnalysis = await inspectProjectZip(projectPath);
        } catch (zipErr) {
          projectAnalysis = {
            error: zipErr.message,
            technologies: [],
            caveat: 'Static ZIP archive inspection failed or was rejected by safety checks.',
          };
        }
      }
    }

    const match = computeDeterministicMatch({
      resumeText,
      candidateSkills: application.candidate?.skills || [],
      extractedSkills: structured.extractedSkills,
      job: application.job,
      projectTechnologies: projectAnalysis?.technologies || [],
    });

    // Save extracted skills to candidate if previously empty
    if (application.candidate && structured.extractedSkills.length > 0) {
      const mergedSkills = new Set([
        ...(application.candidate.skills || []),
        ...structured.extractedSkills,
      ]);
      await Candidate.updateOne(
        { _id: application.candidate._id },
        { $set: { skills: Array.from(mergedSkills).slice(0, 50) } }
      );
    }

    let provider = 'deterministic';
    let model = 'rule-based-v1';
    let llmStatus = 'unavailable';
    let llmMessage =
      'GROQ_API_KEY is not configured. Showing deterministic resume text extraction and skill-match scoring only.';
    let resumeSummary = structured.hasText
      ? `Extracted ${structured.extractedSkills.length} recognized skill(s) from the uploaded resume. Matched ${match.matchedSkills.length}/${
          application.job?.requiredSkills?.length || 0
        } required job skill(s).`
      : 'No extractable text found in the uploaded resume file (file missing or scanned image PDF).';
    let strengths = match.strengths;
    let gaps = match.gaps;
    let interviewQuestions = match.interviewQuestions;

    if (isGroqConfigured()) {
      try {
        const llmResult = await generateEvaluationNarrative({
          job: application.job,
          matchedSkills: match.matchedSkills,
          missingSkills: match.missingSkills,
          matchScore: match.matchScore,
          resumeTextSnippet: resumeText,
          projectAnalysis,
        });
        provider = 'deterministic+groq';
        model = llmResult.model;
        llmStatus = 'completed';
        llmMessage = 'Narrative explanation generated via Groq API using extracted evidence.';
        if (llmResult.resumeSummary) resumeSummary = llmResult.resumeSummary;
        if (llmResult.strengths.length) strengths = llmResult.strengths;
        if (llmResult.gaps.length) gaps = llmResult.gaps;
        if (llmResult.interviewQuestions.length) interviewQuestions = llmResult.interviewQuestions;
      } catch (aiErr) {
        llmStatus = 'failed';
        llmMessage = `Groq explanation unavailable (${aiErr.message}). Deterministic score and extracted evidence are still shown.`;
      }
    }

    evaluation.provider = provider;
    evaluation.model = model;
    evaluation.llmStatus = llmStatus;
    evaluation.llmMessage = llmMessage;
    evaluation.status = 'Completed';
    evaluation.resumeSummary = resumeSummary;
    evaluation.extractedSkills = structured.extractedSkills;
    evaluation.extractedEducation = structured.extractedEducation;
    evaluation.extractedExperience = structured.extractedExperience;
    evaluation.extractedProjects = structured.extractedProjects;
    evaluation.extractedCertifications = structured.extractedCertifications;
    evaluation.matchedSkills = match.matchedSkills;
    evaluation.missingSkills = match.missingSkills;
    evaluation.matchedNiceToHaveSkills = match.matchedNiceToHaveSkills;
    evaluation.matchScore = match.matchScore;
    evaluation.scoreBreakdown = match.scoreBreakdown;
    evaluation.evidence = match.evidence;
    evaluation.strengths = strengths;
    evaluation.gaps = gaps;
    evaluation.interviewQuestions = interviewQuestions;
    evaluation.projectAnalysis = projectAnalysis;
    evaluation.evaluatedAt = new Date();
    evaluation.errorMessage = '';
    await evaluation.save();

    await recordActivity({
      actor: req.user,
      action: 'evaluation.completed',
      category: 'ai',
      entityType: 'Evaluation',
      entityId: evaluation._id,
      summary: `Completed candidate evaluation for ${application.candidate?.fullName || 'Candidate'} (${application.job?.title || 'Job'}) — match score ${match.matchScore}%.`,
      metadata: { applicationId: application._id.toString(), matchScore: match.matchScore, provider },
    });

    return sendSuccess(res, { evaluation: evaluation.toJSON() }, 'Evaluation completed');
  } catch (err) {
    evaluation.status = 'Failed';
    evaluation.errorMessage = String(err?.message || 'Evaluation failed').slice(0, 300);
    await evaluation.save();

    await recordActivity({
      actor: req.user,
      action: 'evaluation.failed',
      category: 'ai',
      entityType: 'Evaluation',
      entityId: evaluation._id,
      summary: `Evaluation failed for ${application.candidate?.fullName || 'Candidate'}.`,
      metadata: { applicationId: application._id.toString() },
    });

    throw new AppError(`Evaluation could not be completed: ${evaluation.errorMessage}`, 500);
  }
});

export const getEvaluation = asyncHandler(async (req, res) => {
  const { applicationId } = req.params;
  if (!mongoose.isValidObjectId(applicationId)) {
    throw new AppError('Invalid application ID.', 400);
  }
  const evaluation = await Evaluation.findOne({ application: applicationId }).lean();
  return sendSuccess(res, { evaluation: evaluation || null });
});

export const askAssistant = asyncHandler(async (req, res) => {
  const { question } = assistantQuerySchema.parse(req.body);

  if (!isGroqConfigured()) {
    throw new AppError(
      'AI Recruitment Assistant requires GROQ_API_KEY in server/.env. Configure the key and restart the backend to enable grounded natural-language Q&A.',
      503,
      undefined,
      'AI_NOT_CONFIGURED'
    );
  }

  // Safely assemble ONLY aggregate facts from MongoDB (never allow LLM-generated queries)
  const now = new Date();
  const nextWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  const [
    jobs,
    stageCounts,
    appsByJob,
    upcomingInterviewsCount,
    interviewsByRound,
    interviewsByStatus,
    offersByStatus,
  ] = await Promise.all([
    Job.find({}).select('title department status openings').lean(),
    Application.aggregate([{ $group: { _id: '$stage', count: { $sum: 1 } } }]),
    Application.aggregate([
      { $group: { _id: '$job', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 10 },
    ]),
    Interview.countDocuments({
      startAt: { $gte: now, $lte: nextWeek },
      status: { $in: ['Scheduled', 'Rescheduled'] },
    }),
    Interview.aggregate([{ $group: { _id: '$round', count: { $sum: 1 } } }]),
    Interview.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Offer.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
  ]);

  const jobMap = new Map(jobs.map((j) => [j._id.toString(), j.title]));
  const stages = {};
  for (const s of APPLICATION_STAGES) stages[s] = 0;
  for (const row of stageCounts) {
    if (row._id in stages) stages[row._id] = row.count;
  }

  const contextSummary = {
    totalJobs: jobs.length,
    activeJobs: jobs.filter((j) => j.status === 'Active').length,
    totalApplications: Object.values(stages).reduce((s, v) => s + v, 0),
    applicationsByStage: stages,
    topJobsByApplications: appsByJob.map((r) => ({
      jobTitle: jobMap.get(r._id?.toString()) || 'Unknown Job',
      applications: r.count,
    })),
    upcomingInterviewsNext7Days: upcomingInterviewsCount,
    interviewsByRound: interviewsByRound.reduce((acc, r) => {
      if (r._id) acc[r._id] = r.count;
      return acc;
    }, {}),
    interviewsByStatus: interviewsByStatus.reduce((acc, r) => {
      if (r._id) acc[r._id] = r.count;
      return acc;
    }, {}),
    offersByStatus: offersByStatus.reduce((acc, r) => {
      acc[r._id] = r.count;
      return acc;
    }, {}),
  };

  const result = await answerRecruitmentQuestion({ question, contextSummary });

  return sendSuccess(res, {
    answer: result.answer,
    model: result.model,
    groundedFacts: contextSummary,
  });
});

export const analyzeDropoff = asyncHandler(async (_req, res) => {
  const applications = await Application.find({}).select('_id stage stageHistory').lean();
  const funnel = computeFunnelFromApplications(applications);

  if (applications.length === 0) {
    return sendSuccess(res, {
      funnel,
      totalApplications: 0,
      aiStatus: 'skipped',
      summary: 'No applications exist in the database yet. Once candidates apply, real conversion and drop-off rates will appear here.',
      hypotheses: [],
      suggestedActions: ['Publish an active job and collect initial applications to generate drop-off insights.'],
    });
  }

  let biggestDrop = null;
  for (let i = 1; i < funnel.length; i += 1) {
    if (!biggestDrop || funnel[i].dropOffFromPrev > biggestDrop.dropOffFromPrev) {
      biggestDrop = {
        from: funnel[i - 1].stage,
        to: funnel[i].stage,
        dropOffFromPrev: funnel[i].dropOffFromPrev,
        conversionFromPrev: funnel[i].conversionFromPrev,
      };
    }
  }

  if (!isGroqConfigured()) {
    return sendSuccess(res, {
      funnel,
      totalApplications: applications.length,
      biggestDrop,
      aiStatus: 'unavailable',
      summary: biggestDrop
        ? `Largest observed drop-off is from ${biggestDrop.from} to ${biggestDrop.to} (${biggestDrop.dropOffFromPrev}% drop-off, ${biggestDrop.conversionFromPrev}% conversion). AI hypotheses unavailable because GROQ_API_KEY is not configured.`
        : 'Pipeline conversion calculated from MongoDB records.',
      hypotheses: [],
      suggestedActions: [
        'Review applications stalled in the stage preceding the largest drop-off.',
        'Check interview scheduling lead times and feedback turnaround.',
      ],
    });
  }

  try {
    const aiResult = await generateDropoffHypotheses({
      funnel,
      totalApplications: applications.length,
    });
    return sendSuccess(res, {
      funnel,
      totalApplications: applications.length,
      biggestDrop,
      aiStatus: 'completed',
      model: aiResult.model,
      summary: aiResult.summary,
      hypotheses: aiResult.hypotheses,
      suggestedActions: aiResult.suggestedActions,
    });
  } catch (err) {
    return sendSuccess(res, {
      funnel,
      totalApplications: applications.length,
      biggestDrop,
      aiStatus: 'failed',
      summary: `Drop-off percentages were calculated from MongoDB, but AI hypothesis generation failed: ${err.message}`,
      hypotheses: [],
      suggestedActions: ['Retry AI analysis later or inspect the stage funnel manually.'],
    });
  }
});
