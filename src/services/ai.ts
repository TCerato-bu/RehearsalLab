import Anthropic from '@anthropic-ai/sdk';
import { env } from '../config/env';

export interface FailureInfo {
  scriptName: string;
  errorMessage?: string;
  errorStack?: string;
}

export async function generateFailureSummary(
  suiteName: string,
  environment: string,
  failures: FailureInfo[]
): Promise<string | null> {
  if (!env.ANTHROPIC_API_KEY) {
    console.warn('[AI] ANTHROPIC_API_KEY not set; skipping AI summary.');
    return null;
  }

  if (failures.length === 0 || failures.length > 50) {
    return null;
  }

  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });

  const failureDetails = failures.map((f, i) =>
    `${i + 1}. ${f.scriptName}\n   Error: ${f.errorMessage || 'No error message'}`
  ).join('\n\n');

  const prompt = `You are a QA assistant analyzing Playwright test failures.

Suite: ${suiteName}
Environment: ${environment}
Number of failures: ${failures.length}

Failures:
${failureDetails}

Provide a concise diagnostic summary (2-4 sentences) that:
1. Identifies the likely root cause or pattern
2. Groups similar failures if applicable
3. Suggests what to investigate

Be specific and actionable. Do not repeat the failure list verbatim.`;

  try {
    const message = await client.messages.create({
      model: 'claude-haiku-4-5',
      max_tokens: 300,
      messages: [{ role: 'user', content: prompt }],
    });

    const content = message.content[0];
    if (content.type === 'text') {
      return content.text.trim();
    }
    return null;
  } catch (err) {
    console.error('[AI] Failed to generate summary:', err);
    return null;
  }
}
