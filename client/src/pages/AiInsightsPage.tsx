import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, Send, Sparkles, TrendingDown } from 'lucide-react';
import { api, ApiError } from '../services/api';
import type { FunnelStep } from '../types';
import { ErrorBanner, LoadingState } from '../components/common/StateViews';
import { MarkdownText } from '../components/common/MarkdownText';

interface AiStatus {
  groqConfigured: boolean;
  deterministicMatchingAvailable: boolean;
  resumeParsingAvailable: boolean;
  projectZipInspectionAvailable: boolean;
  message: string;
}

interface DropoffResponse {
  funnel: FunnelStep[];
  totalApplications: number;
  biggestDrop?: {
    from: string;
    to: string;
    dropOffFromPrev: number;
    conversionFromPrev: number;
  } | null;
  aiStatus: string;
  model?: string;
  summary: string;
  hypotheses: string[];
  suggestedActions: string[];
}

interface ChatMessage {
  role: 'user' | 'assistant' | 'error';
  content: string;
}

const SUGGESTED_QUESTIONS = [
  'Which job has the most applications?',
  'How many applications are currently in screening?',
  'Summarize the upcoming interview pipeline.',
];

export function AiInsightsPage() {
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState<'assistant' | 'dropoff'>(
    searchParams.get('tab') === 'dropoff' ? 'dropoff' : 'assistant'
  );
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);

  // Assistant state
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [asking, setAsking] = useState(false);

  // Dropoff state
  const [dropoff, setDropoff] = useState<DropoffResponse | null>(null);
  const [dropoffLoading, setDropoffLoading] = useState(false);
  const [dropoffError, setDropoffError] = useState('');

  useEffect(() => {
    void api
      .get<AiStatus>('/ai/status')
      .then((res) => setAiStatus(res))
      .catch(() => {})
      .finally(() => setStatusLoading(false));
  }, []);

  const runDropoffAnalysis = useCallback(async () => {
    setDropoffLoading(true);
    setDropoffError('');
    try {
      const res = await api.post<DropoffResponse>('/ai/dropoff-analysis');
      setDropoff(res);
    } catch (err) {
      setDropoffError(err instanceof ApiError ? err.message : 'Drop-off analysis failed.');
    } finally {
      setDropoffLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'dropoff' && !dropoff && !dropoffLoading) {
      void runDropoffAnalysis();
    }
  }, [tab, dropoff, dropoffLoading, runDropoffAnalysis]);

  const submitQuestion = async (qText: string) => {
    const trimmed = qText.trim();
    if (!trimmed) return;
    setMessages((prev) => [...prev, { role: 'user', content: trimmed }]);
    setQuestion('');
    setAsking(true);
    try {
      const res = await api.post<{ answer: string; model: string }>('/ai/assistant', {
        question: trimmed,
      });
      setMessages((prev) => [...prev, { role: 'assistant', content: res.answer }]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'error',
          content:
            err instanceof ApiError
              ? err.message
              : 'Could not reach the AI assistant service.',
        },
      ]);
    } finally {
      setAsking(false);
    }
  };

  const handleAskForm = (e: FormEvent) => {
    e.preventDefault();
    void submitQuestion(question);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#172033]">AI Insights</h1>
        <p className="mt-1 text-sm text-[#64748B]">
          Advisory recruitment assistant and pipeline drop-off analysis grounded in MongoDB facts.
        </p>
      </div>

      {!statusLoading && aiStatus && (
        <div
          className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm ${
            aiStatus.groqConfigured
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
        >
          {aiStatus.groqConfigured ? (
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <div>
            <p className="font-semibold">
              {aiStatus.groqConfigured
                ? 'Groq AI is configured on the server'
                : 'Groq AI key not configured (GROQ_API_KEY missing)'}
            </p>
            <p className="text-xs mt-0.5 opacity-90">{aiStatus.message}</p>
          </div>
        </div>
      )}

      <div className="flex gap-2 border-b border-[#E6ECF5]">
        <button
          type="button"
          onClick={() => setTab('assistant')}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
            tab === 'assistant'
              ? 'border-[#1677E8] text-[#1677E8]'
              : 'border-transparent text-[#64748B] hover:text-[#172033]'
          }`}
        >
          <Sparkles className="h-4 w-4" /> Recruitment Assistant
        </button>
        <button
          type="button"
          onClick={() => setTab('dropoff')}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
            tab === 'dropoff'
              ? 'border-[#1677E8] text-[#1677E8]'
              : 'border-transparent text-[#64748B] hover:text-[#172033]'
          }`}
        >
          <TrendingDown className="h-4 w-4" /> Drop-off Analysis
        </button>
      </div>

      {tab === 'assistant' ? (
        <section className="card p-6 space-y-5">
          <div className="space-y-2">
            <h2 className="text-base font-bold text-[#172033]">Ask about your hiring data</h2>
            <p className="text-xs text-[#64748B]">
              The backend retrieves permitted MongoDB aggregate counts and passes only those facts to Groq. No arbitrary database queries are executed.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => submitQuestion(q)}
                  disabled={asking}
                  className="rounded-full border border-[#DCE4F0] bg-[#F8FAFD] px-3 py-1.5 text-xs font-medium text-[#334155] hover:border-[#BFDBFE] hover:bg-[#EFF6FF] hover:text-[#1677E8] transition"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          <div className="min-h-[220px] max-h-[380px] overflow-y-auto rounded-xl border border-[#EEF2F7] bg-[#FAFBFD] p-4 space-y-3">
            {messages.length === 0 ? (
              <p className="py-12 text-center text-sm text-[#64748B]">
                Ask a question above to query your live recruitment summary.
              </p>
            ) : (
              messages.map((msg, i) => (
                <div
                  key={i}
                  className={`rounded-xl px-4 py-3 text-sm max-w-[85%] ${
                    msg.role === 'user'
                      ? 'ml-auto bg-[#1677E8] text-white whitespace-pre-line'
                      : msg.role === 'error'
                        ? 'bg-red-50 border border-red-200 text-red-700 whitespace-pre-line'
                        : 'bg-white border border-[#E6ECF5] text-[#172033]'
                  }`}
                >
                  {msg.role === 'assistant' ? (
                    <MarkdownText content={msg.content} />
                  ) : (
                    msg.content
                  )}
                </div>
              ))
            )}
            {asking && (
              <div className="text-xs text-[#64748B] italic">Retrieving database summary...</div>
            )}
          </div>

          <form onSubmit={handleAskForm} className="flex gap-2">
            <input
              type="text"
              className="input flex-1"
              placeholder="Ask anything about your jobs, stages, or interviews..."
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
            />
            <button type="submit" disabled={asking || !question.trim()} className="btn-primary">
              <Send className="h-4 w-4" /> Ask
            </button>
          </form>
        </section>
      ) : (
        <section className="space-y-5">
          {dropoffError && <ErrorBanner message={dropoffError} onRetry={runDropoffAnalysis} />}
          {dropoffLoading ? (
            <LoadingState label="Computing stage conversion & drop-off..." />
          ) : dropoff ? (
            <div className="space-y-5">
              <div className="card p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-[#172033]">Pipeline Conversion & Drop-off</h2>
                  <button type="button" onClick={runDropoffAnalysis} className="btn-secondary !py-1.5 !px-3 text-xs">
                    Refresh Analysis
                  </button>
                </div>
                <p className="text-sm text-[#334155]">{dropoff.summary}</p>
                <div className="grid gap-3 sm:grid-cols-5">
                  {dropoff.funnel.map((step) => (
                    <div key={step.key} className="rounded-xl border border-[#EEF2F7] bg-[#F8FAFD] p-3 text-center">
                      <p className="text-xs text-[#64748B]">{step.stage}</p>
                      <p className="mt-1 text-2xl font-bold text-[#172033]">{step.count}</p>
                      {step.key !== 'Applied' && (
                        <p className="mt-1 text-[11px] font-medium text-amber-700">
                          {step.dropOffFromPrev}% drop-off
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {dropoff.hypotheses.length > 0 && (
                <div className="card p-6 space-y-2">
                  <h3 className="text-sm font-bold text-[#172033]">
                    AI-Suggested Hypotheses (Unverified — review against real team feedback)
                  </h3>
                  <ul className="list-disc pl-5 space-y-1.5 text-sm text-[#334155]">
                    {dropoff.hypotheses.map((h, idx) => <li key={idx}>{h}</li>)}
                  </ul>
                </div>
              )}

              <div className="card p-6 space-y-2">
                <h3 className="text-sm font-bold text-[#172033]">Suggested Next Actions</h3>
                <ul className="list-disc pl-5 space-y-1.5 text-sm text-[#334155]">
                  {dropoff.suggestedActions.map((a, idx) => <li key={idx}>{a}</li>)}
                </ul>
              </div>
            </div>
          ) : null}
        </section>
      )}
    </div>
  );
}
