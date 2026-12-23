import mongoose from 'mongoose';
import { EMPLOYMENT_TYPES, JOB_STATUSES, WORK_MODES } from '../utils/constants.js';

const jobSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    department: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    location: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    workMode: {
      type: String,
      enum: WORK_MODES,
      default: 'Hybrid',
    },
    employmentType: {
      type: String,
      enum: EMPLOYMENT_TYPES,
      default: 'Full-time',
    },
    experienceMin: {
      type: Number,
      min: 0,
      max: 50,
      default: null,
    },
    experienceMax: {
      type: Number,
      min: 0,
      max: 50,
      default: null,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 10000,
    },
    requiredSkills: {
      type: [String],
      default: [],
    },
    niceToHaveSkills: {
      type: [String],
      default: [],
    },
    openings: {
      type: Number,
      required: true,
      min: 1,
      max: 1000,
      default: 1,
    },
    deadline: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: JOB_STATUSES,
      default: 'Draft',
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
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
        delete ret.__v;
        return ret;
      },
    },
  }
);

jobSchema.index({ status: 1, department: 1, createdAt: -1 });
jobSchema.index({ title: 'text', department: 'text', location: 'text' });

export const Job = mongoose.model('Job', jobSchema);
