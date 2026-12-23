import { useCallback, useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { api, ApiError } from '../services/api';
import { EmptyState, ErrorBanner, SkeletonCard } from '../components/common/StateViews';

interface AnalyticsPayload {
  range: string;
  metrics: {
    totalApplications: number;
    hiredCount: number;
    hiringConversionRate: number;
    avgTimeToHireDays: number | null;
    offerAcceptanceRate: number | null;
    totalOffers: number;
    decidedOffers: number;
    acceptedOffers: number;
    activeJobs: number;
  };
  applicationsByStage: Array<{ stage: string; count: number }>;
  applicationsByJob: Array<{ jobTitle: string; count: number }>;
  hiringTrend: Array<{ date: string; applications: number; hires: number }>;
  sourceBreakdown: Array<{ source: string; count: number; percentage: number }>;
  definitions: Record<string, string>;
}

const PIE_COLORS = ['#1677E8', '#10B981', '#8B5CF6', '#F59E0B', '#64748B'];

export function AnalyticsPage() {
  const [range, setRange] = useState<'7d' | '30d' | '90d' | 'all'>('30d');
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get<AnalyticsPayload>(`/analytics/overview?range=${range}`);
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load analytics.');
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#172033]">Recruitment Analytics</h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Real MongoDB metrics with transparent calculation definitions and zero fabricated trends.
          </p>
        </div>
        <select
          aria-label="Select analytics date range"
          className="input !w-auto"
          value={range}
          onChange={(e) => setRange(e.target.value as typeof range)}
        >
          <option value="7d">Last 7 days</option>
          <option value="30d">Last 30 days</option>
          <option value="90d">Last 90 days</option>
          <option value="all">All time</option>
        </select>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <div className="grid gap-4 md:grid-cols-4">
          <SkeletonCard className="h-24" />
          <SkeletonCard className="h-24" />
          <SkeletonCard className="h-24" />
          <SkeletonCard className="h-24" />
        </div>
      ) : !data ? null : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="card p-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">Total Applications</p>
              <p className="mt-2 text-3xl font-bold text-[#172033]">{data.metrics.totalApplications}</p>
            </div>
            <div className="card p-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">Hiring Conversion</p>
              <p className="mt-2 text-3xl font-bold text-[#172033]">{data.metrics.hiringConversionRate}%</p>
              <p className="mt-1 text-xs text-[#64748B]">{data.metrics.hiredCount} hired</p>
            </div>
            <div className="card p-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">Avg. Time to Hire</p>
              <p className="mt-2 text-3xl font-bold text-[#172033]">
                {data.metrics.avgTimeToHireDays !== null ? `${data.metrics.avgTimeToHireDays}d` : 'N/A'}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">Only from recorded hires</p>
            </div>
            <div className="card p-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">Offer Acceptance</p>
              <p className="mt-2 text-3xl font-bold text-[#172033]">
                {data.metrics.offerAcceptanceRate !== null ? `${data.metrics.offerAcceptanceRate}%` : 'N/A'}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                {data.metrics.acceptedOffers} / {data.metrics.decidedOffers} decided
              </p>
            </div>
          </div>

          {data.metrics.totalApplications === 0 ? (
            <EmptyState
              title="No application data in this date range"
              description="Switch to 'All time' or wait for candidates to apply before historical charts populate."
              icon={<BarChart3 className="h-6 w-6" />}
            />
          ) : (
            <div className="grid gap-6 lg:grid-cols-2">
              <section className="card p-6">
                <h2 className="text-base font-bold text-[#172033] mb-4">Application & Hiring Trend</h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data.hiringTrend}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#EEF2F7" />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                      <Tooltip />
                      <Area type="monotone" dataKey="applications" stroke="#1677E8" fill="#DBEAFE" name="Applications" />
                      <Area type="monotone" dataKey="hires" stroke="#10B981" fill="#D1FAE5" name="Hires" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </section>

              <section className="card p-6">
                <h2 className="text-base font-bold text-[#172033] mb-4">Applications by Stage</h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.applicationsByStage}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#EEF2F7" vertical={false} />
                      <XAxis dataKey="stage" tick={{ fontSize: 10, fill: '#64748B' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#1677E8" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>

              <section className="card p-6">
                <h2 className="text-base font-bold text-[#172033] mb-4">Applications by Job</h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.applicationsByJob} layout="vertical" margin={{ left: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#EEF2F7" horizontal={false} />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                      <YAxis type="category" dataKey="jobTitle" width={130} tick={{ fontSize: 11, fill: '#475569' }} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#2F88F0" radius={[0, 6, 6, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>

              <section className="card p-6">
                <h2 className="text-base font-bold text-[#172033] mb-4">Application Sources</h2>
                <div className="h-64 flex flex-col sm:flex-row items-center gap-4">
                  <div className="h-52 w-52">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={data.sourceBreakdown} dataKey="count" nameKey="source" innerRadius={48} outerRadius={80}>
                          {data.sourceBreakdown.map((entry, idx) => (
                            <Cell key={entry.source} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <ul className="space-y-2 text-xs">
                    {data.sourceBreakdown.map((src, idx) => (
                      <li key={src.source} className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                        />
                        <span className="text-[#475569]">{src.source}</span>
                        <strong className="text-[#172033]">{src.count} ({src.percentage}%)</strong>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>
            </div>
          )}

          <section className="card p-5 text-xs text-[#475569] space-y-1.5">
            <h2 className="font-bold text-[#172033]">Metric Definitions</h2>
            {Object.entries(data.definitions).map(([key, formula]) => (
              <p key={key}>
                <strong className="text-[#172033]">{key}:</strong> {formula}
              </p>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
