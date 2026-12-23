import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle2, Lock, Mail } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../services/api';
import { BrandLogo } from '../components/common/BrandLogo';
import { ErrorBanner } from '../components/common/StateViews';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from || '/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F9FC] grid lg:grid-cols-2">
      <div className="hidden lg:flex flex-col justify-between bg-[#102542] p-12 text-white">
        <BrandLogo dark />
        <div className="max-w-md space-y-6">
          <h1 className="text-4xl font-bold leading-tight">
            Centralized hiring, clear pipelines, evidence-based decisions.
          </h1>
          <p className="text-blue-100/90 leading-relaxed">
            Manage open jobs, review applicants, schedule interviews, track offers, and inspect
            MongoDB-backed hiring metrics inside one workspace.
          </p>
          <ul className="space-y-3 text-sm text-blue-100">
            {[
              'Real-time MongoDB pipeline counts & funnel tracking',
              'Private, access-controlled PDF/DOCX resume handling',
              'Advisory deterministic skill matching & optional Groq AI insights',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#60A5FA]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-blue-200/70">AIRecruit360 — MERN Recruitment Platform</p>
      </div>

      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <BrandLogo />
          </div>
          <div className="card p-7 sm:p-8">
            <h2 className="text-2xl font-bold text-[#172033]">Recruiter sign in</h2>
            <p className="mt-1.5 text-sm text-[#64748B]">
              Access your jobs, candidate pipeline, interviews, and analytics.
            </p>

            {error && (
              <div className="mt-5">
                <ErrorBanner message={error} />
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              <div>
                <label htmlFor="login-email" className="label">
                  Email address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#94A3B8]" />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    className="input pl-10"
                    placeholder="you@company.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div>
                <label htmlFor="login-password" className="label">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#94A3B8]" />
                  <input
                    id="login-password"
                    type="password"
                    autoComplete="current-password"
                    className="input pl-10"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>
              </div>

              <button type="submit" disabled={submitting} className="btn-primary w-full mt-2">
                {submitting ? 'Signing in...' : 'Sign in'}
              </button>
            </form>

            <div className="mt-6 flex flex-col gap-2 border-t border-[#EEF2F7] pt-5 text-center text-sm text-[#64748B]">
              <p>
                New recruiter?{' '}
                <Link to="/register" className="font-semibold text-[#1677E8] hover:underline">
                  Create an account
                </Link>
              </p>
              <p>
                Looking for open positions?{' '}
                <Link to="/careers" className="font-medium text-[#172033] hover:text-[#1677E8] hover:underline">
                  Visit Careers Portal
                </Link>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
