# AIRecruit360

AI-powered recruitment management platform built with the **MERN stack** (**MongoDB**, **Express.js**, **React**, **Node.js**).

Designed for the Frigga Cloud Software Developer Intern technical assessment (`Instructions.md`).

---

## Features

- **Recruiter Workspace:** Authentication (`httpOnly` JWT cookies), Dashboard KPIs & funnel charts, Jobs CRUD/duplication/archiving, Candidate directory with pagination & filtering, Candidate Detail review with private notes, profile editing, & authenticated file downloads, Interview scheduling with calendar view, overlap detection, feedback logging, & meeting links, Offers tracking with `Accepted → Hired` pipeline sync, Analytics overview, Activity feed, Settings, and Feedback submission.
- **Public Candidate Portal:** Active job listings (`/careers`), job detail & application submission (`/careers/:id`) with PDF/DOCX resume + optional project ZIP upload, and safe application status tracking (`/application-status`) with reference code + email/token lookup and candidate `Join Meeting` links.
- **Grounded AI Insights (Groq):** Resume & safe static project ZIP parsing (deterministic skill match scoring + optional Groq LLM narrative), recruiter Q&A assistant grounded strictly in aggregate MongoDB facts (zero candidate PII sent to LLM), and pipeline drop-off analysis. Gracefully falls back when `GROQ_API_KEY` is unconfigured or unavailable.
- **Editable Email Notifications (SMTP):** Pre-filled, recruiter-editable email drafts for stage updates and interview invitations via Nodemailer SMTP (non-blocking if SMTP is unset or fails).

---

## Technology Stack

- **Frontend:** React 18, TypeScript, Vite 6, Tailwind CSS, React Router 6, Recharts, Lucide React
- **Backend:** Node.js (ESM), Express 4, Zod, Multer 2, Helmet, CORS, `express-rate-limit`
- **Database:** MongoDB + Mongoose 8 (MongoDB Atlas or local MongoDB)
- **AI & Parsing:** Groq Chat Completions API, `pdf-parse`, `mammoth`, `yauzl`
- **Email:** Nodemailer (SMTP)
- **Testing:** Vitest, Supertest, React Testing Library, jsdom, Playwright (headless Chrome E2E)

No FastAPI, Python, or SQLite is used anywhere in the application.

---

## Architecture & Docs

- [`docs/architecture-audit.md`](./docs/architecture-audit.md) — Architecture, schemas, findings & Phase 8 remediation status
- [`docs/api-test-report.md`](./docs/api-test-report.md) — Complete 51-endpoint API inventory & test results
- [`docs/testing.md`](./docs/testing.md) — Automated unit, integration, build, & Playwright E2E test results
- [`docs/security-audit.md`](./docs/security-audit.md) — Security controls & `npm audit` vulnerability findings
- [`docs/production-readiness.md`](./docs/production-readiness.md) — Deployment checklist & blockers
- [`docs/known-limitations.md`](./docs/known-limitations.md) — Current known limitations
- [`docs/qa-final-report.md`](./docs/qa-final-report.md) — Consolidated QA report & changed file inventory
- [`docs/code0-development-log.md`](./docs/code0-development-log.md) — Template for genuine Code0 VS Code extension activity logs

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

Copy `server/.env.example` to `server/.env` and set your values:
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

*(Optional)* For separate-domain deployments, set `VITE_API_BASE_URL` in `client/.env`.

---

## Running the Application

```bash
# Run both Express API (:5000) and Vite frontend (:5173)
npm run dev

# Build frontend for production
npm --prefix client run build

# Seed demo data (optional)
npm run seed
```

---

## Running Tests

```bash
# Backend integration & security audit suite (uses isolated local airecruit360_test DB)
npm --prefix server test

# Frontend unit & component suite
npm --prefix client test

# Strict TypeScript check
npx --prefix client tsc -p client/tsconfig.json --noEmit --noUnusedLocals --noUnusedParameters
```

---

## Known Limitations

See [`docs/known-limitations.md`](./docs/known-limitations.md) for the full list (local disk upload storage, upstream major-version dependency advisories, no OCR on scanned PDFs, no e-signature/calendar OAuth sync, and single-workspace RBAC).

---

## AI Development Experience (Code0)

Per assessment rules, no Code0 usage is fabricated in this repository. Please record **3–5 genuine Code0 VS Code extension sessions** in [`docs/code0-development-log.md`](./docs/code0-development-log.md).
