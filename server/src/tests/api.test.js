import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const TEST_UPLOAD_DIR = path.join(os.tmpdir(), `airecruit360-test-uploads-${Date.now()}`);
const TEST_DB_URI = process.env.MONGODB_TEST_URI || 'mongodb://127.0.0.1:27017/airecruit360_test';

// Configure test env before importing app modules
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = TEST_DB_URI;
process.env.JWT_SECRET = 'test-secret-key-for-vitest-at-least-32-chars';
process.env.UPLOAD_DIR = TEST_UPLOAD_DIR;
process.env.GROQ_API_KEY = '';
process.env.SMTP_HOST = '';
process.env.SMTP_USER = '';
process.env.SMTP_PASSWORD = '';
process.env.SMTP_PASS = '';
process.env.SMTP_FROM = '';

const { createApp } = await import('../app.js');
const { connectDatabase, disconnectDatabase } = await import('../config/db.js');
const { setTestEmailSender } = await import('../services/email/emailService.js');

const app = createApp();

// Generate a 100% spec-compliant minimal PDF buffer with exact byte offsets and stream length
function buildSamplePdf(text) {
  const stream = `BT /F1 12 Tf 72 720 Td (${text}) Tj ET`;
  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /MediaBox [0 0 612 792] /Contents 5 0 R >> endobj\n',
    '4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
    `5 0 obj << /Length ${Buffer.byteLength(stream, 'utf8')} >> stream\n${stream}\nendstream endobj\n`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

const SAMPLE_PDF_BUFFER = buildSamplePdf(
  'Skills: React TypeScript Node.js Express MongoDB REST API'
);

async function registerRecruiter(agent, email = 'lead@test.local') {
  const res = await agent.post('/api/auth/register').send({
    name: 'Test Recruiter',
    email,
    password: 'Password123!',
    organizationName: 'Test Org',
  });
  expect(res.status).toBe(201);
  return res.body.data.user;
}

beforeAll(async () => {
  await connectDatabase(TEST_DB_URI);
  await mongoose.connection.dropDatabase();
  await fs.mkdir(TEST_UPLOAD_DIR, { recursive: true });
});

beforeEach(async () => {
  const collections = await mongoose.connection.db.collections();
  for (const collection of collections) {
    await collection.deleteMany({});
  }
});

afterAll(async () => {
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.dropDatabase();
  }
  await disconnectDatabase();
  await fs.rm(TEST_UPLOAD_DIR, { recursive: true, force: true });
});

describe('AIRecruit360 API end-to-end', () => {
  it('returns healthy status with MongoDB connected', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.database.connected).toBe(true);
    expect(res.body.data.aiConfigured).toBe(false);
  });

  it('enforces authentication and validates login/register', async () => {
    const unauth = await request(app).get('/api/dashboard/summary');
    expect(unauth.status).toBe(401);

    const badReg = await request(app).post('/api/auth/register').send({
      name: 'A',
      email: 'not-an-email',
      password: '123',
    });
    expect(badReg.status).toBe(400);

    const agent = request.agent(app);
    await registerRecruiter(agent);

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.data.user.email).toBe('lead@test.local');
    expect(me.body.data.user.passwordHash).toBeUndefined();

    const badLogin = await request(app).post('/api/auth/login').send({
      email: 'lead@test.local',
      password: 'WrongPassword1',
    });
    expect(badLogin.status).toBe(401);

    await agent.post('/api/auth/logout');
    const afterLogout = await agent.get('/api/auth/me');
    expect(afterLogout.status).toBe(401);
  });

  it('returns zeros for dashboard and analytics on empty database', async () => {
    const agent = request.agent(app);
    await registerRecruiter(agent);

    const summary = await agent.get('/api/dashboard/summary');
    expect(summary.status).toBe(200);
    expect(summary.body.data.kpis.activeJobs).toBe(0);
    expect(summary.body.data.kpis.candidatesInPipeline).toBe(0);
    expect(summary.body.data.kpis.interviewsThisWeek).toBe(0);

    const analytics = await agent.get('/api/analytics/overview?range=all');
    expect(analytics.status).toBe(200);
    expect(analytics.body.data.metrics.totalApplications).toBe(0);
    expect(analytics.body.data.metrics.hiringConversionRate).toBe(0);
    expect(analytics.body.data.metrics.avgTimeToHireDays).toBeNull();
    expect(analytics.body.data.metrics.offerAcceptanceRate).toBeNull();
  });

  it('supports Jobs CRUD, status filtering, and rejects past deadlines on Active jobs', async () => {
    const agent = request.agent(app);
    await registerRecruiter(agent);

    const pastJob = await agent.post('/api/jobs').send({
      title: 'Past Job',
      department: 'Engineering',
      location: 'Remote',
      description: 'This is a valid description with more than twenty characters.',
      openings: 1,
      status: 'Active',
      deadline: '2020-01-01',
    });
    expect(pastJob.status).toBe(400);

    const draft = await agent.post('/api/jobs').send({
      title: 'Draft Designer',
      department: 'Design',
      location: 'Remote',
      workMode: 'Remote',
      description: 'Design intuitive user flows and cohesive component libraries.',
      requiredSkills: ['Figma'],
      openings: 1,
      status: 'Draft',
    });
    expect(draft.status).toBe(201);

    const active = await agent.post('/api/jobs').send({
      title: 'Full Stack MERN Engineer',
      department: 'Engineering',
      location: 'Bengaluru',
      workMode: 'Hybrid',
      description: 'Build reliable MongoDB, Express, React, and Node.js applications.',
      requiredSkills: ['React', 'TypeScript', 'Node.js', 'MongoDB'],
      niceToHaveSkills: ['Docker'],
      openings: 2,
      status: 'Active',
    });
    expect(active.status).toBe(201);

    // Public list must show ONLY Active jobs
    const publicList = await request(app).get('/api/jobs');
    expect(publicList.status).toBe(200);
    expect(publicList.body.data.jobs).toHaveLength(1);
    expect(publicList.body.data.jobs[0].title).toBe('Full Stack MERN Engineer');

    // Recruiter list shows both
    const recruiterList = await agent.get('/api/jobs');
    expect(recruiterList.body.data.jobs).toHaveLength(2);
  });

  it('runs the full Jobs -> Application -> Review -> Evaluation -> Interview -> Offer workflow', async () => {
    const agent = request.agent(app);
    await registerRecruiter(agent);

    const jobRes = await agent.post('/api/jobs').send({
      title: 'Senior MERN Developer',
      department: 'Engineering',
      location: 'Bengaluru',
      description: 'Lead full-stack features using React, Node.js, Express, and MongoDB.',
      requiredSkills: ['React', 'TypeScript', 'Node.js', 'MongoDB'],
      niceToHaveSkills: ['REST API'],
      openings: 1,
      status: 'Active',
    });
    const jobId = jobRes.body.data.job._id;

    // Reject spoofed PDF (wrong magic bytes)
    const badFile = await request(app)
      .post('/api/applications')
      .field('jobId', jobId)
      .field('fullName', 'Bad Upload')
      .field('email', 'bad@example.com')
      .attach('resume', Buffer.from('not a pdf'), {
        filename: 'fake.pdf',
        contentType: 'application/pdf',
      });
    expect(badFile.status).toBe(400);

    // Reject unsupported extension
    const exeFile = await request(app)
      .post('/api/applications')
      .field('jobId', jobId)
      .field('fullName', 'Bad Ext')
      .field('email', 'exe@example.com')
      .attach('resume', Buffer.from('MZ'), {
        filename: 'malware.exe',
        contentType: 'application/octet-stream',
      });
    expect(exeFile.status).toBe(400);

    // Submit valid public application
    const applyRes = await request(app)
      .post('/api/applications')
      .field('jobId', jobId)
      .field('fullName', 'Maya Patel')
      .field('email', 'maya.patel@example.com')
      .field('skills', 'React, TypeScript, Node.js')
      .attach('resume', SAMPLE_PDF_BUFFER, {
        filename: 'maya-resume.pdf',
        contentType: 'application/pdf',
      });
    expect(applyRes.status).toBe(201);
    const { applicationId, referenceCode, statusToken } = applyRes.body.data;
    expect(referenceCode).toMatch(/^AR360-/);

    // Duplicate active application blocked with 409
    const dupRes = await request(app)
      .post('/api/applications')
      .field('jobId', jobId)
      .field('fullName', 'Maya Patel')
      .field('email', 'maya.patel@example.com')
      .attach('resume', SAMPLE_PDF_BUFFER, {
        filename: 'maya-resume.pdf',
        contentType: 'application/pdf',
      });
    expect(dupRes.status).toBe(409);

    // Safe public status lookup
    const wrongLookup = await request(app).get(
      `/api/applications/${referenceCode}/status?email=wrong@example.com`
    );
    expect(wrongLookup.status).toBe(404);

    const okLookup = await request(app).get(
      `/api/applications/${referenceCode}/status?token=${statusToken}`
    );
    expect(okLookup.status).toBe(200);
    expect(okLookup.body.data.status.currentStage).toBe('Applied');
    expect(okLookup.body.data.status.notes).toBeUndefined();

    // Unauthenticated download of resume blocked
    const unauthDl = await request(app).get(`/api/applications/${applicationId}/files/resume`);
    expect(unauthDl.status).toBe(401);

    // Authenticated download works with nosniff header
    const authDl = await agent.get(`/api/applications/${applicationId}/files/resume`);
    expect(authDl.status).toBe(200);
    expect(authDl.headers['x-content-type-options']).toBe('nosniff');

    // Run deterministic evaluation (no GROQ_API_KEY configured)
    const evalRes = await agent.post(`/api/ai/evaluations/${applicationId}`);
    expect(evalRes.status).toBe(200);
    expect(evalRes.body.data.evaluation.status).toBe('Completed');
    expect(evalRes.body.data.evaluation.provider).toBe('deterministic');
    expect(evalRes.body.data.evaluation.llmStatus).toBe('unavailable');
    expect(evalRes.body.data.evaluation.matchScore).toBeGreaterThanOrEqual(70);

    // AI assistant must return 503 when GROQ_API_KEY missing (never fake responses)
    const assistantRes = await agent
      .post('/api/ai/assistant')
      .send({ question: 'Which job has the most applications?' });
    expect(assistantRes.status).toBe(503);

    // Valid stage move
    const stageRes = await agent
      .patch(`/api/applications/${applicationId}/stage`)
      .send({ stage: 'Shortlisted', note: 'Strong MERN match' });
    expect(stageRes.status).toBe(200);
    expect(stageRes.body.data.application.stage).toBe('Shortlisted');
    expect(stageRes.body.data.application.stageHistory).toHaveLength(2);

    // Invalid interview time (end before start) rejected
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const badInterview = await agent.post('/api/interviews').send({
      applicationId,
      round: 'Technical',
      interviewerName: 'Sam Lee',
      interviewerEmail: 'sam@test.local',
      startAt: new Date(tomorrow.getTime() + 60 * 60 * 1000).toISOString(),
      endAt: tomorrow.toISOString(),
    });
    expect(badInterview.status).toBe(400);

    // Past interview rejected
    const pastInterview = await agent.post('/api/interviews').send({
      applicationId,
      round: 'Technical',
      interviewerName: 'Sam Lee',
      interviewerEmail: 'sam@test.local',
      startAt: '2020-01-01T10:00:00Z',
      endAt: '2020-01-01T11:00:00Z',
    });
    expect(pastInterview.status).toBe(400);

    // Valid interview scheduled
    const ivStart = new Date(Date.now() + 48 * 60 * 60 * 1000);
    const ivEnd = new Date(ivStart.getTime() + 60 * 60 * 1000);
    const ivRes = await agent.post('/api/interviews').send({
      applicationId,
      round: 'Technical',
      interviewerName: 'Sam Lee',
      interviewerEmail: 'sam@test.local',
      startAt: ivStart.toISOString(),
      endAt: ivEnd.toISOString(),
      meetingLink: 'https://meet.example.com/interview-1',
      notes: 'Internal interviewer rubric note',
    });
    expect(ivRes.status).toBe(201);
    const interviewId = ivRes.body.data.interview._id;

    // Candidate status tracker returns scheduled interview & meetingLink without leaking private fields
    const candidateTrackerRes = await request(app).get(
      `/api/applications/${referenceCode}/status?token=${statusToken}`
    );
    expect(candidateTrackerRes.status).toBe(200);
    expect(candidateTrackerRes.body.data.status.interviews).toHaveLength(1);
    expect(candidateTrackerRes.body.data.status.interviews[0].meetingLink).toBe(
      'https://meet.example.com/interview-1'
    );
    expect(candidateTrackerRes.body.data.status.interviews[0].interviewerEmail).toBeUndefined();
    expect(candidateTrackerRes.body.data.status.interviews[0].notes).toBeUndefined();
    expect(candidateTrackerRes.body.data.status.interviews[0].feedback).toBeUndefined();

    // Overlapping interview for same interviewer rejected with 409
    const overlapRes = await agent.post('/api/interviews').send({
      applicationId,
      round: 'HR',
      interviewerName: 'Sam Lee',
      interviewerEmail: 'sam@test.local',
      startAt: new Date(ivStart.getTime() + 15 * 60 * 1000).toISOString(),
      endAt: new Date(ivEnd.getTime() + 15 * 60 * 1000).toISOString(),
    });
    expect(overlapRes.status).toBe(409);

    // Submit feedback
    const fbRes = await agent.post(`/api/interviews/${interviewId}/feedback`).send({
      rating: 5,
      recommendation: 'Strong Hire',
      comments: 'Excellent system design and clean communication.',
    });
    expect(fbRes.status).toBe(200);
    expect(fbRes.body.data.interview.status).toBe('Completed');

    // Completed interview keeps feedback strictly private from candidate status tracker
    const afterFbTracker = await request(app).get(
      `/api/applications/${referenceCode}/status?email=maya.patel@example.com`
    );
    expect(afterFbTracker.status).toBe(200);
    expect(afterFbTracker.body.data.status.interviews[0].feedback).toBeUndefined();
    expect(afterFbTracker.body.data.status.interviews[0].meetingLink).toBe('');

    // Invalid offer (expiry before issue) rejected
    const badOffer = await agent.post('/api/offers').send({
      applicationId,
      compensationAmount: 1500000,
      currency: 'INR',
      joiningDate: new Date(Date.now() + 30 * 86400000).toISOString(),
      issuedAt: new Date(Date.now() + 5 * 86400000).toISOString(),
      expiresAt: new Date(Date.now() + 2 * 86400000).toISOString(),
    });
    expect(badOffer.status).toBe(400);

    // Valid offer -> Accept syncs application to Hired
    const offerRes = await agent.post('/api/offers').send({
      applicationId,
      compensationAmount: 1800000,
      currency: 'INR',
      joiningDate: new Date(Date.now() + 30 * 86400000).toISOString(),
      expiresAt: new Date(Date.now() + 14 * 86400000).toISOString(),
      status: 'Sent',
    });
    expect(offerRes.status).toBe(201);
    const acceptRes = await agent
      .patch(`/api/offers/${offerRes.body.data.offer._id}/status`)
      .send({ status: 'Accepted' });
    expect(acceptRes.status).toBe(200);

    // Invalid stage transition from terminal Hired stage rejected
    const badStage = await agent
      .patch(`/api/applications/${applicationId}/stage`)
      .send({ stage: 'Applied' });
    expect(badStage.status).toBe(400);

    // Dashboard & Analytics reflect real MongoDB data
    const dashRes = await agent.get('/api/dashboard/summary');
    expect(dashRes.body.data.kpis.activeJobs).toBe(1);
    expect(dashRes.body.data.kpis.hiredCount).toBe(1);

    const funnelRes = await agent.get('/api/dashboard/funnel');
    const hiredFunnel = funnelRes.body.data.funnel.find((f) => f.key === 'Hired');
    expect(hiredFunnel.count).toBe(1);

    const analyticsRes = await agent.get('/api/analytics/overview?range=all');
    expect(analyticsRes.body.data.metrics.hiringConversionRate).toBe(100);
    expect(analyticsRes.body.data.metrics.offerAcceptanceRate).toBe(100);
    expect(analyticsRes.body.data.metrics.avgTimeToHireDays).not.toBeNull();
  });

  it('sends editable stage & interview emails when configured and never blocks if SMTP is unset or fails', async () => {
    const agent = request.agent(app);
    await registerRecruiter(agent, 'mailer@test.local');

    const emailStatus = await agent.get('/api/email/status');
    expect(emailStatus.status).toBe(200);
    expect(emailStatus.body.data.configured).toBe(false);

    const jobRes = await agent.post('/api/jobs').send({
      title: 'Backend Engineer',
      department: 'Engineering',
      location: 'Remote',
      description: 'Build scalable Express and MongoDB recruitment services.',
      requiredSkills: ['Node.js', 'MongoDB'],
      openings: 1,
      status: 'Active',
    });
    const jobId = jobRes.body.data.job._id;

    const applyRes = await request(app)
      .post('/api/applications')
      .field('jobId', jobId)
      .field('fullName', 'Kiran Rao')
      .field('email', 'kiran@example.com')
      .attach('resume', SAMPLE_PDF_BUFFER, {
        filename: 'kiran-resume.pdf',
        contentType: 'application/pdf',
      });
    const { applicationId, referenceCode } = applyRes.body.data;

    // 1. When SMTP is unconfigured, stage update still succeeds and honestly reports sent: false
    const unconfiguredStage = await agent
      .patch(`/api/applications/${applicationId}/stage`)
      .send({
        stage: 'Screening',
        notifyCandidate: true,
        emailSubject: 'Custom Screening Subject',
        emailMessage: 'Custom screening body',
      });
    expect(unconfiguredStage.status).toBe(200);
    expect(unconfiguredStage.body.data.application.stage).toBe('Screening');
    expect(unconfiguredStage.body.data.emailNotification.sent).toBe(false);
    expect(unconfiguredStage.body.data.emailNotification.configured).toBe(false);

    // 2. With a mail sender configured, Shortlisted sends the recruiter's customized message + tracker link
    const sentEmails = [];
    setTestEmailSender(async (mail) => {
      sentEmails.push(mail);
      return { messageId: 'mock-msg-1' };
    });

    try {
      const shortlistRes = await agent
        .patch(`/api/applications/${applicationId}/stage`)
        .send({
          stage: 'Shortlisted',
          notifyCandidate: true,
          emailSubject: 'You are shortlisted for Backend Engineer!',
          emailMessage: `Hi Kiran, track here: http://localhost:5173/application-status?ref=${referenceCode}`,
        });
      expect(shortlistRes.status).toBe(200);
      expect(shortlistRes.body.data.emailNotification.sent).toBe(true);
      expect(sentEmails).toHaveLength(1);
      expect(sentEmails[0].to).toBe('kiran@example.com');
      expect(sentEmails[0].subject).toBe('You are shortlisted for Backend Engineer!');
      expect(sentEmails[0].text).toContain(referenceCode);

      // 3. Interview schedule sends custom invitation message
      const ivStart = new Date(Date.now() + 72 * 60 * 60 * 1000);
      const ivEnd = new Date(ivStart.getTime() + 45 * 60 * 1000);
      const ivRes = await agent.post('/api/interviews').send({
        applicationId,
        round: 'Technical',
        interviewerName: 'Anita Sharma',
        interviewerEmail: 'anita@test.local',
        startAt: ivStart.toISOString(),
        endAt: ivEnd.toISOString(),
        meetingLink: 'https://meet.example.com/kiran-tech',
        notifyCandidate: true,
        emailSubject: 'Custom Technical Invite',
        emailMessage: 'Custom invite text with https://meet.example.com/kiran-tech',
      });
      expect(ivRes.status).toBe(201);
      expect(ivRes.body.data.emailNotification.sent).toBe(true);
      expect(sentEmails).toHaveLength(2);
      expect(sentEmails[1].subject).toBe('Custom Technical Invite');
      expect(sentEmails[1].text).toContain('https://meet.example.com/kiran-tech');

      // 4. If mail transport throws, interview reschedule still saves and reports failure cleanly
      setTestEmailSender(async () => {
        throw new Error('SMTP connection timeout');
      });
      const reschedRes = await agent
        .patch(`/api/interviews/${ivRes.body.data.interview._id}`)
        .send({
          notes: 'Updated note',
          notifyCandidate: true,
          emailSubject: 'Update',
          emailMessage: 'Updated schedule',
        });
      expect(reschedRes.status).toBe(200);
      expect(reschedRes.body.data.emailNotification.sent).toBe(false);
      expect(reschedRes.body.data.emailNotification.reason).toContain('SMTP connection timeout');
    } finally {
      setTestEmailSender(null);
    }
  });
});
