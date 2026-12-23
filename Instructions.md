# AIRecruit360 — AI-Powered Recruitment Management Platform

> **Build specification for an AI coding agent (Antigravity)**
>
> Build a functional, maintainable MERN application for managing the recruitment lifecycle. Treat this README as the product requirements document and implementation guide. Use the images in [`ui-reference/`](./ui-reference/) as visual direction, not as screenshots that must be copied pixel-for-pixel.

---

## 1. Product summary

**AIRecruit360** is a recruitment management platform for organizations. It gives recruiters one place to create job openings, manage candidates and applications, schedule interviews, manage offers, review recruitment analytics, and use AI-assisted resume analysis and candidate-job matching.

The application has two user-facing experiences:

1. **Recruiter portal** — authenticated workspace for managing hiring operations.
2. **Candidate portal** — public-facing experience where candidates can browse published jobs, apply, upload a resume, and track their application status.

The product should feel like a polished modern SaaS application: light background, dark navy text, blue primary actions, subtle borders, rounded cards, restrained shadows, clear status badges, and responsive layouts.

### Problem being solved

Recruitment teams often track jobs, applicants, interview schedules, feedback, and offers across spreadsheets, email, and disconnected tools. This makes it difficult to maintain a reliable view of the hiring pipeline and identify bottlenecks.

AIRecruit360 centralizes those workflows and provides evidence-based AI assistance. AI output is advisory only; recruiters remain responsible for hiring decisions.

### Product principles

- Functional workflows over decorative UI.
- Real MongoDB-backed data; no hardcoded dashboard statistics in the finished app.
- Clear validation and helpful error states.
- Human review of all AI-generated recommendations.
- Secure handling of credentials and candidate files.
- Clean modular code that a developer can explain and maintain.
- Responsive UI for desktop, tablet, and mobile.

---

## 2. Required technology stack

The assessment explicitly requires the MERN stack. These technologies are mandatory:

| Layer | Required technology | Notes |
|---|---|---|
| Database | MongoDB | MongoDB Atlas for hosted development or local MongoDB |
| ODM | Mongoose | Schemas, validation, indexes, queries |
| Backend runtime | Node.js | JavaScript/TypeScript runtime |
| API framework | Express.js | REST API, middleware, routing |
| Frontend | React.js | Component-based UI |
| Build tool | Vite | Frontend development and production build |

### Recommended supporting tools

Use these where helpful, but do not replace the required MERN components:

| Concern | Recommended choice |
|---|---|
| Language | TypeScript for frontend and backend if the agent can keep the setup simple; otherwise JavaScript with JSDoc |
| Styling | Tailwind CSS |
| Icons | Lucide React |
| Routing | React Router |
| API client | Axios or fetch wrapper |
| Server state | TanStack Query (optional) |
| Forms | React Hook Form + Zod (optional) |
| Backend validation | Zod or express-validator |
| Authentication | JWT in secure, HTTP-only cookies; bcrypt for password hashing |
| File upload | Multer with strict size/type limits |
| Resume parsing | A maintained PDF parser and DOCX parser |
| AI | Groq API via server-side integration; never expose the API key to the browser |
| Email | Nodemailer (optional for MVP; do not block core flows if SMTP is unavailable) |
| Testing | Vitest + React Testing Library; Supertest for API tests |
| API inspection | Postman or Bruno |
| Version control | Git and GitHub |

Do not introduce a complex microservice architecture, message broker, Kubernetes, or unnecessary infrastructure for this assessment. A well-structured modular monolith is sufficient.

---

## 3. Visual direction and reference images

See the reference boards:

- [`01-product-overview-and-dashboard.png`](./ui-reference/01-product-overview-and-dashboard.png)
- [`02-dashboard-jobs-candidate-interview-ai.png`](./ui-reference/02-dashboard-jobs-candidate-interview-ai.png)
- [`03-full-module-ui-reference.png`](./ui-reference/03-full-module-ui-reference.png)

These are generated visual references. Use them to understand the intended information hierarchy, navigation, spacing, and visual language. They may contain illustrative names, numbers, or minor text inaccuracies. Do not copy sample metrics or names into production data.

### Global design system

- **App name:** AIRecruit360
- **Primary colour:** saturated blue, approximately `#1677E8` / `#1D76E8`
- **Navy text:** approximately `#172033`
- **Muted text:** approximately `#64748B`
- **Page background:** `#F7F9FC` or white
- **Card background:** white
- **Borders:** very light grey-blue
- **Success:** green
- **Warning:** amber/orange
- **Danger:** red
- **AI accent:** blue-violet, used sparingly
- Use a clean sans-serif font such as Inter.
- Use consistent 8px-based spacing, moderate corner radii, and subtle shadows.
- Use Lucide icons consistently.
- Avoid excessive gradients, glassmorphism, oversized typography, and crowded layouts.
- Provide hover, focus, loading, empty, success, and error states.
- Use accessible labels, keyboard focus states, sufficient contrast, and semantic HTML.

### Main recruiter shell

- Fixed or sticky left sidebar on desktop.
- Main content area with page title, contextual description, and primary action.
- Sidebar items: Dashboard, Jobs, Candidates, Interviews, Offers, Analytics, AI Insights.
- Bottom sidebar items: Settings and Feedback.
- Header: page context, notifications (can be a simple UI in MVP), theme toggle (optional), recruiter profile menu.
- On mobile, collapse sidebar into a drawer or compact navigation.

---

## 4. Main application modules and requirements

### 4.1 Authentication and access

Implement:

- Recruiter registration (or seeded demo recruiter), login, logout, and current-user endpoint.
- Candidate registration/login is optional for the first iteration. A candidate should be able to submit an application through the public application form without needing a full account.
- Role-aware route protection for recruiter-only pages.
- Passwords must be hashed with bcrypt.
- Validate email and password on the server.
- Use secure HTTP-only cookies for JWT if practical. If using bearer tokens, explain the storage trade-off and do not store sensitive data in localStorage.
- Never commit `.env` files or credentials.

### 4.2 Recruiter dashboard

Build the dashboard to closely follow the reference layout.

**Top summary cards**
- Active Jobs
- Candidates in Pipeline
- Interviews This Week

**Main content**
- AI-recommended candidate matches (top 3) with candidate name, applied role, match score, and a link to the candidate/application detail page.
- Recruitment Progress funnel: Applications → Shortlisted → Interviews → Offers → Hires.
- Upcoming Interviews list/calendar strip.
- Recruitment Status summary by stage.
- Recent Activity feed.

**Dashboard behaviour**
- All statistics must be fetched from backend endpoints and calculated from MongoDB records.
- Show loading skeletons while fetching.
- Show a helpful empty state when there is no data.
- Do not display invented percentages or fake live metrics.
- If the database is empty, use zero values and explain how to create a job or add a candidate.
- Add a date range filter to analytics if time permits.

### 4.3 Jobs management

Build a jobs listing page with:

- Search by job title.
- Filters for status, department, and location.
- Table/list with title, department, location, employment type, openings, application count, status, and actions.
- Create Job, Edit Job, View Job, Publish/Close Job, and Delete/Duplicate if time permits.
- Job detail page showing description, requirements, and linked applications.

**Job form fields**
- Title (required)
- Department (required)
- Location (required; support Remote/Hybrid/On-site)
- Employment type (Full-time, Part-time, Contract, Internship)
- Experience range (optional)
- Description (required)
- Required skills (array of strings)
- Nice-to-have skills (array of strings, optional)
- Number of openings (positive integer)
- Application deadline (optional)
- Status (Draft, Active, Closed)

Validate all fields on the server. Do not allow an invalid or past deadline when creating a new active job.

### 4.4 Candidate management

Build a candidate directory with:

- Search by name/email.
- Filter by applied job and application stage.
- Candidate name, email, phone (if supplied), skills, most recent application, and status.
- Candidate detail page with profile, resume link/download, applications, AI evaluation, interview history, recruiter notes, and activity timeline.
- Recruiters can add/edit notes and update an application's stage.
- Do not expose one candidate's private documents to another candidate.

**Important data distinction:** Candidate and Application are separate entities. One candidate can apply for multiple jobs. Store the candidate profile once and create a separate Application document for each job application.

### 4.5 Candidate portal and application submission

Build a public candidate experience:

- Public jobs listing page showing only Active jobs.
- Job detail page.
- Apply form with name, email, phone (optional), LinkedIn/GitHub/portfolio URLs (optional), resume upload (PDF/DOCX), and optional project ZIP.
- Validate file extension, MIME type, and file size on the server.
- Show submission success and a reference/application ID.
- Provide a basic application status lookup using a secure, non-guessable application reference plus email verification or a signed status token. Do not expose all candidate records through a public list endpoint.

### 4.6 Applications and recruitment pipeline

Application stages:

`Applied → Screening → Shortlisted → Interview → Offer → Hired`

Also support terminal outcomes:

`Rejected` and `Withdrawn`

Requirements:

- Recruiter can view all applications and filter by stage/job.
- Recruiter can update stage with a reason/note.
- Stage transitions should be validated.
- Store stage history with timestamp and actor.
- Dashboard funnel counts must be based on applications and their stage history/current stage.
- Avoid counting the same application multiple times in a single funnel stage.

### 4.7 Interview scheduling

Build:

- Interview list and calendar/date view.
- Schedule interview form.
- Candidate/application selector.
- Interview round/type: Screening, Technical, HR, Managerial, Final.
- Date, start time, end time, timezone, interviewer name/email, meeting link, notes.
- Status: Scheduled, Completed, Cancelled, Rescheduled, No-show.
- Edit/reschedule/cancel actions.
- Interview feedback: rating, recommendation, comments (recruiter-only).

Validation:
- Date/time must be valid.
- End time must be after start time.
- Prevent scheduling an interview in the past.
- Detect overlapping interviews for the same interviewer where possible.
- Do not claim calendar-provider integration; meeting links are manually entered in the MVP.

### 4.8 Offers management

Build an offers page with:

- Candidate and application.
- Job title.
- Compensation amount and currency.
- Proposed joining date.
- Offer date and expiry date.
- Status: Draft, Sent, Accepted, Declined, Expired, Withdrawn.
- Recruiter notes.
- Update offer status.

For MVP, offers can be tracked in the platform. Do not implement legal e-signature or claim that an email was sent unless email integration is configured and tested.

### 4.9 Analytics

Build an analytics page with date-range selection and data-backed cards/charts:

- Total applications
- Hiring conversion rate
- Average time to hire (only where dates exist)
- Offer acceptance rate
- Applications by job
- Applications by stage
- Hiring trend over time

Every metric must define its calculation in code or documentation. Handle zero denominators safely. Do not fabricate historical trends when there is insufficient data.

### 4.10 AI Insights

AI features are advisory and must show supporting evidence where possible.

**A. Resume analysis**
- Extract structured resume text and information.
- Identify skills, education, experience, projects, and certifications when present.
- Return a structured report with evidence snippets or source sections where feasible.
- Do not infer protected or sensitive personal characteristics.
- Do not infer age, gender, religion, caste, ethnicity, health, or other sensitive attributes.
- If information is missing, say “Not found” rather than inventing it.

**B. Candidate-job matching**
- Compare candidate skills/experience/projects against job requirements.
- Return a match score and a breakdown of matched/missing skills.
- Use deterministic scoring for the score where possible; use the LLM for explanation, not as an opaque final hiring authority.
- Explain that the score is a job-relevance indicator, not a probability of success or a hiring decision.
- Recruiter must be able to inspect the candidate and override decisions.

**C. Project analysis**
- Optional project ZIP upload.
- Inspect archive entries and source text without executing any candidate code.
- Reject path traversal, symlinks if unsupported, oversized archives, excessive file counts, and suspicious file types.
- Ignore binary files and secrets.
- Summarize project structure, technologies, README quality, tests, and visible code organization.
- Clearly state that static inspection cannot prove code runs correctly.

**D. Recruitment assistant**
- Provide a chat-like interface for questions about the recruiter's recruitment data.
- The backend must fetch relevant database data and pass only the necessary aggregate/context to the AI service.
- Examples: “Which job has the most applications?”, “How many applications are awaiting screening?”, “Summarize the current interview pipeline.”
- Do not allow the LLM to execute arbitrary database queries or generated code.
- If data is unavailable, say so.
- Keep the API key on the server.

**E. Drop-off analysis**
- Calculate stage conversion and drop-off percentages from real application records.
- AI may suggest possible explanations only when supported by available activity data.
- Clearly label unverified explanations as hypotheses.
- Suggested actions can include reminders or reviewing scheduling friction; do not present assumptions as facts.

### 4.11 Recent activity

Create an activity feed for meaningful events:

- Job created/published/closed.
- Application submitted.
- Resume evaluation completed/failed.
- Application stage changed.
- Interview scheduled/rescheduled/cancelled/completed.
- Offer created or status changed.

Store actor, action, entity type, entity ID, human-readable summary, and timestamp. Avoid logging passwords, tokens, resume contents, or API keys.

### 4.12 Settings and feedback

MVP settings:
- Recruiter profile details.
- Change password.
- Organization/company display name (optional).
- Basic preference settings.

Feedback:
- A simple form to submit feedback with category and message.
- Validate and store it, or provide a clear disabled/not-configured state. Do not show a fake “sent” confirmation.

---

## 5. Suggested data model

Use Mongoose models with timestamps and indexes where appropriate. Keep references explicit and use `populate()` selectively.

### User
- `name`
- `email` (unique, normalized)
- `passwordHash`
- `role` (`recruiter` or `admin` if needed)
- `organizationName` (optional)
- `createdAt`, `updatedAt`

### Job
- `title`
- `department`
- `location`
- `workMode` (`On-site`, `Hybrid`, `Remote`)
- `employmentType`
- `experienceMin`, `experienceMax`
- `description`
- `requiredSkills: string[]`
- `niceToHaveSkills: string[]`
- `openings`
- `deadline`
- `status` (`Draft`, `Active`, `Closed`)
- `createdBy: User ObjectId`
- timestamps

### Candidate
- `fullName`
- `email` (normalized; do not assume email alone is a permanent identity if organization tenancy is added)
- `phone`
- `linkedinUrl`
- `githubUrl`
- `portfolioUrl`
- `resumeFile` metadata (stored path/key, original name, MIME, size)
- `skills: string[]`
- `education` (structured array, optional)
- `experience` (structured array, optional)
- timestamps

### Application
- `candidate: Candidate ObjectId`
- `job: Job ObjectId`
- `stage` (`Applied`, `Screening`, `Shortlisted`, `Interview`, `Offer`, `Hired`, `Rejected`, `Withdrawn`)
- `source` (optional)
- `coverLetter` (optional)
- `projectFile` metadata (optional)
- `stageHistory: [{ stage, changedAt, changedBy, note }]`
- `submittedAt`
- timestamps
- Add an index to support candidate/job lookup. Decide whether duplicate applications to the same job should be blocked; recommended: prevent duplicate active applications for the same candidate/job.

### Evaluation
- `application: Application ObjectId`
- `provider` (e.g. Groq)
- `model`
- `status` (`Queued`, `Processing`, `Completed`, `Failed`)
- `resumeSummary`
- `extractedSkills: string[]`
- `matchedSkills: string[]`
- `missingSkills: string[]`
- `matchScore` (0–100; optional until completed)
- `strengths: string[]`
- `gaps: string[]`
- `interviewQuestions: string[]`
- `projectAnalysis` (structured optional object)
- `rawModelOutput` (optional; avoid storing unnecessary personal data)
- `errorMessage` (sanitized)
- timestamps

### Interview
- `application: Application ObjectId`
- `round`
- `interviewerName`
- `interviewerEmail`
- `startAt`
- `endAt`
- `timezone`
- `meetingLink`
- `status`
- `feedback`
- `createdBy: User ObjectId`
- timestamps

### Offer
- `application: Application ObjectId`
- `compensationAmount`
- `currency`
- `joiningDate`
- `issuedAt`
- `expiresAt`
- `status`
- `notes`
- `createdBy: User ObjectId`
- timestamps

### Activity
- `actor: User ObjectId` (nullable for public candidate submission/system event)
- `action`
- `entityType`
- `entityId`
- `summary`
- `metadata` (sanitized, no secrets or document contents)
- `createdAt`

### Feedback
- `user: User ObjectId` (optional)
- `category`
- `message`
- `status`
- timestamps

---

## 6. REST API plan

Use a consistent response shape and status codes. Protect recruiter routes with authentication and authorization middleware.

### Health and authentication

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Health check and database readiness |
| POST | `/api/auth/register` | Recruiter registration (if enabled) |
| POST | `/api/auth/login` | Login |
| POST | `/api/auth/logout` | Logout |
| GET | `/api/auth/me` | Current authenticated user |

### Jobs

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/jobs` | Public active jobs; recruiter may request all with filters |
| POST | `/api/jobs` | Create job (recruiter) |
| GET | `/api/jobs/:id` | Get job detail |
| PATCH | `/api/jobs/:id` | Update job |
| PATCH | `/api/jobs/:id/status` | Publish/close job |
| DELETE | `/api/jobs/:id` | Delete draft or archive/close job safely |

### Candidates and applications

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/applications` | Public candidate application submission (multipart) |
| GET | `/api/candidates` | Recruiter candidate list with filters |
| GET | `/api/candidates/:id` | Candidate detail |
| PATCH | `/api/candidates/:id` | Update candidate contact/profile details |
| GET | `/api/applications` | Recruiter application list with filters |
| GET | `/api/applications/:id` | Application detail |
| PATCH | `/api/applications/:id/stage` | Update application stage and history |
| GET | `/api/applications/:id/status` | Safe public status lookup using a secure token/reference flow |

### Interviews and offers

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/interviews` | List/filter interviews |
| POST | `/api/interviews` | Schedule interview |
| PATCH | `/api/interviews/:id` | Reschedule/update |
| PATCH | `/api/interviews/:id/status` | Update interview status |
| POST | `/api/interviews/:id/feedback` | Add interview feedback |
| GET | `/api/offers` | List offers |
| POST | `/api/offers` | Create offer |
| PATCH | `/api/offers/:id` | Update offer |
| PATCH | `/api/offers/:id/status` | Update offer status |

### Dashboard, analytics, AI and activity

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/dashboard/summary` | KPI cards |
| GET | `/api/dashboard/funnel` | Funnel counts and conversion |
| GET | `/api/dashboard/upcoming-interviews` | Upcoming interview list |
| GET | `/api/dashboard/recent-activity` | Recent events |
| GET | `/api/dashboard/top-matches` | Top candidate-job matches |
| GET | `/api/analytics/overview` | Analytics metrics and chart data |
| POST | `/api/ai/evaluations/:applicationId` | Start/retry evaluation |
| GET | `/api/ai/evaluations/:applicationId` | Read evaluation |
| POST | `/api/ai/assistant` | Ask a data-grounded recruitment question |
| POST | `/api/ai/dropoff-analysis` | Analyse stage conversion/drop-off |
| GET | `/api/activities` | Activity feed |
| POST | `/api/feedback` | Submit feedback |

### API conventions

- Use `201` for successful creation, `200` for reads/updates, `204` only when no response body is needed.
- Use `400` for validation errors, `401` unauthenticated, `403` unauthorized, `404` not found, `409` conflicts, and `500` for unexpected server errors.
- Paginate list endpoints with `page`, `limit`, and optional filters.
- Return consistent JSON, for example:

```json
{
  "success": true,
  "data": {},
  "message": "Job created successfully"
}
```

For errors:

```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [
    {
      "field": "title",
      "message": "Job title is required"
    }
  ]
}
```

Do not return stack traces or secret values to the browser.

---

## 7. Suggested project structure

Prefer a modular monolith. Keep controllers thin and put business logic in services.

```text
AIRecruit360/
├── client/
│   ├── public/
│   ├── src/
│   │   ├── app/
│   │   │   ├── router.tsx
│   │   │   └── providers.tsx
│   │   ├── components/
│   │   │   ├── layout/
│   │   │   ├── common/
│   │   │   ├── dashboard/
│   │   │   ├── jobs/
│   │   │   ├── candidates/
│   │   │   ├── interviews/
│   │   │   └── charts/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── hooks/
│   │   ├── context/
│   │   ├── types/
│   │   ├── utils/
│   │   ├── styles/
│   │   └── main.tsx
│   └── package.json
├── server/
│   ├── src/
│   │   ├── config/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── controllers/
│   │   ├── services/
│   │   │   ├── ai/
│   │   │   ├── resume/
│   │   │   ├── matching/
│   │   │   └── analytics/
│   │   ├── middleware/
│   │   ├── validators/
│   │   ├── utils/
│   │   ├── app.js
│   │   └── server.js
│   └── package.json
├── docs/
│   ├── architecture.md
│   ├── testing.md
│   └── code0-development-log.md
├── .gitignore
├── .env.example
├── package.json
└── README.md
```

If TypeScript is used on the server, use `.ts` files and configure the runtime/build scripts consistently. Do not mix incompatible module systems or leave unused scaffolding.

---

## 8. Security, validation, and error handling

These are required engineering concerns, not optional polish.

### Security

- Hash passwords using bcrypt.
- Keep JWT secret, MongoDB URI, and Groq key in environment variables.
- Never send secrets to the frontend.
- Configure CORS to allow only the intended frontend origin.
- Use Helmet and sensible rate limiting, especially for login and AI endpoints.
- Validate and sanitize all request input.
- Restrict recruiter APIs to authenticated users.
- Do not expose candidate resumes publicly.
- Use safe, non-guessable file names and access-controlled download routes.
- Do not execute uploaded project files.
- Do not log resume contents, passwords, access tokens, or API keys.

### Upload validation

- Accept only PDF/DOCX resumes.
- Apply a reasonable resume size limit (e.g. 5–10 MB).
- Project ZIP is optional and should have a strict limit (e.g. 20–30 MB).
- Validate extension and MIME/content signature where possible.
- Reject path traversal, archive bombs, too many archive entries, and unsupported file types.
- Store files outside the public static directory.
- For local development, use a private upload directory ignored by Git. For deployment, use a private object-storage service if available.

### Error handling

- Add a centralized Express error handler.
- Handle invalid MongoDB ObjectIds.
- Handle duplicate email/application conflicts.
- Handle database connection failure.
- Handle missing/invalid environment variables at startup.
- Handle AI provider timeout, rate limit, malformed JSON, and unavailable service.
- Handle file upload errors and missing files.
- Show useful frontend error messages and retry options.
- Ensure loading states are cleared in both success and failure paths.

---

## 9. Environment variables

Create `.env.example` files and document all variables. Never commit actual secrets.

Example server environment:

```env
NODE_ENV=development
PORT=5000
CLIENT_URL=http://localhost:5173
MONGODB_URI=mongodb://127.0.0.1:27017/airecruit360
JWT_SECRET=replace_with_a_long_random_secret
JWT_EXPIRES_IN=1d
GROQ_API_KEY=
GROQ_MODEL=
UPLOAD_DIR=./uploads
MAX_RESUME_SIZE_MB=10
MAX_PROJECT_ZIP_SIZE_MB=25
SMTP_HOST=
SMTP_PORT=
SMTP_USER=
SMTP_PASSWORD=
SMTP_FROM=
```

Example client environment:

```env
VITE_API_BASE_URL=http://localhost:5000/api
```

Only variables prefixed with `VITE_` are exposed to browser code. Never put server secrets in the client environment.

The application should start without an AI key if AI features are clearly shown as unavailable and the rest of the MERN application continues to work. Do not silently return fake AI results.

---

## 10. Core workflows and acceptance criteria

The application is not complete just because pages render. Verify these workflows end-to-end.

### Workflow A — Recruiter creates a job

1. Recruiter logs in.
2. Opens Jobs.
3. Clicks Create Job.
4. Completes and submits the form.
5. Backend validates and saves the job in MongoDB.
6. Job appears in the jobs table.
7. Dashboard active-job count updates.

**Acceptance:** The saved job remains after page refresh and is retrievable from the API.

### Workflow B — Candidate applies

1. Candidate opens public jobs.
2. Opens an active job.
3. Submits application details and resume.
4. Backend validates fields and file.
5. Candidate and Application records are created/linked in MongoDB.
6. Candidate sees a confirmation and reference.
7. Recruiter sees the application in the dashboard/list.

**Acceptance:** Invalid fields and unsupported/oversized files are rejected with clear messages.

### Workflow C — Recruiter reviews candidate

1. Recruiter opens candidate/application detail.
2. Reviews resume/profile.
3. Starts AI evaluation if configured.
4. Evaluation status changes through Queued/Processing/Completed or Failed.
5. Recruiter can inspect extracted skills, match breakdown, strengths, gaps, and caveats.
6. Recruiter updates application stage.
7. Stage history and recent activity are updated.

**Acceptance:** AI failure does not corrupt the application or block manual recruiter review.

### Workflow D — Recruiter schedules interview

1. Recruiter selects an application.
2. Enters round, interviewer, date/time, and meeting link.
3. Backend validates and stores interview.
4. Interview appears in upcoming interviews and interview list.
5. Recruiter can reschedule/cancel and record feedback.

**Acceptance:** End time must be after start time and past scheduling is rejected.

### Workflow E — Recruiter manages offer

1. Recruiter creates offer for an eligible application.
2. Offer appears in Offers.
3. Recruiter updates status.
4. Application stage can be updated consistently.
5. Activity feed records the event.

**Acceptance:** Invalid compensation/date/status values are rejected.

### Workflow F — Dashboard and analytics

1. Dashboard requests KPI/funnel/interview/activity data.
2. Backend aggregates MongoDB data.
3. UI displays actual values.
4. Empty database shows zero/empty states.
5. Filters update the visible data.

**Acceptance:** No hardcoded demo metrics are presented as live production data.

### Workflow G — AI assistant

1. Recruiter submits a question.
2. Backend identifies supported question/data category.
3. Backend retrieves permitted database facts.
4. AI generates a response grounded in that context.
5. UI displays answer and, where appropriate, data summary.
6. Provider failures show a clear retry/error state.

**Acceptance:** The assistant cannot access arbitrary collections or execute generated database queries.

---

## 11. Testing requirements

Add meaningful automated tests for critical logic and manually verify the full workflows.

### Backend tests

- Auth validation and protected routes.
- Job create/list/update and invalid input.
- Candidate/application submission and duplicate handling.
- Stage transition validation.
- Interview time validation.
- Offer validation.
- Dashboard aggregation with empty and populated data.
- AI service error handling and malformed response handling.
- Upload type and size validation.

### Frontend tests

- Login form validation.
- Job form validation and submission.
- Candidate application form validation.
- Loading, empty, and error states.
- Application stage update interaction.
- Interview scheduling form.

### Manual test checklist

- [ ] Server starts with valid environment variables.
- [ ] Database connection succeeds and failure is handled.
- [ ] Recruiter can log in and log out.
- [ ] Recruiter can create, edit, list, and close a job.
- [ ] Candidate can submit an application.
- [ ] Application appears in recruiter view.
- [ ] Candidate details and resume are accessible only to authorized users.
- [ ] Recruiter can update application stage.
- [ ] Interview can be scheduled, rescheduled, and cancelled.
- [ ] Offer can be created and updated.
- [ ] Dashboard data reflects database changes.
- [ ] AI unavailable/error state is handled.
- [ ] Invalid input and unsupported files are rejected.
- [ ] UI works at desktop and mobile widths.

Document actual test results and any known limitations in `docs/testing.md`.

---

## 12. Code0 usage requirement

The assessment requires the **Code0 VS Code extension**. Use the official extension link supplied in the assessment email and verify its publisher/extension identifier before installation.

Use Code0 during actual development. Do not invent or retrospectively claim activities that were not performed with Code0.

Document 3–5 real activities in `docs/code0-development-log.md` using this template:

```md
## Activity 1 — [Task name]

- Date:
- Code0 prompt/request:
- What Code0 suggested or generated:
- Changes I made after reviewing the suggestion:
- What I independently verified:
- Test or evidence:
- Final outcome:
```

Good activities to document if actually performed:

1. Express API route/controller implementation and validation.
2. Mongoose schema design and MongoDB CRUD integration.
3. React component development and API integration.
4. AI service integration and structured-output/error handling.
5. Debugging, refactoring, or test creation.

For each activity, include a real prompt or concise description, what was accepted/rejected, and the verification performed. The developer must understand and be able to explain all submitted code.

---

## 13. README and repository deliverables

The final GitHub repository must contain:

- Project name and description.
- Features and functionality.
- Technology stack.
- Architecture diagram or explanation.
- Project structure.
- Environment variable documentation.
- Setup and installation instructions.
- Commands to run frontend and backend.
- API overview.
- Screenshots or short demo link.
- Testing instructions and results.
- Known limitations.
- AI development experience and 3–5 genuine Code0 activities.
- `.gitignore` and `.env.example`.

Do not include:
- Real `.env` files.
- API keys or passwords.
- Private candidate resumes or personal data.
- Uploaded ZIPs or generated runtime files.
- Unverified claims about deployment, tests, or AI functionality.

---

## 14. Build order for the coding agent

Implement in this order. Keep the app runnable after each phase.

### Phase 1 — Foundation
- Inspect the repository and existing files before modifying anything.
- Set up client and server.
- Configure linting/formatting if practical.
- Configure MongoDB connection and health endpoint.
- Implement global error handling and environment validation.
- Build the app shell, sidebar, header, routing, and design tokens.

### Phase 2 — Core MERN functionality
- Authentication.
- Job model and CRUD APIs.
- Candidate and Application models.
- Public jobs and application submission.
- Recruiter candidate/application pages.
- Dashboard summary using actual database data.

### Phase 3 — Hiring operations
- Application pipeline and stage history.
- Interview scheduling and feedback.
- Offer management.
- Recent activity.
- Analytics.

### Phase 4 — AI capabilities
- Resume extraction and analysis.
- Candidate-job matching and evidence breakdown.
- Optional project ZIP static analysis.
- AI insights and grounded recruitment assistant.
- Drop-off analysis.

### Phase 5 — Quality and delivery
- Automated and manual tests.
- Security and upload validation review.
- Responsive UI and accessibility pass.
- Add screenshots and demo.
- Complete Code0 log based on real use.
- Final README, known limitations, and public GitHub repository.

**Time-boxing:** Prioritize a complete working core workflow over partially implemented advanced AI features. If time is limited, deliver Jobs → Application → Candidate Review → Interview as a tested end-to-end path, then add AI and analytics.

---

## 15. Instructions to the coding agent

1. Read this README fully before coding.
2. Inspect the current repository and report the existing structure before making destructive changes.
3. Preserve reusable React components where practical, but do not keep the FastAPI/Python or SQLite backend in the final application. The final application backend must be Node.js + Express and the database must be MongoDB.
4. Use the UI reference images as visual guidance. Recreate the layouts with real components; do not embed the reference images as the application UI.
5. Build actual routes, forms, API calls, database models, validations, and error states.
6. Do not use mock arrays as the final data source. Seed data may be provided for local demonstration, but it must be stored in MongoDB and clearly identified as seed/demo data.
7. Do not invent AI output or display fake live analytics.
8. Do not claim Code0 usage on the user's behalf. The user must use Code0 and fill the development log with real evidence.
9. Do not add unnecessary features before the core flows work.
10. After each phase, report:
    - Files created/changed.
    - What works.
    - Commands to run.
    - Tests executed and results.
    - Known issues and next steps.
11. Ask before deleting or overwriting existing user work.
12. Keep the implementation understandable; explain important design decisions and avoid code the developer cannot explain.

### Definition of done

The MVP is ready when a recruiter can log in, create a job, a candidate can apply through the public portal, the recruiter can review the application and update its stage, an interview can be scheduled, and the dashboard reflects the resulting MongoDB data. The app must use React, Express, Node.js, and MongoDB, include validation/error handling, have documented tests and limitations, and contain genuine Code0 development evidence.

---

**AIRecruit360 — Build smarter. Hire better.**
