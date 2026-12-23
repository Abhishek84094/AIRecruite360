import bcrypt from 'bcryptjs';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { Activity } from '../models/Activity.js';
import { Application } from '../models/Application.js';
import { Candidate } from '../models/Candidate.js';
import { Evaluation } from '../models/Evaluation.js';
import { Interview } from '../models/Interview.js';
import { Job } from '../models/Job.js';
import { Offer } from '../models/Offer.js';
import { User } from '../models/User.js';
import { computeDeterministicMatch } from '../services/matching/matcher.js';
import { generateApplicationReference, generateStatusToken, hashToken } from '../utils/tokens.js';

const DEMO_EMAIL = process.env.SEED_RECRUITER_EMAIL || 'recruiter@airecruit360.demo';
const DEMO_PASSWORD = process.env.SEED_RECRUITER_PASSWORD || 'DemoPass123!';

async function seed() {
  await connectDatabase(env.mongodbUri);
  console.log('[seed] Connected to MongoDB.');

  // Upsert demo recruiter account
  let recruiter = await User.findOne({ email: DEMO_EMAIL.toLowerCase() });
  if (!recruiter) {
    recruiter = await User.create({
      name: 'Demo Recruiter',
      email: DEMO_EMAIL.toLowerCase(),
      passwordHash: await bcrypt.hash(DEMO_PASSWORD, 12),
      role: 'recruiter',
      organizationName: 'AIRecruit360 Demo Org',
      jobTitle: 'Talent Acquisition Lead',
      preferences: {
        defaultTimezone: 'Asia/Kolkata',
        emailNotifications: true,
        compactTables: false,
      },
    });
    console.log(`[seed] Created demo recruiter: ${DEMO_EMAIL}`);
  } else {
    console.log(`[seed] Demo recruiter already exists: ${DEMO_EMAIL}`);
  }

  // Avoid duplicating seed data if already seeded
  const existingSeedJobs = await Job.countDocuments({ isSeedData: true });
  if (existingSeedJobs > 0) {
    console.log('[seed] Seed demo data already present. Skipping duplicate inserts.');
    await disconnectDatabase();
    return;
  }

  const now = Date.now();
  const daysAgo = (n) => new Date(now - n * 24 * 60 * 60 * 1000);
  const daysFromNow = (n, hour = 10) => {
    const d = new Date(now + n * 24 * 60 * 60 * 1000);
    d.setHours(hour, 0, 0, 0);
    return d;
  };

  const jobs = await Job.insertMany([
    {
      title: 'Frontend Developer',
      department: 'Engineering',
      location: 'Bengaluru, India',
      workMode: 'Hybrid',
      employmentType: 'Full-time',
      experienceMin: 2,
      experienceMax: 5,
      description:
        'Build accessible, high-performance React and TypeScript interfaces for our hiring platform. Collaborate closely with product designers and backend engineers on REST API integrations, state management, and automated UI testing.',
      requiredSkills: ['React', 'TypeScript', 'JavaScript', 'Tailwind CSS', 'REST API'],
      niceToHaveSkills: ['Vitest', 'Playwright', 'Next.js'],
      openings: 3,
      deadline: daysFromNow(30),
      status: 'Active',
      createdBy: recruiter._id,
      isSeedData: true,
    },
    {
      title: 'Backend Node.js Engineer',
      department: 'Engineering',
      location: 'Remote',
      workMode: 'Remote',
      employmentType: 'Full-time',
      experienceMin: 3,
      experienceMax: 6,
      description:
        'Design and maintain secure Express.js APIs and MongoDB schemas for recruitment workflows. Own validation, authentication, file upload security, aggregation pipelines, and integration tests.',
      requiredSkills: ['Node.js', 'Express.js', 'MongoDB', 'REST API', 'JWT'],
      niceToHaveSkills: ['Docker', 'Redis', 'AWS'],
      openings: 2,
      deadline: daysFromNow(45),
      status: 'Active',
      createdBy: recruiter._id,
      isSeedData: true,
    },
    {
      title: 'Data Scientist',
      department: 'Analytics',
      location: 'Hyderabad, India',
      workMode: 'Hybrid',
      employmentType: 'Full-time',
      experienceMin: 2,
      experienceMax: 5,
      description:
        'Develop transparent evaluation metrics, funnel diagnostics, and machine learning pipelines. Partner with talent teams to surface fair, auditable hiring analytics.',
      requiredSkills: ['Python', 'SQL', 'Machine Learning', 'Pandas', 'Data Analysis'],
      niceToHaveSkills: ['NLP', 'Docker', 'Power BI'],
      openings: 1,
      deadline: daysFromNow(25),
      status: 'Active',
      createdBy: recruiter._id,
      isSeedData: true,
    },
    {
      title: 'DevOps Engineer',
      department: 'Platform',
      location: 'Pune, India',
      workMode: 'On-site',
      employmentType: 'Full-time',
      experienceMin: 3,
      experienceMax: 6,
      description:
        'Automate CI/CD pipelines, container deployments, observability, and security checks across cloud infrastructure.',
      requiredSkills: ['Docker', 'Kubernetes', 'CI/CD', 'Linux', 'AWS'],
      niceToHaveSkills: ['Terraform', 'GitHub Actions'],
      openings: 1,
      deadline: null,
      status: 'Draft',
      createdBy: recruiter._id,
      isSeedData: true,
    },
  ]);

  const candidatesData = [
    {
      fullName: 'Aarav Mehta',
      email: 'aarav.mehta@example.demo',
      phone: '+91 98765 00101',
      location: 'Bengaluru',
      linkedinUrl: 'https://linkedin.com/in/example-aarav',
      githubUrl: 'https://github.com/example-aarav',
      skills: ['React', 'TypeScript', 'JavaScript', 'Tailwind CSS', 'REST API', 'Vitest'],
      jobIdx: 0,
      stage: 'Shortlisted',
      submittedDaysAgo: 12,
      history: [
        { stage: 'Applied', at: 12, note: 'Seed demo application submitted' },
        { stage: 'Screening', at: 10, note: 'Passed initial resume screening' },
        { stage: 'Shortlisted', at: 8, note: 'Strong React/TypeScript portfolio' },
      ],
    },
    {
      fullName: 'Priya Nair',
      email: 'priya.nair@example.demo',
      phone: '+91 98765 00102',
      location: 'Remote',
      linkedinUrl: 'https://linkedin.com/in/example-priya',
      githubUrl: 'https://github.com/example-priya',
      skills: ['Node.js', 'Express.js', 'MongoDB', 'REST API', 'JWT', 'Docker', 'AWS'],
      jobIdx: 1,
      stage: 'Interview',
      submittedDaysAgo: 15,
      history: [
        { stage: 'Applied', at: 15, note: 'Seed demo application submitted' },
        { stage: 'Shortlisted', at: 12, note: 'Strong backend API experience' },
        { stage: 'Interview', at: 6, note: 'Scheduled technical round' },
      ],
    },
    {
      fullName: 'Rohan Kulkarni',
      email: 'rohan.kulkarni@example.demo',
      phone: '+91 98765 00103',
      location: 'Hyderabad',
      skills: ['Python', 'SQL', 'Machine Learning', 'Pandas', 'Data Analysis', 'NLP'],
      jobIdx: 2,
      stage: 'Offer',
      submittedDaysAgo: 20,
      history: [
        { stage: 'Applied', at: 20, note: 'Seed demo application submitted' },
        { stage: 'Shortlisted', at: 16, note: 'Relevant analytics background' },
        { stage: 'Interview', at: 11, note: 'Cleared technical & managerial interviews' },
        { stage: 'Offer', at: 3, note: 'Offer drafted and sent for review' },
      ],
    },
    {
      fullName: 'Ananya Verma',
      email: 'ananya.verma@example.demo',
      phone: '+91 98765 00104',
      location: 'Mumbai',
      skills: ['React', 'JavaScript', 'CSS', 'REST API'],
      jobIdx: 0,
      stage: 'Screening',
      submittedDaysAgo: 5,
      history: [
        { stage: 'Applied', at: 5, note: 'Seed demo application submitted' },
        { stage: 'Screening', at: 3, note: 'Under recruiter screening' },
      ],
    },
    {
      fullName: 'Vikram Singh',
      email: 'vikram.singh@example.demo',
      phone: '+91 98765 00105',
      location: 'Chennai',
      skills: ['Node.js', 'Express.js', 'MongoDB', 'PostgreSQL', 'JWT'],
      jobIdx: 1,
      stage: 'Hired',
      submittedDaysAgo: 25,
      history: [
        { stage: 'Applied', at: 25, note: 'Seed demo application submitted' },
        { stage: 'Shortlisted', at: 21, note: 'Strong Node.js + MongoDB background' },
        { stage: 'Interview', at: 15, note: 'Cleared system design interview' },
        { stage: 'Offer', at: 8, note: 'Offer extended' },
        { stage: 'Hired', at: 2, note: 'Offer accepted (demo seed record)' },
      ],
    },
    {
      fullName: 'Neha Deshmukh',
      email: 'neha.deshmukh@example.demo',
      phone: '+91 98765 00106',
      location: 'Bengaluru',
      skills: ['HTML', 'CSS', 'JavaScript', 'Figma'],
      jobIdx: 0,
      stage: 'Applied',
      submittedDaysAgo: 2,
      history: [{ stage: 'Applied', at: 2, note: 'Seed demo application submitted' }],
    },
  ];

  const createdApps = [];
  for (const cData of candidatesData) {
    const candidate = await Candidate.create({
      fullName: cData.fullName,
      email: cData.email,
      phone: cData.phone,
      location: cData.location,
      linkedinUrl: cData.linkedinUrl || '',
      githubUrl: cData.githubUrl || '',
      skills: cData.skills,
      isSeedData: true,
    });

    const job = jobs[cData.jobIdx];
    const app = await Application.create({
      candidate: candidate._id,
      job: job._id,
      referenceCode: generateApplicationReference(),
      statusTokenHash: hashToken(generateStatusToken()),
      stage: cData.stage,
      source: 'Demo Seed',
      coverLetter: `Sample demonstration application for ${job.title}.`,
      submittedAt: daysAgo(cData.submittedDaysAgo),
      stageHistory: cData.history.map((h) => ({
        stage: h.stage,
        changedAt: daysAgo(h.at),
        changedBy: recruiter._id,
        note: h.note,
      })),
      isSeedData: true,
    });

    const match = computeDeterministicMatch({
      resumeText: `${cData.fullName} experienced with ${cData.skills.join(', ')} for ${job.title}.`,
      candidateSkills: cData.skills,
      extractedSkills: cData.skills,
      job,
    });

    await Evaluation.create({
      application: app._id,
      provider: 'deterministic',
      model: 'rule-based-v1',
      llmStatus: 'unavailable',
      llmMessage: 'Demo seed evaluation generated deterministically from sample skills.',
      status: 'Completed',
      resumeSummary: `Sample deterministic skill profile matching ${match.matchedSkills.length}/${job.requiredSkills.length} required skills for ${job.title}.`,
      extractedSkills: cData.skills,
      matchedSkills: match.matchedSkills,
      missingSkills: match.missingSkills,
      matchedNiceToHaveSkills: match.matchedNiceToHaveSkills,
      matchScore: match.matchScore,
      scoreBreakdown: match.scoreBreakdown,
      evidence: match.evidence,
      strengths: match.strengths,
      gaps: match.gaps,
      interviewQuestions: match.interviewQuestions,
      evaluatedAt: daysAgo(Math.max(1, cData.submittedDaysAgo - 1)),
      isSeedData: true,
    });

    createdApps.push({ app, candidate, job });
  }

  // Upcoming interviews (seed data)
  await Interview.insertMany([
    {
      application: createdApps[0].app._id,
      round: 'Technical',
      interviewerName: 'Siddharth Rao',
      interviewerEmail: 'siddharth.rao@airecruit360.demo',
      startAt: daysFromNow(1, 10),
      endAt: daysFromNow(1, 11),
      timezone: 'Asia/Kolkata',
      meetingLink: 'https://meet.example.com/demo-frontend-tech',
      notes: 'Focus on React state architecture and TypeScript types.',
      status: 'Scheduled',
      createdBy: recruiter._id,
      isSeedData: true,
    },
    {
      application: createdApps[1].app._id,
      round: 'Managerial',
      interviewerName: 'Kavita Iyer',
      interviewerEmail: 'kavita.iyer@airecruit360.demo',
      startAt: daysFromNow(2, 14),
      endAt: daysFromNow(2, 15),
      timezone: 'Asia/Kolkata',
      meetingLink: 'https://meet.example.com/demo-backend-mgr',
      notes: 'Discuss API scaling and reliability.',
      status: 'Scheduled',
      createdBy: recruiter._id,
      isSeedData: true,
    },
    {
      application: createdApps[2].app._id,
      round: 'Final',
      interviewerName: 'Meera Joshi',
      interviewerEmail: 'meera.joshi@airecruit360.demo',
      startAt: daysFromNow(3, 16),
      endAt: daysFromNow(3, 17),
      timezone: 'Asia/Kolkata',
      status: 'Scheduled',
      createdBy: recruiter._id,
      isSeedData: true,
    },
  ]);

  // Offers (seed data)
  await Offer.insertMany([
    {
      application: createdApps[2].app._id,
      compensationAmount: 2400000,
      currency: 'INR',
      joiningDate: daysFromNow(45),
      issuedAt: daysAgo(3),
      expiresAt: daysFromNow(14),
      status: 'Sent',
      notes: 'Demo seed offer for Data Scientist role.',
      createdBy: recruiter._id,
      isSeedData: true,
    },
    {
      application: createdApps[4].app._id,
      compensationAmount: 2800000,
      currency: 'INR',
      joiningDate: daysFromNow(30),
      issuedAt: daysAgo(8),
      expiresAt: daysFromNow(5),
      status: 'Accepted',
      notes: 'Demo seed accepted offer for Backend Node.js Engineer role.',
      createdBy: recruiter._id,
      isSeedData: true,
    },
  ]);

  await Activity.insertMany([
    {
      actor: recruiter._id,
      actorLabel: recruiter.name,
      action: 'job.published',
      category: 'job',
      entityType: 'Job',
      entityId: jobs[0]._id,
      summary: 'Published demo job: Frontend Developer',
      createdAt: daysAgo(14),
      isSeedData: true,
    },
    {
      actor: null,
      actorLabel: 'Demo Seed',
      action: 'application.submitted',
      category: 'application',
      entityType: 'Application',
      entityId: createdApps[0].app._id,
      summary: 'Demo application submitted for Frontend Developer (Aarav Mehta).',
      createdAt: daysAgo(12),
      isSeedData: true,
    },
    {
      actor: recruiter._id,
      actorLabel: recruiter.name,
      action: 'interview.scheduled',
      category: 'interview',
      entityType: 'Interview',
      summary: 'Scheduled Technical interview for Aarav Mehta (Frontend Developer).',
      createdAt: daysAgo(2),
      isSeedData: true,
    },
    {
      actor: recruiter._id,
      actorLabel: recruiter.name,
      action: 'offer.status_changed',
      category: 'offer',
      entityType: 'Offer',
      summary: 'Demo offer for Vikram Singh (Backend Node.js Engineer) marked Accepted.',
      createdAt: daysAgo(1),
      isSeedData: true,
    },
  ]);

  console.log('[seed] Successfully seeded demo jobs, candidates, applications, evaluations, interviews, offers, and activities.');
  console.log(`[seed] Demo login email:    ${DEMO_EMAIL}`);
  console.log(`[seed] Demo login password: ${DEMO_PASSWORD}`);
  await disconnectDatabase();
}

seed().catch(async (err) => {
  console.error('[seed] Failed:', err);
  await disconnectDatabase();
  process.exit(1);
});
