import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Briefcase,
  Copy,
  Eye,
  Link2,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { api, ApiError } from '../services/api';
import type { EmploymentType, Job, JobStatus, WorkMode } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { EmptyState, ErrorBanner, SkeletonCard } from '../components/common/StateViews';

interface JobFormState {
  title: string;
  department: string;
  location: string;
  workMode: WorkMode;
  employmentType: EmploymentType;
  experienceMin: string;
  experienceMax: string;
  description: string;
  requiredSkills: string;
  niceToHaveSkills: string;
  openings: string;
  deadline: string;
  status: JobStatus;
}

const EMPTY_FORM: JobFormState = {
  title: '',
  department: '',
  location: '',
  workMode: 'Hybrid',
  employmentType: 'Full-time',
  experienceMin: '',
  experienceMax: '',
  description: '',
  requiredSkills: '',
  niceToHaveSkills: '',
  openings: '1',
  deadline: '',
  status: 'Active',
};

export function JobsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [locations, setLocations] = useState<string[]>([]);
  const [statusSummary, setStatusSummary] = useState<Record<string, number>>({});
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [departmentFilter, setDepartmentFilter] = useState('All');
  const [locationFilter, setLocationFilter] = useState('All');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<Job | null>(null);
  const [form, setForm] = useState<JobFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadJobs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', '20');
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter !== 'All') params.set('status', statusFilter);
      if (departmentFilter !== 'All') params.set('department', departmentFilter);
      if (locationFilter !== 'All') params.set('location', locationFilter);
      const data = await api.get<{
        jobs: Job[];
        pagination?: { page: number; limit: number; total: number; totalPages: number };
        facets: {
          departments: string[];
          locations?: string[];
          statusSummary?: Record<string, number>;
        };
      }>(`/jobs?${params.toString()}`);
      setJobs(data.jobs);
      if (data.pagination) setPagination(data.pagination);
      setDepartments(data.facets?.departments || []);
      setLocations(data.facets?.locations || []);
      setStatusSummary(data.facets?.statusSummary || {});
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to fetch jobs.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, departmentFilter, locationFilter, page]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadJobs();
    }, 150);
    return () => clearTimeout(t);
  }, [loadJobs]);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      openCreate();
      searchParams.delete('new');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const openCreate = () => {
    setEditingJob(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (job: Job) => {
    setEditingJob(job);
    setForm({
      title: job.title,
      department: job.department,
      location: job.location,
      workMode: job.workMode,
      employmentType: job.employmentType,
      experienceMin: job.experienceMin !== null ? String(job.experienceMin) : '',
      experienceMax: job.experienceMax !== null ? String(job.experienceMax) : '',
      description: job.description,
      requiredSkills: job.requiredSkills.join(', '),
      niceToHaveSkills: job.niceToHaveSkills.join(', '),
      openings: String(job.openings),
      deadline: job.deadline ? job.deadline.slice(0, 10) : '',
      status: job.status,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (form.title.trim().length < 2) {
      setFormError('Job title is required.');
      return;
    }
    if (form.department.trim().length < 2) {
      setFormError('Department is required.');
      return;
    }
    if (form.description.trim().length < 20) {
      setFormError('Job description must be at least 20 characters.');
      return;
    }
    if (!Number(form.openings) || Number(form.openings) < 1) {
      setFormError('Openings must be at least 1.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        department: form.department.trim(),
        location: form.location.trim(),
        workMode: form.workMode,
        employmentType: form.employmentType,
        experienceMin: form.experienceMin === '' ? null : Number(form.experienceMin),
        experienceMax: form.experienceMax === '' ? null : Number(form.experienceMax),
        description: form.description.trim(),
        requiredSkills: form.requiredSkills,
        niceToHaveSkills: form.niceToHaveSkills,
        openings: Number(form.openings),
        deadline: form.deadline || null,
        status: form.status,
      };

      if (editingJob) {
        await api.patch(`/jobs/${editingJob._id}`, payload);
        showToast('Job updated successfully.');
      } else {
        await api.post('/jobs', payload);
        showToast('Job created successfully.');
      }
      setModalOpen(false);
      void loadJobs();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Failed to save job.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (job: Job, status: JobStatus) => {
    try {
      await api.patch(`/jobs/${job._id}/status`, { status });
      showToast(`"${job.title}" moved to ${status}.`);
      void loadJobs();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update job status.');
    }
  };

  const handleDuplicate = async (job: Job) => {
    try {
      await api.post(`/jobs/${job._id}/duplicate`);
      showToast(`Duplicated "${job.title}" as draft.`);
      void loadJobs();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to duplicate job.');
    }
  };

  const handleDelete = async (job: Job) => {
    const confirmed = window.confirm(
      `Delete "${job.title}"? (Jobs with existing applications will be closed safely instead of deleted.)`
    );
    if (!confirmed) return;
    try {
      const res = await api.delete<{ archived?: boolean }>(`/jobs/${job._id}`);
      showToast(
        res.archived
          ? `"${job.title}" was closed safely because applications exist.`
          : `"${job.title}" deleted.`
      );
      void loadJobs();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to delete job.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#172033]">Jobs Management</h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Create, publish, filter, and manage job openings.
          </p>
        </div>
        <button type="button" onClick={openCreate} className="btn-primary">
          <Plus className="h-4 w-4" />
          Create Job
        </button>
      </div>

      {toast && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-700">
          {toast}
        </div>
      )}

      {error && <ErrorBanner message={error} onRetry={loadJobs} />}

      {/* Status tabs & Filters */}
      <div className="card p-4 space-y-4">
        <div className="flex flex-wrap gap-2 border-b border-[#EEF2F7] pb-3">
          {(['All', 'Active', 'Draft', 'Closed'] as const).map((tab) => {
            const active = statusFilter === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-[#EFF6FF] text-[#1677E8]'
                    : 'text-[#64748B] hover:bg-[#F3F6FB] hover:text-[#172033]'
                }`}
              >
                {tab}{' '}
                <span className="ml-1 opacity-75">{statusSummary[tab] ?? 0}</span>
              </button>
            );
          })}
        </div>

        <div className="grid gap-3 md:grid-cols-[1fr,190px,190px]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#94A3B8]" />
            <input
              type="text"
              className="input pl-10"
              placeholder="Search jobs by title, department, or skill..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <select
            className="input"
            value={departmentFilter}
            onChange={(e) => {
              setDepartmentFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter jobs by department"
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
            value={locationFilter}
            onChange={(e) => {
              setLocationFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter jobs by location"
          >
            <option value="All">All Locations</option>
            {locations.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Jobs Table */}
      {loading ? (
        <SkeletonCard className="h-72" />
      ) : jobs.length === 0 ? (
        <EmptyState
          title="No jobs found"
          description="Create a new job posting or adjust your filters to see existing openings."
          icon={<Briefcase className="h-6 w-6" />}
          action={
            <button type="button" onClick={openCreate} className="btn-primary">
              <Plus className="h-4 w-4" />
              Create Job
            </button>
          }
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                <tr>
                  <th className="px-5 py-3.5">Job Title</th>
                  <th className="px-4 py-3.5">Department</th>
                  <th className="px-4 py-3.5">Location</th>
                  <th className="px-4 py-3.5">Type</th>
                  <th className="px-4 py-3.5 text-center">Openings</th>
                  <th className="px-4 py-3.5 text-center">Applications</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F7]">
                {jobs.map((job) => (
                  <tr key={job._id} className="hover:bg-[#FAFBFD] transition">
                    <td className="px-5 py-3.5 font-semibold text-[#172033]">
                      <Link to={`/jobs/${job._id}`} className="hover:text-[#1677E8]">
                        {job.title}
                      </Link>
                    </td>
                    <td className="px-4 py-3.5 text-[#475569]">{job.department}</td>
                    <td className="px-4 py-3.5 text-[#475569]">
                      {job.location}
                      <span className="block text-xs text-[#64748B]">{job.workMode}</span>
                    </td>
                    <td className="px-4 py-3.5 text-[#475569]">{job.employmentType}</td>
                    <td className="px-4 py-3.5 text-center text-[#172033]">{job.openings}</td>
                    <td className="px-4 py-3.5 text-center font-semibold text-[#1677E8]">
                      <Link to={`/candidates?jobId=${job._id}`}>
                        {job.applicationCount ?? 0}
                      </Link>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={job.status} />
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          to={`/jobs/${job._id}`}
                          className="rounded-lg p-1.5 text-[#475569] hover:bg-[#EFF6FF] hover:text-[#1677E8]"
                          title="View details"
                        >
                          <Eye className="h-4 w-4" />
                        </Link>
                        {job.status === 'Active' && (
                          <button
                            type="button"
                            onClick={async () => {
                              const url = `${window.location.origin}/careers/${job._id}`;
                              try {
                                await navigator.clipboard.writeText(url);
                                showToast(`Copied public apply link for "${job.title}".`);
                              } catch {
                                showToast(`Public apply link: ${url}`);
                              }
                            }}
                            className="rounded-lg p-1.5 text-[#475569] hover:bg-[#EFF6FF] hover:text-[#1677E8]"
                            title="Copy public candidate apply link"
                          >
                            <Link2 className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEdit(job)}
                          className="rounded-lg p-1.5 text-[#475569] hover:bg-[#EFF6FF] hover:text-[#1677E8]"
                          title="Edit job"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicate(job)}
                          className="rounded-lg p-1.5 text-[#475569] hover:bg-[#F3F6FB]"
                          title="Duplicate as draft"
                        >
                          <Copy className="h-4 w-4" />
                        </button>
                        {job.status !== 'Active' ? (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(job, 'Active')}
                            className="rounded-lg px-2 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                          >
                            Publish
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(job, 'Closed')}
                            className="rounded-lg px-2 py-1 text-xs font-semibold text-amber-700 hover:bg-amber-50"
                          >
                            Close
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDelete(job)}
                          className="rounded-lg p-1.5 text-[#64748B] hover:bg-red-50 hover:text-red-600"
                          title="Delete or close job"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-[#EEF2F7] px-5 py-3 text-xs text-[#64748B]">
              <span>
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} jobs)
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

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#172033]/40 p-4">
          <div className="card w-full max-w-2xl max-h-[92vh] overflow-y-auto p-6 sm:p-7">
            <div className="flex items-center justify-between border-b border-[#EEF2F7] pb-4">
              <h2 className="text-xl font-bold text-[#172033]">
                {editingJob ? 'Edit Job Posting' : 'Create New Job'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F3F6FB]"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="mt-4">
                <ErrorBanner message={formError} />
              </div>
            )}

            <form onSubmit={handleSave} className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="job-title" className="label">Job title *</label>
                  <input
                    id="job-title"
                    type="text"
                    className="input"
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="Senior Frontend Engineer"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="job-dept" className="label">Department *</label>
                  <input
                    id="job-dept"
                    type="text"
                    className="input"
                    value={form.department}
                    onChange={(e) => setForm({ ...form, department: e.target.value })}
                    placeholder="Engineering"
                    required
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="job-location" className="label">Location *</label>
                  <input
                    id="job-location"
                    type="text"
                    className="input"
                    value={form.location}
                    onChange={(e) => setForm({ ...form, location: e.target.value })}
                    placeholder="Bengaluru / Remote"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="job-mode" className="label">Work mode</label>
                  <select
                    id="job-mode"
                    className="input"
                    value={form.workMode}
                    onChange={(e) => setForm({ ...form, workMode: e.target.value as WorkMode })}
                  >
                    <option value="On-site">On-site</option>
                    <option value="Hybrid">Hybrid</option>
                    <option value="Remote">Remote</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="job-type" className="label">Employment type</label>
                  <select
                    id="job-type"
                    className="input"
                    value={form.employmentType}
                    onChange={(e) =>
                      setForm({ ...form, employmentType: e.target.value as EmploymentType })
                    }
                  >
                    <option value="Full-time">Full-time</option>
                    <option value="Part-time">Part-time</option>
                    <option value="Contract">Contract</option>
                    <option value="Internship">Internship</option>
                  </select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-4">
                <div>
                  <label htmlFor="job-openings" className="label">Openings *</label>
                  <input
                    id="job-openings"
                    type="number"
                    min={1}
                    className="input"
                    value={form.openings}
                    onChange={(e) => setForm({ ...form, openings: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <label htmlFor="job-exp-min" className="label">Min exp (yrs)</label>
                  <input
                    id="job-exp-min"
                    type="number"
                    min={0}
                    className="input"
                    value={form.experienceMin}
                    onChange={(e) => setForm({ ...form, experienceMin: e.target.value })}
                  />
                </div>
                <div>
                  <label htmlFor="job-exp-max" className="label">Max exp (yrs)</label>
                  <input
                    id="job-exp-max"
                    type="number"
                    min={0}
                    className="input"
                    value={form.experienceMax}
                    onChange={(e) => setForm({ ...form, experienceMax: e.target.value })}
                  />
                </div>
                <div>
                  <label htmlFor="job-deadline" className="label">Deadline</label>
                  <input
                    id="job-deadline"
                    type="date"
                    className="input"
                    value={form.deadline}
                    onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="job-req-skills" className="label">
                  Required skills (comma-separated)
                </label>
                <input
                  id="job-req-skills"
                  type="text"
                  className="input"
                  value={form.requiredSkills}
                  onChange={(e) => setForm({ ...form, requiredSkills: e.target.value })}
                  placeholder="React, TypeScript, Node.js, MongoDB"
                />
              </div>

              <div>
                <label htmlFor="job-nice-skills" className="label">
                  Nice-to-have skills (comma-separated)
                </label>
                <input
                  id="job-nice-skills"
                  type="text"
                  className="input"
                  value={form.niceToHaveSkills}
                  onChange={(e) => setForm({ ...form, niceToHaveSkills: e.target.value })}
                  placeholder="Docker, AWS, Playwright"
                />
              </div>

              <div>
                <label htmlFor="job-desc" className="label">Description *</label>
                <textarea
                  id="job-desc"
                  rows={5}
                  className="input"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Outline responsibilities, qualifications, and team context..."
                  required
                />
              </div>

              <div>
                <label htmlFor="job-status" className="label">Status</label>
                <select
                  id="job-status"
                  className="input max-w-xs"
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as JobStatus })}
                >
                  <option value="Draft">Draft</option>
                  <option value="Active">Active (Visible on Careers Portal)</option>
                  <option value="Closed">Closed</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-[#EEF2F7] pt-4">
                <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="btn-primary">
                  {saving ? 'Saving...' : editingJob ? 'Save Changes' : 'Create Job'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
