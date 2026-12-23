import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../context/AuthContext';
import { LoginPage } from '../pages/LoginPage';
import { PublicJobDetailPage } from '../pages/PublicJobDetailPage';
import { JobsPage } from '../pages/JobsPage';
import { CandidateDetailPage } from '../pages/CandidateDetailPage';
import { InterviewsPage } from '../pages/InterviewsPage';
import { AiInsightsPage } from '../pages/AiInsightsPage';
import { ApplicationStatusPage } from '../pages/ApplicationStatusPage';

function mockFetchJson(routes: Record<string, { status?: number; body: unknown }>) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    const method = (init?.method || 'GET').toUpperCase();
    const key = `${method} ${url.replace(/^.*\/api/, '/api').split('?')[0]}`;
    const match = routes[key] || routes[url.replace(/^.*\/api/, '/api').split('?')[0]];
    if (match) {
      return new Response(JSON.stringify(match.body), {
        status: match.status || 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(
      JSON.stringify({ success: false, message: `Unmocked route: ${key}` }),
      { status: 404, headers: { 'Content-Type': 'application/json' } }
    );
  });
}

describe('AIRecruit360 React UI', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('validates login form before calling the API', async () => {
    const fetchSpy = mockFetchJson({
      'GET /api/auth/session': { status: 200, body: { success: true, data: { authenticated: false, user: null } } },
    });
    vi.stubGlobal('fetch', fetchSpy);

    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/login']}>
        <AuthProvider>
          <LoginPage />
        </AuthProvider>
      </MemoryRouter>
    );

    await user.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /please enter both your email address and password/i
    );
  });

  it('shows empty state on Jobs page and validates Create Job modal', async () => {
    const fetchSpy = mockFetchJson({
      'GET /api/jobs': {
        body: {
          success: true,
          data: { jobs: [], facets: { departments: [], statusSummary: { All: 0, Active: 0, Draft: 0, Closed: 0 } } },
        },
      },
    });
    vi.stubGlobal('fetch', fetchSpy);

    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/jobs']}>
        <JobsPage />
      </MemoryRouter>
    );

    expect(await screen.findByText(/no jobs found/i)).toBeInTheDocument();

    const createButtons = screen.getAllByRole('button', { name: /create job/i });
    await user.click(createButtons[0]);

    await user.type(screen.getByLabelText(/job title/i), 'Q');
    await user.type(screen.getByLabelText(/^department \*/i), 'Eng');
    await user.type(screen.getByLabelText(/^location \*/i), 'Remote');
    await user.type(screen.getByLabelText(/description/i), 'Short text');

    const modalSubmit = screen.getAllByRole('button', { name: /^create job$/i }).at(-1)!;
    await user.click(modalSubmit);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('validates candidate application form on PublicJobDetailPage', async () => {
    const fetchSpy = mockFetchJson({
      'GET /api/jobs/job123': {
        body: {
          success: true,
          data: {
            job: {
              _id: 'job123',
              title: 'Frontend Engineer',
              department: 'Engineering',
              location: 'Remote',
              workMode: 'Remote',
              employmentType: 'Full-time',
              experienceMin: 2,
              experienceMax: 4,
              description: 'Build clean, accessible React UI components for recruitment workflows.',
              requiredSkills: ['React', 'TypeScript'],
              niceToHaveSkills: [],
              openings: 1,
              deadline: null,
              status: 'Active',
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
          },
        },
      },
    });
    vi.stubGlobal('fetch', fetchSpy);

    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/careers/job123']}>
        <Routes>
          <Route path="/careers/:id" element={<PublicJobDetailPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText('Frontend Engineer')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /submit application/i }));

    await waitFor(() => {
      expect(screen.getByText(/full name is required/i)).toBeInTheDocument();
      expect(screen.getByText(/please enter a valid email/i)).toBeInTheDocument();
      expect(screen.getByText(/please upload your resume/i)).toBeInTheDocument();
    });
  });

  it('updates application stage from CandidateDetailPage and lets recruiter edit email message', async () => {
    let stageUpdated = false;
    let submittedPayload: Record<string, unknown> | null = null;
    const fetchSpy = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      const method = (init?.method || 'GET').toUpperCase();
      if (url.includes('/email/status')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: { configured: true, host: 'smtp.test', port: 587, from: 'hr@test', message: 'Ready' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (method === 'PATCH' && url.includes('/applications/app1/stage')) {
        stageUpdated = true;
        submittedPayload = JSON.parse(String(init?.body || '{}'));
        return new Response(
          JSON.stringify({
            success: true,
            data: { emailNotification: { attempted: true, sent: true, configured: true } },
          }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }
        );
      }
      if (url.includes('/candidates/cand1')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              candidate: {
                _id: 'cand1',
                fullName: 'Maya Patel',
                email: 'maya@example.com',
                skills: ['React', 'Node.js'],
                notes: [],
                createdAt: new Date().toISOString(),
              },
              applications: [
                {
                  _id: 'app1',
                  candidate: 'cand1',
                  job: { _id: 'job1', title: 'MERN Engineer', department: 'Eng', location: 'Remote' },
                  referenceCode: 'AR360-20261222-TEST1234',
                  stage: stageUpdated ? 'Shortlisted' : 'Applied',
                  stageHistory: [{ stage: 'Applied', changedAt: new Date().toISOString(), note: 'Submitted' }],
                  submittedAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString(),
                  evaluation: null,
                },
              ],
              interviews: [],
              offers: [],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ success: false, message: 'Not found' }), { status: 404 });
    });
    vi.stubGlobal('fetch', fetchSpy);

    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/candidates/cand1']}>
        <Routes>
          <Route path="/candidates/:id" element={<CandidateDetailPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText('Maya Patel')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(/move to stage/i), 'Shortlisted');

    const bodyInput = await screen.findByLabelText(/email message/i);
    expect((bodyInput as HTMLTextAreaElement).value).toContain('AR360-20261222-TEST1234');
    await user.type(bodyInput, '\nPlease bring your portfolio.');

    await user.click(screen.getByRole('button', { name: /update stage/i }));

    await waitFor(() => {
      expect(stageUpdated).toBe(true);
      expect(submittedPayload?.notifyCandidate).toBe(true);
      expect(String(submittedPayload?.emailMessage)).toContain('Please bring your portfolio.');
      expect(screen.getByText(/application moved to shortlisted/i)).toBeInTheDocument();
    });
  });

  it('validates end time after start time in Interview scheduling modal', async () => {
    const fetchSpy = mockFetchJson({
      'GET /api/interviews': { body: { success: true, data: { interviews: [] } } },
      'GET /api/applications': {
        body: {
          success: true,
          data: {
            applications: [
              {
                _id: 'app1',
                candidate: { _id: 'c1', fullName: 'Maya Patel', email: 'maya@example.com' },
                job: { _id: 'j1', title: 'MERN Engineer' },
                stage: 'Shortlisted',
              },
            ],
          },
        },
      },
    });
    vi.stubGlobal('fetch', fetchSpy);

    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/interviews']}>
        <InterviewsPage />
      </MemoryRouter>
    );

    expect(await screen.findByText(/no interviews scheduled/i)).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: /schedule interview/i })[0]);

    await user.selectOptions(screen.getByLabelText(/candidate \/ application/i), 'app1');
    await user.type(screen.getByLabelText(/interviewer name/i), 'Sam Lee');
    await user.type(screen.getByLabelText(/interviewer email/i), 'sam@example.com');

    const startInput = screen.getByLabelText(/start date & time/i);
    const endInput = screen.getByLabelText(/end date & time/i);
    await user.clear(startInput);
    await user.type(startInput, '2027-06-10T11:00');
    await user.clear(endInput);
    await user.type(endInput, '2027-06-10T10:00');

    await user.click(screen.getAllByRole('button', { name: /schedule interview/i }).at(-1)!);
    expect(await screen.findByText(/end time must be after start time/i)).toBeInTheDocument();
  });

  it('renders formatted assistant answers without raw markdown asterisks in AiInsightsPage', async () => {
    const fetchSpy = mockFetchJson({
      'GET /api/ai/status': {
        body: {
          success: true,
          data: {
            groqConfigured: true,
            deterministicMatchingAvailable: true,
            resumeParsingAvailable: true,
            projectZipInspectionAvailable: true,
            message: 'Groq configured',
          },
        },
      },
      'POST /api/ai/assistant': {
        body: {
          success: true,
          data: {
            answer: 'There are currently **0** applications in Screening.\n\n- Active jobs: **0**',
            model: 'qwen/qwen3.8-27b',
          },
        },
      },
    });
    vi.stubGlobal('fetch', fetchSpy);

    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/ai-insights']}>
        <AiInsightsPage />
      </MemoryRouter>
    );

    await user.click(screen.getByRole('button', { name: /how many applications are currently in screening/i }));

    await waitFor(() => {
      const strongs = document.querySelectorAll('strong');
      const strongTexts = Array.from(strongs).map((el) => el.textContent);
      expect(strongTexts).toContain('0');
      expect(screen.queryByText(/\*\*0\*\*/)).not.toBeInTheDocument();
    });
  });

  it('displays scheduled interview and Join Meeting link on ApplicationStatusPage', async () => {
    const fetchSpy = mockFetchJson({
      'GET /api/applications/AR360-20261223-TEST/status': {
        body: {
          success: true,
          data: {
            status: {
              referenceCode: 'AR360-20261223-TEST',
              candidateName: 'Rahul Gupta',
              jobTitle: 'Machine Learning Engineer',
              department: 'AI',
              location: 'Bengaluru',
              currentStage: 'Interview',
              submittedAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              timeline: [{ stage: 'Applied', changedAt: new Date().toISOString() }],
              interviews: [
                {
                  _id: 'iv1',
                  round: 'Technical',
                  interviewerName: 'Sam Lee',
                  startAt: '2026-12-25T10:00:00.000Z',
                  endAt: '2026-12-25T11:00:00.000Z',
                  timezone: 'Asia/Kolkata',
                  status: 'Scheduled',
                  meetingLink: 'https://meet.google.com/abc-defg-hij',
                },
              ],
              offers: [],
            },
          },
        },
      },
    });
    vi.stubGlobal('fetch', fetchSpy);

    render(
      <MemoryRouter initialEntries={['/application-status?ref=AR360-20261223-TEST&token=tok123']}>
        <ApplicationStatusPage />
      </MemoryRouter>
    );

    expect(await screen.findByText(/technical interview/i)).toBeInTheDocument();
    const joinLink = screen.getByRole('link', { name: /join meeting/i });
    expect(joinLink).toHaveAttribute('href', 'https://meet.google.com/abc-defg-hij');
  });

  it('pre-fills and allows editing interview invitation email in InterviewsPage', async () => {
    let submittedInvite: Record<string, unknown> | null = null;
    const fetchSpy = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      const method = (init?.method || 'GET').toUpperCase();
      if (url.includes('/email/status')) {
        return new Response(
          JSON.stringify({ success: true, data: { configured: true, host: 'smtp', port: 587, from: 'hr@test', message: 'OK' } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (method === 'GET' && url.includes('/interviews')) {
        return new Response(JSON.stringify({ success: true, data: { interviews: [] } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (method === 'GET' && url.includes('/applications')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              applications: [
                {
                  _id: 'app1',
                  referenceCode: 'AR360-20261223-INV1',
                  candidate: { _id: 'c1', fullName: 'Maya Patel', email: 'maya@example.com' },
                  job: { _id: 'j1', title: 'MERN Engineer' },
                  stage: 'Shortlisted',
                },
              ],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (method === 'POST' && url.includes('/interviews')) {
        submittedInvite = JSON.parse(String(init?.body || '{}'));
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              interview: { _id: 'iv-new' },
              emailNotification: { attempted: true, sent: true, configured: true, recipient: 'maya@example.com' },
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ success: false, message: 'Not found' }), { status: 404 });
    });
    vi.stubGlobal('fetch', fetchSpy);

    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/interviews']}>
        <InterviewsPage />
      </MemoryRouter>
    );

    expect(await screen.findByText(/no interviews scheduled/i)).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: /schedule interview/i })[0]);

    await user.selectOptions(screen.getByLabelText(/candidate \/ application/i), 'app1');
    await user.type(screen.getByLabelText(/interviewer name/i), 'Sam Lee');
    await user.type(screen.getByLabelText(/interviewer email/i), 'sam@example.com');
    await user.type(screen.getByLabelText(/meeting link/i), 'https://meet.google.com/xyz-123');

    const bodyField = screen.getByLabelText(/email message/i) as HTMLTextAreaElement;
    expect(bodyField.value).toContain('https://meet.google.com/xyz-123');
    expect(bodyField.value).toContain('AR360-20261223-INV1');

    await user.type(bodyField, '\nJoin 5 mins early.');
    await user.click(screen.getAllByRole('button', { name: /schedule interview/i }).at(-1)!);

    await waitFor(() => {
      expect(submittedInvite).not.toBeNull();
      expect(submittedInvite?.notifyCandidate).toBe(true);
      expect(String(submittedInvite?.emailMessage)).toContain('Join 5 mins early.');
    });
  });
});
