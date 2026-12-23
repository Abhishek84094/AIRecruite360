import mongoose from 'mongoose';

const activitySchema = new mongoose.Schema(
  {
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    actorLabel: {
      type: String,
      trim: true,
      default: 'System',
      maxlength: 120,
    },
    action: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
      index: true,
    },
    category: {
      type: String,
      enum: ['job', 'application', 'stage', 'interview', 'offer', 'ai', 'settings', 'feedback'],
      default: 'application',
    },
    entityType: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    entityId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
      maxlength: 400,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    isSeedData: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

activitySchema.index({ createdAt: -1 });

export const Activity = mongoose.model('Activity', activitySchema);
