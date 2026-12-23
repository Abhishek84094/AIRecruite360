const TONE_MAP: Record<string, string> = {
  // Job & general statuses
  Active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Draft: 'bg-amber-50 text-amber-700 border-amber-200',
  Closed: 'bg-slate-100 text-slate-600 border-slate-200',

  // Application stages
  Applied: 'bg-slate-100 text-slate-700 border-slate-200',
  Screening: 'bg-sky-50 text-sky-700 border-sky-200',
  Shortlisted: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Interview: 'bg-blue-50 text-blue-700 border-blue-200',
  Offer: 'bg-violet-50 text-violet-700 border-violet-200',
  Hired: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  Rejected: 'bg-red-50 text-red-700 border-red-200',
  Withdrawn: 'bg-slate-100 text-slate-600 border-slate-200',

  // Interview statuses
  Scheduled: 'bg-blue-50 text-blue-700 border-blue-200',
  Rescheduled: 'bg-amber-50 text-amber-700 border-amber-200',
  Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Cancelled: 'bg-red-50 text-red-700 border-red-200',
  'No-show': 'bg-orange-50 text-orange-700 border-orange-200',

  // Offer statuses
  Sent: 'bg-blue-50 text-blue-700 border-blue-200',
  Accepted: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Declined: 'bg-red-50 text-red-700 border-red-200',
  Expired: 'bg-slate-100 text-slate-600 border-slate-200',

  // Evaluation statuses
  Queued: 'bg-slate-100 text-slate-700 border-slate-200',
  Processing: 'bg-blue-50 text-blue-700 border-blue-200',
  Failed: 'bg-red-50 text-red-700 border-red-200',
};

export function StatusBadge({ status, className = '' }: { status: string; className?: string }) {
  const tone = TONE_MAP[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${tone} ${className}`}
    >
      {status}
    </span>
  );
}
