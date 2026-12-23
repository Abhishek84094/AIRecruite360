# AIRecruit360 — API Test Report

**Audit Date:** December 23, 2026  
**Automated Suites:** `server/src/tests/api.test.js` (6 tests) + `server/src/tests/audit.test.js` (5 tests)  
**Test Database:** Isolated local MongoDB 8.0 (`airecruit360_test`, `airecruit360_audit_test` — dropped before & after runs)  
**Latest Post-Fix Result:** **2/2 test files passed, 11/11 tests passed** (`npm --prefix AIRecruit360-Starter-Spec/server test`, 11.72s)

---

## Response Format & Status Conventions

- **Success:** `{ success: true, data: { ... }, message?: string }`
- **Error:** `{ success: false, message: string, errors?: Array<{ field, message }> }`
- **Authentication:** `httpOnly` cookie `ar360_token` or `Authorization: Bearer <jwt>`
- **No stack traces or secrets** are returned to clients in error responses.

---

## Complete API Endpoint Inventory (51 Endpoints)

### Health & Auth (`authRoutes.js` + `app.js`)

| Method | Endpoint | Auth | Tested Behavior & Status |
|---|---|---|---|
| `GET` | `/api/health` | Public | `200` when MongoDB connected; `503` when disconnected; `403` on blocked CORS origin. |
| `POST` | `/api/auth/register` | Public | `201` on valid input (sets `httpOnly` cookie, omits `passwordHash`); `400` validation; `409` duplicate email. |
| `POST` | `/api/auth/login` | Public | `200` valid creds; `401` wrong password / unknown email; `400` missing fields. |
| `POST` | `/api/auth/logout` | Public | `200` clears cookie with matching `sameSite`/`secure` options. |
| `GET` | `/api/auth/session` | Optional | **Added in Phase 8.** Always `200 { authenticated: boolean, user: User \| null }` to prevent `401` console noise on public pages. |
| `GET` | `/api/auth/me` | Required | `200` authenticated user; `401` missing/invalid/missing-user JWT. |
| `PATCH` | `/api/auth/profile` | Required | `200` updates name/org/preferences; `401` unauthenticated. |
| `PATCH` | `/api/auth/password` | Required | `200` updates password with valid current password; `401`/`400` invalid current or weak new password. |

### Jobs (`jobRoutes.js`)

| Method | Endpoint | Auth | Tested Behavior & Status |
|---|---|---|---|
| `GET` | `/api/jobs` | Optional | Public returns `Active` only; recruiter returns all statuses + facets + pagination. Rejects `?workMode[$ne]=Remote`, `?status[$ne]=Active`, `?employmentType[$ne]=Full-time` with `400`. |
| `GET` | `/api/jobs/:id` | Optional | `200` job detail; `400` invalid ObjectId; `404` non-existent or Draft when unauthenticated. |
| `POST` | `/api/jobs` | Required | `201` creates job; `400` past deadline on `Active`, `experienceMax < experienceMin`, or invalid fields; `401` unauthenticated. |
| `PATCH` | `/api/jobs/:id` | Required | `200` updates job; `400` publishing Draft with stored past deadline (**fixed in Phase 8**); `400` invalid ID; `404` missing. |
| `PATCH` | `/api/jobs/:id/status` | Required | `200` toggles status; `400` publishing with past deadline. |
| `POST` | `/api/jobs/:id/duplicate` | Required | `201` duplicates job as `Draft`. |
| `DELETE` | `/api/jobs/:id` | Required | `200 { deleted: true }` when 0 applications; `200 { archived: true, job.status: 'Closed' }` when applications exist (prevents orphan references). |

### Applications (`applicationRoutes.js`)

| Method | Endpoint | Auth | Tested Behavior & Status |
|---|---|---|---|
| `POST` | `/api/applications` | Public | Multipart upload (`resume` required PDF/DOCX + optional `project` ZIP). `201` with `AR360-...` ref & status token; `400` spoofed PDF/EXE/invalid input (zero orphan resume files on disk); `409` duplicate active application. |
| `GET` | `/api/applications/:ref/status` | Public (ref + email/token) | `200` safe candidate-facing status (no private notes/evaluations); `404` wrong email. |
| `GET` | `/api/applications` | Required | `200` paginated list; `401` unauthenticated. |
| `GET` | `/api/applications/:id` | Required | `200` detail with populated candidate/job/stage history; `400` invalid ID. |
| `PATCH` | `/api/applications/:id/stage` | Required | `200` validates `ALLOWED_STAGE_TRANSITIONS`, appends `stageHistory`, sends editable email if SMTP configured (never blocks if unset/fails). `400` invalid terminal jump (e.g. `Hired` → `Applied`). |
| `GET` | `/api/applications/:id/files/:kind` | Required | `200` attachment download with `X-Content-Type-Options: nosniff`; `401` unauthenticated. |

### Candidates (`candidateRoutes.js`)

| Method | Endpoint | Auth | Tested Behavior & Status |
|---|---|---|---|
| `GET` | `/api/candidates` | Required | `200` paginated directory; supports `search`, `jobId`, `stage`. Rejects `?stage[$ne]=Applied` with `400` (**fixed in Phase 8**). |
| `GET` | `/api/candidates/:id` | Required | `200` candidate + linked applications, interviews, offers. |
| `PATCH` | `/api/candidates/:id` | Required | `200` updates profile fields & skills. |
| `POST` | `/api/candidates/:id/notes` | Required | `201` appends private recruiter note. |
| `GET` | `/api/candidates/:id/resume` | Required | `200` binary download with `nosniff`; `401` unauthenticated. |

### Interviews (`interviewRoutes.js`)

| Method | Endpoint | Auth | Tested Behavior & Status |
|---|---|---|---|
| `GET` | `/api/interviews` | Required | `200` list/filter; rejects `?round[$ne]=HR` with `400` (**fixed in Phase 8**). |
| `POST` | `/api/interviews` | Required | `201` schedules interview + optional editable email; `400` past time, end-before-start, or `Hired`/`Rejected`/`Withdrawn` application (**`Hired` guard added in Phase 8**); `409` interviewer overlap. |
| `PATCH` | `/api/interviews/:id` | Required | `200` reschedules/updates interview details. |
| `PATCH` | `/api/interviews/:id/status` | Required | `200` updates status (`Scheduled`, `Completed`, `Cancelled`, `Rescheduled`, `No-show`). |
| `POST` | `/api/interviews/:id/feedback` | Required | `200` persists rating/recommendation and sets status `Completed`. |

### Offers (`offerRoutes.js`)

| Method | Endpoint | Auth | Tested Behavior & Status |
|---|---|---|---|
| `GET` | `/api/offers` | Required | `200` list + `statusSummary`; `401` unauthenticated. |
| `POST` | `/api/offers` | Required | `201` creates offer; `400` expiry before issue. |
| `PATCH` | `/api/offers/:id` | Required | `200` updates compensation, dates, status, notes. |
| `PATCH` | `/api/offers/:id/status` | Required | `200` updates status; `Accepted` syncs linked application stage to `Hired`. |

### Dashboard & Analytics (`dashboardRoutes.js`, `analyticsRoutes.js`)

| Method | Endpoint | Auth | Tested Behavior & Status |
|---|---|---|---|
| `GET` | `/api/dashboard/summary` | Required | `200` live KPI aggregates (`0` on empty DB). |
| `GET` | `/api/dashboard/funnel` | Required | `200` deduplicated funnel counts. |
| `GET` | `/api/dashboard/upcoming-interviews` | Required | `200` upcoming scheduled/rescheduled interviews. |
| `GET` | `/api/dashboard/recent-activity` | Required | `200` recent sanitized activity records. |
| `GET` | `/api/dashboard/top-matches` | Required | `200` top evaluated applications. |
| `GET` | `/api/analytics/overview` | Required | `200` metrics with `null` for undefined denominators (`avgTimeToHireDays`, `offerAcceptanceRate`). |

### AI Insights, Activity, Feedback, & Email (`aiRoutes.js`, `miscRoutes.js`, `emailRoutes.js`)

| Method | Endpoint | Auth | Tested Behavior & Status |
|---|---|---|---|
| `GET` | `/api/ai/status` | Required | `200` reports Groq configuration status without exposing key. |
| `POST` | `/api/ai/evaluations/:applicationId` | Required | `200` parses PDF/DOCX + safe static ZIP inspection (rejects `../../` traversal, symlinks, `>300` entries; skips `.env`/binaries); gracefully falls back to deterministic score on missing key or malformed Groq JSON (`llmStatus: 'failed'`, never fabricates text). |
| `GET` | `/api/ai/evaluations/:applicationId` | Required | `200` returns persisted evaluation or `null`. |
| `POST` | `/api/ai/assistant` | Required | `503` when `GROQ_API_KEY` missing; `429` on provider rate limit; `504` on timeout; `200` with aggregate-only `groundedFacts` (zero candidate emails/PII, now including `interviewsByRound` & `interviewsByStatus`). Verified live with Groq in Playwright E2E. |
| `POST` | `/api/ai/dropoff-analysis` | Required | `200` returns deterministic funnel math + `aiStatus: 'unavailable'` when unconfigured. |
| `GET` | `/api/activities` | Required | `200` paginated activities; rejects `?category[$ne]=job` with `400` (**fixed in Phase 8**). |
| `POST` | `/api/feedback` | Required | `201` saves valid feedback; `400` message too short. |
| `GET` | `/api/feedback/mine` | Required | `200` user's submitted feedback. |
| `GET` | `/api/email/status` | Required | `200` SMTP configured status without leaking credentials. |

---

## Notable Phase 8 Fix Caught by Re-Test

During the first post-fix run of `audit.test.js`, `GET /api/activities?category[$ne]=job` returned `500` instead of `400` because `AppError` was missing from the import in `server/src/controllers/miscController.js`. Importing `AppError` fixed the issue; the re-run passed **11/11**.
