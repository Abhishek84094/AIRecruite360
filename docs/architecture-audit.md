# AIRecruit360 — Phase 1 Discovery & Architecture Audit

**Audit Date:** December 23, 2026  
**Audited Scope:** Complete existing codebase (`client/`, `server/`, `docs/`, root configuration)  
**Target Benchmark:** Frigga Cloud Software Developer Intern Technical Assessment (`Instructions.md`)

---

## 1. Technology Stack Verification

| Layer | Technology Found | Verified Version / Evidence |
|---|---|---|
| Frontend | React + TypeScript + Vite + Tailwind CSS + Recharts + Lucide React | `react@^18.3.1`, `vite@^6.1.0`, `react-router-dom@^6.28.2`, `recharts@^2.15.0` ([`client/package.json`](../client/package.json)) |
| Backend Runtime | Node.js (ESM `"type": "module"`) | Node `v24.11.0`, entry point [`server/src/server.js`](../server/src/server.js) |
| API Framework | Express.js | `express@^4.21.2` ([`server/src/app.js`](../server/src/app.js)) |
| Database & ODM | MongoDB + Mongoose | `mongoose@^8.9.5`; verified live connection to MongoDB Atlas (`airecruit360` on `ac-f5hokoj-shard-00-02.dksp7ae.mongodb.net`) and local MongoDB Server `8.0` (`127.0.0.1:27017`) |
| Validation | Zod (server) + custom/native validation (client) | `zod@^3.24.1` ([`server/src/validators/schemas.js`](../server/src/validators/schemas.js)) |
| Auth & Security | `jsonwebtoken`, `bcryptjs`, `cookie-parser`, `helmet`, `cors`, `express-rate-limit` | HTTP-only cookie (`ar360_token`) + Bearer fallback ([`server/src/middleware/auth.js`](../server/src/middleware/auth.js)) |
| File Handling & Parsing | `multer@^2.0.2`, `pdf-parse@^1.1.1`, `mammoth@^1.9.0`, `yauzl@^3.2.0` | Disk storage outside static dir (`server/uploads/`) + magic-byte validation |
| External Integrations | Groq Chat Completions API (via `fetch`), Nodemailer SMTP (`nodemailer@^11.1.0`) | Server-side only; graceful fallback when unconfigured |
| Testing | Vitest (`^3.0.5`), Supertest (`^7.0.0`), React Testing Library (`^16.2.0`), jsdom (`^26.0.0`) | [`server/src/tests/api.test.js`](../server/src/tests/api.test.js), [`client/src/test/app.test.tsx`](../client/src/test/app.test.tsx) |

**Stack Compliance Confirmation:** No FastAPI, Python, or SQLite files or dependencies exist anywhere in the codebase.

---

## 2. Entry Points & Folder Structure

- **Root Orchestrator:** [`package.json`](../package.json) runs `concurrently` for `npm run dev`, and delegates `build`, `seed`, and `test` to `client/` and `server/`.
- **Backend Entry Point:** [`server/src/server.js`](../server/src/server.js) validates env variables via [`env.js`](../server/src/config/env.js), connects Mongoose via [`db.js`](../server/src/config/db.js), creates the Express app from [`app.js`](../server/src/app.js), binds HTTP port `5000`, and handles `SIGINT`/`SIGTERM` graceful shutdown.
- **Backend Directory Layout (`server/src/`):**
  - `config/` (`env.js`, `db.js`)
  - `models/` (`User`, `Job`, `Candidate`, `Application`, `Evaluation`, `Interview`, `Offer`, `Activity`, `Feedback`)
  - `routes/` (8 route modules mounted under `/api/*`)
  - `controllers/` (8 controllers handling HTTP parsing, service calls, and uniform JSON responses)
  - `middleware/` (`auth.js`, `errorHandler.js`, `upload.js`)
  - `services/` (`activityService.js`, `ai/groqService.js`, `email/emailService.js`, `matching/matcher.js`, `resume/resumeParser.js`, `resume/projectZipAnalyzer.js`)
  - `validators/` (`schemas.js`)
  - `utils/` (`constants.js`, `http.js`, `tokens.js`)
  - `scripts/` (`seed.js`)
  - `tests/` (`api.test.js`)
- **Frontend Entry Point:** [`client/src/main.tsx`](../client/src/main.tsx) → [`client/src/App.tsx`](../client/src/App.tsx).
- **Frontend Directory Layout (`client/src/`):**
  - `context/AuthContext.tsx` (session bootstrap via `/api/auth/me`, login/register/logout)
  - `services/api.ts` (centralized `fetch` wrapper using `credentials: 'include'`)
  - `components/` (`layout/RecruiterLayout.tsx`, `layout/PublicLayout.tsx`, `common/BrandLogo.tsx`, `common/MarkdownText.tsx`, `common/StateViews.tsx`, `common/StatusBadge.tsx`)
  - `pages/` (14 routes covering recruiter workspace and public candidate portal)
  - `types/index.ts`, `utils/format.ts`, `utils/emailTemplates.ts`, `test/`

---

## 3. Frontend–Backend Communication

- **Transport & Auth:** The React frontend communicates with the Express REST API over JSON (`Content-Type: application/json`) and `multipart/form-data` (candidate application uploads) using `fetch` with `credentials: 'include'`.
- **Base URL Configuration:** `client/src/services/api.ts` reads `import.meta.env.VITE_API_BASE_URL || '/api'`; `client/vite.config.ts` also defines a dev proxy from `/api` to `http://localhost:5000`.
- **Response Contract:** Uniform `{ success: true, data, message }` on success and `{ success: false, message, errors? }` on failure.
- **Session Handling:** Auth JWTs are stored exclusively in an `httpOnly` cookie (`ar360_token`); no credentials or tokens are placed in `localStorage`.

---

## 4. Database Architecture (MongoDB / Mongoose)

- **Live Connectivity Verified:** Direct probe connected to MongoDB Atlas (`airecruit360`) and confirmed existing records (`1 User`, `1 Job`, `1 Candidate`, `1 Application`, `1 Interview`, `1 Evaluation`, `0 Offers`). Local MongoDB 8.0 (`127.0.0.1:27017`) is also active and isolated for `airecruit360_test`.
- **Schema Design & Relationships:**
  - `User`: unique normalized `email`, `passwordHash` stripped in `toJSON`, `role` (`recruiter` | `admin`), workspace preferences.
  - `Job`: `createdBy -> User`, compound index `{ status: 1, department: 1, createdAt: -1 }`, text index on `title`/`department`/`location`.
  - `Candidate`: stored once per unique normalized `email`, holding `resumeFile` metadata, `skills`, and internal `notes[]` (`author -> User`).
  - `Application`: links `candidate -> Candidate` and `job -> Job`; includes a **partial unique index** on `{ candidate: 1, job: 1 }` across active stages (`Applied`, `Screening`, `Shortlisted`, `Interview`, `Offer`, `Hired`) so one candidate can apply to multiple jobs while blocking duplicate active applications for the same job; holds `referenceCode` (unique), `statusTokenHash` (`select: false`), and `stageHistory[]`.
  - `Evaluation`: 1-to-1 unique index on `application -> Application`, storing deterministic match score, breakdown, evidence snippets, optional static ZIP analysis, and Groq LLM narrative metadata.
  - `Interview`: `application -> Application`, `createdBy -> User`, compound index `{ interviewerEmail: 1, startAt: 1, endAt: 1 }` supporting overlap detection.
  - `Offer`: `application -> Application`, `createdBy -> User`, status index.
  - `Activity`: sanitized event stream (`actor -> User` nullable), indexed by `createdAt: -1`.
  - `Feedback`: `user -> User`, category/message persistence.

---

## 5. Major Modules

| Module | Backend Controller(s) & Services | Frontend Page(s) |
|---|---|---|
| Authentication & Settings | `authController.js`, `authRoutes.js` | `LoginPage`, `RegisterPage`, `SettingsPage` |
| Dashboard | `dashboardController.js` | `DashboardPage` |
| Jobs Management | `jobController.js` | `JobsPage`, `JobDetailPage` |
| Public Candidate Portal & Tracking | `jobController.js`, `applicationController.js` | `PublicJobsPage`, `PublicJobDetailPage`, `ApplicationStatusPage` |
| Candidates & Pipeline Review | `candidateController.js`, `applicationController.js` | `CandidatesPage`, `CandidateDetailPage` |
| Interviews & Feedback | `interviewController.js`, `emailService.js` | `InterviewsPage` |
| Offers | `offerController.js` | `OffersPage` |
| Analytics | `analyticsController.js` | `AnalyticsPage` |
| AI Insights & Evaluation | `aiController.js`, `resumeParser.js`, `projectZipAnalyzer.js`, `matcher.js`, `groqService.js` | `CandidateDetailPage` (Evaluation tab), `AiInsightsPage` |
| Activity & Feedback | `miscController.js`, `activityService.js` | `RecruiterLayout` bell drawer, `DashboardPage`, `FeedbackPage` |

---

## 6. Architectural Problems Identified During Phase 1 Inspection

1. **High — Partial Multipart Upload Orphan Leak (`server/src/middleware/upload.js`):** When a candidate submits a valid `resume` alongside an invalid `project` file (e.g., disallowed extension or oversized file), Multer writes `resume` to disk first and then passes the `project` `fileFilter`/`LIMIT_FILE_SIZE` error straight to `errorHandler`, bypassing `submitApplication` cleanup and leaving the uploaded resume orphaned on disk.
2. **High — Cross-Origin Production Cookie & Proxy Mismatches (`server/src/app.js`, `server/src/controllers/authController.js`, `client/src/pages/CandidateDetailPage.tsx`):**
   - `app.set('trust proxy', 1)` is missing, which breaks per-IP rate limiting behind cloud reverse proxies (Render/Railway/Fly).
   - `setAuthCookie` sets `sameSite: 'lax'` unconditionally; if the React frontend and Express API are deployed on separate domains, cross-origin `fetch` cookies and direct `<a href>` resume download links fail.
   - `CandidateDetailPage.tsx` downloads files via direct `<a href>` links instead of authenticated `fetch` + Blob download, preventing clear error reporting and breaking cross-origin cookie/header auth.
3. **High — CORS Rejection Returns HTTP 500 (`server/src/app.js`):** The CORS origin callback passes a plain `Error` rather than an `AppError(..., 403)`, so blocked origins trigger a `500 Internal server error` response.
4. **Medium — Past Deadline Bypass on `PATCH /api/jobs/:id` (`server/src/controllers/jobController.js`):** Publishing an existing `Draft` job via `PATCH /api/jobs/:id` with `{ status: 'Active' }` (without re-sending `deadline`) skips checking the existing stored `job.deadline`, whereas `PATCH /api/jobs/:id/status` enforces it.
5. **Medium — UTC vs Local Date Mismatch in Calendar Strips (`DashboardPage.tsx`, `InterviewsPage.tsx`):** Calendar strips group dates using `.toISOString().slice(0, 10)` (UTC) while displaying local calendar day numbers, causing off-by-one day mismatches in non-UTC timezones (e.g., IST before 05:30 AM).
6. **Medium — Route Param State Carryover (`CandidateDetailPage.tsx`):** `activeAppId` and stage-update draft state are not reset when the URL `:id` parameter changes.
7. **Medium — Missing Root `README.md` & Missing UI Controls for Existing Backend Features:**
   - The starter specification was renamed to `Instructions.md`, leaving no `README.md` at the project root.
   - Pagination metadata returned by list APIs (`jobs`, `candidates`, `interviews`, `offers`) and `location` filtering on `JobsPage` are not exposed in the UI; `PATCH /api/offers/:id` and `PATCH /api/candidates/:id` also lack edit modals in the UI.
8. **Medium — Database Disconnect Error Mapping (`errorHandler.js`):** Runtime MongoDB network/selection errors fall through to `500` instead of `503 Service Unavailable`.
9. **Medium — Dependency Audit Advisories (`npm audit`):** `mongoose` (`8.9.5`, pulls vulnerable `mongodb` driver advisories), `zod` (`3.24.1` < `4.6.6`), `react-router-dom` (`6.28.2` < `7.17+`), and dev-only `vitest` / `jsdom` have upstream advisories whose remediation paths involve major-version upgrades (`mongoose@9`, `zod@4`, `react-router-dom@7`, `vitest@5`).
10. **Low — No ESLint Script & Large Client Bundle Chunk:** No `lint` script is configured, and the production client JS bundle is ~791 kB (uncompressed) due to eager loading of Recharts across routes.

---

## 7. Recommendations

- **Immediate fixes (Phase 8):** Fix multipart error cleanup on Multer failures, return `403` for rejected CORS origins, add `trust proxy` and production cross-origin cookie support (`COOKIE_SAME_SITE` / cross-origin detection), switch resume/project downloads in `CandidateDetailPage` to authenticated `fetch` Blob downloads, enforce `job.deadline` check in `updateJob`, use local date keys in Dashboard/Interviews calendars, reset state on `id` change in `CandidateDetailPage`, add `503` handling for MongoDB disconnect errors, and expose pagination controls + edit candidate/offer forms where practical.
- **Security & dependencies:** Evaluate upgrading `zod`, `mongoose`, and `react-router-dom` carefully (or document exact advisory scope and pin safe mitigations without breaking API stability).
- **Deployment readiness:** Document reverse-proxy settings, persistent storage replacement for `server/uploads/` (S3/R2/GCS), and build optimization (route code-splitting with `React.lazy`).

---

## 8. Phase 8 Remediation Status

| Finding | Status | Applied Fix & Verification |
|---|---|---|
| 1. Partial multipart upload orphan leak | **FIXED** | Added `req.files` cleanup in `server/src/middleware/errorHandler.js` and verified `afterFiles.length === beforeFiles.length` in `audit.test.js`. |
| 2. Cross-origin cookie, `trust proxy`, & file download links | **FIXED** | Added `app.set('trust proxy', 1)` in `server/src/app.js`, configurable `COOKIE_SAME_SITE` in `server/src/config/env.js` & `authController.js`, and authenticated `fetch(..., { credentials: 'include' })` Blob downloads in `CandidateDetailPage.tsx`. |
| 3. CORS rejection returning `500` | **FIXED** | Switched CORS callback error in `server/src/app.js` to `new AppError('Origin not allowed by CORS policy.', 403)`; verified `403` in `audit.test.js`. |
| 4. Past-deadline bypass on `PATCH /api/jobs/:id` | **FIXED** | Added effective `nextStatus === 'Active' && nextDeadline < startOfToday` guard in `jobController.js`; verified `400` in `audit.test.js`. |
| 5. UTC vs local date mismatch in calendar strips | **FIXED** | Added `toLocalDateKey` in `client/src/utils/format.ts` and updated `DashboardPage.tsx` and `InterviewsPage.tsx`. |
| 6. Route param state carryover on `CandidateDetailPage` | **FIXED** | Reset `activeAppId`, `tab`, stage form, email preview, and modal state when `:id` changes. |
| 7. Missing `README.md` & UI controls for existing APIs | **FIXED** | Added root `README.md` (preserving `Instructions.md`), location filter + pagination controls on `JobsPage.tsx`, pagination controls on `CandidatesPage.tsx`, Edit Candidate modal on `CandidateDetailPage.tsx`, and Edit Offer modal on `OffersPage.tsx`. |
| 8. DB disconnect error mapping | **FIXED** | Added `/api` DB readiness middleware in `server/src/app.js` and `503` mapping for Mongoose/Mongo network & buffering errors in `errorHandler.js`. |
| 9. Dependency audit advisories (`npm audit`) | **DOCUMENTED** | Upstream fixes require major-version upgrades (`mongoose@9`, `zod@4`, `react-router-dom@7`, `vitest@5`); tracked in [`docs/security-audit.md`](./security-audit.md) and [`docs/known-limitations.md`](./known-limitations.md). |
| 10. Bundle size chunk warning & missing lint script | **PARTIAL** | Split `recharts` and `react-router-dom` into `manualChunks` in `client/vite.config.ts` (zero Vite chunk warnings; max chunk `charts` 435.15 kB). ESLint remains a future recommendation. |
| Extra: NoSQL query-operator injection in GET filters | **FIXED** | Enforced strict string type + enum membership checks in `jobController.js`, `candidateController.js`, `interviewController.js`, and `miscController.js`; verified `400` for `?workMode[$ne]=Remote`, `?status[$ne]=Active`, `?employmentType[$ne]=Full-time`, `?stage[$ne]=Applied`, `?round[$ne]=HR`, `?category[$ne]=job`. |
| Extra: Public-route `401` console noise & favicon `404` | **FIXED** | Added `GET /api/auth/session` (`200 { authenticated, user }`), switched `AuthContext.tsx` to use it, and added an inline SVG favicon in `client/index.html`. Post-fix Playwright audit recorded `0` console errors, `0` page errors, and `0` HTTP `>=400` responses. |
