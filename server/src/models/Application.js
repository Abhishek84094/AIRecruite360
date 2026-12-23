import mongoose from 'mongoose';
import { APPLICATION_STAGES } from '../utils/constants.js';

const stageHistorySchema = new mongoose.Schema(
  {
    stage: {
      type: String,
      enum: APPLICATION_STAGES,
      required: true,
    },
    changedAt: {
      type: Date,
      default: Date.now,
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    note: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
  },
  { _id: false }
);

const fileMetaSchema = new mongoose.Schema(
  {
    storageKey: { type: String, required: true },
    originalName: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const applicationSchema = new mongoose.Schema(
  {
    candidate: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Candidate',
      required: true,
      index: true,
    },
    job: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Job',
      required: true,
      index: true,
    },
    referenceCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    statusTokenHash: {
      type: String,
      required: true,
      select: false,
    },
    stage: {
      type: String,
      enum: APPLICATION_STAGES,
      default: 'Applied',
      index: true,
    },
    source: {
      type: String,
      trim: true,
      maxlength: 80,
      default: 'Career Portal',
    },
    coverLetter: {
      type: String,
      trim: true,
      maxlength: 5000,
      default: '',
    },
    resumeFile: {
      type: fileMetaSchema,
      default: null,
    },
    projectFile: {
      type: fileMetaSchema,
      default: null,
    },
    stageHistory: {
      type: [stageHistorySchema],
      default: [],
    },
    submittedAt: {
      type: Date,
      default: Date.now,
      index: true,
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
        delete ret.statusTokenHash;
        if (ret.resumeFile) {
          ret.resumeFile = {
            originalName: ret.resumeFile.originalName,
            mimeType: ret.resumeFile.mimeType,
            size: ret.resumeFile.size,
            uploadedAt: ret.resumeFile.uploadedAt,
          };
        }
        if (ret.projectFile) {
          ret.projectFile = {
            originalName: ret.projectFile.originalName,
            mimeType: ret.projectFile.mimeType,
            size: ret.projectFile.size,
            uploadedAt: ret.projectFile.uploadedAt,
          };
        }
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Prevent duplicate active applications from the same candidate for the same job
applicationSchema.index(
  { candidate: 1, job: 1 },
  {
    unique: true,
    partialFilterExpression: {
      stage: { $in: ['Applied', 'Screening', 'Shortlisted', 'Interview', 'Offer', 'Hired'] },
    },
  }
);

export const Application = mongoose.model('Application', applicationSchema);
