import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const TEST_UPLOAD_DIR = path.join(os.tmpdir(), `airecruit360-audit-uploads-${Date.now()}`);
const TEST_DB_URI = process.env.MONGODB_TEST_URI || 'mongodb://127.0.0.1:27017/airecruit360_audit_test';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = TEST_DB_URI;
process.env.JWT_SECRET = 'audit-test-secret-key-with-more-than-32-chars';
process.env.UPLOAD_DIR = TEST_UPLOAD_DIR;
process.env.GROQ_API_KEY = '';
process.env.SMTP_HOST = '';
process.env.SMTP_USER = '';
process.env.SMTP_PASSWORD = '';
process.env.SMTP_PASS = '';
process.env.SMTP_FROM = '';

const { createApp } = await import('../app.js');
const { connectDatabase, disconnectDatabase } = await import('../config/db.js');
const { env } = await import('../config/env.js');
const { User } = await import('../models/User.js');
const { Job } = await import('../models/Job.js');
const { Candidate } = await import('../models/Candidate.js');
const { Application } = await import('../models/Application.js');
const { Evaluation } = await import('../models/Evaluation.js');
const { Interview } = await import('../models/Interview.js');
const { Offer } = await import('../models/Offer.js');
const { signAuthToken } = await import('../utils/tokens.js');

const app = createApp();

// Pure-JS CRC32 + Stored ZIP builder so we can test real DOCX, valid ZIPs, traversal ZIPs, symlinks, and entry bombs
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZipBuffer(entries) {
  const localChunks = [];
  const centralChunks = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const dataBuf = Buffer.isBuffer(entry.content) ? entry.content : Buffer.from(entry.content || '', 'utf8');
    const crc = crc32(dataBuf);
    const extAttrs = entry.externalAttributes ?? 0;

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(dataBuf.length, 18);
    localHeader.writeUInt32LE(dataBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(0x031e, 4); // Unix creator so externalFileAttributes mode works cleanly
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(dataBuf.length, 20);
    centralHeader.writeUInt32LE(dataBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(extAttrs >>> 0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    localChunks.push(localHeader, nameBuf, dataBuf);
    centralChunks.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + dataBuf.length;
  }

  const centralBuf = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, centralBuf, eocd]);
}

function buildSampleDocx(paragraphText) {
  return buildZipBuffer([
    {
      name: '[Content_Types].xml',
      content:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
        '</Types>',
    },
    {
      name: '_rels/.rels',
      content:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
        '</Relationships>',
    },
    {
      name: 'word/document.xml',
      content:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>' +
        paragraphText +
        '</w:t></w:r></w:p></w:body></w:document>',
    },
  ]);
}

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

const VALID_PDF = buildSamplePdf('Skills: Python FastAPI Docker PostgreSQL React TypeScript');
const VALID_DOCX = buildSampleDocx('Experience with Node.js, Express.js, MongoDB, React, and TypeScript.');

async function createAgent(email = 'auditor@test.local') {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({
    name: 'Audit Recruiter',
    email,
    password: 'Password123!',
    organizationName: 'Frigga Audit',
  });
  expect(res.status).toBe(201);
  return { agent, user: res.body.data.user };
}

beforeAll(async () => {
  await connectDatabase(TEST_DB_URI);
  await mongoose.connection.dropDatabase();
  await Promise.all([
    User.syncIndexes(),
    Job.syncIndexes(),
    Candidate.syncIndexes(),
    Application.syncIndexes(),
    Evaluation.syncIndexes(),
    Interview.syncIndexes(),
    Offer.syncIndexes(),
  ]);
  await fs.mkdir(TEST_UPLOAD_DIR, { recursive: true });
});

beforeEach(async () => {
  env.groqApiKey = '';
  vi.restoreAllMocks();
  const collections = await mongoose.connection.db.collections();
  for (const col of collections) {
    await col.deleteMany({});
  }
});

afterAll(async () => {
  env.groqApiKey = '';
  vi.restoreAllMocks();
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.dropDatabase();
  }
  await disconnectDatabase();
  await fs.rm(TEST_UPLOAD_DIR, { recursive: true, force: true });
});

describe('Phase 2 Comprehensive Audit: All 50 Endpoints, DB, Auth, Security & AI', () => {
  it('verifies auth edge cases, profile/password updates, invalid JWT, and recruiter route protection', async () => {
    // Missing auth on every private resource group
    const protectedGets = [
      '/api/auth/me',
      '/api/candidates',
      '/api/applications',
      '/api/interviews',
      '/api/offers',
      '/api/dashboard/summary',
      '/api/dashboard/funnel',
      '/api/dashboard/upcoming-interviews',
      '/api/dashboard/recent-activity',
      '/api/dashboard/top-matches',
      '/api/analytics/overview',
      '/api/ai/status',
      '/api/activities',
      '/api/feedback/mine',
      '/api/email/status',
    ];
    for (const endpoint of protectedGets) {
      const r = await request(app).get(endpoint);
      expect(r.status).toBe(401);
      expect(r.body.success).toBe(false);
    }

    // Tampered / expired Bearer token rejected with 401
    const badJwt = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(badJwt.status).toBe(401);

    const expiredJwt = signAuthToken({ sub: new mongoose.Types.ObjectId().toString(), role: 'recruiter' });
    // Non-existent user ID inside valid JWT returns 401
    const missingUserRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${expiredJwt}`);
    expect(missingUserRes.status).toBe(401);

    // Register, duplicate email 409, profile PATCH, password PATCH, login with new password
    const { agent } = await createAgent('rec1@test.local');
    const dupReg = await request(app).post('/api/auth/register').send({
      name: 'Duplicate',
      email: 'REC1@test.local',
      password: 'Password123!',
    });
    expect(dupReg.status).toBe(409);

    const profRes = await agent.patch('/api/auth/profile').send({
      name: 'Updated Name',
      organizationName: 'Acme Corp',
      preferences: { defaultTimezone: 'Asia/Kolkata' },
    });
    expect(profRes.status).toBe(200);
    expect(profRes.body.data.user.name).toBe('Updated Name');

    const badPw = await agent.patch('/api/auth/password').send({
      currentPassword: 'WrongPassword1',
      newPassword: 'NewPassword123!',
    });
    expect(badPw.status).toBe(400);

    const okPw = await agent.patch('/api/auth/password').send({
      currentPassword: 'Password123!',
      newPassword: 'NewPassword123!',
    });
    expect(okPw.status).toBe(200);

    // Confirm password hash is not equal to plaintext in DB
    const dbUser = await User.findOne({ email: 'rec1@test.local' }).lean();
    expect(dbUser.passwordHash).toBeDefined();
    expect(dbUser.passwordHash).not.toBe('NewPassword123!');
    expect(dbUser.passwordHash.startsWith('$2')).toBe(true);

    // Login with new password succeeds
    const relogin = await request(app).post('/api/auth/login').send({
      email: 'rec1@test.local',
      password: 'NewPassword123!',
    });
    expect(relogin.status).toBe(200);

    // NoSQL injection attempt in login email fails Zod validation safely (400)
    const nosqlLogin = await request(app).post('/api/auth/login').send({
      email: { $ne: null },
      password: { $gt: '' },
    });
    expect(nosqlLogin.status).toBe(400);
  });

  it('verifies remaining endpoints: jobs CRUD/duplicate/delete, candidates CRUD/notes, applications, interviews, offers, activities, feedback', async () => {
    const { agent } = await createAgent('ops@test.local');

    // Invalid ObjectId handling across routes
    for (const badRoute of [
      '/api/jobs/not-an-id',
      '/api/candidates/not-an-id',
      '/api/applications/not-an-id',
      '/api/ai/evaluations/not-an-id',
    ]) {
      const r = await agent.get(badRoute);
      expect(r.status).toBe(400);
    }

    // Non-existent valid ObjectId -> 404
    const fakeId = new mongoose.Types.ObjectId().toString();
    expect((await agent.get(`/api/jobs/${fakeId}`)).status).toBe(404);
    expect((await agent.get(`/api/candidates/${fakeId}`)).status).toBe(404);
    expect((await agent.get(`/api/applications/${fakeId}`)).status).toBe(404);

    // Create Draft job -> Update -> Duplicate -> Delete draft -> Active job with applications closes instead of deleting
    const draftRes = await agent.post('/api/jobs').send({
      title: 'Platform Engineer',
      department: 'Platform',
      location: 'Remote',
      workMode: 'Remote',
      description: 'Maintain Kubernetes clusters and CI/CD pipelines across cloud environments.',
      requiredSkills: ['Docker', 'Kubernetes'],
      openings: 2,
      status: 'Draft',
    });
    expect(draftRes.status).toBe(201);
    const draftId = draftRes.body.data.job._id;

    // Public cannot see Draft job by ID
    expect((await request(app).get(`/api/jobs/${draftId}`)).status).toBe(404);

    // Duplicate draft job
    const dupJob = await agent.post(`/api/jobs/${draftId}/duplicate`);
    expect(dupJob.status).toBe(201);
    expect(dupJob.body.data.job.title).toContain('(Copy)');

    // Delete duplicated draft (zero applications -> permanently deleted)
    const delDraft = await agent.delete(`/api/jobs/${dupJob.body.data.job._id}`);
    expect(delDraft.status).toBe(200);
    expect(delDraft.body.data.deleted).toBe(true);

    // Publish original job via status endpoint
    const pubRes = await agent.patch(`/api/jobs/${draftId}/status`).send({ status: 'Active' });
    expect(pubRes.status).toBe(200);

    // Also update job details via PATCH /api/jobs/:id
    const updJob = await agent.patch(`/api/jobs/${draftId}`).send({ openings: 3 });
    expect(updJob.status).toBe(200);
    expect(updJob.body.data.job.openings).toBe(3);

    // Candidate applies with DOCX + valid project ZIP
    const validZip = buildZipBuffer([
      { name: 'README.md', content: '# Sample Project\nThis is a detailed README documenting setup, tests, and architecture for our evaluation test suite. It has over sixty characters.' },
      { name: 'package.json', content: JSON.stringify({ name: 'demo', dependencies: { react: '^18.0.0', express: '^4.0.0', mongoose: '^8.0.0' }, devDependencies: { vitest: '^3.0.0' } }) },
      { name: 'src/index.ts', content: 'export const x = 1;' },
      { name: 'src/app.test.ts', content: 'test("ok", () => {});' },
      { name: '.env', content: 'SECRET_TOKEN=must_not_leak' },
      { name: 'logo.png', content: Buffer.from([0x89, 0x50, 0x4e, 0x47]) },
    ]);

    const applyRes = await request(app)
      .post('/api/applications')
      .field('jobId', draftId)
      .field('fullName', 'Priya Rao')
      .field('email', 'priya@example.com')
      .attach('resume', VALID_DOCX, {
        filename: 'priya.docx',
        contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      })
      .attach('project', validZip, {
        filename: 'project.zip',
        contentType: 'application/zip',
      });
    expect(applyRes.status).toBe(201);
    const appId = applyRes.body.data.applicationId;

    // Deleting job that now has 1 application closes it safely instead of leaving orphan refs
    const archiveJob = await agent.delete(`/api/jobs/${draftId}`);
    expect(archiveJob.status).toBe(200);
    expect(archiveJob.body.data.archived).toBe(true);
    expect(archiveJob.body.data.job.status).toBe('Closed');

    // List applications & get application detail
    const appsList = await agent.get('/api/applications');
    expect(appsList.status).toBe(200);
    expect(appsList.body.data.applications).toHaveLength(1);

    const appDetail = await agent.get(`/api/applications/${appId}`);
    expect(appDetail.status).toBe(200);
    const candidateId = appDetail.body.data.application.candidate._id;

    // Candidate directory, update, notes, resume download, and application project ZIP download
    const candList = await agent.get('/api/candidates?search=Priya');
    expect(candList.status).toBe(200);
    expect(candList.body.data.candidates).toHaveLength(1);

    const candPatch = await agent.patch(`/api/candidates/${candidateId}`).send({ phone: '+91 90000 11111' });
    expect(candPatch.status).toBe(200);
    expect(candPatch.body.data.candidate.phone).toBe('+91 90000 11111');

    const noteRes = await agent.post(`/api/candidates/${candidateId}/notes`).send({ content: 'Strong full-stack profile' });
    expect(noteRes.status).toBe(201);

    const candResumeDl = await agent.get(`/api/candidates/${candidateId}/resume`);
    expect(candResumeDl.status).toBe(200);

    const appProjectDl = await agent.get(`/api/applications/${appId}/files/project`);
    expect(appProjectDl.status).toBe(200);

    // Run evaluation on DOCX + ZIP (exercises mammoth + yauzl + matcher)
    const evalRun = await agent.post(`/api/ai/evaluations/${appId}`);
    expect(evalRun.status).toBe(200);
    const evalRead = await agent.get(`/api/ai/evaluations/${appId}`);
    expect(evalRead.status).toBe(200);
    expect(evalRead.body.data.evaluation.extractedSkills).toContain('MongoDB');
    expect(evalRead.body.data.evaluation.projectAnalysis.readmeQuality).toBe('Basic');
    expect(evalRead.body.data.evaluation.projectAnalysis.testFileCount).toBe(1);
    expect(evalRead.body.data.evaluation.projectAnalysis.skippedSecretCount).toBe(1);
    expect(evalRead.body.data.evaluation.projectAnalysis.skippedBinaryCount).toBe(1);
    expect(JSON.stringify(evalRead.body.data.evaluation)).not.toContain('must_not_leak');

    // Dashboard widgets + top-matches + upcoming interviews + recent activity
    expect((await agent.get('/api/dashboard/top-matches')).body.data.matches).toHaveLength(1);

    // Interview create, list, reschedule PATCH, status PATCH
    const ivStart = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const ivEnd = new Date(ivStart.getTime() + 60 * 60 * 1000);
    const ivCreate = await agent.post('/api/interviews').send({
      applicationId: appId,
      round: 'Screening',
      interviewerName: 'Alex Lead',
      interviewerEmail: 'alex@test.local',
      startAt: ivStart.toISOString(),
      endAt: ivEnd.toISOString(),
    });
    expect(ivCreate.status).toBe(201);
    const ivId = ivCreate.body.data.interview._id;

    expect((await agent.get('/api/interviews')).body.data.interviews).toHaveLength(1);
    expect((await agent.get('/api/dashboard/upcoming-interviews')).body.data.interviews).toHaveLength(1);

    const ivPatch = await agent.patch(`/api/interviews/${ivId}`).send({
      startAt: new Date(ivStart.getTime() + 2 * 60 * 60 * 1000).toISOString(),
      endAt: new Date(ivEnd.getTime() + 2 * 60 * 60 * 1000).toISOString(),
    });
    expect(ivPatch.status).toBe(200);
    expect(ivPatch.body.data.interview.status).toBe('Rescheduled');

    const ivCancel = await agent.patch(`/api/interviews/${ivId}/status`).send({ status: 'Cancelled' });
    expect(ivCancel.status).toBe(200);
    expect(ivCancel.body.data.interview.status).toBe('Cancelled');

    // Offer create, list, update PATCH
    const offerCreate = await agent.post('/api/offers').send({
      applicationId: appId,
      compensationAmount: 120000,
      currency: 'USD',
      joiningDate: new Date(Date.now() + 40 * 86400000).toISOString(),
      expiresAt: new Date(Date.now() + 14 * 86400000).toISOString(),
      status: 'Draft',
    });
    expect(offerCreate.status).toBe(201);
    const offerId = offerCreate.body.data.offer._id;

    const offerPatch = await agent.patch(`/api/offers/${offerId}`).send({ compensationAmount: 130000 });
    expect(offerPatch.status).toBe(200);
    expect(offerPatch.body.data.offer.compensationAmount).toBe(130000);
    expect((await agent.get('/api/offers')).body.data.offers).toHaveLength(1);

    // Activities & Feedback
    expect((await agent.get('/api/activities')).body.data.activities.length).toBeGreaterThan(0);
    expect((await agent.get('/api/dashboard/recent-activity')).body.data.activities.length).toBeGreaterThan(0);

    const fbBad = await agent.post('/api/feedback').send({ category: 'Bug', message: 'short' });
    expect(fbBad.status).toBe(400);
    const fbOk = await agent.post('/api/feedback').send({ category: 'Usability', message: 'Pagination controls on tables would help recruiters.' });
    expect(fbOk.status).toBe(201);
    expect((await agent.get('/api/feedback/mine')).body.data.feedback).toHaveLength(1);

    // Dropoff analysis without GROQ key falls back gracefully to deterministic math
    const dropoffRes = await agent.post('/api/ai/dropoff-analysis');
    expect(dropoffRes.status).toBe(200);
    expect(dropoffRes.body.data.aiStatus).toBe('unavailable');
    expect(dropoffRes.body.data.totalApplications).toBe(1);
  });

  it('rejects malicious project ZIPs (path traversal, symlink, entry limit) and checks orphan upload cleanup', async () => {
    const { agent } = await createAgent('zipsec@test.local');
    const jobRes = await agent.post('/api/jobs').send({
      title: 'Security Role',
      department: 'Security',
      location: 'Remote',
      description: 'Test upload validation and static archive inspection safety boundaries.',
      requiredSkills: ['Node.js'],
      openings: 1,
      status: 'Active',
    });
    const jobId = jobRes.body.data.job._id;

    // 1. Path traversal ZIP
    const traversalZip = buildZipBuffer([{ name: '../../etc/passwd', content: 'root:x:0:0:' }]);
    const appTrav = await request(app)
      .post('/api/applications')
      .field('jobId', jobId)
      .field('fullName', 'Traversal Tester')
      .field('email', 'trav@example.com')
      .attach('resume', VALID_PDF, { filename: 'r.pdf', contentType: 'application/pdf' })
      .attach('project', traversalZip, { filename: 'evil.zip', contentType: 'application/zip' });
    expect(appTrav.status).toBe(201);
    const evalTrav = await agent.post(`/api/ai/evaluations/${appTrav.body.data.applicationId}`);
    expect(evalTrav.status).toBe(200);
    expect(evalTrav.body.data.evaluation.projectAnalysis.error).toMatch(/(path traversal|invalid relative path)/i);

    // 2. Symlink ZIP (Unix S_IFLNK = 0o120777 << 16)
    const symlinkZip = buildZipBuffer([
      { name: 'link.txt', content: '/etc/shadow', externalAttributes: (0o120777 << 16) >>> 0 },
    ]);
    const appSym = await request(app)
      .post('/api/applications')
      .field('jobId', jobId)
      .field('fullName', 'Symlink Tester')
      .field('email', 'sym@example.com')
      .attach('resume', VALID_PDF, { filename: 'r.pdf', contentType: 'application/pdf' })
      .attach('project', symlinkZip, { filename: 'sym.zip', contentType: 'application/zip' });
    const evalSym = await agent.post(`/api/ai/evaluations/${appSym.body.data.applicationId}`);
    expect(evalSym.status).toBe(200);
    expect(evalSym.body.data.evaluation.projectAnalysis.error).toMatch(/symlinks/i);

    // 3. Excessive entries (> 300 entries)
    const manyEntries = Array.from({ length: 305 }, (_, i) => ({
      name: `files/file_${i}.txt`,
      content: 'a',
    }));
    const bombZip = buildZipBuffer(manyEntries);
    const appBomb = await request(app)
      .post('/api/applications')
      .field('jobId', jobId)
      .field('fullName', 'Bomb Tester')
      .field('email', 'bomb@example.com')
      .attach('resume', VALID_PDF, { filename: 'r.pdf', contentType: 'application/pdf' })
      .attach('project', bombZip, { filename: 'bomb.zip', contentType: 'application/zip' });
    const evalBomb = await agent.post(`/api/ai/evaluations/${appBomb.body.data.applicationId}`);
    expect(evalBomb.status).toBe(200);
    expect(evalBomb.body.data.evaluation.projectAnalysis.error).toMatch(/maximum entry limit/i);

    // 4. Observe current Multer partial upload behavior when resume is valid and project is .exe
    const beforeFiles = await fs.readdir(path.join(TEST_UPLOAD_DIR, 'resumes'));
    const partialRes = await request(app)
      .post('/api/applications')
      .field('jobId', jobId)
      .field('fullName', 'Partial Leak')
      .field('email', 'partial@example.com')
      .attach('resume', VALID_PDF, { filename: 'r.pdf', contentType: 'application/pdf' })
      .attach('project', Buffer.from('MZ'), { filename: 'bad.exe', contentType: 'application/octet-stream' });
    expect(partialRes.status).toBe(400);
    const afterFiles = await fs.readdir(path.join(TEST_UPLOAD_DIR, 'resumes'));
    expect(afterFiles.length).toBe(beforeFiles.length);
  });

  it('verifies Groq AI provider handling (401/429/malformed JSON/timeout) without fabricating output', async () => {
    const { agent } = await createAgent('ai@test.local');
    const jobRes = await agent.post('/api/jobs').send({
      title: 'ML Engineer',
      department: 'AI',
      location: 'Remote',
      description: 'Build reliable machine learning APIs and evaluate model performance.',
      requiredSkills: ['Python', 'Docker'],
      openings: 1,
      status: 'Active',
    });
    const applyRes = await request(app)
      .post('/api/applications')
      .field('jobId', jobRes.body.data.job._id)
      .field('fullName', 'AI Candidate')
      .field('email', 'aicand@example.com')
      .attach('resume', VALID_PDF, { filename: 'ai.pdf', contentType: 'application/pdf' });
    const appId = applyRes.body.data.applicationId;

    env.groqApiKey = 'gsk_test_simulated_key';

    // 1. Provider rate limit (429) on assistant
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { message: 'Rate limited' } }), { status: 429 })
    );
    const rateLimited = await agent.post('/api/ai/assistant').send({ question: 'How many jobs?' });
    expect(rateLimited.status).toBe(429);

    // 2. Malformed JSON from Groq during evaluation falls back to deterministic result honestly
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          model: 'qwen/qwen3.8-27b',
          choices: [{ message: { content: 'NOT VALID JSON {{' } }],
        }),
        { status: 200 }
      )
    );
    const evalMalformed = await agent.post(`/api/ai/evaluations/${appId}`);
    expect(evalMalformed.status).toBe(200);
    expect(evalMalformed.body.data.evaluation.llmStatus).toBe('failed');
    expect(evalMalformed.body.data.evaluation.provider).toBe('deterministic');
    expect(evalMalformed.body.data.evaluation.matchScore).toBeGreaterThan(0);

    // 3. Provider AbortError timeout -> 504 on assistant
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(
      Object.assign(new Error('Aborted'), { name: 'AbortError' })
    );
    const timedOut = await agent.post('/api/ai/assistant').send({ question: 'How many jobs?' });
    expect(timedOut.status).toBe(504);

    // 4. Valid Groq response -> 200 + grounded facts
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          model: 'qwen/qwen3.8-27b',
          choices: [{ message: { content: 'There is 1 active job.' } }],
        }),
        { status: 200 }
      )
    );
    const okAssistant = await agent.post('/api/ai/assistant').send({ question: 'How many jobs?' });
    expect(okAssistant.status).toBe(200);
    expect(okAssistant.body.data.answer).toContain('1 active job');
    expect(okAssistant.body.data.groundedFacts.activeJobs).toBe(1);
    expect(JSON.stringify(okAssistant.body.data.groundedFacts)).not.toContain('aicand@example.com');
  });

  it('enforces CORS 403, past-deadline PATCH 400, /auth/session 200, and rejects NoSQL query-operator injection', async () => {
    // Public session check returns 200 instead of 401
    const anonSession = await request(app).get('/api/auth/session');
    expect(anonSession.status).toBe(200);
    expect(anonSession.body.data).toEqual({ authenticated: false, user: null });

    const { agent } = await createAgent('edge@test.local');

    const authSession = await agent.get('/api/auth/session');
    expect(authSession.status).toBe(200);
    expect(authSession.body.data.authenticated).toBe(true);
    expect(authSession.body.data.user.email).toBe('edge@test.local');

    // Blocked CORS origin returns 403
    const corsRes = await request(app)
      .get('/api/health')
      .set('Origin', 'https://evil.example.com');
    expect(corsRes.status).toBe(403);

    // PATCH /api/jobs/:id publishing a Draft that already had a past deadline returns 400
    const draftPast = await agent.post('/api/jobs').send({
      title: 'Past Deadline Draft',
      department: 'Ops',
      location: 'Remote',
      description: 'Draft created with an old deadline to verify PATCH activation guard.',
      openings: 1,
      deadline: '2020-01-01',
      status: 'Draft',
    });
    expect(draftPast.status).toBe(201);
    const patchPublish = await agent
      .patch(`/api/jobs/${draftPast.body.data.job._id}`)
      .send({ status: 'Active' });
    expect(patchPublish.status).toBe(400);

    // NoSQL query-operator injection rejected with 400 on GET filters
    expect((await agent.get('/api/jobs?workMode[$ne]=Remote')).status).toBe(400);
    expect((await agent.get('/api/jobs?status[$ne]=Active')).status).toBe(400);
    expect((await agent.get('/api/jobs?employmentType[$ne]=Full-time')).status).toBe(400);
    expect((await agent.get('/api/candidates?stage[$ne]=Applied')).status).toBe(400);
    expect((await agent.get('/api/interviews?round[$ne]=HR')).status).toBe(400);
    expect((await agent.get('/api/activities?category[$ne]=job')).status).toBe(400);
  });
});
