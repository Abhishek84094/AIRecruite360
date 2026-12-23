import { z } from 'zod';
import {
  APPLICATION_STAGES,
  EMPLOYMENT_TYPES,
  FEEDBACK_CATEGORIES,
  INTERVIEW_RECOMMENDATIONS,
  INTERVIEW_ROUNDS,
  INTERVIEW_STATUSES,
  JOB_STATUSES,
  OFFER_CURRENCIES,
  OFFER_STATUSES,
  WORK_MODES,
} from '../utils/constants.js';

const optionalUrl = z
  .string()
  .trim()
  .max(500)
  .optional()
  .default('')
  .refine(
    (val) => {
      if (!val) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
      } catch {
        return false;
      }
    },
    { message: 'Must be a valid http:// or https:// URL' }
  );

const skillsArray = z.preprocess((val) => {
  if (Array.isArray(val)) {
    return val
      .map((item) => String(item).trim())
      .filter(Boolean)
      .slice(0, 50);
  }
  if (typeof val === 'string') {
    return val
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 50);
  }
  return [];
}, z.array(z.string().min(1).max(80)).default([]));

// Auth & settings
export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Full name is required (min 2 characters)').max(120),
  email: z.string().trim().email('Please enter a valid email address').toLowerCase().max(254),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128)
    .regex(/[A-Za-z]/, 'Password must include at least one letter')
    .regex(/[0-9]/, 'Password must include at least one number'),
  organizationName: z.string().trim().max(160).optional().default(''),
  jobTitle: z.string().trim().max(120).optional().default('Recruiter'),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  organizationName: z.string().trim().max(160).optional(),
  jobTitle: z.string().trim().max(120).optional(),
  preferences: z
    .object({
      defaultTimezone: z.string().trim().min(1).max(80).optional(),
      emailNotifications: z.boolean().optional(),
      compactTables: z.boolean().optional(),
    })
    .optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters')
    .max(128)
    .regex(/[A-Za-z]/, 'Password must include at least one letter')
    .regex(/[0-9]/, 'Password must include at least one number'),
});

// Jobs
const jobBaseSchema = z.object({
  title: z.string().trim().min(2, 'Job title is required').max(160),
  department: z.string().trim().min(2, 'Department is required').max(120),
  location: z.string().trim().min(2, 'Location is required').max(160),
  workMode: z.enum(WORK_MODES).default('Hybrid'),
  employmentType: z.enum(EMPLOYMENT_TYPES).default('Full-time'),
  experienceMin: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
    z.number().min(0).max(50).nullable().optional()
  ),
  experienceMax: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
    z.number().min(0).max(50).nullable().optional()
  ),
  description: z.string().trim().min(20, 'Description must be at least 20 characters').max(10000),
  requiredSkills: skillsArray,
  niceToHaveSkills: skillsArray,
  openings: z.coerce.number().int('Openings must be a whole number').min(1, 'At least 1 opening is required').max(1000),
  deadline: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : v),
    z.coerce.date().nullable().optional()
  ),
  status: z.enum(JOB_STATUSES).default('Draft'),
});

export const createJobSchema = jobBaseSchema.superRefine((data, ctx) => {
  if (
    data.experienceMin !== null &&
    data.experienceMin !== undefined &&
    data.experienceMax !== null &&
    data.experienceMax !== undefined &&
    data.experienceMax < data.experienceMin
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['experienceMax'],
      message: 'Maximum experience must be greater than or equal to minimum experience',
    });
  }
  if (data.status === 'Active' && data.deadline) {
    const endOfToday = new Date();
    endOfToday.setHours(0, 0, 0, 0);
    if (data.deadline < endOfToday) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['deadline'],
        message: 'Application deadline cannot be in the past for an Active job',
      });
    }
  }
});

export const updateJobSchema = jobBaseSchema.partial().superRefine((data, ctx) => {
  if (
    data.experienceMin !== null &&
    data.experienceMin !== undefined &&
    data.experienceMax !== null &&
    data.experienceMax !== undefined &&
    data.experienceMax < data.experienceMin
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['experienceMax'],
      message: 'Maximum experience must be greater than or equal to minimum experience',
    });
  }
  if (data.status === 'Active' && data.deadline) {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    if (data.deadline < startOfToday) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['deadline'],
        message: 'Application deadline cannot be in the past for an Active job',
      });
    }
  }
});

export const updateJobStatusSchema = z.object({
  status: z.enum(JOB_STATUSES),
});

// Candidates
export const updateCandidateSchema = z.object({
  fullName: z.string().trim().min(2).max(160).optional(),
  phone: z.string().trim().max(40).optional(),
  location: z.string().trim().max(160).optional(),
  linkedinUrl: optionalUrl.optional(),
  githubUrl: optionalUrl.optional(),
  portfolioUrl: optionalUrl.optional(),
  skills: skillsArray.optional(),
});

export const candidateNoteSchema = z.object({
  content: z.string().trim().min(1, 'Note cannot be empty').max(2000),
});

// Applications
export const publicApplicationSchema = z.object({
  jobId: z.string().trim().min(1, 'Job selection is required'),
  fullName: z.string().trim().min(2, 'Full name is required').max(160),
  email: z.string().trim().email('Valid email address is required').toLowerCase().max(254),
  phone: z.string().trim().max(40).optional().default(''),
  location: z.string().trim().max(160).optional().default(''),
  linkedinUrl: optionalUrl,
  githubUrl: optionalUrl,
  portfolioUrl: optionalUrl,
  coverLetter: z.string().trim().max(5000).optional().default(''),
  source: z.string().trim().max(80).optional().default('Career Portal'),
  skills: skillsArray,
});

export const updateStageSchema = z.object({
  stage: z.enum(APPLICATION_STAGES),
  note: z.string().trim().max(1000).optional().default(''),
  notifyCandidate: z.boolean().optional().default(false),
  emailSubject: z.string().trim().max(200).optional().default(''),
  emailMessage: z.string().trim().max(5000).optional().default(''),
});

// Interviews
const interviewBaseSchema = z.object({
  applicationId: z.string().trim().min(1, 'Application is required'),
  round: z.enum(INTERVIEW_ROUNDS),
  interviewerName: z.string().trim().min(2, 'Interviewer name is required').max(140),
  interviewerEmail: z.string().trim().email('Valid interviewer email is required').toLowerCase().max(254),
  startAt: z.coerce.date({ invalid_type_error: 'Valid start date/time is required' }),
  endAt: z.coerce.date({ invalid_type_error: 'Valid end date/time is required' }),
  timezone: z.string().trim().min(1).max(80).default('UTC'),
  meetingLink: optionalUrl,
  notes: z.string().trim().max(2000).optional().default(''),
  notifyCandidate: z.boolean().optional().default(false),
  emailSubject: z.string().trim().max(200).optional().default(''),
  emailMessage: z.string().trim().max(5000).optional().default(''),
});

export const createInterviewSchema = interviewBaseSchema.superRefine((data, ctx) => {
  if (data.endAt <= data.startAt) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['endAt'],
      message: 'End time must be after start time',
    });
  }
  const now = new Date();
  if (data.startAt < now) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['startAt'],
      message: 'Interview cannot be scheduled in the past',
    });
  }
});

export const updateInterviewSchema = interviewBaseSchema.omit({ applicationId: true }).partial().extend({
  status: z.enum(INTERVIEW_STATUSES).optional(),
}).superRefine((data, ctx) => {
  if (data.startAt && data.endAt && data.endAt <= data.startAt) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['endAt'],
      message: 'End time must be after start time',
    });
  }
  if (data.startAt && data.startAt < new Date() && data.status !== 'Completed' && data.status !== 'No-show') {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['startAt'],
      message: 'Rescheduled interview cannot be in the past',
    });
  }
});

export const updateInterviewStatusSchema = z.object({
  status: z.enum(INTERVIEW_STATUSES),
});

export const interviewFeedbackSchema = z.object({
  rating: z.coerce.number().int().min(1, 'Rating must be between 1 and 5').max(5),
  recommendation: z.enum(INTERVIEW_RECOMMENDATIONS),
  comments: z.string().trim().max(3000).optional().default(''),
});

// Offers
const offerBaseSchema = z.object({
  applicationId: z.string().trim().min(1, 'Application is required'),
  compensationAmount: z.coerce.number().positive('Compensation must be greater than zero').max(100000000),
  currency: z.enum(OFFER_CURRENCIES).default('USD'),
  joiningDate: z.coerce.date({ invalid_type_error: 'Valid joining date is required' }),
  issuedAt: z.coerce.date().optional(),
  expiresAt: z.coerce.date({ invalid_type_error: 'Valid expiry date is required' }),
  status: z.enum(OFFER_STATUSES).default('Draft'),
  notes: z.string().trim().max(2000).optional().default(''),
});

export const createOfferSchema = offerBaseSchema.superRefine((data, ctx) => {
  const issued = data.issuedAt || new Date();
  if (data.expiresAt <= issued) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['expiresAt'],
      message: 'Expiry date must be after the offer date',
    });
  }
});

export const updateOfferSchema = offerBaseSchema.omit({ applicationId: true }).partial();

export const updateOfferStatusSchema = z.object({
  status: z.enum(OFFER_STATUSES),
});

// AI & Feedback
export const assistantQuerySchema = z.object({
  question: z.string().trim().min(3, 'Please enter a question').max(600),
});

export const feedbackSchema = z.object({
  category: z.enum(FEEDBACK_CATEGORIES),
  message: z.string().trim().min(10, 'Feedback must be at least 10 characters').max(3000),
});
