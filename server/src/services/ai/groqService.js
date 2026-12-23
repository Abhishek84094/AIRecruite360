import { z } from 'zod';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/http.js';

const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';

const llmEvalResponseSchema = z.object({
  resumeSummary: z.string().max(1200).optional().default(''),
  strengths: z.array(z.string().max(300)).max(8).optional().default([]),
  gaps: z.array(z.string().max(300)).max(8).optional().default([]),
  interviewQuestions: z.array(z.string().max(300)).max(6).optional().default([]),
});

export function isGroqConfigured() {
  return Boolean(env.groqApiKey);
}

function parseJsonResponse(content) {
  const cleaned = String(content || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '');
  return JSON.parse(cleaned);
}

async function callGroqChat({ messages, jsonMode = false, timeoutMs = 20000 }) {
  if (!isGroqConfigured()) {
    throw new AppError(
      'Groq AI is not configured. Set GROQ_API_KEY in server/.env to enable LLM-powered features.',
      503,
      undefined,
      'AI_NOT_CONFIGURED'
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const body = {
      model: env.groqModel,
      temperature: 0.2,
      max_tokens: 1800,
      messages,
    };
    if (jsonMode) {
      body.response_format = { type: 'json_object' };
    }

    const response = await fetch(GROQ_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.groqApiKey}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (response.status === 401 || response.status === 403) {
      throw new AppError('AI provider rejected the configured API key.', 502);
    }
    if (response.status === 429) {
      throw new AppError('AI provider rate limit reached. Please retry in a moment.', 429);
    }
    if (!response.ok) {
      let providerMsg = '';
      let providerCode = '';
      try {
        const errBody = await response.json();
        providerMsg = errBody?.error?.message || '';
        providerCode = errBody?.error?.code || '';
      } catch {
        providerMsg = '';
      }
      if (response.status === 404 || providerCode === 'model_not_found') {
        throw new AppError(
          `Configured Groq model "${env.groqModel}" was not found or is unavailable on your account. Update GROQ_MODEL in server/.env.`,
          502
        );
      }
      throw new AppError(
        providerMsg
          ? `AI provider error (${response.status}): ${providerMsg}`
          : `AI provider returned status ${response.status}.`,
        502
      );
    }

    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content || typeof content !== 'string') {
      throw new AppError('AI provider returned an empty response.', 502);
    }

    return { content, model: data?.model || env.groqModel };
  } catch (err) {
    if (err instanceof AppError) throw err;
    if (err?.name === 'AbortError') {
      throw new AppError('AI provider request timed out. Please retry.', 504);
    }
    throw new AppError('AI service is temporarily unavailable.', 502);
  } finally {
    clearTimeout(timer);
  }
}

export async function generateEvaluationNarrative({
  job,
  matchedSkills,
  missingSkills,
  matchScore,
  resumeTextSnippet,
  projectAnalysis,
}) {
  const safeSnippet = String(resumeTextSnippet || '').slice(0, 3500);
  const systemPrompt = [
    'You are an advisory recruitment assistant helping a human recruiter review an application.',
    'STRICT RULES:',
    '- Rely ONLY on the provided job requirements, resume excerpt, and deterministic match data.',
    '- NEVER infer, guess, or mention age, gender, race, ethnicity, religion, caste, health, marital status, or other protected characteristics.',
    '- If information is missing, say "Not found". Never invent credentials or employers.',
    '- Return valid JSON only with keys: resumeSummary (string), strengths (string[]), gaps (string[]), interviewQuestions (string[]).',
  ].join('\n');

  const userPayload = {
    jobTitle: job.title,
    requiredSkills: job.requiredSkills || [],
    niceToHaveSkills: job.niceToHaveSkills || [],
    deterministicMatchScore: matchScore,
    matchedSkills,
    missingSkills,
    projectTechnologies: projectAnalysis?.technologies || [],
    resumeExcerpt: safeSnippet || 'Not found',
  };

  const { content, model } = await callGroqChat({
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: JSON.stringify(userPayload) },
    ],
    jsonMode: true,
  });

  let parsedJson;
  try {
    parsedJson = parseJsonResponse(content);
  } catch {
    throw new AppError('AI provider returned malformed JSON output.', 502);
  }

  const validated = llmEvalResponseSchema.safeParse(parsedJson);
  if (!validated.success) {
    throw new AppError('AI provider response failed schema validation.', 502);
  }

  return {
    model,
    ...validated.data,
  };
}

export async function answerRecruitmentQuestion({ question, contextSummary }) {
  const systemPrompt = [
    'You are AIRecruit360 Recruitment Assistant helping a recruiter understand their live hiring pipeline.',
    'Answer the recruiter question strictly using the provided aggregate facts below.',
    'Style & clarity rules:',
    '- Speak naturally and directly to the recruiter (do NOT say "Based on the provided database summary" or mention JSON).',
    '- Start with a direct, clear sentence answering the question.',
    '- When listing multiple stages, jobs, or metrics, use clean bullet points.',
    '- Do NOT invent numbers, candidates, jobs, or trends.',
    '- If the requested detail is not present in the facts (for example, individual candidate names or private notes), clearly state that only aggregate counts are available here.',
  ].join('\n');

  const { content, model } = await callGroqChat({
    messages: [
      { role: 'system', content: systemPrompt },
      {
        role: 'user',
        content: `Verified recruitment database summary:\n${JSON.stringify(
          contextSummary,
          null,
          2
        )}\n\nRecruiter question: ${question}`,
      },
    ],
    jsonMode: false,
  });

  return { answer: content.trim(), model };
}

export async function generateDropoffHypotheses({ funnel, totalApplications }) {
  const systemPrompt = [
    'You are an advisory hiring analytics assistant.',
    'Given real pipeline funnel numbers, suggest 2-3 plausible hypotheses for observed drop-offs and 2 practical process actions.',
    'Label every explanation explicitly as a hypothesis, not a proven fact.',
    'Return valid JSON only with keys: summary (string), hypotheses (string[]), suggestedActions (string[]).',
  ].join('\n');

  const { content, model } = await callGroqChat({
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: JSON.stringify({ totalApplications, funnel }) },
    ],
    jsonMode: true,
  });

  try {
    const json = parseJsonResponse(content);
    const schema = z.object({
      summary: z.string().max(600).default(''),
      hypotheses: z.array(z.string().max(350)).max(5).default([]),
      suggestedActions: z.array(z.string().max(350)).max(5).default([]),
    });
    const parsed = schema.safeParse(json);
    if (!parsed.success) throw new Error('Schema mismatch');
    return { model, ...parsed.data };
  } catch {
    throw new AppError('AI provider returned malformed drop-off analysis JSON.', 502);
  }
}
