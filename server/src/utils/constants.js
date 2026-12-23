export const USER_ROLES = ['recruiter', 'admin'];

export const WORK_MODES = ['On-site', 'Hybrid', 'Remote'];

export const EMPLOYMENT_TYPES = ['Full-time', 'Part-time', 'Contract', 'Internship'];

export const JOB_STATUSES = ['Draft', 'Active', 'Closed'];

export const APPLICATION_STAGES = [
  'Applied',
  'Screening',
  'Shortlisted',
  'Interview',
  'Offer',
  'Hired',
  'Rejected',
  'Withdrawn',
];

export const ACTIVE_PIPELINE_STAGES = [
  'Applied',
  'Screening',
  'Shortlisted',
  'Interview',
  'Offer',
];

export const FUNNEL_ORDER = ['Applied', 'Shortlisted', 'Interview', 'Offer', 'Hired'];

/**
 * Valid transitions from each stage. Allows forward progression, structured backtracking
 * between active stages where recruiters correct status, and terminal outcomes.
 */
export const ALLOWED_STAGE_TRANSITIONS = {
  Applied: ['Screening', 'Shortlisted', 'Interview', 'Rejected', 'Withdrawn'],
  Screening: ['Applied', 'Shortlisted', 'Interview', 'Offer', 'Rejected', 'Withdrawn'],
  Shortlisted: ['Screening', 'Interview', 'Offer', 'Rejected', 'Withdrawn'],
  Interview: ['Screening', 'Shortlisted', 'Offer', 'Hired', 'Rejected', 'Withdrawn'],
  Offer: ['Interview', 'Hired', 'Rejected', 'Withdrawn'],
  Hired: [],
  Rejected: ['Screening', 'Shortlisted'],
  Withdrawn: [],
};

export const INTERVIEW_ROUNDS = ['Screening', 'Technical', 'HR', 'Managerial', 'Final'];

export const INTERVIEW_STATUSES = [
  'Scheduled',
  'Completed',
  'Cancelled',
  'Rescheduled',
  'No-show',
];

export const INTERVIEW_RECOMMENDATIONS = [
  'Strong Hire',
  'Hire',
  'Neutral',
  'No Hire',
  'Strong No Hire',
];

export const OFFER_STATUSES = [
  'Draft',
  'Sent',
  'Accepted',
  'Declined',
  'Expired',
  'Withdrawn',
];

export const OFFER_CURRENCIES = ['USD', 'INR', 'EUR', 'GBP', 'CAD', 'AUD'];

export const FEEDBACK_CATEGORIES = ['Bug', 'Feature Request', 'Usability', 'Performance', 'Other'];

export const EVALUATION_STATUSES = ['Queued', 'Processing', 'Completed', 'Failed'];
