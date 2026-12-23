import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileBadge2,
  RefreshCw,
  Search,
  ShieldCheck,
  Video,
} from 'lucide-react';
import { api, ApiError } from '../services/api';
import { formatDate, formatDateTime, formatTime } from '../utils/format';
import { StatusBadge } from '../components/common/StatusBadge';
import { ErrorBanner } from '../components/common/StateViews';

interface CandidateInterview {
  _id: string;
  round: string;
  interviewerName: string;
  startAt: string;
  endAt: string;
  timezone: string;
  status: string;
  meetingLink?: string;
}

interface CandidateOfferSummary {
  _id: string;
  status: string;
  issuedAt: string;
  expiresAt: string;
  joiningDate: string;
}

interface LookupResult {
  referenceCode: string;
  candidateName?: string;
  jobTitle: string;
  department: string;
  location: string;
  currentStage: string;
  submittedAt: string;
  updatedAt: string;
  timeline: Array<{ stage: string; changedAt: string }>;
  interviews?: CandidateInterview[];
  offers?: CandidateOfferSummary[];
}

export function ApplicationStatusPage() {
  const [params] = useSearchParams();
  const [reference, setReference] = useState(params.get('ref') || '');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState(params.get('token') || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<LookupResult | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const performLookup = async (refVal: string, emailVal: string, tokenVal: string) => {
    setError('');
    if (!refVal.trim()) {
      setError('Please enter your application reference code.');
      return;
    }
    if (!emailVal.trim() && !tokenVal.trim()) {
      setError('Enter either the email used to apply or your private status token.');
      return;
    }
    setLoading(true);
    try {
      const query = new URLSearchParams();
      if (tokenVal.trim()) query.set('token', tokenVal.trim());
      else query.set('email', emailVal.trim());
      const data = await api.get<{ status: LookupResult }>(
        `/applications/${encodeURIComponent(refVal.trim())}/status?${query.toString()}`
      );
      setResult(data.status);
    } catch (err) {
      setResult(null);
      setError(
        err instanceof ApiError ? err.message : 'Unable to look up your application right now.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const refParam = params.get('ref');
    const tokenParam = params.get('token');
    if (refParam && tokenParam) {
      void performLookup(refParam, '', tokenParam);
    }
  }, [params]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void performLookup(reference, email, token);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  const interviews = result?.interviews || [];
  const offers = result?.offers || [];

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#1677E8]">
          <ShieldCheck className="h-3.5 w-3.5" /> Private Status & Interview Tracker
        </span>
        <h1 className="mt-3 text-3xl font-bold text-[#172033]">Track your application</h1>
        <p className="mt-2 text-sm text-[#64748B]">
          Enter your reference code together with your email address or status token to check your
          latest stage and join any scheduled interviews.
        </p>
      </div>

      <div className="card p-6 sm:p-7">
        {error && (
          <div className="mb-4">
            <ErrorBanner message={error} />
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="lookup-ref" className="label">Reference code *</label>
            <input
              id="lookup-ref"
              type="text"
              className="input font-mono"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="AR360-20261222-XXXXXXXX"
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="lookup-email" className="label">Email used to apply</label>
              <input
                id="lookup-email"
                type="email"
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>
            <div>
              <label htmlFor="lookup-token" className="label">Or private status token</label>
              <input
                id="lookup-token"
                type="text"
                className="input font-mono text-xs"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Token shown on submission"
              />
            </div>
          </div>

          <button type="submit" disabled={loading} className="btn-primary w-full">
            <Search className="h-4 w-4" />
            {loading ? 'Checking status...' : 'Check Application Status'}
          </button>
        </form>
      </div>

      {result && (
        <div className="card p-6 sm:p-7 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EEF2F7] pb-4">
            <div>
              <p className="font-mono text-xs font-semibold text-[#64748B]">{result.referenceCode}</p>
              <h2 className="mt-1 text-xl font-bold text-[#172033]">{result.jobTitle}</h2>
              <p className="text-sm text-[#64748B]">
                {result.candidateName ? `${result.candidateName} • ` : ''}
                {result.department} {result.location ? `• ${result.location}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge status={result.currentStage} className="!px-3 !py-1 !text-sm" />
              <button
                type="button"
                onClick={() => void performLookup(reference, email, token)}
                disabled={loading}
                className="rounded-lg border border-[#DCE4F0] p-1.5 text-[#475569] hover:bg-[#F3F6FB]"
                title="Refresh application status"
                aria-label="Refresh status"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Scheduled Interviews & Join Meeting Links */}
          <div className="space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#172033]">
              <CalendarClock className="h-4 w-4 text-[#1677E8]" />
              Scheduled Interviews
            </h3>
            {interviews.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#DCE4F0] bg-[#FAFBFD] px-4 py-3 text-xs text-[#64748B]">
                No interviews are scheduled yet. When a recruiter schedules an interview, the date,
                time, and meeting join link will appear right here.
              </p>
            ) : (
              <div className="space-y-3">
                {interviews.map((iv) => {
                  const isActive = iv.status === 'Scheduled' || iv.status === 'Rescheduled';
                  return (
                    <div
                      key={iv._id}
                      className="rounded-xl border border-[#DCE4F0] bg-[#F8FAFD] p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-[#172033]">{iv.round} Interview</p>
                          <p className="text-xs text-[#475569] mt-0.5">
                            {formatDate(iv.startAt)} • {formatTime(iv.startAt)} – {formatTime(iv.endAt)} ({iv.timezone})
                          </p>
                          <p className="text-xs text-[#64748B] mt-0.5">
                            Interviewer: {iv.interviewerName}
                          </p>
                        </div>
                        <StatusBadge status={iv.status} />
                      </div>

                      {isActive && iv.meetingLink ? (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <a
                            href={iv.meetingLink}
                            target="_blank"
                            rel="noreferrer"
                            className="btn-primary !py-2 !px-3.5 text-xs"
                          >
                            <Video className="h-3.5 w-3.5" />
                            Join Meeting
                            <ExternalLink className="h-3 w-3" />
                          </a>
                          <button
                            type="button"
                            onClick={() => void handleCopy(iv._id, iv.meetingLink!)}
                            className="btn-secondary !py-2 !px-3 text-xs"
                          >
                            {copiedId === iv._id ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                                Copied Link
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" />
                                Copy Meeting Link
                              </>
                            )}
                          </button>
                        </div>
                      ) : isActive ? (
                        <p className="text-xs text-[#64748B] italic">
                          Meeting link has not been posted yet. Check back before your scheduled time
                          or reach out to your recruiter.
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Offer Status Summary (if sent/decided) */}
          {offers.length > 0 && (
            <div className="space-y-3 border-t border-[#EEF2F7] pt-4">
              <h3 className="flex items-center gap-2 text-sm font-bold text-[#172033]">
                <FileBadge2 className="h-4 w-4 text-violet-600" />
                Offer Update
              </h3>
              {offers.map((offer) => (
                <div
                  key={offer._id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EEF2F7] bg-[#FAFBFD] px-4 py-3 text-xs"
                >
                  <div className="space-y-0.5 text-[#475569]">
                    <p>
                      Issued: <strong className="text-[#172033]">{formatDate(offer.issuedAt)}</strong> •
                      Expires: <strong className="text-[#172033]">{formatDate(offer.expiresAt)}</strong>
                    </p>
                    <p>Proposed joining date: {formatDate(offer.joiningDate)}</p>
                  </div>
                  <StatusBadge status={offer.status} />
                </div>
              ))}
            </div>
          )}

          <div className="border-t border-[#EEF2F7] pt-4">
            <h3 className="text-sm font-bold text-[#172033] mb-3">Application timeline</h3>
            <ol className="space-y-3">
              {result.timeline.map((step, idx) => (
                <li key={`${step.stage}-${idx}`} className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#1677E8]" />
                  <div>
                    <p className="text-sm font-semibold text-[#172033]">{step.stage}</p>
                    <p className="text-xs text-[#64748B]">{formatDateTime(step.changedAt)}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </div>
  );
}
