import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Copy, ExternalLink, MapPin, Users } from 'lucide-react';
import { api, ApiError } from '../services/api';
import type { Application, Candidate, Job } from '../types';
import { formatDate } from '../utils/format';
import { StatusBadge } from '../components/common/StatusBadge';
import { EmptyState, ErrorBanner, LoadingState } from '../components/common/StateViews';

export function JobDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [job, setJob] = useState<Job | null>(null);
  const [stageBreakdown, setStageBreakdown] = useState<Record<string, number>>({});
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError('');
    try {
      const [jobRes, appRes] = await Promise.all([
        api.get<{ job: Job; stageBreakdown: Record<string, number> }>(`/jobs/${id}`),
        api.get<{ applications: Application[] }>(`/applications?jobId=${id}&limit=100`),
      ]);
      setJob(jobRes.job);
      setStageBreakdown(jobRes.stageBreakdown || {});
      setApplications(appRes.applications);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load job details.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <LoadingState label="Loading job details..." />;
  if (error || !job) {
    return (
      <div className="space-y-4">
        <Link to="/jobs" className="inline-flex items-center gap-1.5 text-sm text-[#64748B] hover:text-[#172033]">
          <ArrowLeft className="h-4 w-4" /> Back to Jobs
        </Link>
        <ErrorBanner message={error || 'Job not found.'} onRetry={load} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/jobs" className="inline-flex items-center gap-1.5 text-sm font-medium text-[#64748B] hover:text-[#1677E8]">
          <ArrowLeft className="h-4 w-4" /> Back to Jobs
        </Link>
        {job.status === 'Active' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                const url = `${window.location.origin}/careers/${job._id}`;
                try {
                  await navigator.clipboard.writeText(url);
                  setCopiedLink(true);
                  setTimeout(() => setCopiedLink(false), 2500);
                } catch {
                  // ignore clipboard error
                }
              }}
              className="btn-secondary text-xs"
            >
              {copiedLink ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" /> Copied Apply Link
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" /> Copy Public Apply Link
                </>
              )}
            </button>
            <Link to={`/careers/${job._id}`} target="_blank" rel="noreferrer" className="btn-secondary text-xs">
              View Public Listing <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}
      </div>

      <div className="card p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-semibold uppercase tracking-wide text-[#1677E8]">
                {job.department}
              </span>
              <StatusBadge status={job.status} />
            </div>
            <h1 className="mt-2 text-2xl sm:text-3xl font-bold text-[#172033]">{job.title}</h1>
            <div className="mt-2 flex flex-wrap gap-4 text-sm text-[#64748B]">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-4 w-4" /> {job.location} ({job.workMode})
              </span>
              <span>{job.employmentType}</span>
              <span className="inline-flex items-center gap-1">
                <Users className="h-4 w-4" /> {job.openings} opening{job.openings === 1 ? '' : 's'}
              </span>
              {job.deadline && <span>Deadline: {formatDate(job.deadline)}</span>}
            </div>
          </div>
          <div className="rounded-xl bg-[#EFF6FF] px-4 py-3 text-center">
            <p className="text-xs font-medium text-[#1677E8]">Applications</p>
            <p className="text-2xl font-bold text-[#172033]">{applications.length}</p>
          </div>
        </div>

        <p className="whitespace-pre-line text-sm text-[#334155] leading-relaxed border-t border-[#EEF2F7] pt-5">
          {job.description}
        </p>

        <div className="flex flex-wrap gap-6 border-t border-[#EEF2F7] pt-4 text-sm">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#64748B] mb-2">
              Required Skills
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {job.requiredSkills.length ? (
                job.requiredSkills.map((s) => (
                  <span key={s} className="rounded-lg bg-[#EFF6FF] px-2.5 py-1 text-xs font-semibold text-[#1677E8]">
                    {s}
                  </span>
                ))
              ) : (
                <span className="text-xs text-[#64748B]">None specified</span>
              )}
            </div>
          </div>
          {job.niceToHaveSkills.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[#64748B] mb-2">
                Nice-to-have
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {job.niceToHaveSkills.map((s) => (
                  <span key={s} className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs text-[#475569]">
                    {s}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Stage summary pills */}
      {Object.keys(stageBreakdown).length > 0 && (
        <div className="flex flex-wrap gap-2">
          {Object.entries(stageBreakdown).map(([stage, count]) => (
            <div key={stage} className="rounded-xl border border-[#E6ECF5] bg-white px-3.5 py-2 text-xs">
              <span className="text-[#64748B]">{stage}: </span>
              <strong className="text-[#172033]">{count}</strong>
            </div>
          ))}
        </div>
      )}

      {/* Linked Applications */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[#172033]">Applications for this job</h2>
        {applications.length === 0 ? (
          <EmptyState
            title="No applications received yet"
            description="Once candidates apply through the public careers portal, they will appear here."
          />
        ) : (
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                  <tr>
                    <th className="px-5 py-3.5">Candidate</th>
                    <th className="px-4 py-3.5">Reference</th>
                    <th className="px-4 py-3.5">Match Score</th>
                    <th className="px-4 py-3.5">Stage</th>
                    <th className="px-4 py-3.5">Applied On</th>
                    <th className="px-5 py-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F7]">
                  {applications.map((app) => {
                    const cand = app.candidate as Candidate;
                    return (
                      <tr key={app._id} className="hover:bg-[#FAFBFD]">
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-[#172033]">{cand?.fullName || 'Candidate'}</p>
                          <p className="text-xs text-[#64748B]">{cand?.email}</p>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs text-[#64748B]">
                          {app.referenceCode}
                        </td>
                        <td className="px-4 py-3.5">
                          {app.matchScore !== null && app.matchScore !== undefined ? (
                            <span className="font-semibold text-emerald-700">{app.matchScore}%</span>
                          ) : (
                            <span className="text-xs text-[#94A3B8]">Not evaluated</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <StatusBadge status={app.stage} />
                        </td>
                        <td className="px-4 py-3.5 text-[#475569]">{formatDate(app.submittedAt)}</td>
                        <td className="px-5 py-3.5 text-right">
                          <Link
                            to={`/candidates/${cand?._id}`}
                            className="text-xs font-semibold text-[#1677E8] hover:underline"
                          >
                            Review →
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
