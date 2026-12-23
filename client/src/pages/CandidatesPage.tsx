import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, Users } from 'lucide-react';
import { api, ApiError } from '../services/api';
import type { Candidate, Job } from '../types';
import { formatDate, getInitials } from '../utils/format';
import { StatusBadge } from '../components/common/StatusBadge';
import { EmptyState, ErrorBanner, SkeletonCard } from '../components/common/StateViews';

const STAGE_TABS = [
  'All',
  'Applied',
  'Screening',
  'Shortlisted',
  'Interview',
  'Offer',
  'Hired',
  'Rejected',
];

export function CandidatesPage() {
  const [searchParams] = useSearchParams();
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [search, setSearch] = useState('');
  const [jobFilter, setJobFilter] = useState(searchParams.get('jobId') || 'All');
  const [stageFilter, setStageFilter] = useState('All');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    void api
      .get<{ jobs: Job[] }>('/jobs?limit=100')
      .then((res) => setJobs(res.jobs))
      .catch(() => {});
  }, []);

  const loadCandidates = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', '20');
      if (search.trim()) params.set('search', search.trim());
      if (jobFilter !== 'All') params.set('jobId', jobFilter);
      if (stageFilter !== 'All') params.set('stage', stageFilter);
      const data = await api.get<{
        candidates: Candidate[];
        pagination?: { page: number; limit: number; total: number; totalPages: number };
      }>(`/candidates?${params.toString()}`);
      setCandidates(data.candidates);
      if (data.pagination) setPagination(data.pagination);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load candidates.');
    } finally {
      setLoading(false);
    }
  }, [search, jobFilter, stageFilter, page]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadCandidates();
    }, 150);
    return () => clearTimeout(t);
  }, [loadCandidates]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#172033]">Candidates & Applications</h1>
        <p className="mt-1 text-sm text-[#64748B]">
          Browse applicants, review resumes, run deterministic matching, and move candidates through stages.
        </p>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadCandidates} />}

      <div className="card p-4 space-y-4">
        <div className="flex flex-wrap gap-1.5 border-b border-[#EEF2F7] pb-3">
          {STAGE_TABS.map((stage) => {
            const active = stageFilter === stage;
            return (
              <button
                key={stage}
                type="button"
                onClick={() => setStageFilter(stage)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-[#EFF6FF] text-[#1677E8]'
                    : 'text-[#64748B] hover:bg-[#F3F6FB] hover:text-[#172033]'
                }`}
              >
                {stage}
              </button>
            );
          })}
        </div>

        <div className="grid gap-3 md:grid-cols-[1fr,260px]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#94A3B8]" />
            <input
              type="text"
              className="input pl-10"
              placeholder="Search by candidate name, email, or skill..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="input"
            value={jobFilter}
            onChange={(e) => setJobFilter(e.target.value)}
            aria-label="Filter by applied job"
          >
            <option value="All">All Jobs</option>
            {jobs.map((j) => (
              <option key={j._id} value={j._id}>
                {j.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <SkeletonCard className="h-72" />
      ) : candidates.length === 0 ? (
        <EmptyState
          title="No candidates found"
          description="Applications submitted through the public careers portal will show up here automatically."
          icon={<Users className="h-6 w-6" />}
          action={
            <Link to="/careers" className="btn-secondary">
              Open Careers Portal
            </Link>
          }
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                <tr>
                  <th className="px-5 py-3.5">Candidate</th>
                  <th className="px-4 py-3.5">Most Recent Job</th>
                  <th className="px-4 py-3.5">Skills</th>
                  <th className="px-4 py-3.5">Match</th>
                  <th className="px-4 py-3.5">Stage</th>
                  <th className="px-4 py-3.5">Applied On</th>
                  <th className="px-5 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F7]">
                {candidates.map((cand) => {
                  const latest = cand.latestApplication;
                  const job = latest && typeof latest.job === 'object' ? latest.job : null;
                  return (
                    <tr key={cand._id} className="hover:bg-[#FAFBFD] transition">
                      <td className="px-5 py-3.5">
                        <Link
                          to={`/candidates/${cand._id}`}
                          className="flex items-center gap-3 group"
                        >
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EFF6FF] text-xs font-bold text-[#1677E8]">
                            {getInitials(cand.fullName)}
                          </div>
                          <div>
                            <p className="font-semibold text-[#172033] group-hover:text-[#1677E8]">
                              {cand.fullName}
                            </p>
                            <p className="text-xs text-[#64748B]">{cand.email}</p>
                          </div>
                        </Link>
                      </td>
                      <td className="px-4 py-3.5 text-[#475569]">
                        {job ? (
                          <div>
                            <p className="font-medium text-[#172033]">{job.title}</p>
                            {(cand.applicationCount || 0) > 1 && (
                              <span className="text-xs text-[#64748B]">
                                +{cand.applicationCount! - 1} other application(s)
                              </span>
                            )}
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap gap-1 max-w-[200px]">
                          {cand.skills.slice(0, 3).map((s) => (
                            <span
                              key={s}
                              className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] text-[#475569]"
                            >
                              {s}
                            </span>
                          ))}
                          {cand.skills.length > 3 && (
                            <span className="text-[11px] text-[#64748B]">
                              +{cand.skills.length - 3}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        {latest?.matchScore !== null && latest?.matchScore !== undefined ? (
                          <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-xs font-bold text-emerald-700">
                            {latest.matchScore}%
                          </span>
                        ) : (
                          <span className="text-xs text-[#94A3B8]">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        {latest ? <StatusBadge status={latest.stage} /> : '—'}
                      </td>
                      <td className="px-4 py-3.5 text-[#475569]">
                        {latest ? formatDate(latest.submittedAt) : formatDate(cand.createdAt)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <Link
                          to={`/candidates/${cand._id}`}
                          className="text-xs font-semibold text-[#1677E8] hover:underline"
                        >
                          View Profile →
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-[#EEF2F7] px-5 py-3 text-xs text-[#64748B]">
              <span>
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} candidates)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="btn-secondary text-xs disabled:opacity-50"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                  className="btn-secondary text-xs disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
