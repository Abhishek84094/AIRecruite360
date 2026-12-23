export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
  errors?: Array<{ field: string; message: string }>;
}

export interface User {
  _id: string;
  name: string;
  email: string;
  role: 'recruiter' | 'admin';
  organizationName?: string;
  jobTitle?: string;
  preferences?: {
    defaultTimezone?: string;
    emailNotifications?: boolean;
    compactTables?: boolean;
  };
  createdAt?: string;
}

export type JobStatus = 'Draft' | 'Active' | 'Closed';
export type WorkMode = 'On-site' | 'Hybrid' | 'Remote';
export type EmploymentType = 'Full-time' | 'Part-time' | 'Contract' | 'Internship';

export interface Job {
  _id: string;
  title: string;
  department: string;
  location: string;
  workMode: WorkMode;
  employmentType: EmploymentType;
  experienceMin: number | null;
  experienceMax: number | null;
  description: string;
  requiredSkills: string[];
  niceToHaveSkills: string[];
  openings: number;
  deadline: string | null;
  status: JobStatus;
  applicationCount?: number;
  createdAt: string;
  updatedAt: string;
  isSeedData?: boolean;
}

export type ApplicationStage =
  | 'Applied'
  | 'Screening'
  | 'Shortlisted'
  | 'Interview'
  | 'Offer'
  | 'Hired'
  | 'Rejected'
  | 'Withdrawn';

export interface FileMeta {
  originalName: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
}

export interface CandidateNote {
  _id: string;
  content: string;
  author?: { _id: string; name: string; email?: string } | string;
  createdAt: string;
}

export interface Candidate {
  _id: string;
  fullName: string;
  email: string;
  phone?: string;
  location?: string;
  linkedinUrl?: string;
  githubUrl?: string;
  portfolioUrl?: string;
  resumeFile?: FileMeta | null;
  skills: string[];
  notes?: CandidateNote[];
  applicationCount?: number;
  latestApplication?: Application | null;
  createdAt: string;
  isSeedData?: boolean;
}

export interface StageHistoryEntry {
  stage: ApplicationStage;
  changedAt: string;
  changedBy?: { _id: string; name: string; email?: string } | string | null;
  note?: string;
}

export interface Evaluation {
  _id: string;
  application: string;
  provider: string;
  model: string;
  llmStatus: 'completed' | 'unavailable' | 'failed' | 'skipped';
  llmMessage?: string;
  status: 'Queued' | 'Processing' | 'Completed' | 'Failed';
  resumeSummary: string;
  extractedSkills: string[];
  extractedEducation?: string[];
  extractedExperience?: string[];
  extractedProjects?: string[];
  extractedCertifications?: string[];
  matchedSkills: string[];
  missingSkills: string[];
  matchedNiceToHaveSkills?: string[];
  matchScore: number | null;
  scoreBreakdown?: {
    requiredSkillsScore: number;
    niceToHaveScore: number;
    keywordContextScore: number;
    formula: string;
  };
  evidence?: Array<{ skill: string; snippet: string; source: string }>;
  strengths: string[];
  gaps: string[];
  interviewQuestions: string[];
  projectAnalysis?: {
    inspectedAt?: string;
    totalEntries?: number;
    sampledFiles?: string[];
    technologies?: string[];
    configFiles?: string[];
    testFileCount?: number;
    testFilesSample?: string[];
    skippedBinaryCount?: number;
    skippedSecretCount?: number;
    readmeQuality?: string;
    readmePreview?: string;
    caveat?: string;
    error?: string;
  } | null;
  disclaimer?: string;
  errorMessage?: string;
  evaluatedAt?: string | null;
}

export interface Application {
  _id: string;
  candidate: Candidate | string;
  job: Job | string;
  referenceCode: string;
  stage: ApplicationStage;
  source?: string;
  coverLetter?: string;
  resumeFile?: FileMeta | null;
  projectFile?: FileMeta | null;
  stageHistory: StageHistoryEntry[];
  submittedAt: string;
  updatedAt: string;
  matchScore?: number | null;
  evaluationStatus?: string | null;
  evaluation?: Evaluation | null;
  isSeedData?: boolean;
}

export type InterviewRound = 'Screening' | 'Technical' | 'HR' | 'Managerial' | 'Final';
export type InterviewStatus = 'Scheduled' | 'Completed' | 'Cancelled' | 'Rescheduled' | 'No-show';

export interface Interview {
  _id: string;
  application: Application;
  round: InterviewRound;
  interviewerName: string;
  interviewerEmail: string;
  startAt: string;
  endAt: string;
  timezone: string;
  meetingLink?: string;
  notes?: string;
  status: InterviewStatus;
  feedback?: {
    rating: number;
    recommendation: string;
    comments?: string;
    submittedBy?: { _id?: string; name: string } | string;
    submittedAt?: string;
  } | null;
  createdAt?: string;
}

export type OfferStatus = 'Draft' | 'Sent' | 'Accepted' | 'Declined' | 'Expired' | 'Withdrawn';

export interface Offer {
  _id: string;
  application: Application;
  compensationAmount: number;
  currency: string;
  joiningDate: string;
  issuedAt: string;
  expiresAt: string;
  status: OfferStatus;
  notes?: string;
  createdAt?: string;
}

export interface ActivityItem {
  _id: string;
  actor?: { _id?: string; name: string } | null;
  actorLabel?: string;
  action: string;
  category: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
  createdAt: string;
}

export interface FunnelStep {
  stage: string;
  key: string;
  count: number;
  conversionFromPrev: number;
  dropOffFromPrev: number;
}

export interface TopMatch {
  evaluationId: string;
  applicationId: string;
  candidateId: string;
  candidateName: string;
  jobTitle: string;
  stage: ApplicationStage;
  matchScore: number;
  provider: string;
  matchedSkills: string[];
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface EmailNotificationResult {
  attempted: boolean;
  sent: boolean;
  configured: boolean;
  messageId?: string;
  recipient?: string;
  reason?: string;
}

export interface EmailStatus {
  configured: boolean;
  host: string;
  port: number;
  from: string;
  message: string;
}
