import mongoose from 'mongoose';
import { EVALUATION_STATUSES } from '../utils/constants.js';

const evaluationSchema = new mongoose.Schema(
  {
    application: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Application',
      required: true,
      unique: true,
      index: true,
    },
    provider: {
      type: String,
      trim: true,
      default: 'deterministic',
    },
    model: {
      type: String,
      trim: true,
      default: 'none',
    },
    llmStatus: {
      type: String,
      enum: ['completed', 'unavailable', 'failed', 'skipped'],
      default: 'unavailable',
    },
    llmMessage: {
      type: String,
      trim: true,
      default: '',
    },
    status: {
      type: String,
      enum: EVALUATION_STATUSES,
      default: 'Queued',
      index: true,
    },
    resumeSummary: {
      type: String,
      default: '',
    },
    extractedSkills: {
      type: [String],
      default: [],
    },
    extractedEducation: {
      type: [String],
      default: [],
    },
    extractedExperience: {
      type: [String],
      default: [],
    },
    extractedProjects: {
      type: [String],
      default: [],
    },
    extractedCertifications: {
      type: [String],
      default: [],
    },
    matchedSkills: {
      type: [String],
      default: [],
    },
    missingSkills: {
      type: [String],
      default: [],
    },
    matchedNiceToHaveSkills: {
      type: [String],
      default: [],
    },
    matchScore: {
      type: Number,
      min: 0,
      max: 100,
      default: null,
    },
    scoreBreakdown: {
      requiredSkillsScore: { type: Number, default: 0 },
      niceToHaveScore: { type: Number, default: 0 },
      keywordContextScore: { type: Number, default: 0 },
      formula: { type: String, default: '' },
    },
    evidence: {
      type: [
        {
          skill: String,
          snippet: String,
          source: String,
        },
      ],
      default: [],
    },
    strengths: {
      type: [String],
      default: [],
    },
    gaps: {
      type: [String],
      default: [],
    },
    interviewQuestions: {
      type: [String],
      default: [],
    },
    projectAnalysis: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    disclaimer: {
      type: String,
      default:
        'This match score is a deterministic job-relevance indicator, not a probability of success or an automated hiring decision. Recruiters must independently review every candidate.',
    },
    errorMessage: {
      type: String,
      default: '',
    },
    evaluatedAt: {
      type: Date,
      default: null,
    },
    isSeedData: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

evaluationSchema.index({ matchScore: -1, status: 1 });

export const Evaluation = mongoose.model('Evaluation', evaluationSchema);
