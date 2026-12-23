import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Briefcase,
  CalendarClock,
  Plus,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import { api, ApiError } from '../services/api';
import type { ActivityItem, FunnelStep, Interview, TopMatch } from '../types';
import { formatDate, formatRelativeTime, formatTime, getInitials, toLocalDateKey } from '../utils/format';
import { StatusBadge } from '../components/common/StatusBadge';
import { EmptyState, ErrorBanner, SkeletonCard } from '../components/common/StateViews';

interface DashboardSummary {
  kpis: {
    activeJobs: number;
    totalJobs: number;
    candidatesInPipeline: number;
    totalApplications: number;
    interviewsThisWeek: number;
    openOffers: number;
    screenedCount: number;
    interviewedCount: number;
    hiredCount: number;
  };
  stageCounts: Record<string, number>;
}

const FUNNEL_COLORS = ['#1677E8', '#2F88F0', '#519DF6', '#79B4F8', '#10B981'];

export function DashboardPage() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [funnel, setFunnel] = useState<FunnelStep[]>([]);
  const [upcoming, setUpcoming] = useState<Interview[]>([]);
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [topMatches, setTopMatches] = useState<TopMatch[]>([]);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [sumRes, funRes, intRes, actRes, matchRes] = await Promise.all([
        api.get<DashboardSummary>('/dashboard/summary'),
        api.get<{ funnel: FunnelStep[] }>('/dashboard/funnel'),
        api.get<{ interviews: Interview[] }>('/dashboard/upcoming-interviews?limit=8'),
        api.get<{ activities: ActivityItem[] }>('/dashboard/recent-activity?limit=6'),
        api.get<{ matches: TopMatch[] }>('/dashboard/top-matches?limit=3'),
      ]);
      setSummary(sumRes);
      setFunnel(funRes.funnel);
      setUpcoming(intRes.interviews);
      setActivities(actRes.activities);
      setTopMatches(matchRes.matches);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  // Build 7-day strip starting today (local timezone)
  const weekDays = useMemo(() => {
    const today = new Date();
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today);
      d.setDate(today.getDate() + i);
      const isoKey = toLocalDateKey(d);
      return {
        isoKey,
        dayName: d.toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 1),
        dayNum: d.getDate(),
        hasInterview: upcoming.some((iv) => toLocalDateKey(iv.startAt) === isoKey),
      };
    });
  }, [upcoming]);

  const filteredUpcoming = selectedDay
    ? upcoming.filter((iv) => toLocalDateKey(iv.startAt) === selectedDay)
    : upcoming.slice(0, 4);

  const stageTotal = summary
    ? Math.max(
        1,
        Object.values(summary.stageCounts || {}).reduce((acc, v) => acc + v, 0)
      )
    : 1;

  const isDatabaseEmpty =
    summary &&
    summary.kpis.totalJobs === 0 &&
    summary.kpis.totalApplications === 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#172033]">
            Welcome back, {user?.name?.split(' ')[0] || 'Recruiter'}
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Live hiring metrics calculated directly from MongoDB.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Link to="/ai-insights" className="btn-secondary">
            <Sparkles className="h-4 w-4 text-[#1677E8]" />
            AI Insights
          </Link>
          <Link to="/jobs?new=1" className="btn-primary">
            <Plus className="h-4 w-4" />
            Create Job
          </Link>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadDashboard} />}

      {/* KPI Row */}
      {loading ? (
        <div className="grid gap-4 md:grid-cols-3">
          <SkeletonCard className="h-28" />
          <SkeletonCard className="h-28" />
          <SkeletonCard className="h-28" />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          <Link to="/jobs" className="card p-5 flex items-center justify-between hover:border-[#BFDBFE] transition">
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#1677E8]">
                <Briefcase className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                  Active Jobs
                </p>
                <p className="mt-1 text-3xl font-bold text-[#172033]">
                  {summary?.kpis.activeJobs ?? 0}
                </p>
              </div>
            </div>
            <span className="text-xs font-medium text-[#64748B]">
              {summary?.kpis.totalJobs ?? 0} total
            </span>
          </Link>

          <Link to="/candidates" className="card p-5 flex items-center justify-between hover:border-[#BFDBFE] transition">
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-50 text-sky-600">
                <Users className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                  Candidates in Pipeline
                </p>
                <p className="mt-1 text-3xl font-bold text-[#172033]">
                  {summary?.kpis.candidatesInPipeline ?? 0}
                </p>
              </div>
            </div>
            <span className="text-xs font-medium text-[#64748B]">
              {summary?.kpis.totalApplications ?? 0} apps
            </span>
          </Link>

          <Link to="/interviews" className="card p-5 flex items-center justify-between hover:border-[#BFDBFE] transition">
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-50 text-violet-600">
                <CalendarClock className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                  Interviews This Week
                </p>
                <p className="mt-1 text-3xl font-bold text-[#172033]">
                  {summary?.kpis.interviewsThisWeek ?? 0}
                </p>
              </div>
            </div>
            <span className="text-xs font-medium text-[#64748B]">
              {summary?.kpis.openOffers ?? 0} open offers
            </span>
          </Link>
        </div>
      )}

      {!loading && isDatabaseEmpty && (
        <EmptyState
          title="Your recruitment pipeline is empty"
          description="Create and publish your first job opening so candidates can apply through the public careers portal and populate your dashboard."
          icon={<Briefcase className="h-6 w-6" />}
          action={
            <div className="flex flex-wrap gap-2 justify-center">
              <Link to="/jobs?new=1" className="btn-primary">
                <Plus className="h-4 w-4" />
                Create your first job
              </Link>
              <Link to="/careers" className="btn-secondary">
                Preview Careers Portal
              </Link>
            </div>
          }
        />
      )}

      {/* Main Grid */}
      {!loading && (
        <div className="grid gap-6 xl:grid-cols-[1fr,1.45fr]">
          {/* Left column */}
          <div className="space-y-6">
            {/* Top Matches */}
            <section className="card p-5 sm:p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-base font-bold text-[#172033]">Top Candidate Matches</h2>
                  <p className="text-xs text-[#64748B]">
                    Advisory relevance scores from completed evaluations
                  </p>
                </div>
                <Link to="/candidates" className="text-xs font-semibold text-[#1677E8] hover:underline">
                  View all
                </Link>
              </div>

              {topMatches.length === 0 ? (
                <p className="py-6 text-center text-sm text-[#64748B]">
                  No completed candidate evaluations yet. Open an application to run skill matching.
                </p>
              ) : (
                <ul className="space-y-3">
                  {topMatches.map((m, idx) => (
                    <li key={m.evaluationId}>
                      <Link
                        to={`/candidates/${m.candidateId}`}
                        className="flex items-center justify-between gap-3 rounded-xl border border-[#EEF2F7] p-3 hover:border-[#BFDBFE] hover:bg-[#F8FBFF] transition"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EFF6FF] text-xs font-bold text-[#1677E8]">
                            {idx + 1}
                          </span>
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#172033] text-xs font-semibold text-white">
                            {getInitials(m.candidateName)}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-[#172033]">
                              {m.candidateName}
                            </p>
                            <p className="truncate text-xs text-[#64748B]">{m.jobTitle}</p>
                          </div>
                        </div>
                        <span className="shrink-0 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-xs font-bold text-emerald-700">
                          {m.matchScore}%
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Upcoming Interviews */}
            <section className="card p-5 sm:p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-bold text-[#172033]">Upcoming Interviews</h2>
                <Link to="/interviews" className="text-xs font-semibold text-[#1677E8] hover:underline">
                  Manage
                </Link>
              </div>

              <div className="grid grid-cols-7 gap-1 mb-4">
                {weekDays.map((day) => {
                  const active = selectedDay === day.isoKey;
                  return (
                    <button
                      key={day.isoKey}
                      type="button"
                      onClick={() => setSelectedDay(active ? null : day.isoKey)}
                      className={`flex flex-col items-center rounded-xl py-2 text-xs transition ${
                        active
                          ? 'bg-[#1677E8] text-white'
                          : 'hover:bg-[#F3F6FB] text-[#475569]'
                      }`}
                    >
                      <span className="text-[10px] opacity-80">{day.dayName}</span>
                      <span className="mt-0.5 font-bold">{day.dayNum}</span>
                      <span
                        className={`mt-1 h-1.5 w-1.5 rounded-full ${
                          day.hasInterview
                            ? active
                              ? 'bg-white'
                              : 'bg-[#1677E8]'
                            : 'bg-transparent'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              {filteredUpcoming.length === 0 ? (
                <p className="py-5 text-center text-sm text-[#64748B]">
                  {selectedDay
                    ? 'No interviews scheduled on this day.'
                    : 'No upcoming interviews scheduled.'}
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {filteredUpcoming.map((iv) => {
                    const cand = typeof iv.application?.candidate === 'object' ? iv.application.candidate : null;
                    const job = typeof iv.application?.job === 'object' ? iv.application.job : null;
                    return (
                      <li
                        key={iv._id}
                        className="rounded-xl border border-[#EEF2F7] border-l-4 border-l-[#1677E8] bg-[#FAFBFD] px-3.5 py-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-[#172033]">
                              {cand?.fullName || 'Candidate'} — {iv.round}
                            </p>
                            <p className="text-xs text-[#64748B]">
                              {job?.title || 'Role'} • {formatDate(iv.startAt)} at {formatTime(iv.startAt)}
                            </p>
                          </div>
                          <StatusBadge status={iv.status} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>

          {/* Right column */}
          <div className="space-y-6">
            {/* Recruitment Progress Funnel */}
            <section className="card p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <h2 className="text-base font-bold text-[#172033]">Recruitment Progress</h2>
                  <p className="text-xs text-[#64748B]">
                    Unique applications reaching each pipeline stage
                  </p>
                </div>
                <Link
                  to="/ai-insights?tab=dropoff"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#EFF6FF] px-3 py-1.5 text-xs font-semibold text-[#1677E8] hover:bg-[#DBEAFE] transition"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Analyze drop-off
                </Link>
              </div>

              <div className="grid grid-cols-5 gap-2 mb-4">
                {funnel.map((step) => (
                  <div key={step.key} className="rounded-xl bg-[#F8FAFD] px-2.5 py-2 text-center">
                    <p className="text-[11px] font-medium text-[#64748B] truncate">{step.stage}</p>
                    <p className="mt-0.5 text-lg font-bold text-[#172033]">{step.count}</p>
                    {step.key !== 'Applied' && (
                      <p className="text-[10px] text-[#64748B]">{step.conversionFromPrev}% conv.</p>
                    )}
                  </div>
                ))}
              </div>

              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={funnel} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EEF2F7" vertical={false} />
                    <XAxis dataKey="stage" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #E6ECF5',
                        boxShadow: '0 8px 24px rgba(23,32,51,0.08)',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="count" radius={[8, 8, 0, 0]} maxBarSize={56}>
                      {funnel.map((entry, idx) => (
                        <Cell key={entry.key} fill={FUNNEL_COLORS[idx % FUNNEL_COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <div className="grid gap-6 md:grid-cols-2">
              {/* Recruitment Status */}
              <section className="card p-5 sm:p-6">
                <h2 className="text-base font-bold text-[#172033]">Recruitment Status</h2>
                <p className="mt-0.5 text-xs text-[#64748B]">Current stage distribution</p>

                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-[#F8FAFD] p-3">
                    <p className="text-xs text-[#64748B]">Screening</p>
                    <p className="mt-1 text-2xl font-bold text-[#172033]">
                      {summary?.kpis.screenedCount ?? 0}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFD] p-3">
                    <p className="text-xs text-[#64748B]">Interview</p>
                    <p className="mt-1 text-2xl font-bold text-[#172033]">
                      {summary?.kpis.interviewedCount ?? 0}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex h-3 w-full overflow-hidden rounded-full bg-[#EEF2F7]">
                  {[
                    { key: 'Applied', color: 'bg-slate-400' },
                    { key: 'Screening', color: 'bg-sky-400' },
                    { key: 'Shortlisted', color: 'bg-emerald-500' },
                    { key: 'Interview', color: 'bg-[#1677E8]' },
                    { key: 'Offer', color: 'bg-violet-500' },
                    { key: 'Hired', color: 'bg-emerald-700' },
                  ].map((seg) => {
                    const count = summary?.stageCounts?.[seg.key] || 0;
                    if (count === 0) return null;
                    return (
                      <div
                        key={seg.key}
                        className={seg.color}
                        style={{ width: `${(count / stageTotal) * 100}%` }}
                        title={`${seg.key}: ${count}`}
                      />
                    );
                  })}
                </div>

                <div className="mt-4 space-y-1.5 text-xs">
                  {(['Applied', 'Shortlisted', 'Offer', 'Hired', 'Rejected'] as const).map((s) => (
                    <div key={s} className="flex items-center justify-between text-[#475569]">
                      <span>{s}</span>
                      <span className="font-semibold text-[#172033]">
                        {summary?.stageCounts?.[s] ?? 0}
                      </span>
                    </div>
                  ))}
                </div>
              </section>

              {/* Recent Activity */}
              <section className="card p-5 sm:p-6">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-base font-bold text-[#172033]">Recent Activity</h2>
                  <Link
                    to="/analytics"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#1677E8] hover:underline"
                  >
                    Analytics <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>

                {activities.length === 0 ? (
                  <p className="py-8 text-center text-sm text-[#64748B]">
                    Actions like creating jobs, receiving applications, and scheduling interviews appear here.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#EEF2F7]">
                    {activities.map((item) => (
                      <li key={item._id} className="py-2.5 text-xs">
                        <p className="text-[#172033] leading-snug">{item.summary}</p>
                        <div className="mt-1 flex items-center justify-between text-[#64748B]">
                          <span>{item.actor?.name || item.actorLabel || 'System'}</span>
                          <span>{formatRelativeTime(item.createdAt)}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
