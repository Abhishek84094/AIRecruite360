import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Briefcase, Clock, MapPin, Search } from 'lucide-react';
import { api, ApiError } from '../services/api';
import type { Job } from '../types';
import { formatDate } from '../utils/format';
import { EmptyState, ErrorBanner, SkeletonCard } from '../components/common/StateViews';

export function PublicJobsPage() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('All');
  const [workMode, setWorkMode] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadJobs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (department !== 'All') params.set('department', department);
      if (workMode !== 'All') params.set('workMode', workMode);
      const data = await api.get<{ jobs: Job[]; facets: { departments: string[] } }>(
        `/jobs?${params.toString()}`
      );
      setJobs(data.jobs);
      setDepartments(data.facets?.departments || []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load open jobs.');
    } finally {
      setLoading(false);
    }
  }, [search, department, workMode]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadJobs();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadJobs]);

  return (
    <div className="space-y-8">
      <section className="rounded-3xl bg-gradient-to-br from-[#102542] via-[#133866] to-[#1677E8] px-6 py-12 text-white sm:px-10">
        <div className="max-w-2xl">
          <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-blue-100">
            Open Opportunities
          </span>
          <h1 className="mt-4 text-3xl sm:text-4xl font-bold tracking-tight">
            Find your next role with us
          </h1>
          <p className="mt-3 text-sm sm:text-base text-blue-100/90 leading-relaxed">
            Browse active job openings, apply directly without creating an account, and track your
            application progress securely using your reference code.
          </p>
        </div>
      </section>

      <div className="card p-4">
        <div className="grid gap-3 md:grid-cols-[1fr,200px,180px]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#94A3B8]" />
            <input
              type="text"
              className="input pl-10"
              placeholder="Search roles by title, skill, or location..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search open jobs"
            />
          </div>
          <select
            className="input"
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            aria-label="Filter by department"
          >
            <option value="All">All Departments</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <select
            className="input"
            value={workMode}
            onChange={(e) => setWorkMode(e.target.value)}
            aria-label="Filter by work mode"
          >
            <option value="All">All Work Modes</option>
            <option value="Remote">Remote</option>
            <option value="Hybrid">Hybrid</option>
            <option value="On-site">On-site</option>
          </select>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadJobs} />}

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          <SkeletonCard className="h-48" />
          <SkeletonCard className="h-48" />
          <SkeletonCard className="h-48" />
          <SkeletonCard className="h-48" />
        </div>
      ) : jobs.length === 0 ? (
        <EmptyState
          title="No active roles match your search"
          description="Try clearing your filters or check back soon as recruiters publish new openings."
          icon={<Briefcase className="h-6 w-6" />}
          action={
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setDepartment('All');
                setWorkMode('All');
              }}
              className="btn-secondary"
            >
              Reset filters
            </button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {jobs.map((job) => (
            <article key={job._id} className="card p-6 flex flex-col justify-between hover:border-[#BFDBFE] transition">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wide text-[#1677E8]">
                      {job.department}
                    </span>
                    <h2 className="mt-1 text-lg font-bold text-[#172033]">{job.title}</h2>
                  </div>
                  <span className="rounded-full border border-[#DCE4F0] bg-[#F8FAFD] px-2.5 py-0.5 text-xs font-medium text-[#475569]">
                    {job.workMode}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap gap-3 text-xs text-[#64748B]">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    {job.location}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    {job.employmentType}
                  </span>
                  <span>{job.openings} opening{job.openings === 1 ? '' : 's'}</span>
                  {job.deadline && <span>Apply by {formatDate(job.deadline)}</span>}
                </div>

                <p className="mt-3 line-clamp-2 text-sm text-[#475569] leading-relaxed">
                  {job.description}
                </p>

                {job.requiredSkills.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {job.requiredSkills.slice(0, 5).map((skill) => (
                      <span
                        key={skill}
                        className="rounded-lg bg-[#EFF6FF] px-2 py-0.5 text-xs font-medium text-[#1677E8]"
                      >
                        {skill}
                      </span>
                    ))}
                    {job.requiredSkills.length > 5 && (
                      <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-xs text-[#64748B]">
                        +{job.requiredSkills.length - 5}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="mt-5 pt-4 border-t border-[#EEF2F7] flex items-center justify-between">
                <span className="text-xs text-[#64748B]">
                  {job.experienceMin !== null || job.experienceMax !== null
                    ? `${job.experienceMin ?? 0}–${job.experienceMax ?? '10+'} yrs exp`
                    : 'All experience levels'}
                </span>
                <Link
                  to={`/careers/${job._id}`}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1677E8] hover:text-[#125EC0]"
                >
                  View & Apply
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
