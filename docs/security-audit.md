# AIRecruit360 — Security Audit Report

**Audit Date:** December 23, 2026  
**Scope:** Backend Express API, MongoDB queries, file uploads/ZIP parsing, auth/cookies, CORS, AI prompt grounding, React client, and npm dependencies.

---

## 1. Security Controls Verified & Remediated

| Control Area | Status | Evidence / Fix |
|---|---|---|
| Hardcoded secrets & credentials | **PASS** | Zero real API keys or DB credentials in source files. Live secrets exist only in gitignored `server/.env`. Simulated test string `'gsk_test_simulated_key'` used only inside `audit.test.js`. |
| Password hashing & data exposure | **PASS** | `bcryptjs` hashing; `passwordHash` and `statusTokenHash` excluded from JSON/queries; `GET /api/applications/:ref/status` omits private notes and evaluations. |
| Auth & session handling | **PASS** | JWT stored in `httpOnly` cookie (`ar360_token`), `COOKIE_SAME_SITE` configurable (`auto`/`lax`/`none`/`strict`), Bearer fallback supported. All private endpoints return `401` when unauthenticated or given invalid/missing-user JWT. |
| NoSQL query-operator injection | **FIXED & PASS** | Phase 8 added strict `typeof === 'string'` + enum allow-list checks on `jobController.js` (`status`, `workMode`, `employmentType`, `department`, `location`, `search`), `candidateController.js` (`stage`, `jobId`, `search`), `interviewController.js` (`status`, `round`, `applicationId`), and `miscController.js` (`category`). Verified `400` in `audit.test.js`. |
| Regex ReDoS mitigation | **PASS** | Search/filter strings passed through `escapeRegex()` before `new RegExp(...)`. |
| XSS & dangerous JS patterns | **PASS** | Zero occurrences of `dangerouslySetInnerHTML` or `eval(` in client/server source code. AI assistant output rendered via safe `MarkdownText` React component (no raw HTML injection). |
| CORS enforcement | **FIXED & PASS** | Blocked origins now return `403 Forbidden` via `AppError` (previously `500`). Verified in `audit.test.js`. |
| Security headers & rate limiting | **PASS** | `helmet` enabled; `express-rate-limit` on auth, public applications, status lookup, and AI endpoints; `app.set('trust proxy', 1)` added for reverse-proxy IP accuracy. |
| Resume & project file uploads | **PASS** | Disk storage outside static directories (`server/uploads/`), extension + magic-byte validation (`%PDF-`, DOCX/ZIP PK signature), authenticated downloads with `X-Content-Type-Options: nosniff`, `req.files` cleanup on error in `errorHandler.js` (zero orphan files verified in `audit.test.js`). |
| Malicious ZIP archive defenses | **PASS** | Static-only inspection with `yauzl` (never executes archive code). Verified rejection of path traversal (`../../etc/passwd`), Unix symlinks (`S_IFLNK`), and entry bombs (`>300` entries). `.env` secret files and binary assets are skipped and never leaked into evaluation JSON (`audit.test.js`). |
| AI data minimization | **PASS** | `askAssistant` sends only aggregate counts and job titles to Groq; zero candidate emails, phone numbers, or resumes are included (`audit.test.js`). |

---

## 2. Dependency Vulnerability Audit (`npm audit`)

Observed pre-fix via read-only `npm audit` (no breaking major upgrades forced during Phase 8):

- **`server`:** 6 advisories (**1 moderate, 1 high, 4 critical**)
  - Affected packages include `mongodb` (pulled via `mongoose@8.9.5`), `zod` (`<4.6.6`), and dev-only `@vitest/mocker` / `tinypool`.
  - Upstream fix paths require **major-version upgrades** (`mongoose@9.13.6`, `zod@4.6.7`, `vitest@5.1.2`).
- **`client`:** 8 advisories (**2 moderate, 4 high, 2 critical**)
  - Affected packages include `react-router` (`<=7.18.2` via `react-router-dom@6.28.2`), `zod` (`<4.6.6`), and dev-only `parse5` / `jsdom` / `vitest`.
  - Upstream fix paths require **major-version upgrades** (`react-router-dom@7.18.8`, `zod@4.6.7`, `vitest@5.1.2`, `jsdom@29.1.1`).

> **Risk Note:** Upgrading `mongoose@9`, `zod@4`, and `react-router-dom@7` introduces breaking API changes and should be scheduled as a dedicated, regression-tested upgrade branch prior to public production launch.

---

## 3. Remaining Security Considerations

1. **CSRF Protection:** Cookie-based auth uses `SameSite` cookies (`lax` by default; `none` + `secure` only when explicitly cross-origin over HTTPS). Adding explicit CSRF tokens is recommended if deployed across untrusted subdomains.
2. **File Storage & Malware Scanning:** Local disk uploads (`server/uploads/`) are suitable for local/demo use. Production deployments should store files in private object storage (S3/R2/GCS) with antivirus scanning.
3. **RBAC Granularity:** Users currently have `recruiter` or `admin` roles, and all authenticated recruiters can view the shared workspace. Multi-tenant organization isolation (`organizationId` scoping) is recommended before SaaS multi-customer deployment.
