import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Calendar,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  List,
  Mail,
  MessageSquare,
  Pencil,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import { api, ApiError } from '../services/api';
import type {
  Application,
  Candidate,
  EmailNotificationResult,
  EmailStatus,
  Interview,
  InterviewRound,
  InterviewStatus,
  Job,
} from '../types';
import { buildInterviewEmailPreview } from '../utils/emailTemplates';
import { formatDate, formatTime, toLocalDateKey, toLocalDateTimeInput } from '../utils/format';
import { StatusBadge } from '../components/common/StatusBadge';
import { EmptyState, ErrorBanner, SkeletonCard } from '../components/common/StateViews';

const ROUNDS: InterviewRound[] = ['Screening', 'Technical', 'HR', 'Managerial', 'Final'];
const RECOMMENDATIONS = ['Strong Hire', 'Hire', 'Neutral', 'No Hire', 'Strong No Hire'];

export function InterviewsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [interviews, setInterviews] = useState<Interview[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [statusFilter, setStatusFilter] = useState('All');
  const [monthCursor, setMonthCursor] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Schedule / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Interview | null>(null);
  const [applicationId, setApplicationId] = useState('');
  const [round, setRound] = useState<InterviewRound>('Technical');
  const [interviewerName, setInterviewerName] = useState('');
  const [interviewerEmail, setInterviewerEmail] = useState('');
  const [startAt, setStartAt] = useState('');
  const [endAt, setEndAt] = useState('');
  const [timezone, setTimezone] = useState(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
  const [meetingLink, setMeetingLink] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Email invite preview state
  const [emailStatus, setEmailStatus] = useState<EmailStatus | null>(null);
  const [notifyCandidate, setNotifyCandidate] = useState(true);
  const [emailSubject, setEmailSubject] = useState('');
  const [emailMessage, setEmailMessage] = useState('');
  const [emailEdited, setEmailEdited] = useState(false);
  const [emailNotice, setEmailNotice] = useState<{
    message: string;
    copyText?: string;
  } | null>(null);

  // Feedback Modal
  const [feedbackTarget, setFeedbackTarget] = useState<Interview | null>(null);
  const [fbRating, setFbRating] = useState('4');
  const [fbRecommendation, setFbRecommendation] = useState('Hire');
  const [fbComments, setFbComments] = useState('');
  const [fbSaving, setFbSaving] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const q = statusFilter !== 'All' ? `?status=${encodeURIComponent(statusFilter)}` : '';
      const [intRes, appRes] = await Promise.all([
        api.get<{ interviews: Interview[] }>(`/interviews${q}`),
        api.get<{ applications: Application[] }>('/applications?limit=200'),
      ]);
      setInterviews(intRes.interviews);
      setApplications(appRes.applications);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load interviews.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void loadAll();
    void api
      .get<EmailStatus>('/email/status')
      .then((res) => setEmailStatus(res))
      .catch(() => {});
  }, [loadAll]);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      const presetApp = searchParams.get('applicationId') || '';
      openSchedule(presetApp);
      searchParams.delete('new');
      searchParams.delete('applicationId');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const selectedApp = useMemo(() => {
    if (editing) return editing.application;
    return applications.find((a) => a._id === applicationId) || null;
  }, [editing, applications, applicationId]);

  const regenerateInvitePreview = useCallback(() => {
    if (!modalOpen) return;
    const cand =
      selectedApp && typeof selectedApp.candidate === 'object'
        ? (selectedApp.candidate as Candidate)
        : null;
    const job =
      selectedApp && typeof selectedApp.job === 'object' ? (selectedApp.job as Job) : null;
    const draft = buildInterviewEmailPreview({
      candidateName: cand?.fullName,
      jobTitle: job?.title,
      round,
      startAt,
      endAt,
      timezone: timezone || 'UTC',
      interviewerName: interviewerName.trim() || 'Interviewer',
      meetingLink,
      referenceCode: selectedApp?.referenceCode || '',
      isReschedule: Boolean(editing),
    });
    setEmailSubject(draft.subject);
    setEmailMessage(draft.message);
  }, [modalOpen, selectedApp, round, startAt, endAt, timezone, interviewerName, meetingLink, editing]);

  useEffect(() => {
    if (modalOpen && !emailEdited) {
      regenerateInvitePreview();
    }
  }, [modalOpen, emailEdited, regenerateInvitePreview]);

  const openSchedule = (presetAppId = '') => {
    setEditing(null);
    setApplicationId(presetAppId);
    setRound('Technical');
    setInterviewerName('');
    setInterviewerEmail('');
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    tomorrow.setHours(10, 0, 0, 0);
    const tomorrowEnd = new Date(tomorrow.getTime() + 60 * 60 * 1000);
    setStartAt(toLocalDateTimeInput(tomorrow));
    setEndAt(toLocalDateTimeInput(tomorrowEnd));
    setMeetingLink('');
    setNotes('');
    setFormError('');
    setNotifyCandidate(true);
    setEmailEdited(false);
    setModalOpen(true);
  };

  const openEdit = (iv: Interview) => {
    setEditing(iv);
    setApplicationId(iv.application?._id || '');
    setRound(iv.round);
    setInterviewerName(iv.interviewerName);
    setInterviewerEmail(iv.interviewerEmail);
    setStartAt(toLocalDateTimeInput(iv.startAt));
    setEndAt(toLocalDateTimeInput(iv.endAt));
    setTimezone(iv.timezone || 'UTC');
    setMeetingLink(iv.meetingLink || '');
    setNotes(iv.notes || '');
    setFormError('');
    setNotifyCandidate(true);
    setEmailEdited(false);
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    setEmailNotice(null);
    const startDate = new Date(startAt);
    const endDate = new Date(endAt);

    if (!editing && !applicationId) {
      setFormError('Please select a candidate application.');
      return;
    }
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      setFormError('Please enter valid start and end date/time values.');
      return;
    }
    if (endDate <= startDate) {
      setFormError('End time must be after start time.');
      return;
    }
    if (!editing && startDate < new Date()) {
      setFormError('Cannot schedule an interview in the past.');
      return;
    }

    setSaving(true);
    try {
      let emailRes: EmailNotificationResult | null | undefined = null;
      const sentSubject = emailSubject;
      const sentMessage = emailMessage;

      if (editing) {
        const res = await api.patch<{
          interview: Interview;
          emailNotification?: EmailNotificationResult | null;
        }>(`/interviews/${editing._id}`, {
          round,
          interviewerName: interviewerName.trim(),
          interviewerEmail: interviewerEmail.trim(),
          startAt: startDate.toISOString(),
          endAt: endDate.toISOString(),
          timezone: timezone.trim() || 'UTC',
          meetingLink: meetingLink.trim(),
          notes: notes.trim(),
          notifyCandidate,
          emailSubject: notifyCandidate ? emailSubject.trim() : '',
          emailMessage: notifyCandidate ? emailMessage.trim() : '',
        });
        emailRes = res.emailNotification;
      } else {
        const res = await api.post<{
          interview: Interview;
          emailNotification?: EmailNotificationResult | null;
        }>('/interviews', {
          applicationId,
          round,
          interviewerName: interviewerName.trim(),
          interviewerEmail: interviewerEmail.trim(),
          startAt: startDate.toISOString(),
          endAt: endDate.toISOString(),
          timezone: timezone.trim() || 'UTC',
          meetingLink: meetingLink.trim(),
          notes: notes.trim(),
          notifyCandidate,
          emailSubject: notifyCandidate ? emailSubject.trim() : '',
          emailMessage: notifyCandidate ? emailMessage.trim() : '',
        });
        emailRes = res.emailNotification;
      }

      setModalOpen(false);
      if (emailRes?.sent) {
        showToast(
          editing
            ? `Interview updated and invite emailed to ${emailRes.recipient || 'candidate'}.`
            : `Interview scheduled and invite emailed to ${emailRes.recipient || 'candidate'}.`
        );
      } else if (notifyCandidate && emailRes && !emailRes.sent) {
        showToast(editing ? 'Interview updated.' : 'Interview scheduled.');
        setEmailNotice({
          message: `Interview saved, but email invite was not sent: ${emailRes.reason || 'SMTP unavailable.'}`,
          copyText: `Subject: ${sentSubject}\n\n${sentMessage}`,
        });
      } else {
        showToast(editing ? 'Interview updated.' : 'Interview scheduled successfully.');
      }
      void loadAll();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Failed to save interview.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusUpdate = async (iv: Interview, status: InterviewStatus) => {
    try {
      await api.patch(`/interviews/${iv._id}/status`, { status });
      showToast(`Interview marked as ${status}.`);
      void loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update status.');
    }
  };

  const openFeedback = (iv: Interview) => {
    setFeedbackTarget(iv);
    setFbRating(String(iv.feedback?.rating ?? 4));
    setFbRecommendation(iv.feedback?.recommendation || 'Hire');
    setFbComments(iv.feedback?.comments || '');
  };

  const handleFeedbackSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!feedbackTarget) return;
    setFbSaving(true);
    try {
      await api.post(`/interviews/${feedbackTarget._id}/feedback`, {
        rating: Number(fbRating),
        recommendation: fbRecommendation,
        comments: fbComments.trim(),
      });
      setFeedbackTarget(null);
      showToast('Interview feedback saved.');
      void loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save feedback.');
    } finally {
      setFbSaving(false);
    }
  };

  // Build calendar grid for current monthCursor (local timezone)
  const calendarDays = useMemo(() => {
    const year = monthCursor.getFullYear();
    const month = monthCursor.getMonth();
    const firstDayOfWeek = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ day: number | null; isoKey?: string; items: Interview[] }> = [];
    for (let i = 0; i < firstDayOfWeek; i += 1) {
      cells.push({ day: null, items: [] });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const isoKey = toLocalDateKey(new Date(year, month, d));
      const items = interviews.filter((iv) => toLocalDateKey(iv.startAt) === isoKey);
      cells.push({ day: d, isoKey, items });
    }
    return cells;
  }, [monthCursor, interviews]);

  const eligibleApps = applications.filter((a) => !['Rejected', 'Withdrawn'].includes(a.stage));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#172033]">Interviews</h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Schedule rounds, detect interviewer overlaps, and record structured feedback.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-[#DCE4F0] bg-white p-1">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                viewMode === 'list' ? 'bg-[#EFF6FF] text-[#1677E8]' : 'text-[#64748B]'
              }`}
            >
              <List className="h-3.5 w-3.5" /> List
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                viewMode === 'calendar' ? 'bg-[#EFF6FF] text-[#1677E8]' : 'text-[#64748B]'
              }`}
            >
              <Calendar className="h-3.5 w-3.5" /> Calendar
            </button>
          </div>
          <button type="button" onClick={() => openSchedule()} className="btn-primary">
            <Plus className="h-4 w-4" />
            Schedule Interview
          </button>
        </div>
      </div>

      {toast && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-700">
          {toast}
        </div>
      )}
      {emailNotice && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <span>{emailNotice.message}</span>
          {emailNotice.copyText && (
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(emailNotice.copyText!);
                  showToast('Candidate email invite copied to clipboard.');
                } catch {
                  // ignore
                }
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1 font-semibold text-amber-900 hover:bg-amber-100"
            >
              <Copy className="h-3 w-3" /> Copy Message
            </button>
          )}
        </div>
      )}
      {error && <ErrorBanner message={error} onRetry={loadAll} />}

      <div className="flex flex-wrap gap-2">
        {(['All', 'Scheduled', 'Rescheduled', 'Completed', 'Cancelled', 'No-show'] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatusFilter(s)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              statusFilter === s
                ? 'bg-[#EFF6FF] text-[#1677E8]'
                : 'bg-white border border-[#E6ECF5] text-[#64748B] hover:text-[#172033]'
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {loading ? (
        <SkeletonCard className="h-80" />
      ) : viewMode === 'calendar' ? (
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-[#172033]">
              {monthCursor.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  setMonthCursor(new Date(monthCursor.getFullYear(), monthCursor.getMonth() - 1, 1))
                }
                className="rounded-lg border border-[#DCE4F0] p-1.5 hover:bg-[#F3F6FB]"
                aria-label="Previous month"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setMonthCursor(new Date(monthCursor.getFullYear(), monthCursor.getMonth() + 1, 1))
                }
                className="rounded-lg border border-[#DCE4F0] p-1.5 hover:bg-[#F3F6FB]"
                aria-label="Next month"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-[#64748B] mb-2">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="py-1">{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {calendarDays.map((cell, idx) => (
              <div
                key={idx}
                className={`min-h-[92px] rounded-xl border p-2 text-xs ${
                  cell.day ? 'border-[#EEF2F7] bg-white' : 'border-transparent bg-[#F8FAFD]'
                }`}
              >
                {cell.day && <p className="font-semibold text-[#475569] mb-1">{cell.day}</p>}
                <div className="space-y-1">
                  {cell.items.map((iv) => {
                    const cand =
                      typeof iv.application?.candidate === 'object'
                        ? iv.application.candidate
                        : null;
                    return (
                      <button
                        key={iv._id}
                        type="button"
                        onClick={() => openEdit(iv)}
                        className="w-full truncate rounded-md bg-[#EFF6FF] px-1.5 py-1 text-left text-[10px] font-semibold text-[#1677E8] hover:bg-[#DBEAFE]"
                      >
                        {formatTime(iv.startAt)} {cand?.fullName || iv.round}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : interviews.length === 0 ? (
        <EmptyState
          title="No interviews scheduled"
          description="Schedule an interview for any active application. Meeting links are entered manually in this MVP."
          icon={<CalendarClock className="h-6 w-6" />}
          action={
            <button type="button" onClick={() => openSchedule()} className="btn-primary">
              <Plus className="h-4 w-4" />
              Schedule Interview
            </button>
          }
        />
      ) : (
        <div className="space-y-3">
          {interviews.map((iv) => {
            const cand =
              typeof iv.application?.candidate === 'object'
                ? (iv.application.candidate as Candidate)
                : null;
            const job =
              typeof iv.application?.job === 'object' ? (iv.application.job as Job) : null;
            return (
              <div key={iv._id} className="card p-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-base font-bold text-[#172033]">
                      {cand?.fullName || 'Candidate'} — {iv.round}
                    </h2>
                    <StatusBadge status={iv.status} />
                  </div>
                  <p className="text-sm text-[#475569]">
                    {job?.title || 'Job'} • {formatDate(iv.startAt)} •{' '}
                    {formatTime(iv.startAt)} – {formatTime(iv.endAt)} ({iv.timezone})
                  </p>
                  <p className="text-xs text-[#64748B]">
                    Interviewer: {iv.interviewerName} ({iv.interviewerEmail})
                  </p>
                  {iv.meetingLink && (
                    <a
                      href={iv.meetingLink}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#1677E8] hover:underline"
                    >
                      Join meeting link <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  {iv.feedback && (
                    <p className="mt-1 rounded-lg bg-emerald-50 border border-emerald-200 inline-block px-2.5 py-1 text-xs text-emerald-800">
                      Feedback: <strong>{iv.feedback.rating}/5</strong> • {iv.feedback.recommendation}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(iv.status === 'Scheduled' || iv.status === 'Rescheduled') && (
                    <button
                      type="button"
                      onClick={async () => {
                        const refCode = iv.application?.referenceCode || '';
                        const trackerUrl = refCode
                          ? `${window.location.origin}/application-status?ref=${encodeURIComponent(refCode)}`
                          : `${window.location.origin}/application-status`;
                        const lines = [
                          `Hi ${cand?.fullName || 'there'},`,
                          '',
                          `Your ${iv.round} interview for ${job?.title || 'the role'} is scheduled:`,
                          `• Date & Time: ${formatDate(iv.startAt)}, ${formatTime(iv.startAt)} – ${formatTime(iv.endAt)} (${iv.timezone})`,
                          `• Interviewer: ${iv.interviewerName}`,
                          iv.meetingLink ? `• Meeting Link: ${iv.meetingLink}` : null,
                          refCode ? `• Application Reference: ${refCode}` : null,
                          `• Track Status & Join Link: ${trackerUrl}`,
                        ]
                          .filter((x) => x !== null)
                          .join('\n');
                        try {
                          await navigator.clipboard.writeText(lines);
                          showToast('Candidate interview invite copied to clipboard.');
                        } catch {
                          showToast('Unable to access clipboard automatically.');
                        }
                      }}
                      className="btn-secondary !py-1.5 !px-3 text-xs"
                    >
                      <Copy className="h-3.5 w-3.5" /> Copy Candidate Invite
                    </button>
                  )}
                  <button type="button" onClick={() => openEdit(iv)} className="btn-secondary !py-1.5 !px-3 text-xs">
                    <Pencil className="h-3.5 w-3.5" /> Edit / Reschedule
                  </button>
                  <button type="button" onClick={() => openFeedback(iv)} className="btn-secondary !py-1.5 !px-3 text-xs">
                    <MessageSquare className="h-3.5 w-3.5" /> {iv.feedback ? 'Update Feedback' : 'Add Feedback'}
                  </button>
                  {iv.status !== 'Cancelled' && iv.status !== 'Completed' && (
                    <button
                      type="button"
                      onClick={() => handleStatusUpdate(iv, 'Cancelled')}
                      className="btn-danger !py-1.5 !px-3 text-xs"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Schedule / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#172033]/40 p-4">
          <div className="card w-full max-w-xl max-h-[92vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between border-b border-[#EEF2F7] pb-4">
              <h2 className="text-lg font-bold text-[#172033]">
                {editing ? 'Reschedule / Edit Interview' : 'Schedule Interview'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg p-1 text-[#64748B] hover:bg-[#F3F6FB]">
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && <div className="mt-4"><ErrorBanner message={formError} /></div>}

            <form onSubmit={handleSave} className="mt-4 space-y-4">
              {!editing && (
                <div>
                  <label htmlFor="iv-app" className="label">Candidate / Application *</label>
                  <select
                    id="iv-app"
                    className="input"
                    value={applicationId}
                    onChange={(e) => setApplicationId(e.target.value)}
                    required
                  >
                    <option value="">Select an application...</option>
                    {eligibleApps.map((a) => {
                      const c = a.candidate as Candidate;
                      const j = a.job as Job;
                      return (
                        <option key={a._id} value={a._id}>
                          {c?.fullName || 'Candidate'} — {j?.title || 'Job'} ({a.stage})
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="iv-round" className="label">Interview round *</label>
                  <select
                    id="iv-round"
                    className="input"
                    value={round}
                    onChange={(e) => setRound(e.target.value as InterviewRound)}
                  >
                    {ROUNDS.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="iv-tz" className="label">Timezone</label>
                  <input
                    id="iv-tz"
                    type="text"
                    className="input"
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="iv-name" className="label">Interviewer name *</label>
                  <input
                    id="iv-name"
                    type="text"
                    className="input"
                    value={interviewerName}
                    onChange={(e) => setInterviewerName(e.target.value)}
                    placeholder="John Doe"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="iv-email" className="label">Interviewer email *</label>
                  <input
                    id="iv-email"
                    type="email"
                    className="input"
                    value={interviewerEmail}
                    onChange={(e) => setInterviewerEmail(e.target.value)}
                    placeholder="john@company.com"
                    required
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="iv-start" className="label">Start date & time *</label>
                  <input
                    id="iv-start"
                    type="datetime-local"
                    className="input"
                    value={startAt}
                    onChange={(e) => setStartAt(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label htmlFor="iv-end" className="label">End date & time *</label>
                  <input
                    id="iv-end"
                    type="datetime-local"
                    className="input"
                    value={endAt}
                    onChange={(e) => setEndAt(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div>
                <label htmlFor="iv-link" className="label">Meeting link (manual, optional)</label>
                <input
                  id="iv-link"
                  type="url"
                  className="input"
                  value={meetingLink}
                  onChange={(e) => setMeetingLink(e.target.value)}
                  placeholder="https://meet.google.com/..."
                />
              </div>

              <div>
                <label htmlFor="iv-notes" className="label">Internal notes (recruiter-only, optional)</label>
                <textarea
                  id="iv-notes"
                  rows={2}
                  className="input"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <div className="rounded-xl border border-[#DCE4F0] bg-[#F8FAFD] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#172033] cursor-pointer">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-[#CBD5E1] text-[#1677E8]"
                      checked={notifyCandidate}
                      onChange={(e) => setNotifyCandidate(e.target.checked)}
                    />
                    <Mail className="h-3.5 w-3.5 text-[#1677E8]" />
                    Send interview invitation email to candidate
                  </label>
                  {emailStatus && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        emailStatus.configured
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}
                    >
                      {emailStatus.configured ? 'SMTP Ready' : 'SMTP Not Set'}
                    </span>
                  )}
                </div>

                {notifyCandidate && (
                  <div className="space-y-2.5">
                    {!emailStatus?.configured && emailStatus !== null && (
                      <p className="text-[11px] text-amber-800">
                        Configure SMTP in <Link to="/settings" className="underline font-semibold">Settings</Link> / <code className="font-mono">server/.env</code> to deliver automatically. You can review or edit this message below.
                      </p>
                    )}
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-[#64748B]">
                        Recipient:{' '}
                        <strong>
                          {selectedApp && typeof selectedApp.candidate === 'object'
                            ? selectedApp.candidate.email
                            : 'Select a candidate above'}
                        </strong>
                      </span>
                      {emailEdited && (
                        <button
                          type="button"
                          onClick={() => {
                            setEmailEdited(false);
                            regenerateInvitePreview();
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1677E8] hover:underline"
                        >
                          <RotateCcw className="h-3 w-3" /> Reset template
                        </button>
                      )}
                    </div>
                    <div>
                      <label htmlFor="iv-email-subject" className="label">Email subject</label>
                      <input
                        id="iv-email-subject"
                        type="text"
                        className="input text-xs"
                        value={emailSubject}
                        onChange={(e) => {
                          setEmailEdited(true);
                          setEmailSubject(e.target.value);
                        }}
                      />
                    </div>
                    <div>
                      <label htmlFor="iv-email-body" className="label">Email message (editable)</label>
                      <textarea
                        id="iv-email-body"
                        rows={8}
                        className="input text-xs leading-relaxed"
                        value={emailMessage}
                        onChange={(e) => {
                          setEmailEdited(true);
                          setEmailMessage(e.target.value);
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 border-t border-[#EEF2F7] pt-4">
                <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
                <button type="submit" disabled={saving} className="btn-primary">
                  {saving ? 'Saving...' : editing ? 'Save Changes' : 'Schedule Interview'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Feedback Modal */}
      {feedbackTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#172033]/40 p-4">
          <div className="card w-full max-w-md p-6">
            <div className="flex items-center justify-between border-b border-[#EEF2F7] pb-3">
              <h2 className="text-lg font-bold text-[#172033]">Interview Feedback</h2>
              <button type="button" onClick={() => setFeedbackTarget(null)} className="rounded-lg p-1 text-[#64748B] hover:bg-[#F3F6FB]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-2 text-xs text-[#64748B]">
              Recruiter-only evaluation; never visible on the public candidate status tracker.
            </p>
            <form onSubmit={handleFeedbackSubmit} className="mt-4 space-y-4">
              <div>
                <label htmlFor="fb-rating" className="label">Rating (1–5)</label>
                <select id="fb-rating" className="input" value={fbRating} onChange={(e) => setFbRating(e.target.value)}>
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>{n} / 5</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="fb-rec" className="label">Recommendation</label>
                <select id="fb-rec" className="input" value={fbRecommendation} onChange={(e) => setFbRecommendation(e.target.value)}>
                  {RECOMMENDATIONS.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="fb-comments" className="label">Comments</label>
                <textarea
                  id="fb-comments"
                  rows={3}
                  className="input"
                  value={fbComments}
                  onChange={(e) => setFbComments(e.target.value)}
                  placeholder="Summarize strengths, concerns, and follow-ups..."
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setFeedbackTarget(null)} className="btn-secondary">Cancel</button>
                <button type="submit" disabled={fbSaving} className="btn-primary">
                  {fbSaving ? 'Saving...' : 'Save Feedback'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
