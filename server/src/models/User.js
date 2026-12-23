import mongoose from 'mongoose';
import { USER_ROLES } from '../utils/constants.js';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    role: {
      type: String,
      enum: USER_ROLES,
      default: 'recruiter',
    },
    organizationName: {
      type: String,
      trim: true,
      maxlength: 160,
      default: '',
    },
    jobTitle: {
      type: String,
      trim: true,
      maxlength: 120,
      default: 'Recruiter',
    },
    preferences: {
      defaultTimezone: {
        type: String,
        trim: true,
        default: 'UTC',
      },
      emailNotifications: {
        type: Boolean,
        default: true,
      },
      compactTables: {
        type: Boolean,
        default: false,
      },
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      },
    },
  }
);

export const User = mongoose.model('User', userSchema);
