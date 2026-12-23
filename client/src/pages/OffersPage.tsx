import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { FileBadge2, Pencil, Plus, X } from 'lucide-react';
import { api, ApiError } from '../services/api';
import type { Application, Candidate, Job, Offer, OfferStatus } from '../types';
import { formatCurrency, formatDate } from '../utils/format';
import { StatusBadge } from '../components/common/StatusBadge';
import { EmptyState, ErrorBanner, SkeletonCard } from '../components/common/StateViews';

const OFFER_STATUS_OPTIONS: OfferStatus[] = [
  'Draft',
  'Sent',
  'Accepted',
  'Declined',
  'Expired',
  'Withdrawn',
];
const CURRENCIES = ['USD', 'INR', 'EUR', 'GBP', 'CAD', 'AUD'];

export function OffersPage() {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [statusSummary, setStatusSummary] = useState<Record<string, number>>({});
  const [statusFilter, setStatusFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Create / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingOffer, setEditingOffer] = useState<Offer | null>(null);
  const [applicationId, setApplicationId] = useState('');
  const [compensationAmount, setCompensationAmount] = useState('');
  const [currency, setCurrency] = useState('INR');
  const [joiningDate, setJoiningDate] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [status, setStatus] = useState<OfferStatus>('Draft');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const q = statusFilter !== 'All' ? `?status=${encodeURIComponent(statusFilter)}` : '';
      const [offerRes, appRes] = await Promise.all([
        api.get<{ offers: Offer[]; statusSummary: Record<string, number> }>(`/offers${q}`),
        api.get<{ applications: Application[] }>('/applications?limit=200'),
      ]);
      setOffers(offerRes.offers);
      setStatusSummary(offerRes.statusSummary || {});
      setApplications(appRes.applications);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load offers.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const openCreate = () => {
    setEditingOffer(null);
    setApplicationId('');
    setCompensationAmount('');
    setCurrency('INR');
    const exp = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const join = new Date(Date.now() + 45 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    setExpiresAt(exp);
    setJoiningDate(join);
    setStatus('Draft');
    setNotes('');
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (offer: Offer) => {
    setEditingOffer(offer);
    setApplicationId(offer.application?._id || '');
    setCompensationAmount(String(offer.compensationAmount ?? ''));
    setCurrency(offer.currency || 'INR');
    setJoiningDate(offer.joiningDate ? new Date(offer.joiningDate).toISOString().slice(0, 10) : '');
    setExpiresAt(offer.expiresAt ? new Date(offer.expiresAt).toISOString().slice(0, 10) : '');
    setStatus(offer.status);
    setNotes(offer.notes || '');
    setFormError('');
    setModalOpen(true);
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!editingOffer && !applicationId) {
      setFormError('Select an eligible application.');
      return;
    }
    if (!Number(compensationAmount) || Number(compensationAmount) <= 0) {
      setFormError('Compensation amount must be greater than zero.');
      return;
    }
    setSaving(true);
    try {
      if (editingOffer) {
        await api.patch(`/offers/${editingOffer._id}`, {
          compensationAmount: Number(compensationAmount),
          currency,
          joiningDate,
          expiresAt,
          status,
          notes: notes.trim(),
        });
        showToast('Offer updated successfully.');
      } else {
        await api.post('/offers', {
          applicationId,
          compensationAmount: Number(compensationAmount),
          currency,
          joiningDate,
          expiresAt,
          status,
          notes: notes.trim(),
        });
        showToast('Offer created and tracked in platform.');
      }
      setModalOpen(false);
      setEditingOffer(null);
      void loadData();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Could not save offer.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (offer: Offer, nextStatus: OfferStatus) => {
    try {
      await api.patch(`/offers/${offer._id}/status`, { status: nextStatus });
      showToast(`Offer status updated to ${nextStatus}.`);
      void loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update offer status.');
    }
  };

  const eligibleApps = applications.filter((a) => !['Rejected', 'Withdrawn'].includes(a.stage));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#172033]">Offers Management</h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Track compensation offers internally. No e-signature or automated email sending is performed in this MVP.
          </p>
        </div>
        <button type="button" onClick={openCreate} className="btn-primary">
          <Plus className="h-4 w-4" />
          Create Offer
        </button>
      </div>

      {toast && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-700">
          {toast}
        </div>
      )}
      {error && <ErrorBanner message={error} onRetry={loadData} />}

      <div className="flex flex-wrap gap-2">
        {(['All', ...OFFER_STATUS_OPTIONS] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setStatusFilter(tab)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              statusFilter === tab
                ? 'bg-[#EFF6FF] text-[#1677E8]'
                : 'bg-white border border-[#E6ECF5] text-[#64748B] hover:text-[#172033]'
            }`}
          >
            {tab} <span className="ml-1 opacity-75">{statusSummary[tab] ?? 0}</span>
          </button>
        ))}
      </div>

      {loading ? (
        <SkeletonCard className="h-72" />
      ) : offers.length === 0 ? (
        <EmptyState
          title="No offers tracked yet"
          description="Create an offer for a shortlisted or interviewed candidate to track acceptance and joining timelines."
          icon={<FileBadge2 className="h-6 w-6" />}
          action={
            <button type="button" onClick={openCreate} className="btn-primary">
              <Plus className="h-4 w-4" /> Create Offer
            </button>
          }
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                <tr>
                  <th className="px-5 py-3.5">Candidate</th>
                  <th className="px-4 py-3.5">Job Title</th>
                  <th className="px-4 py-3.5">Compensation</th>
                  <th className="px-4 py-3.5">Joining Date</th>
                  <th className="px-4 py-3.5">Expires</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Update Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F7]">
                {offers.map((offer) => {
                  const cand =
                    typeof offer.application?.candidate === 'object'
                      ? (offer.application.candidate as Candidate)
                      : null;
                  const job =
                    typeof offer.application?.job === 'object'
                      ? (offer.application.job as Job)
                      : null;
                  return (
                    <tr key={offer._id} className="hover:bg-[#FAFBFD]">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-[#172033]">{cand?.fullName || 'Candidate'}</p>
                        <p className="text-xs text-[#64748B]">{cand?.email}</p>
                      </td>
                      <td className="px-4 py-3.5 text-[#475569]">{job?.title || 'Job'}</td>
                      <td className="px-4 py-3.5 font-semibold text-[#172033]">
                        {formatCurrency(offer.compensationAmount, offer.currency)}
                      </td>
                      <td className="px-4 py-3.5 text-[#475569]">{formatDate(offer.joiningDate)}</td>
                      <td className="px-4 py-3.5 text-[#475569]">{formatDate(offer.expiresAt)}</td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={offer.status} />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEdit(offer)}
                            className="rounded-lg p-1.5 text-[#475569] hover:bg-[#EFF6FF] hover:text-[#1677E8]"
                            title="Edit offer"
                            aria-label={`Edit offer for ${cand?.fullName || 'candidate'}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <select
                            aria-label={`Change status for offer to ${cand?.fullName || 'candidate'}`}
                            className="rounded-lg border border-[#DCE4F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#172033]"
                            value={offer.status}
                            onChange={(e) => handleStatusChange(offer, e.target.value as OfferStatus)}
                          >
                            {OFFER_STATUS_OPTIONS.map((opt) => (
                              <option key={opt} value={opt}>{opt}</option>
                            ))}
                          </select>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#172033]/40 p-4">
          <div className="card w-full max-w-lg p-6">
            <div className="flex items-center justify-between border-b border-[#EEF2F7] pb-3">
              <h2 className="text-lg font-bold text-[#172033]">
                {editingOffer ? 'Edit Offer Record' : 'Create Offer Record'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg p-1 text-[#64748B] hover:bg-[#F3F6FB]">
                <X className="h-5 w-5" />
              </button>
            </div>
            {formError && <div className="mt-4"><ErrorBanner message={formError} /></div>}
            <form onSubmit={handleCreate} className="mt-4 space-y-4">
              <div>
                <label htmlFor="offer-app" className="label">Application *</label>
                <select
                  id="offer-app"
                  className="input disabled:bg-slate-50 disabled:text-[#64748B]"
                  value={applicationId}
                  onChange={(e) => setApplicationId(e.target.value)}
                  disabled={Boolean(editingOffer)}
                  required={!editingOffer}
                >
                  <option value="">Select an application...</option>
                  {eligibleApps.map((a) => {
                    const c = a.candidate as Candidate;
                    const j = a.job as Job;
                    return (
                      <option key={a._id} value={a._id}>
                        {c?.fullName || 'Candidate'} — {j?.title || 'Job'} ({a.stage})
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="offer-amt" className="label">Compensation amount *</label>
                  <input id="offer-amt" type="number" min={1} className="input" value={compensationAmount} onChange={(e) => setCompensationAmount(e.target.value)} required />
                </div>
                <div>
                  <label htmlFor="offer-cur" className="label">Currency</label>
                  <select id="offer-cur" className="input" value={currency} onChange={(e) => setCurrency(e.target.value)}>
                    {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="offer-join" className="label">Proposed joining date *</label>
                  <input id="offer-join" type="date" className="input" value={joiningDate} onChange={(e) => setJoiningDate(e.target.value)} required />
                </div>
                <div>
                  <label htmlFor="offer-exp" className="label">Expiry date *</label>
                  <input id="offer-exp" type="date" className="input" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} required />
                </div>
              </div>
              <div>
                <label htmlFor="offer-status" className="label">{editingOffer ? 'Status' : 'Initial status'}</label>
                <select id="offer-status" className="input" value={status} onChange={(e) => setStatus(e.target.value as OfferStatus)}>
                  {OFFER_STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="offer-notes" className="label">Notes (optional)</label>
                <textarea id="offer-notes" rows={2} className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
              <div className="flex justify-end gap-2 border-t border-[#EEF2F7] pt-4">
                <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
                <button type="submit" disabled={saving} className="btn-primary">
                  {saving ? 'Saving...' : editingOffer ? 'Save Changes' : 'Create Offer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
