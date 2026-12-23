import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, ApiError } from '../services/api';
import { formatDateTime } from '../utils/format';
import { ErrorBanner } from '../components/common/StateViews';

interface FeedbackItem {
  _id: string;
  category: string;
  message: string;
  status: string;
  createdAt: string;
}

const CATEGORIES = ['Bug', 'Feature Request', 'Usability', 'Performance', 'Other'];

export function FeedbackPage() {
  const [category, setCategory] = useState('Usability');
  const [message, setMessage] = useState('');
  const [items, setItems] = useState<FeedbackItem[]>([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);

  const loadMine = useCallback(async () => {
    try {
      const res = await api.get<{ feedback: FeedbackItem[] }>('/feedback/mine');
      setItems(res.feedback);
    } catch {
      // ignore non-critical list load
    }
  }, []);

  useEffect(() => {
    void loadMine();
  }, [loadMine]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (message.trim().length < 10) {
      setError('Please enter at least 10 characters of feedback.');
      return;
    }
    setSaving(true);
    try {
      await api.post('/feedback', { category, message: message.trim() });
      setMessage('');
      setSuccess('Feedback saved to MongoDB successfully.');
      void loadMine();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to submit feedback.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#172033]">Product Feedback</h1>
        <p className="mt-1 text-sm text-[#64748B]">
          Share bugs or workflow improvements. Submissions are persisted in MongoDB.
        </p>
      </div>

      <section className="card p-6 space-y-4">
        {error && <ErrorBanner message={error} />}
        {success && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">
            {success}
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="fb-cat" className="label">Category</label>
            <select id="fb-cat" className="input max-w-xs" value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="fb-msg" className="label">Message</label>
            <textarea
              id="fb-msg"
              rows={4}
              className="input"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Describe the issue or feature request..."
              required
            />
          </div>
          <button type="submit" disabled={saving} className="btn-primary">
            {saving ? 'Saving...' : 'Submit Feedback'}
          </button>
        </form>
      </section>

      {items.length > 0 && (
        <section className="card p-6 space-y-3">
          <h2 className="text-base font-bold text-[#172033]">Your Recent Submissions</h2>
          <ul className="divide-y divide-[#EEF2F7]">
            {items.map((item) => (
              <li key={item._id} className="py-3 text-sm">
                <div className="flex items-center justify-between text-xs text-[#64748B] mb-1">
                  <strong className="text-[#1677E8]">{item.category}</strong>
                  <span>{formatDateTime(item.createdAt)} • {item.status}</span>
                </div>
                <p className="text-[#334155] whitespace-pre-line">{item.message}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
