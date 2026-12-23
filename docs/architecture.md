# AIRecruit360 — Architecture Overview

AIRecruit360 is a modular-monolith MERN application (`MongoDB` + `Express.js` + `React` + `Node.js`) with no FastAPI, Python, or SQLite components.

## High-Level System Architecture

```mermaid
flowchart LR
  Candidate["Candidate Portal (React / Vite)"] --> API["Express.js REST API (Node.js)"]
  Recruiter["Recruiter Portal (React / Vite)"] --> API
  API --> DB["MongoDB (Mongoose ODM)"]
  API --> Uploads["Private Local Uploads (PDF / DOCX / ZIP)"]
  API --> Matcher["Deterministic Resume Parser & Skill Matcher"]
  API --> Groq["Groq API (Optional, Server-Side Only)"]
```

## Repository Layout

```text
AIRecruit360-Starter-Spec/
├── client/                     # React 18 + Vite + TypeScript + Tailwind CSS
│   └── src/
│       ├── components/         # Shared UI (BrandLogo, StatusBadge, StateViews) & layouts
│       ├── context/            # AuthContext (HTTP-only cookie session state)
│       ├── pages/              # Recruiter & public candidate portal screens
│       ├── services/           # Typed fetch wrapper (credentials: include)
│       ├── types/              # Shared TypeScript interfaces
│       ├── utils/              # Date, currency, file-size, initials formatting
│       └── test/               # Vitest + React Testing Library specs
├── server/                     # Node.js ESM + Express 4 + Mongoose 8
│   └── src/
│       ├── config/             # Environment Zod validation & MongoDB connection
│       ├── controllers/        # HTTP request handlers (thin controllers)
│       ├── middleware/         # Auth, centralized error handler, Multer upload checks
│       ├── models/             # 9 Mongoose schemas with indexes & JSON transforms
│       ├── routes/             # REST routers with rate limiters
│       ├── scripts/            # Explicit demo seed script (npm run seed)
│       ├── services/           # Activity log, resume parser, ZIP analyzer, matcher, Groq wrapper
│       ├── tests/              # Vitest + Supertest integration tests against MongoDB
│       ├── utils/              # Constants, stage transition rules, tokens, HTTP helpers
│       └── validators/         # Zod request schemas
├── docs/                       # Architecture, testing results, and Code0 log template
├── ui-reference/               # Original visual reference boards (not embedded in app)
├── .env.example                # Reference environment variables
└── package.json                # Root orchestration scripts
```

## Core Entities & Data Separation

1. **`User`** — Recruiter/admin account with `bcryptjs` password hash, organization metadata, and preferences.
2. **`Job`** — Opening with status (`Draft`, `Active`, `Closed`), skills arrays, openings, optional deadline, and creator reference.
3. **`Candidate`** — Unique candidate profile (stored once per email across multiple job applications), private resume metadata, extracted skills, and recruiter-only notes.
4. **`Application`** — Distinct entity linking one `Candidate` to one `Job`, with a partial unique index preventing duplicate active applications for the same pair, a unique `referenceCode`, a SHA-256 hashed `statusTokenHash`, optional project ZIP metadata, and immutable-style `stageHistory`.
5. **`Evaluation`** — Structured resume extraction, deterministic `matchScore` + breakdown + verbatim evidence snippets, optional static ZIP inspection report, and optional Groq narrative (`llmStatus`).
6. **`Interview`** — Round, interviewer name/email, `startAt`/`endAt`, timezone, manual meeting link, overlap conflict detection per interviewer, and recruiter-only `feedback`.
7. **`Offer`** — Compensation, currency, joining date, expiry date, status, and application stage synchronization (`Accepted` → `Hired`).
8. **`Activity`** — Sanitized audit feed (never stores passwords, tokens, API keys, or resume contents).
9. **`Feedback`** — Recruiter product feedback persisted in MongoDB.

## Security & Trust Boundaries

- **Authentication**: JWT signed server-side and set in an `httpOnly`, `sameSite: 'lax'` cookie (`secure` in production). No tokens are stored in `localStorage`.
- **Public vs. Recruiter Endpoints**: Public `GET /api/jobs` returns only `Active` jobs. Candidate documents, notes, evaluations, interviews, offers, dashboard KPIs, and analytics require authentication. Public application status lookup requires the non-guessable `referenceCode` paired with either the applicant email or the opaque `statusToken`.
- **File Uploads**: Stored outside public static directories using UUID filenames (`server/uploads/`). Validated by extension, MIME type, size limit, and file magic bytes (`%PDF-`, `PK\x03\x04`). Downloads require authentication and set `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`.
- **Project ZIP Safety**: Stream-inspected via `yauzl` without extracting to disk or executing code. Rejects path traversal (`..`, absolute paths), symlinks, >300 entries, and >25 MB uncompressed total; skips binary and secret files (`.env`, `*.pem`, `*.key`, `id_rsa`, `credentials.json`).
- **AI Transparency**: `GROQ_API_KEY` stays strictly server-side. Without it, deterministic resume text extraction, skill matching, and funnel drop-off math continue to work while LLM narrative and chat endpoints return explicit unavailable states (`503` for assistant) rather than fabricated AI output.
