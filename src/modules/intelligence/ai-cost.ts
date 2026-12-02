/**
 * Cost of one model call, computed from the usage the API returns. Pure and testable.
 * Prices are US$ per 1M tokens from OpenAI's public pricing page (standard tier, checked 2026-12-01).
 * A model that is not in the table has no price here: its cost is left null instead of guessed.
 */
export type TokenPrice = { input: number; cachedInput: number; output: number };

export const PRICE_SOURCE = 'openai-pricing-standard-2026-12-01';

const PRICES: Record<string, TokenPrice> = {
  'gpt-6.2-sol': { input: 2.0, cachedInput: 0.1, output: 10.0 },
  'gpt-6.2-astra': { input: 8.0, cachedInput: 0.4, output: 40.0 },
  'gpt-6.1-sol': { input: 2.0, cachedInput: 0.1, output: 10.0 },
  'gpt-6.1-terra': { input: 1.0, cachedInput: 0.05, output: 5.0 },
  'gpt-6-luna': { input: 0.1, cachedInput: 0.01, output: 0.5 },
  'gpt-5-mini': { input: 0.25, cachedInput: 0.025, output: 2.0 },
  'gpt-5-nano': { input: 0.05, cachedInput: 0.005, output: 0.4 },
  'gpt-4.1-mini': { input: 0.4, cachedInput: 0.1, output: 1.6 },
  'gpt-4o-mini': { input: 0.15, cachedInput: 0.075, output: 0.6 },
};

/** Longest known name that prefixes the model id the API reports (it may add a dated snapshot suffix). */
export function priceFor(model: string): TokenPrice | null {
  const id = model.trim().toLowerCase();
  const hit = Object.keys(PRICES).filter((k) => id === k || id.startsWith(`${k}-`)).sort((a, b) => b.length - a.length)[0];
  return hit ? (PRICES[hit] ?? null) : null;
}

export type Usage = { inputTokens: number | null; outputTokens: number | null; cachedInputTokens: number | null; reasoningTokens: number | null };

/** Reads the usage block of a chat completion. Anything the API did not send stays null. */
export function readUsage(raw: unknown): Usage {
  const u = (raw ?? {}) as { prompt_tokens?: unknown; completion_tokens?: unknown; prompt_tokens_details?: { cached_tokens?: unknown } | null; completion_tokens_details?: { reasoning_tokens?: unknown } | null };
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
  return { inputTokens: n(u.prompt_tokens), outputTokens: n(u.completion_tokens), cachedInputTokens: n(u.prompt_tokens_details?.cached_tokens), reasoningTokens: n(u.completion_tokens_details?.reasoning_tokens) };
}

/** USD→BRL rate from the environment (USD_BRL_RATE). Absent or invalid means "unknown": no real-denominated cost is recorded. */
export function usdBrlRate(env: string | undefined): number | null {
  const v = Number((env ?? '').replace(',', '.'));
  return Number.isFinite(v) && v > 0.5 && v < 50 ? v : null;
}

const round = (n: number, d: number) => Math.round(n * 10 ** d) / 10 ** d;

export function estimateCost(model: string, usage: Usage, rate: number | null): { costUsd: number | null; costBrl: number | null } {
  const price = priceFor(model);
  // Reasoning tokens are already inside outputTokens (billed as output). Without both token counts there is no honest estimate.
  if (!price || usage.inputTokens === null || usage.outputTokens === null) return { costUsd: null, costBrl: null };
  const cached = Math.min(usage.cachedInputTokens ?? 0, usage.inputTokens);
  const usd = ((usage.inputTokens - cached) * price.input + cached * price.cachedInput + usage.outputTokens * price.output) / 1e6;
  return { costUsd: round(usd, 6), costBrl: rate === null ? null : round(usd * rate, 6) };
}
