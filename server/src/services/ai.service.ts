import { z } from 'zod';
import { env } from '../config/env';
import { AppError, serviceUnavailable } from '../lib/errors';
import { logger } from '../lib/logger';

export const aiExplanationSchema = z.object({
  summary: z.string().trim().min(20).max(2500),
  observations: z.array(z.string().trim().min(3).max(1500)).max(30),
  out_of_range_explanations: z.array(z.string().trim().min(3).max(1500)).max(30),
  limitations: z.array(z.string().trim().min(3).max(1500)).max(20),
  suggested_questions_for_the_doctor: z.array(z.string().trim().min(3).max(1000)).max(20),
  medical_disclaimer: z.string().trim().min(20).max(1500),
});

export type AiExplanation = z.infer<typeof aiExplanationSchema>;

export interface AiResultInput {
  test_name: string;
  parameter_name: string;
  value: string;
  unit?: string | null;
  reference_range?: string | null;
  flag: string;
  comment?: string | null;
}

const SYSTEM_PROMPT = `You are an informational laboratory-report explanation assistant. Explain the supplied laboratory results in clear, neutral language for a general audience. Use only the results, units, reference ranges, and laboratory information provided to you. Identify values outside their supplied reference ranges only when the data supports that conclusion. Explain basic terminology without claiming to diagnose a disease. Do not invent missing values, reference ranges, medical history, causes, or clinical conclusions. Do not prescribe medicines, recommend dosages, or instruct users to start or stop medication. If information is incomplete, inconsistent, or ambiguous, state the limitation. Encourage the patient to discuss the report with a qualified healthcare professional who can interpret it in the context of symptoms, history, and other findings. Your explanation is educational and is not a medical diagnosis or a substitute for professional advice.

Respond with a single JSON object using exactly this shape:
{
  "summary": string,
  "observations": string[],
  "out_of_range_explanations": string[],
  "limitations": string[],
  "suggested_questions_for_the_doctor": string[],
  "medical_disclaimer": string
}
Do not include markdown fences or any other keys.`;

function parseJsonContent(content: string): unknown {
  const trimmed = content.trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '').trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

interface ProviderRequest {
  messages: Array<{ role: 'system' | 'user'; content: string }>;
  useJsonMode: boolean;
}

async function callProvider(request: ProviderRequest): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), env.aiTimeoutMs);
  const started = Date.now();
  try {
    const response = await fetch(`${env.aiBaseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.aiApiKey}`,
      },
      body: JSON.stringify({
        model: env.aiModel,
        temperature: 0.2,
        messages: request.messages,
        ...(request.useJsonMode ? { response_format: { type: 'json_object' } } : {}),
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const body = await response.text();
      logger.warn('ai', 'AI provider returned an error', {
        status: response.status,
        provider: env.aiProvider,
        model: env.aiModel,
        body: body.slice(0, 300),
      });
      if (response.status === 429) {
        throw new AppError(429, 'AI_RATE_LIMITED', 'The AI service is rate limited. Try again shortly.');
      }
      if (response.status === 401 || response.status === 403) {
        throw serviceUnavailable('The configured AI service rejected the credentials.', 'AI_AUTH_ERROR');
      }
      throw serviceUnavailable('The AI service could not generate an explanation.', 'AI_PROVIDER_ERROR');
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) {
      throw serviceUnavailable('The AI service returned an empty response.', 'AI_INVALID_RESPONSE');
    }
    logger.info('ai', 'AI explanation generated', {
      provider: env.aiProvider,
      model: env.aiModel,
      durationMs: Date.now() - started,
    });
    return content;
  } catch (error) {
    if (error instanceof AppError) throw error;
    if ((error as Error).name === 'AbortError') {
      throw serviceUnavailable('The AI service timed out. You can try again or publish without AI.', 'AI_TIMEOUT');
    }
    logger.warn('ai', 'AI provider request failed', { message: (error as Error).message });
    throw serviceUnavailable('The AI service is currently unreachable.', 'AI_UNAVAILABLE');
  } finally {
    clearTimeout(timeout);
  }
}

export function aiStatus(): { configured: boolean; provider: string; model: string | null } {
  return {
    configured: env.aiConfigured,
    provider: env.aiProvider,
    model: env.aiConfigured ? env.aiModel ?? null : null,
  };
}

/**
 * Generates a draft explanation. Only minimal test data is sent: no name,
 * email, phone, address, booking reference, tokens or unrelated history.
 */
export async function generateExplanation(input: {
  tests: string[];
  results: AiResultInput[];
}): Promise<AiExplanation> {
  if (!env.aiConfigured) {
    throw serviceUnavailable(
      'AI-assisted explanations are not configured on this server. Add AI_API_KEY and AI_MODEL to enable them.',
      'AI_NOT_CONFIGURED',
    );
  }
  if (!input.results.length) {
    throw new AppError(
      400,
      'AI_NO_RESULTS',
      'Add structured result values before generating an AI explanation.',
    );
  }

  const safeResults = input.results.slice(0, 60).map((result) => ({
    test: result.test_name.slice(0, 160),
    parameter: result.parameter_name.slice(0, 160),
    value: result.value.slice(0, 80),
    unit: result.unit?.slice(0, 40) ?? null,
    reference_range: result.reference_range?.slice(0, 160) ?? null,
    flag: result.flag,
    laboratory_comment: result.comment?.slice(0, 400) ?? null,
  }));

  const userPrompt = `Laboratory test(s): ${input.tests.map((test) => test.slice(0, 160)).join('; ')}
Structured results (verified and entered by the laboratory administrator):
${JSON.stringify(safeResults, null, 2)}

Explain these results for the patient in neutral, plain language. Use only the information above.`;

  const messages = [
    { role: 'system' as const, content: SYSTEM_PROMPT },
    { role: 'user' as const, content: userPrompt },
  ];

  let content: string;
  try {
    content = await callProvider({ messages, useJsonMode: true });
  } catch (error) {
    // Some OpenAI-compatible providers reject response_format. Retry once
    // without it before surfacing the failure.
    if (
      error instanceof AppError &&
      error.code === 'AI_PROVIDER_ERROR' &&
      error.message.includes('could not generate')
    ) {
      content = await callProvider({ messages, useJsonMode: false });
    } else {
      throw error;
    }
  }

  const parsed = parseJsonContent(content);
  if (!parsed || typeof parsed !== 'object') {
    throw serviceUnavailable(
      'The AI service returned a response that could not be read. Please retry.',
      'AI_INVALID_RESPONSE',
    );
  }
  const validated = aiExplanationSchema.safeParse(parsed);
  if (!validated.success) {
    logger.warn('ai', 'AI response failed validation', {
      issues: validated.error.issues.slice(0, 5).map((issue) => issue.path.join('.')),
    });
    throw serviceUnavailable(
      'The AI service returned an incomplete explanation. Please retry.',
      'AI_INVALID_RESPONSE',
    );
  }
  return validated.data;
}
