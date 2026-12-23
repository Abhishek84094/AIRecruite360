import mongoose from 'mongoose';
import {
  INTERVIEW_RECOMMENDATIONS,
  INTERVIEW_ROUNDS,
  INTERVIEW_STATUSES,
} from '../utils/constants.js';

const interviewFeedbackSchema = new mongoose.Schema(
  {
    rating: { type: Number, min: 1, max: 5, required: true },
    recommendation: { type: String, enum: INTERVIEW_RECOMMENDATIONS, required: true },
    comments: { type: String, trim: true, maxlength: 3000, default: '' },
    submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    submittedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const interviewSchema = new mongoose.Schema(
  {
    application: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Application',
      required: true,
      index: true,
    },
    round: {
      type: String,
      enum: INTERVIEW_ROUNDS,
      required: true,
    },
    interviewerName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    interviewerEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
      index: true,
    },
    startAt: {
      type: Date,
      required: true,
      index: true,
    },
    endAt: {
      type: Date,
      required: true,
    },
    timezone: {
      type: String,
      trim: true,
      default: 'UTC',
      maxlength: 80,
    },
    meetingLink: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: '',
    },
    status: {
      type: String,
      enum: INTERVIEW_STATUSES,
      default: 'Scheduled',
      index: true,
    },
    feedback: {
      type: interviewFeedbackSchema,
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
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

interviewSchema.index({ interviewerEmail: 1, startAt: 1, endAt: 1 });
interviewSchema.index({ status: 1, startAt: 1 });

export const Interview = mongoose.model('Interview', interviewSchema);
