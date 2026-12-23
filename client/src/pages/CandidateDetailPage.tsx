import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FolderArchive,
  Mail,
  MapPin,
  Pencil,
  Phone,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { api, ApiError } from '../services/api';
import type {
  Application,
  ApplicationStage,
  Candidate,
  EmailNotificationResult,
  EmailStatus,
  Evaluation,
  Interview,
  Job,
  Offer,
} from '../types';
import { buildStageEmailPreview } from '../utils/emailTemplates';
import { formatCurrency, formatDate, formatDateTime, formatFileSize, getInitials } from '../utils/format';
import { StatusBadge } from '../components/common/StatusBadge';
import { ErrorBanner, LoadingState } from '../components/common/StateViews';

const NEXT_STAGE_OPTIONS: Record<string, ApplicationStage[]> = {
  Applied: ['Screening', 'Shortlisted', 'Interview', 'Rejected', 'Withdrawn'],
  Screening: ['Applied', 'Shortlisted', 'Interview', 'Offer', 'Rejected', 'Withdrawn'],
  Shortlisted: ['Screening', 'Interview', 'Offer', 'Rejected', 'Withdrawn'],
  Interview: ['Screening', 'Shortlisted', 'Offer', 'Hired', 'Rejected', 'Withdrawn'],
  Offer: ['Interview', 'Hired', 'Rejected', 'Withdrawn'],
  Hired: [],
  Rejected: ['Screening', 'Shortlisted'],
  Withdrawn: [],
};

export function CandidateDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [candidate, setCandidate] = useState<Candidate | null>(null);
  const [applications, setApplications] = useState<Application[]>([]);
  const [interviews, setInterviews] = useState<Interview[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [activeAppId, setActiveAppId] = useState<string>('');
  const [tab, setTab] = useState<'overview' | 'evaluation' | 'interviews' | 'notes'>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Stage update form & email preview
  const [nextStage, setNextStage] = useState<ApplicationStage | ''>('');
  const [stageNote, setStageNote] = useState('');
  const [updatingStage, setUpdatingStage] = useState(false);
  const [emailStatus, setEmailStatus] = useState<EmailStatus | null>(null);
  const [notifyCandidate, setNotifyCandidate] = useState(false);
  const [emailSubject, setEmailSubject] = useState('');
  const [emailMessage, setEmailMessage] = useState('');
  const [emailEdited, setEmailEdited] = useState(false);
  const [emailNotice, setEmailNotice] = useState<{
    message: string;
    copyText?: string;
  } | null>(null);

  // Evaluation
  const [evaluating, setEvaluating] = useState(false);

  // Recruiter note
  const [noteText, setNoteText] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  // Edit candidate modal
  const [editOpen, setEditOpen] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');
  const [editForm, setEditForm] = useState({
    fullName: '',
    phone: '',
    location: '',
    linkedinUrl: '',
    githubUrl: '',
    portfolioUrl: '',
    skills: '',
  });

  // Reset transient state when navigating between candidates
  useEffect(() => {
    setActiveAppId('');
    setTab('overview');
    setNextStage('');
    setStageNote('');
    setEmailNotice(null);
    setEmailEdited(false);
    setEditOpen(false);
    setEditError('');
    setError('');
  }, [id]);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError('');
    try {
      const data = await api.get<{
        candidate: Candidate;
        applications: Application[];
        interviews: Interview[];
        offers: Offer[];
      }>(`/candidates/${id}`);
      setCandidate(data.candidate);
      setApplications(data.applications);
      setInterviews(data.interviews);
      setOffers(data.offers);
      setActiveAppId((prev) =>
        data.applications.some((a) => a._id === prev) ? prev : data.applications[0]?._id || ''
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load candidate profile.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
    void api
      .get<EmailStatus>('/email/status')
      .then((res) => setEmailStatus(res))
      .catch(() => {});
  }, [load]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const activeApp = applications.find((a) => a._id === activeAppId) || applications[0] || null;
  const activeJob = activeApp && typeof activeApp.job === 'object' ? (activeApp.job as Job) : null;
  const evaluation: Evaluation | null = activeApp?.evaluation || null;
  const allowedNext = activeApp ? NEXT_STAGE_OPTIONS[activeApp.stage] || [] : [];

  const applyDefaultEmailTemplate = useCallback(
    (stageVal: ApplicationStage | '', noteVal: string) => {
      if (!stageVal || !candidate || !activeApp) return;
      const draft = buildStageEmailPreview({
        candidateName: candidate.fullName,
        jobTitle: activeJob?.title,
        stage: stageVal,
        referenceCode: activeApp.referenceCode,
        note: noteVal,
      });
      setEmailSubject(draft.subject);
      setEmailMessage(draft.message);
    },
    [candidate, activeApp, activeJob?.title]
  );

  useEffect(() => {
    if (!emailEdited && nextStage) {
      applyDefaultEmailTemplate(nextStage, stageNote);
    }
  }, [nextStage, stageNote, emailEdited, applyDefaultEmailTemplate]);

  const handleSelectStage = (val: ApplicationStage | '') => {
    setNextStage(val);
    setEmailEdited(false);
    setEmailNotice(null);
    if (val) {
      const autoNotifyStages: ApplicationStage[] = [
        'Shortlisted',
        'Interview',
        'Offer',
        'Hired',
        'Rejected',
      ];
      setNotifyCandidate(autoNotifyStages.includes(val));
      applyDefaultEmailTemplate(val, stageNote);
    } else {
      setNotifyCandidate(false);
      setEmailSubject('');
      setEmailMessage('');
    }
  };

  const handleStageUpdate = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeApp || !nextStage) return;
    setUpdatingStage(true);
    setError('');
    setEmailNotice(null);
    try {
      const res = await api.patch<{
        emailNotification?: EmailNotificationResult | null;
      }>(`/applications/${activeApp._id}/stage`, {
        stage: nextStage,
        note: stageNote.trim(),
        notifyCandidate,
        emailSubject: notifyCandidate ? emailSubject.trim() : '',
        emailMessage: notifyCandidate ? emailMessage.trim() : '',
      });
      const emailRes = res.emailNotification;
      const movedStage = nextStage;
      const sentSubject = emailSubject;
      const sentBody = emailMessage;

      setStageNote('');
      setNextStage('');
      setNotifyCandidate(false);
      setEmailEdited(false);

      if (emailRes?.sent) {
        showToast(`Application moved to ${movedStage} and email sent to ${candidate?.email}.`);
      } else if (notifyCandidate && emailRes && !emailRes.sent) {
        showToast(`Application moved to ${movedStage}.`);
        setEmailNotice({
          message: `Stage moved to ${movedStage}, but email was not sent: ${emailRes.reason || 'SMTP unavailable.'}`,
          copyText: `Subject: ${sentSubject}\n\n${sentBody}`,
        });
      } else {
        showToast(`Application moved to ${movedStage}.`);
      }
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Stage update failed.');
    } finally {
      setUpdatingStage(false);
    }
  };

  const handleRunEvaluation = async () => {
    if (!activeApp) return;
    setEvaluating(true);
    setError('');
    try {
      await api.post(`/ai/evaluations/${activeApp._id}`);
      showToast('Candidate evaluation completed.');
      setTab('evaluation');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Evaluation could not be completed.');
    } finally {
      setEvaluating(false);
    }
  };

  const handleAddNote = async (e: FormEvent) => {
    e.preventDefault();
    if (!candidate || !noteText.trim()) return;
    setSavingNote(true);
    setError('');
    try {
      await api.post(`/candidates/${candidate._id}/notes`, { content: noteText.trim() });
      setNoteText('');
      showToast('Recruiter note added.');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save note.');
    } finally {
      setSavingNote(false);
    }
  };

  const handleDownloadFile = async (path: string, fallbackName: string) => {
    setError('');
    try {
      const res = await fetch(api.fileUrl(path), { credentials: 'include' });
      if (!res.ok) {
        let message = `Could not download file (${res.status}).`;
        try {
          const json = (await res.json()) as { message?: string };
          if (json?.message) message = json.message;
        } catch {
          // ignore non-JSON body
        }
        throw new Error(message);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fallbackName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'File download failed.');
    }
  };

  const openEditCandidate = () => {
    if (!candidate) return;
    setEditForm({
      fullName: candidate.fullName || '',
      phone: candidate.phone || '',
      location: candidate.location || '',
      linkedinUrl: candidate.linkedinUrl || '',
      githubUrl: candidate.githubUrl || '',
      portfolioUrl: candidate.portfolioUrl || '',
      skills: (candidate.skills || []).join(', '),
    });
    setEditError('');
    setEditOpen(true);
  };

  const handleSaveCandidate = async (e: FormEvent) => {
    e.preventDefault();
    if (!candidate) return;
    setSavingEdit(true);
    setEditError('');
    try {
      const skills = editForm.skills
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await api.patch(`/candidates/${candidate._id}`, {
        fullName: editForm.fullName.trim(),
        phone: editForm.phone.trim(),
        location: editForm.location.trim(),
        linkedinUrl: editForm.linkedinUrl.trim(),
        githubUrl: editForm.githubUrl.trim(),
        portfolioUrl: editForm.portfolioUrl.trim(),
        skills,
      });
      setEditOpen(false);
      showToast('Candidate profile updated.');
      await load();
    } catch (err) {
      setEditError(err instanceof ApiError ? err.message : 'Could not update candidate.');
    } finally {
      setSavingEdit(false);
    }
  };

  if (loading) return <LoadingState label="Loading candidate profile..." />;
  if (!candidate) {
    return (
      <div className="space-y-4">
        <Link to="/candidates" className="inline-flex items-center gap-1.5 text-sm text-[#64748B] hover:text-[#172033]">
          <ArrowLeft className="h-4 w-4" /> Back to Candidates
        </Link>
        <ErrorBanner message={error || 'Candidate not found.'} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/candidates" className="inline-flex items-center gap-1.5 text-sm font-medium text-[#64748B] hover:text-[#1677E8]">
          <ArrowLeft className="h-4 w-4" /> Back to Candidates
        </Link>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={openEditCandidate} className="btn-secondary text-xs">
            <Pencil className="h-3.5 w-3.5" /> Edit Profile
          </button>
          {candidate.resumeFile && (
            <button
              type="button"
              onClick={() =>
                handleDownloadFile(
                  `/candidates/${candidate._id}/resume`,
                  candidate.resumeFile?.originalName || 'resume'
                )
              }
              className="btn-secondary text-xs"
            >
              <Download className="h-3.5 w-3.5" /> Download Resume
            </button>
          )}
          {activeApp && (
            <Link
              to={`/interviews?applicationId=${activeApp._id}&new=1`}
              className="btn-secondary text-xs"
            >
              <CalendarClock className="h-3.5 w-3.5" /> Schedule Interview
            </Link>
          )}
          {activeApp && (
            <button
              type="button"
              onClick={handleRunEvaluation}
              disabled={evaluating}
              className="btn-primary text-xs"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {evaluating ? 'Evaluating...' : evaluation ? 'Re-run Evaluation' : 'Run Evaluation'}
            </button>
          )}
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
                  showToast('Email draft copied to clipboard.');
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
      {error && <ErrorBanner message={error} onRetry={load} />}

      {/* Header card */}
      <div className="card p-6 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#1677E8] text-xl font-bold text-white">
            {getInitials(candidate.fullName)}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold text-[#172033]">{candidate.fullName}</h1>
              {activeApp && <StatusBadge status={activeApp.stage} />}
            </div>
            <div className="mt-1.5 flex flex-wrap gap-4 text-xs text-[#64748B]">
              <span className="inline-flex items-center gap-1">
                <Mail className="h-3.5 w-3.5" /> {candidate.email}
              </span>
              {candidate.phone && (
                <span className="inline-flex items-center gap-1">
                  <Phone className="h-3.5 w-3.5" /> {candidate.phone}
                </span>
              )}
              {candidate.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" /> {candidate.location}
                </span>
              )}
            </div>
            <div className="mt-2.5 flex flex-wrap gap-3 text-xs font-medium text-[#1677E8]">
              {candidate.linkedinUrl && (
                <a href={candidate.linkedinUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:underline">
                  LinkedIn <ExternalLink className="h-3 w-3" />
                </a>
              )}
              {candidate.githubUrl && (
                <a href={candidate.githubUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:underline">
                  GitHub <ExternalLink className="h-3 w-3" />
                </a>
              )}
              {candidate.portfolioUrl && (
                <a href={candidate.portfolioUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:underline">
                  Portfolio <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          </div>
        </div>

        {/* Score Ring */}
        <div className="flex items-center gap-4 rounded-2xl border border-[#EEF2F7] bg-[#FAFBFD] px-5 py-3.5">
          <div className="flex h-14 w-14 items-center justify-center rounded-full border-4 border-[#1677E8] bg-white text-base font-bold text-[#172033]">
            {evaluation?.matchScore !== null && evaluation?.matchScore !== undefined
              ? `${evaluation.matchScore}%`
              : '—'}
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
              Match Score
            </p>
            <p className="text-sm font-medium text-[#172033]">
              {!evaluation ? (
                'Not evaluated yet'
              ) : evaluation.status === 'Failed' ? (
                'Evaluation failed — click Re-run'
              ) : evaluation.status !== 'Completed' ? (
                'Evaluation interrupted — click Re-run'
              ) : evaluation.provider === 'deterministic+groq' ? (
                'Deterministic + Groq AI'
              ) : (
                'Deterministic score'
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Application selector when candidate applied to multiple jobs */}
      {applications.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-[#64748B]">Application:</span>
          {applications.map((app) => {
            const j = app.job as Job;
            return (
              <button
                key={app._id}
                type="button"
                onClick={() => setActiveAppId(app._id)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  app._id === activeApp?._id
                    ? 'border-[#1677E8] bg-[#EFF6FF] text-[#1677E8]'
                    : 'border-[#DCE4F0] bg-white text-[#475569]'
                }`}
              >
                {j?.title || 'Job'} ({app.stage})
              </button>
            );
          })}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#E6ECF5]">
        {[
          { key: 'overview', label: 'Overview & Stage' },
          { key: 'evaluation', label: 'Evaluation Report' },
          { key: 'interviews', label: `Interviews (${interviews.length})` },
          { key: 'notes', label: `Notes & Activity (${candidate.notes?.length || 0})` },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key as typeof tab)}
            className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition ${
              tab === t.key
                ? 'border-[#1677E8] text-[#1677E8]'
                : 'border-transparent text-[#64748B] hover:text-[#172033]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === 'overview' && (
        <div className="grid gap-6 lg:grid-cols-[1.35fr,1fr]">
          <div className="space-y-6">
            <section className="card p-6 space-y-4">
              <h2 className="text-base font-bold text-[#172033]">Skills</h2>
              <div className="flex flex-wrap gap-2">
                {candidate.skills.length ? (
                  candidate.skills.map((s) => (
                    <span
                      key={s}
                      className="rounded-lg bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#1677E8]"
                    >
                      {s}
                    </span>
                  ))
                ) : (
                  <p className="text-sm text-[#64748B]">No skills listed yet.</p>
                )}
              </div>

              {activeApp?.coverLetter && (
                <div className="border-t border-[#EEF2F7] pt-4">
                  <h3 className="text-sm font-bold text-[#172033] mb-1.5">Cover Letter / Note</h3>
                  <p className="whitespace-pre-line text-sm text-[#475569] leading-relaxed">
                    {activeApp.coverLetter}
                  </p>
                </div>
              )}

              {(activeApp?.resumeFile || activeApp?.projectFile) && (
                <div className="border-t border-[#EEF2F7] pt-4 flex flex-wrap gap-3">
                  {activeApp.resumeFile && (
                    <button
                      type="button"
                      onClick={() =>
                        handleDownloadFile(
                          `/applications/${activeApp._id}/files/resume`,
                          activeApp.resumeFile?.originalName || 'resume'
                        )
                      }
                      className="inline-flex items-center gap-2 rounded-xl border border-[#DCE4F0] bg-[#F8FAFD] px-3.5 py-2 text-xs font-medium text-[#172033] hover:bg-[#EFF6FF]"
                    >
                      <Download className="h-3.5 w-3.5 text-[#1677E8]" />
                      {activeApp.resumeFile.originalName} ({formatFileSize(activeApp.resumeFile.size)})
                    </button>
                  )}
                  {activeApp.projectFile && (
                    <button
                      type="button"
                      onClick={() =>
                        handleDownloadFile(
                          `/applications/${activeApp._id}/files/project`,
                          activeApp.projectFile?.originalName || 'project.zip'
                        )
                      }
                      className="inline-flex items-center gap-2 rounded-xl border border-[#DCE4F0] bg-[#F8FAFD] px-3.5 py-2 text-xs font-medium text-[#172033] hover:bg-[#EFF6FF]"
                    >
                      <FolderArchive className="h-3.5 w-3.5 text-[#1677E8]" />
                      {activeApp.projectFile.originalName} ({formatFileSize(activeApp.projectFile.size)})
                    </button>
                  )}
                </div>
              )}
            </section>

            {/* Stage History */}
            {activeApp && (
              <section className="card p-6">
                <h2 className="text-base font-bold text-[#172033] mb-4">
                  Stage History — {activeJob?.title || 'Application'}
                </h2>
                <ol className="space-y-3">
                  {activeApp.stageHistory.map((h, i) => (
                    <li key={`${h.stage}-${i}`} className="flex items-start gap-3 text-sm">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#1677E8]" />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[#172033]">{h.stage}</span>
                          <span className="text-xs text-[#64748B]">{formatDateTime(h.changedAt)}</span>
                        </div>
                        {h.note && <p className="text-xs text-[#475569] mt-0.5">{h.note}</p>}
                        {h.changedBy && typeof h.changedBy === 'object' && (
                          <p className="text-[11px] text-[#94A3B8]">Updated by {h.changedBy.name}</p>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </div>

          {/* Update Stage panel */}
          <div className="space-y-6">
            {activeApp && (
              <section className="card p-6 space-y-4">
                <div>
                  <h2 className="text-base font-bold text-[#172033]">Update Application Stage</h2>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Reference: <span className="font-mono">{activeApp.referenceCode}</span>
                  </p>
                </div>
                {allowedNext.length === 0 ? (
                  <p className="text-sm text-[#64748B]">
                    This application is in a terminal stage ({activeApp.stage}).
                  </p>
                ) : (
                  <form onSubmit={handleStageUpdate} className="space-y-3">
                    <div>
                      <label htmlFor="stage-select" className="label">Move to stage</label>
                      <select
                        id="stage-select"
                        className="input"
                        value={nextStage}
                        onChange={(e) => handleSelectStage(e.target.value as ApplicationStage | '')}
                        required
                      >
                        <option value="">Select next stage...</option>
                        {allowedNext.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="stage-note" className="label">Reason / note (optional)</label>
                      <textarea
                        id="stage-note"
                        rows={2}
                        className="input resize-none"
                        value={stageNote}
                        onChange={(e) => setStageNote(e.target.value)}
                        placeholder="Add context for this stage change..."
                      />
                    </div>

                    {nextStage && (
                      <div className="rounded-xl border border-[#DCE4F0] bg-[#F8FAFD] p-3.5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#172033] cursor-pointer">
                            <input
                              type="checkbox"
                              className="h-4 w-4 rounded border-[#CBD5E1] text-[#1677E8]"
                              checked={notifyCandidate}
                              onChange={(e) => setNotifyCandidate(e.target.checked)}
                            />
                            Notify candidate by email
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
                          <div className="space-y-2.5 pt-1">
                            {!emailStatus?.configured && emailStatus !== null && (
                              <p className="text-[11px] text-amber-800">
                                Configure SMTP in <Link to="/settings" className="underline font-semibold">Settings</Link> / <code className="font-mono">server/.env</code> to send real emails automatically. You can still review and customize the message below.
                              </p>
                            )}
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-medium text-[#64748B]">
                                To: {candidate.email}
                              </span>
                              {emailEdited && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEmailEdited(false);
                                    applyDefaultEmailTemplate(nextStage, stageNote);
                                  }}
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1677E8] hover:underline"
                                >
                                  <RotateCcw className="h-3 w-3" /> Reset template
                                </button>
                              )}
                            </div>
                            <div>
                              <label htmlFor="stage-email-subject" className="label">Email subject</label>
                              <input
                                id="stage-email-subject"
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
                              <label htmlFor="stage-email-body" className="label">Email message (editable)</label>
                              <textarea
                                id="stage-email-body"
                                rows={7}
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
                    )}

                    <button type="submit" disabled={updatingStage || !nextStage} className="btn-primary w-full">
                      {updatingStage
                        ? 'Updating...'
                        : notifyCandidate
                          ? 'Update Stage & Send Email'
                          : 'Update Stage'}
                    </button>
                  </form>
                )}
              </section>
            )}

            {offers.length > 0 && (
              <section className="card p-6 space-y-3">
                <h2 className="text-base font-bold text-[#172033]">Offers</h2>
                {offers.map((o) => (
                  <div key={o._id} className="rounded-xl border border-[#EEF2F7] p-3 text-sm">
                    <div className="flex items-center justify-between">
                      <strong className="text-[#172033]">
                        {formatCurrency(o.compensationAmount, o.currency)}
                      </strong>
                      <StatusBadge status={o.status} />
                    </div>
                    <p className="mt-1 text-xs text-[#64748B]">
                      Joining: {formatDate(o.joiningDate)} • Expires: {formatDate(o.expiresAt)}
                    </p>
                  </div>
                ))}
              </section>
            )}
          </div>
        </div>
      )}

      {tab === 'evaluation' && (
        <div className="space-y-6">
          {!evaluation || evaluation.status !== 'Completed' ? (
            <div className="card p-10 text-center space-y-3">
              <Sparkles className="mx-auto h-8 w-8 text-[#1677E8]" />
              <h2 className="text-lg font-bold text-[#172033]">
                {evaluation?.status === 'Failed'
                  ? 'Previous evaluation failed'
                  : evaluation?.status === 'Processing' || evaluation?.status === 'Queued'
                    ? 'Previous evaluation did not finish'
                    : 'No evaluation generated yet'}
              </h2>
              <p className="mx-auto max-w-md text-sm text-[#64748B]">
                {evaluation?.errorMessage
                  ? evaluation.errorMessage
                  : 'Run an evaluation to extract resume text, inspect any uploaded project ZIP safely, and compute a deterministic skill-match breakdown.'}
              </p>
              <button
                type="button"
                onClick={handleRunEvaluation}
                disabled={evaluating}
                className="btn-primary mt-2"
              >
                {evaluating ? 'Running Evaluation...' : evaluation ? 'Re-run Evaluation' : 'Run Evaluation'}
              </button>
            </div>
          ) : (
            <>
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-semibold">Advisory indicator only — human review required</p>
                  <p className="mt-0.5">{evaluation.disclaimer}</p>
                  {evaluation.llmMessage && <p className="mt-1 italic">{evaluation.llmMessage}</p>}
                </div>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <section className="card p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold text-[#172033]">Skill Match Breakdown</h2>
                    <span className="text-2xl font-bold text-[#1677E8]">
                      {evaluation.matchScore ?? 0}%
                    </span>
                  </div>
                  <p className="text-sm text-[#334155]">{evaluation.resumeSummary}</p>

                  {evaluation.scoreBreakdown?.formula && (
                    <div className="rounded-xl bg-[#F8FAFD] p-3 text-xs text-[#475569] space-y-1">
                      <p className="font-semibold text-[#172033]">Scoring formula</p>
                      <p>{evaluation.scoreBreakdown.formula}</p>
                      <p>
                        Required: <strong>{evaluation.scoreBreakdown.requiredSkillsScore}</strong> •
                        Nice-to-have: <strong>{evaluation.scoreBreakdown.niceToHaveScore}</strong> •
                        Context: <strong>{evaluation.scoreBreakdown.keywordContextScore}</strong>
                      </p>
                    </div>
                  )}

                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-emerald-700 mb-2">
                      Matched Skills ({evaluation.matchedSkills.length})
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {evaluation.matchedSkills.length ? (
                        evaluation.matchedSkills.map((s) => (
                          <span key={s} className="rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                            {s}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-[#64748B]">Not found</span>
                      )}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-red-700 mb-2">
                      Missing Required Skills ({evaluation.missingSkills.length})
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {evaluation.missingSkills.length ? (
                        evaluation.missingSkills.map((s) => (
                          <span key={s} className="rounded-lg bg-red-50 border border-red-200 px-2.5 py-0.5 text-xs font-medium text-red-700">
                            {s}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-emerald-700">All required skills matched!</span>
                      )}
                    </div>
                  </div>
                </section>

                <section className="card p-6 space-y-4">
                  <h2 className="text-base font-bold text-[#172033]">Strengths, Gaps & Suggested Questions</h2>
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-[#64748B] mb-1.5">
                      Strengths
                    </h3>
                    <ul className="list-disc pl-5 space-y-1 text-sm text-[#334155]">
                      {evaluation.strengths.length ? (
                        evaluation.strengths.map((s, i) => <li key={i}>{s}</li>)
                      ) : (
                        <li>Not found</li>
                      )}
                    </ul>
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-[#64748B] mb-1.5">
                      Gaps to probe
                    </h3>
                    <ul className="list-disc pl-5 space-y-1 text-sm text-[#334155]">
                      {evaluation.gaps.length ? (
                        evaluation.gaps.map((g, i) => <li key={i}>{g}</li>)
                      ) : (
                        <li>None identified</li>
                      )}
                    </ul>
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-[#64748B] mb-1.5">
                      Suggested interview questions
                    </h3>
                    <ul className="list-disc pl-5 space-y-1 text-sm text-[#334155]">
                      {evaluation.interviewQuestions.map((q, i) => <li key={i}>{q}</li>)}
                    </ul>
                  </div>
                </section>
              </div>

              {evaluation.evidence && evaluation.evidence.length > 0 && (
                <section className="card p-6">
                  <h2 className="text-base font-bold text-[#172033] mb-3">Evidence Snippets</h2>
                  <div className="grid gap-3 md:grid-cols-2">
                    {evaluation.evidence.map((ev, i) => (
                      <div key={i} className="rounded-xl border border-[#EEF2F7] bg-[#FAFBFD] p-3 text-xs">
                        <div className="flex items-center justify-between mb-1">
                          <strong className="text-[#1677E8]">{ev.skill}</strong>
                          <span className="text-[#94A3B8]">{ev.source}</span>
                        </div>
                        <p className="text-[#475569]">{ev.snippet}</p>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {evaluation.projectAnalysis && (
                <section className="card p-6 space-y-3">
                  <h2 className="text-base font-bold text-[#172033]">Static Project ZIP Inspection</h2>
                  {evaluation.projectAnalysis.error ? (
                    <ErrorBanner message={evaluation.projectAnalysis.error} />
                  ) : (
                    <>
                      <p className="text-xs text-[#64748B]">{evaluation.projectAnalysis.caveat}</p>
                      <div className="grid gap-3 sm:grid-cols-4 text-xs">
                        <div className="rounded-xl bg-[#F8FAFD] p-3">
                          <p className="text-[#64748B]">Entries</p>
                          <p className="mt-1 text-lg font-bold text-[#172033]">
                            {evaluation.projectAnalysis.totalEntries ?? 0}
                          </p>
                        </div>
                        <div className="rounded-xl bg-[#F8FAFD] p-3">
                          <p className="text-[#64748B]">README Quality</p>
                          <p className="mt-1 text-lg font-bold text-[#172033]">
                            {evaluation.projectAnalysis.readmeQuality || 'Not found'}
                          </p>
                        </div>
                        <div className="rounded-xl bg-[#F8FAFD] p-3">
                          <p className="text-[#64748B]">Test Files</p>
                          <p className="mt-1 text-lg font-bold text-[#172033]">
                            {evaluation.projectAnalysis.testFileCount ?? 0}
                          </p>
                        </div>
                        <div className="rounded-xl bg-[#F8FAFD] p-3">
                          <p className="text-[#64748B]">Secrets Skipped</p>
                          <p className="mt-1 text-lg font-bold text-[#172033]">
                            {evaluation.projectAnalysis.skippedSecretCount ?? 0}
                          </p>
                        </div>
                      </div>
                      {evaluation.projectAnalysis.technologies?.length ? (
                        <div className="flex flex-wrap gap-1.5">
                          {evaluation.projectAnalysis.technologies.map((tech) => (
                            <span key={tech} className="rounded-lg bg-[#EFF6FF] px-2.5 py-0.5 text-xs font-medium text-[#1677E8]">
                              {tech}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </>
                  )}
                </section>
              )}
            </>
          )}
        </div>
      )}

      {tab === 'interviews' && (
        <section className="card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#172033]">Interview History</h2>
            {activeApp && (
              <Link to={`/interviews?applicationId=${activeApp._id}&new=1`} className="btn-primary text-xs">
                Schedule Interview
              </Link>
            )}
          </div>
          {interviews.length === 0 ? (
            <p className="py-6 text-center text-sm text-[#64748B]">
              No interviews scheduled for this candidate yet.
            </p>
          ) : (
            <div className="space-y-3">
              {interviews.map((iv) => (
                <div key={iv._id} className="rounded-xl border border-[#EEF2F7] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[#172033]">{iv.round} Round</p>
                      <p className="text-xs text-[#64748B]">
                        {formatDateTime(iv.startAt)} • Interviewer: {iv.interviewerName} ({iv.interviewerEmail})
                      </p>
                    </div>
                    <StatusBadge status={iv.status} />
                  </div>
                  {iv.feedback && (
                    <div className="mt-3 rounded-lg bg-[#F8FAFD] p-3 text-xs text-[#334155]">
                      <strong>Feedback:</strong> {iv.feedback.rating}/5 — {iv.feedback.recommendation}
                      {iv.feedback.comments && <p className="mt-1">{iv.feedback.comments}</p>}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'notes' && (
        <section className="card p-6 space-y-5">
          <form onSubmit={handleAddNote} className="space-y-3">
            <label htmlFor="cand-note" className="label">Add recruiter note (private)</label>
            <textarea
              id="cand-note"
              rows={3}
              className="input"
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Record screening impressions, compensation expectations, or follow-ups..."
              required
            />
            <button type="submit" disabled={savingNote || !noteText.trim()} className="btn-primary text-xs">
              {savingNote ? 'Saving...' : 'Save Note'}
            </button>
          </form>

          <div className="border-t border-[#EEF2F7] pt-4 space-y-3">
            {candidate.notes?.length ? (
              [...candidate.notes].reverse().map((note) => (
                <div key={note._id} className="rounded-xl bg-[#F8FAFD] p-4 text-sm">
                  <p className="text-[#172033] whitespace-pre-line">{note.content}</p>
                  <p className="mt-2 text-xs text-[#64748B]">
                    {typeof note.author === 'object' ? note.author?.name : 'Recruiter'} •{' '}
                    {formatDateTime(note.createdAt)}
                  </p>
                </div>
              ))
            ) : (
              <p className="text-sm text-[#64748B]">No recruiter notes added yet.</p>
            )}
          </div>
        </section>
      )}

      {editOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl border border-[#E6ECF5]">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-[#172033]">Edit Candidate Profile</h2>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100"
                aria-label="Close edit candidate modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {editError && (
              <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {editError}
              </div>
            )}
            <form onSubmit={handleSaveCandidate} className="space-y-3">
              <div>
                <label className="label">Full Name</label>
                <input
                  className="input"
                  value={editForm.fullName}
                  onChange={(e) => setEditForm((f) => ({ ...f, fullName: e.target.value }))}
                  required
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="label">Phone</label>
                  <input
                    className="input"
                    value={editForm.phone}
                    onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="label">Location</label>
                  <input
                    className="input"
                    value={editForm.location}
                    onChange={(e) => setEditForm((f) => ({ ...f, location: e.target.value }))}
                  />
                </div>
              </div>
              <div>
                <label className="label">Skills (comma-separated)</label>
                <input
                  className="input"
                  value={editForm.skills}
                  onChange={(e) => setEditForm((f) => ({ ...f, skills: e.target.value }))}
                  placeholder="React, Node.js, MongoDB"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="label">LinkedIn URL</label>
                  <input
                    className="input"
                    type="url"
                    value={editForm.linkedinUrl}
                    onChange={(e) => setEditForm((f) => ({ ...f, linkedinUrl: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="label">GitHub URL</label>
                  <input
                    className="input"
                    type="url"
                    value={editForm.githubUrl}
                    onChange={(e) => setEditForm((f) => ({ ...f, githubUrl: e.target.value }))}
                  />
                </div>
              </div>
              <div>
                <label className="label">Portfolio URL</label>
                <input
                  className="input"
                  type="url"
                  value={editForm.portfolioUrl}
                  onChange={(e) => setEditForm((f) => ({ ...f, portfolioUrl: e.target.value }))}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditOpen(false)} className="btn-secondary text-xs">
                  Cancel
                </button>
                <button type="submit" disabled={savingEdit} className="btn-primary text-xs">
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
