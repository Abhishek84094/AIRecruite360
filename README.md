# AIRecruit360

**AIRecruit360** is a full-stack, AI-assisted recruitment management platform built with the **MERN stack** (**MongoDB**, **Express.js**, **React**, **Node.js**).

It brings together job posting, a public candidate application portal, application tracking, resume & project evaluation, interview scheduling with meeting links, offer management, recruitment analytics, and grounded AI Q&A in one unified workspace.

---

## The Problem It Solves

Small and growing hiring teams often manage recruitment across disconnected tools — spreadsheets for candidate tracking, email threads for resumes and status updates, separate calendar links for interviews, and manual notes for feedback. This leads to:

- **Lost or duplicate applications** with no single source of truth for hiring stages.
- **Poor candidate visibility** — applicants don't know their status or where to join scheduled interviews.
- **Time-consuming manual screening** when reviewing dozens of PDF/DOCX resumes and project archives.
- **Inconsistent interview coordination** with scheduling conflicts and scattered feedback notes.
- **No real-time hiring insights** into pipeline drop-offs, stage conversion rates, or active openings.

**AIRecruit360 solves this** by providing one end-to-end platform backed by real MongoDB persistence, transparent deterministic + optional Groq AI evaluation (never fabricated), candidate-facing self-service status tracking with direct `Join Meeting` links, and optional recruiter-editable SMTP email notifications.

---

## End-to-End Hiring Workflow

1. **Recruiter creates & publishes a job** — Draft, Active (visible on the public portal), or Closed, with skills, experience range, openings, and deadline validation.
2. **Candidate discovers & applies online** — Through `/careers`, submits contact details, PDF/DOCX resume, and an optional project `.zip` archive. Receives a unique `AR360-...` reference code and status token.
3. **Candidate tracks status & joins interviews** — At `/application-status`, securely views stage progress (no private recruiter notes exposed) and clicks the **Join Meeting** link once an interview is scheduled.
4. **Recruiter reviews & evaluates** — Reviews candidate profile, downloads files via authenticated requests, records private notes, and runs **deterministic skill-match scoring + safe static ZIP inspection** (optionally enriched with a **Groq LLM** narrative).
5. **Stage transitions & editable emails** — Moves applications along validated pipeline stages with full `stageHistory` tracking and optional, recruiter-editable SMTP email drafts.
6. **Interview scheduling & feedback** — Calendar & list views with interviewer conflict detection (`409`), meeting link storage, editable invitation emails, and structured feedback logging (auto-marks interview `Completed`).
7. **Offer tracking & analytics** — Creates/updates offers where marking an offer `Accepted` automatically updates the linked application to `Hired`, feeding live **Dashboard** KPIs, funnel charts, and **Analytics**.

---

## Key Features

### Recruiter Workspace (Authenticated)
- **Authentication & Settings:** Register, login, logout, profile & password updates via `httpOnly` JWT cookies (`GET /api/auth/session` prevents `401` noise on public routes).
- **Dashboard:** Live MongoDB KPIs (active jobs, pipeline count, interviews this week, open offers), 7-day local-timezone interview strip, conversion funnel, top matches, and recent activity feed.
- **Jobs Management:** Full CRUD, search, status/department/location filters, pagination, duplicate as draft, and safe delete/archive (jobs with applications close instead of creating orphan records).
- **Candidates & Pipeline Review:** Searchable, paginated candidate directory, profile editing modal, private notes, authenticated resume/project Blob downloads, stage transitions with history, and editable email previews.
- **Interviews:** Schedule, reschedule, cancel, list & monthly calendar views (local timezone), overlap conflict prevention, meeting links, editable invitation emails, and structured feedback.
- **Offers:** Create, edit, filter, and update offers with automatic `Accepted → Hired` application sync.
- **Analytics & Activity:** Live conversion funnel, stage breakdowns, average time-to-hire / acceptance rate (returns `null` when undefined rather than fake numbers), activity drawer, and recruiter feedback submission.

### Public Candidate Portal
- **Open Roles (`/careers`):** Lists only `Active` jobs with filtering.
- **Job Detail & Apply (`/careers/:id`):** Multipart resume (PDF/DOCX) + optional project `.zip` upload with magic-byte validation and duplicate active-application prevention (`409`).
- **Application Status Tracker (`/application-status`):** Safe lookup via reference code + email/token showing current stage, timeline, and upcoming interview **Join Meeting** link.

### Grounded AI Insights (Groq — Optional)
- **Candidate Evaluation:** Parses real PDF/DOCX text (`pdf-parse`, `mammoth`) and performs static-only project ZIP inspection (`yauzl` — rejects path traversal, symlinks, and `>300` entries; skips `.env` and binaries). Generates a deterministic match score plus optional Groq LLM narrative with a clear disclaimer that AI scores are advisory, not hiring guarantees.
- **Recruitment Q&A Assistant:** Answers recruiter questions using **aggregate MongoDB counts only** (zero candidate emails, phone numbers, or resumes sent to the LLM) and renders formatted markdown cleanly.
- **Drop-off Analysis:** Computes real funnel conversion math with optional AI hypotheses.
- **Graceful Fallback:** If `GROQ_API_KEY` is missing, rate-limited, or times out, evaluations fall back cleanly to deterministic scoring and assistant endpoints return clear HTTP errors (`503`/`429`/`504`) without fabricating output.

---

## Technology Stack

- **Frontend:** React 18, TypeScript, Vite 6, Tailwind CSS, React Router 6, Recharts, Lucide React
- **Backend:** Node.js (ESM), Express 4, Zod, Multer 2, Helmet, CORS, `express-rate-limit`
- **Database:** MongoDB + Mongoose 8 (MongoDB Atlas or local MongoDB)
- **AI & Document Parsing:** Groq Chat Completions API, `pdf-parse`, `mammoth`, `yauzl`
- **Email:** Nodemailer (SMTP — optional, non-blocking)
- **Testing:** Vitest, Supertest, React Testing Library, jsdom, Playwright (headless Chrome E2E)

No FastAPI, Python, or SQLite is used anywhere in the application.

---

## Architecture Overview

```mermaid
flowchart TB
  subgraph Client["React + TypeScript + Vite Frontend (:5173)"]
    RecUI["Recruiter Workspace (Dashboard, Jobs, Candidates, Interviews, Offers, Analytics, AI Insights)"]
    PubUI["Public Candidate Portal (/careers, /careers/:id, /application-status)"]
    API["Fetch API Client (credentials: include)"]
    RecUI --> API
    PubUI --> API
  end

  subgraph Server["Node.js + Express 4 REST API (:5000)"]
    MW["Middleware: Helmet, CORS, Rate Limit, JWT Cookie Auth, Multer 2 (Magic Bytes)"]
    CTRL["Controllers & Zod Validation (51 Endpoints)"]
    DB["MongoDB + Mongoose 8 (Atlas / Local)"]
    FS["Local Disk Storage (server/uploads/)"]
    PARSE["Resume & Safe ZIP Parsers (pdf-parse, mammoth, yauzl)"]
    MATCH["Deterministic Skill Matcher"]
    AI["Groq AI Service (Optional LLM Narrative & Aggregate Q&A)"]
    MAIL["Nodemailer SMTP (Optional Editable Emails)"]

    MW --> CTRL
    CTRL --> DB
    CTRL --> FS
    CTRL --> PARSE
    PARSE --> MATCH
    MATCH --> AI
    CTRL --> MAIL
  end

  API -- "REST JSON / Multipart" --> MW
```

### End-to-End Hiring Workflow

```mermaid
flowchart LR
  A["Recruiter Creates & Publishes Job"] --> B["Candidate Applies on /careers (PDF/DOCX + ZIP)"]
  B --> C["Application Stored (Ref: AR360-...)"]
  C --> D["Candidate Tracks Status (/application-status)"]
  C --> E["Recruiter Reviews & Runs Evaluation"]
  E --> F["Stage Transition + Editable Email (SMTP)"]
  F --> G["Schedule Interview (Conflict Check + Meeting Link)"]
  G --> D
  G --> H["Interview Feedback (Auto-Completed)"]
  H --> I["Offer Created / Accepted (Syncs to Hired)"]
  I --> J["Live Dashboard & Analytics Updated"]
```

```text
AIRecruit360-Starter-Spec/
├── client/                  # React + TypeScript + Vite frontend (:5173)
│   └── src/
│       ├── components/      # Layout shells, StatusBadge, MarkdownText, StateViews
│       ├── context/         # AuthContext (session boot via /api/auth/session)
│       ├── pages/           # 14 recruiter & public candidate routes
│       ├── services/        # Centralized fetch API client (credentials: 'include')
│       └── test/            # Vitest + React Testing Library suite
├── server/                  # Express + Node.js + Mongoose API (:5000)
│   └── src/
│       ├── config/          # env.js (Zod validated) & db.js
│       ├── controllers/     # 8 controllers (auth, jobs, apps, candidates, interviews, offers, dashboard/analytics, ai/misc)
│       ├── middleware/      # JWT auth, Multer upload/magic-bytes, global errorHandler
│       ├── models/          # 9 Mongoose models with indexes & validation
│       ├── routes/          # 8 route modules (51 REST endpoints)
│       ├── services/        # Groq AI, SMTP email, resume/ZIP parsers, matcher, activity logger
│       └── tests/           # Vitest + Supertest API & security audit suites
└── docs/                    # Audit, testing, security, deployment & Code0 logs
```

---

## Installation & Setup

### Prerequisites
- Node.js 18+ (verified on `v24.11.0`)
- MongoDB Atlas cluster or local MongoDB Server 7+/8+

### 1. Install Dependencies
```bash
npm install
npm --prefix server install
npm --prefix client install
```

### 2. Configure Environment Variables
Copy `server/.env.example` to `server/.env` and fill in your values:
```env
NODE_ENV=development
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/airecruit360
JWT_SECRET=replace-with-a-long-random-secret-at-least-32-chars
CLIENT_URL=http://localhost:5173
COOKIE_SAME_SITE=auto
GROQ_API_KEY=
GROQ_MODEL=qwen/qwen3.8-27b
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASSWORD=
SMTP_FROM=
```

*(Optional)* For separate-domain frontend/backend deployments, set `VITE_API_BASE_URL` in `client/.env`.

---

## Running the Application

```bash
# Start both Express API (:5000) and Vite frontend (:5173)
npm run dev

# Build frontend for production
npm --prefix client run build

# Seed demo data into MongoDB (optional)
npm run seed
```

---

## Testing & Verification

```bash
# Backend API & security audit suite (uses isolated local airecruit360_test DB)
npm --prefix server test

# Frontend unit & component suite
npm --prefix client test

# Strict TypeScript check
npx --prefix client tsc -p client/tsconfig.json --noEmit --noUnusedLocals --noUnusedParameters
```

**Latest Verified Results:**
- Server tests (`api.test.js` + `audit.test.js`): **11/11 passed** (`2/2` files)
- Client tests (`app.test.tsx`): **8/8 passed** (`1/1` file)
- Strict TypeScript check: **Passed (exit 0)**
- Production build (`vite build`): **Passed (0 chunk warnings)**
- Playwright Chrome E2E audit (live Groq, isolated DB): **8/8 workflows passed**, **0 console errors**, **0 page errors**, **0 HTTP `>=400` responses**

---

## Project Documentation

- [`docs/architecture-audit.md`](./docs/architecture-audit.md) — Architecture, database schemas, findings & Phase 8 fixes
- [`docs/api-test-report.md`](./docs/api-test-report.md) — Complete 51-endpoint API inventory & test results
- [`docs/testing.md`](./docs/testing.md) — Full test execution summary & Playwright E2E report
- [`docs/security-audit.md`](./docs/security-audit.md) — Security controls & `npm audit` vulnerability findings
- [`docs/production-readiness.md`](./docs/production-readiness.md) — Deployment checklist & remaining blockers
- [`docs/known-limitations.md`](./docs/known-limitations.md) — Honest list of current limitations
- [`docs/qa-final-report.md`](./docs/qa-final-report.md) — Final QA report & changed-file inventory
- [`docs/code0-development-log.md`](./docs/code0-development-log.md) — CodeZero (Code0) VS Code extension activities

---

## Known Limitations

- Uploaded files are stored on local disk (`server/uploads/`); production deployments should migrate to private object storage (S3 / R2 / GCS).
- `npm audit` reports upstream advisories requiring major-version upgrades (`mongoose@9`, `zod@4`, `react-router-dom@7`, `vitest@5`, `jsdom@29`) on a dedicated tested branch.
- Scanned image-only PDFs are not OCR-parsed.
- Offers are tracked internally (no legal e-signatures); interviews store manual meeting links (no Google/Outlook OAuth calendar sync).
- Single-workspace RBAC (no multi-tenant `organizationId` isolation yet).

---

## AI Development Experience

See [`docs/code0-development-log.md`](./docs/code0-development-log.md) for the **4 CodeZero (Code0) VS Code extension** activities performed against this repository (security/edge-case review, `toLocalDateKey` unit test snippet, `EditCandidateModal` extraction plan, and dependency upgrade checklist), including independent verification notes where suggestions were checked against the actual codebase.

## Screenshots
- Dashboard
  <img width="941" height="437" alt="image" src="https://github.com/user-attachments/assets/cc234592-1e5a-4498-91e1-14306f204197" />
-jobs
<img width="947" height="434" alt="image" src="https://github.com/user-attachments/assets/25cb4348-d0d4-4388-8883-a746ec3cd3af" />
-candidates
<img width="953" height="436" alt="image" src="https://github.com/user-attachments/assets/c36ac420-5672-4613-84c4-6239dd6bfa37" />
-Interviews
<img width="956" height="435" alt="image" src="https://github.com/user-attachments/assets/4da72984-110f-4f5e-a723-aa59a03d0239" />
-Offers
<img width="950" height="434" alt="image" src="https://github.com/user-attachments/assets/58e24627-9e6a-49db-82fb-89fa19bb32f1" />
-Analytics
<img width="941" height="436" alt="image" src="https://github.com/user-attachments/assets/4fb90e37-7d77-44e4-9545-49de539258df" />
-AI Insights
<img width="944" height="438" alt="image" src="https://github.com/user-attachments/assets/3d77d86e-6f2f-4b90-89dd-33f4b9fef6c6" />
-Carrers Page
<img width="941" height="439" alt="image" src="https://github.com/user-attachments/assets/f808930b-d1f5-416a-9d44-83093e59a84a" />







