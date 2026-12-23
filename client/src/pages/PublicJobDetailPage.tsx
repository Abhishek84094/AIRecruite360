import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileUp,
  FolderArchive,
  MapPin,
  Users,
} from 'lucide-react';
import { api, ApiError } from '../services/api';
import type { Job } from '../types';
import { formatDate } from '../utils/format';
import { ErrorBanner, LoadingState } from '../components/common/StateViews';

interface SubmitSuccess {
  referenceCode: string;
  statusToken: string;
  jobTitle: string;
  submittedAt: string;
}

export function PublicJobDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [job, setJob] = useState<Job | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Form fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [githubUrl, setGithubUrl] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [skills, setSkills] = useState('');
  const [coverLetter, setCoverLetter] = useState('');
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [projectFile, setProjectFile] = useState<File | null>(null);
  const [submitError, setSubmitError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState<SubmitSuccess | null>(null);
  const [copiedTracking, setCopiedTracking] = useState(false);

  useEffect(() => {
    let active = true;
    async function fetchJob() {
      setLoading(true);
      setLoadError('');
      try {
        const data = await api.get<{ job: Job }>(`/jobs/${id}`);
        if (active) setJob(data.job);
      } catch (err) {
        if (active) {
          setLoadError(err instanceof ApiError ? err.message : 'Job posting not found.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    if (id) void fetchJob();
    return () => {
      active = false;
    };
  }, [id]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!job) return;

    setSubmitError('');
    const nextFieldErrors: Record<string, string> = {};
    if (fullName.trim().length < 2) nextFieldErrors.fullName = 'Full name is required.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      nextFieldErrors.email = 'Please enter a valid email address.';
    }
    if (!resumeFile) {
      nextFieldErrors.resume = 'Please upload your resume (PDF or DOCX).';
    } else {
      const ext = resumeFile.name.toLowerCase().slice(resumeFile.name.lastIndexOf('.'));
      if (!['.pdf', '.docx'].includes(ext)) {
        nextFieldErrors.resume = 'Only .pdf and .docx resumes are accepted.';
      } else if (resumeFile.size > 10 * 1024 * 1024) {
        nextFieldErrors.resume = 'Resume must be 10 MB or smaller.';
      }
    }
    if (projectFile) {
      if (!projectFile.name.toLowerCase().endsWith('.zip')) {
        nextFieldErrors.project = 'Project upload must be a .zip file.';
      } else if (projectFile.size > 25 * 1024 * 1024) {
        nextFieldErrors.project = 'Project ZIP must be 25 MB or smaller.';
      }
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setSubmitError('Please fix the highlighted fields before submitting.');
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('jobId', job._id);
      formData.append('fullName', fullName.trim());
      formData.append('email', email.trim());
      formData.append('phone', phone.trim());
      formData.append('location', location.trim());
      formData.append('linkedinUrl', linkedinUrl.trim());
      formData.append('githubUrl', githubUrl.trim());
      formData.append('portfolioUrl', portfolioUrl.trim());
      formData.append('skills', skills.trim());
      formData.append('coverLetter', coverLetter.trim());
      if (resumeFile) formData.append('resume', resumeFile);
      if (projectFile) formData.append('project', projectFile);

      const data = await api.post<SubmitSuccess>('/applications', formData);
      setSuccess(data);
    } catch (err) {
      if (err instanceof ApiError) {
        setSubmitError(err.message);
        if (err.errors?.length) {
          const mapped: Record<string, string> = {};
          err.errors.forEach((fe) => {
            mapped[fe.field] = fe.message;
          });
          setFieldErrors(mapped);
        }
      } else {
        setSubmitError('Could not submit your application. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingState label="Loading job details..." />;
  if (loadError || !job) {
    return (
      <div className="space-y-4">
        <Link to="/careers" className="inline-flex items-center gap-1.5 text-sm text-[#64748B] hover:text-[#172033]">
          <ArrowLeft className="h-4 w-4" /> Back to open roles
        </Link>
        <ErrorBanner message={loadError || 'Job not found.'} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Link to="/careers" className="inline-flex items-center gap-1.5 text-sm font-medium text-[#64748B] hover:text-[#1677E8]">
        <ArrowLeft className="h-4 w-4" /> Back to all open roles
      </Link>

      <div className="grid gap-6 lg:grid-cols-[1.2fr,1fr]">
        {/* Job Info */}
        <div className="card p-6 sm:p-8 space-y-6">
          <div>
            <span className="inline-flex rounded-full bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#1677E8]">
              {job.department}
            </span>
            <h1 className="mt-3 text-2xl sm:text-3xl font-bold text-[#172033]">{job.title}</h1>
            <div className="mt-3 flex flex-wrap gap-4 text-sm text-[#64748B]">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4" /> {job.location} ({job.workMode})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-4 w-4" /> {job.employmentType}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-4 w-4" /> {job.openings} opening{job.openings === 1 ? '' : 's'}
              </span>
            </div>
            {job.deadline && (
              <p className="mt-2 text-xs text-[#64748B]">
                Application deadline: <strong className="text-[#172033]">{formatDate(job.deadline)}</strong>
              </p>
            )}
          </div>

          <div className="border-t border-[#EEF2F7] pt-5">
            <h2 className="text-base font-bold text-[#172033]">About this role</h2>
            <p className="mt-2 whitespace-pre-line text-sm text-[#334155] leading-relaxed">
              {job.description}
            </p>
          </div>

          {job.requiredSkills.length > 0 && (
            <div className="border-t border-[#EEF2F7] pt-5">
              <h2 className="text-base font-bold text-[#172033]">Required skills</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {job.requiredSkills.map((skill) => (
                  <span key={skill} className="rounded-lg bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#1677E8]">
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          )}

          {job.niceToHaveSkills.length > 0 && (
            <div className="border-t border-[#EEF2F7] pt-5">
              <h2 className="text-base font-bold text-[#172033]">Nice-to-have skills</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {job.niceToHaveSkills.map((skill) => (
                  <span key={skill} className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-medium text-[#475569]">
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Apply Form or Confirmation */}
        <div className="card p-6 sm:p-7 h-fit">
          {success ? (
            <div className="space-y-4 text-center py-4">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <h2 className="text-xl font-bold text-[#172033]">Application received!</h2>
              <p className="text-sm text-[#64748B]">
                Thank you for applying to <strong>{success.jobTitle}</strong>. Bookmark your private
                tracking link below to check status updates and join scheduled interviews.
              </p>

              <div className="rounded-xl border border-[#DCE4F0] bg-[#F8FAFD] p-4 text-left space-y-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                    Reference code
                  </p>
                  <p className="font-mono text-sm font-bold text-[#172033]">{success.referenceCode}</p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                    Private status token
                  </p>
                  <p className="break-all font-mono text-xs text-[#334155]">{success.statusToken}</p>
                </div>
              </div>

              <div className="flex flex-col gap-2 pt-2">
                <Link
                  to={`/application-status?ref=${encodeURIComponent(success.referenceCode)}&token=${encodeURIComponent(success.statusToken)}`}
                  className="btn-primary w-full"
                >
                  Track Application Status
                </Link>
                <button
                  type="button"
                  onClick={async () => {
                    const trackingUrl = `${window.location.origin}/application-status?ref=${encodeURIComponent(
                      success.referenceCode
                    )}&token=${encodeURIComponent(success.statusToken)}`;
                    try {
                      await navigator.clipboard.writeText(trackingUrl);
                      setCopiedTracking(true);
                      setTimeout(() => setCopiedTracking(false), 2500);
                    } catch {
                      // Clipboard blocked
                    }
                  }}
                  className="btn-secondary w-full"
                >
                  {copiedTracking ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-600" />
                      Copied Private Tracking Link
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      Copy Private Tracking Link
                    </>
                  )}
                </button>
                <Link to="/careers" className="btn-secondary w-full">
                  Browse More Jobs
                </Link>
              </div>
            </div>
          ) : (
            <>
              <h2 className="text-xl font-bold text-[#172033]">Apply for this position</h2>
              <p className="mt-1 text-xs text-[#64748B]">
                Fields marked * are required. Resumes are stored privately for recruiter review only.
              </p>

              {submitError && (
                <div className="mt-4">
                  <ErrorBanner message={submitError} />
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
                <div>
                  <label htmlFor="apply-name" className="label">Full name *</label>
                  <input
                    id="apply-name"
                    type="text"
                    className="input"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Your full name"
                    required
                  />
                  {fieldErrors.fullName && <p className="mt-1 text-xs text-red-600">{fieldErrors.fullName}</p>}
                </div>

                <div>
                  <label htmlFor="apply-email" className="label">Email address *</label>
                  <input
                    id="apply-email"
                    type="email"
                    className="input"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    required
                  />
                  {fieldErrors.email && <p className="mt-1 text-xs text-red-600">{fieldErrors.email}</p>}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="apply-phone" className="label">Phone</label>
                    <input
                      id="apply-phone"
                      type="tel"
                      className="input"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                    />
                  </div>
                  <div>
                    <label htmlFor="apply-location" className="label">Location</label>
                    <input
                      id="apply-location"
                      type="text"
                      className="input"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="City, Country"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="apply-skills" className="label">Key skills (comma-separated)</label>
                  <input
                    id="apply-skills"
                    type="text"
                    className="input"
                    value={skills}
                    onChange={(e) => setSkills(e.target.value)}
                    placeholder="React, TypeScript, Node.js, MongoDB"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="apply-linkedin" className="label">LinkedIn URL</label>
                    <input
                      id="apply-linkedin"
                      type="url"
                      className="input"
                      value={linkedinUrl}
                      onChange={(e) => setLinkedinUrl(e.target.value)}
                      placeholder="https://linkedin.com/in/..."
                    />
                  </div>
                  <div>
                    <label htmlFor="apply-github" className="label">GitHub URL</label>
                    <input
                      id="apply-github"
                      type="url"
                      className="input"
                      value={githubUrl}
                      onChange={(e) => setGithubUrl(e.target.value)}
                      placeholder="https://github.com/..."
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="apply-portfolio" className="label">Portfolio URL</label>
                  <input
                    id="apply-portfolio"
                    type="url"
                    className="input"
                    value={portfolioUrl}
                    onChange={(e) => setPortfolioUrl(e.target.value)}
                    placeholder="https://..."
                  />
                </div>

                <div>
                  <label htmlFor="apply-resume" className="label">Resume (PDF or DOCX, max 10 MB) *</label>
                  <label
                    htmlFor="apply-resume"
                    className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-dashed border-[#BFDBFE] bg-[#F8FBFF] px-4 py-3 text-sm hover:bg-[#EFF6FF] transition"
                  >
                    <span className="flex items-center gap-2 text-[#334155] truncate">
                      <FileUp className="h-4 w-4 shrink-0 text-[#1677E8]" />
                      {resumeFile ? resumeFile.name : 'Choose PDF or DOCX file...'}
                    </span>
                    <span className="text-xs font-semibold text-[#1677E8]">Browse</span>
                  </label>
                  <input
                    id="apply-resume"
                    type="file"
                    accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    className="sr-only"
                    onChange={(e) => setResumeFile(e.target.files?.[0] || null)}
                  />
                  {fieldErrors.resume && <p className="mt-1 text-xs text-red-600">{fieldErrors.resume}</p>}
                </div>

                <div>
                  <label htmlFor="apply-project" className="label">Project ZIP (optional, max 25 MB)</label>
                  <label
                    htmlFor="apply-project"
                    className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-dashed border-[#DCE4F0] bg-[#FAFBFD] px-4 py-3 text-sm hover:bg-[#F3F6FB] transition"
                  >
                    <span className="flex items-center gap-2 text-[#475569] truncate">
                      <FolderArchive className="h-4 w-4 shrink-0 text-[#64748B]" />
                      {projectFile ? projectFile.name : 'Optional source code archive (.zip)'}
                    </span>
                    <span className="text-xs font-semibold text-[#475569]">Browse</span>
                  </label>
                  <input
                    id="apply-project"
                    type="file"
                    accept=".zip,application/zip"
                    className="sr-only"
                    onChange={(e) => setProjectFile(e.target.files?.[0] || null)}
                  />
                  {fieldErrors.project && <p className="mt-1 text-xs text-red-600">{fieldErrors.project}</p>}
                </div>

                <div>
                  <label htmlFor="apply-cover" className="label">Cover letter / note (optional)</label>
                  <textarea
                    id="apply-cover"
                    rows={3}
                    className="input resize-none"
                    value={coverLetter}
                    onChange={(e) => setCoverLetter(e.target.value)}
                    placeholder="Briefly highlight why you're excited about this role..."
                  />
                </div>

                <button type="submit" disabled={submitting} className="btn-primary w-full">
                  {submitting ? 'Submitting application...' : 'Submit Application'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
