import { chatModel, openaiKey } from './ai.server';
import { estimateCost, usdBrlRate, PRICE_SOURCE, type Usage } from './ai-cost';
import { cacheKey, extractImageUrl, isPrivateHost, parseOffersJson, sanitizeOffers, SHOPPING_SYSTEM_RULES, type ProductOffer, type ProductResults } from './product-search';

/**
 * Kallan Compra Inteligente, server side. Uses OpenAI's own `web_search` tool (Responses API) with the SAME key and model as the chat:
 * no extra credential, no scraping, nothing runs in the browser. Only the user's current message is sent — never balances,
 * transactions or any other financial data. Cost: US$ 10 per 1,000 search calls + the search content tokens at the model's rate.
 */
const OPENAI = 'https://api.openai.com/v1';
export const SEARCH_CALL_USD = 0.01;

export const searchEnabled = () => (process.env['OPENAI_WEB_SEARCH'] ?? 'on').trim().toLowerCase() !== 'off';

const CACHE_MS = 10 * 60 * 1000;
const cache = new Map<string, { at: number; value: SearchOutcome }>();
const inflight = new Map<string, Promise<SearchOutcome>>();

export type SearchOutcome = { results: ProductResults; record: Record<string, unknown> };

type Item = { type?: string; action?: { type?: string; sources?: { url?: string; image_url?: string }[] }; content?: { type?: string; text?: string; annotations?: { type?: string; url?: string }[] }[] };

/**
 * Picture of each offer, taken from the og:image the store's own product page declares (one light GET per offer page, 5s, first 400 KB),
 * and only kept if that address really answers with an image. Anything that fails leaves the card without a picture: never a guess.
 */
async function withImages(offers: ProductOffer[]): Promise<ProductOffer[]> {
  return Promise.all(
    offers.map(async (o) => {
      if (o.imageUrl) return o;
      try {
        if (isPrivateHost(new URL(o.url).hostname)) return o;
        const page = await fetch(o.url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; KallanBot/1.0; link preview)', accept: 'text/html' }, signal: AbortSignal.timeout(5000) });
        if (!page.ok || isPrivateHost(new URL(page.url).hostname) || !(page.headers.get('content-type') ?? '').includes('html')) return o;
        const html = (await page.text()).slice(0, 400_000);
        const img = extractImageUrl(html, page.url);
        if (!img) return o;
        const chk = await fetch(img, { method: 'GET', headers: { range: 'bytes=0-0' }, signal: AbortSignal.timeout(4000) });
        if (!(chk.ok || chk.status === 206) || !(chk.headers.get('content-type') ?? '').startsWith('image/')) return o;
        return { ...o, imageUrl: img };
      } catch {
        return o;
      }
    }),
  );
}

async function callSearch(query: string): Promise<SearchOutcome> {
  const model = chatModel();
  const res = await fetch(`${OPENAI}/responses`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${openaiKey()}` },
    body: JSON.stringify({
      model,
      instructions: SHOPPING_SYSTEM_RULES,
      input: `Pedido do consumidor: ${query}`,
      tools: [{ type: 'web_search', search_context_size: 'medium', user_location: { type: 'approximate', country: 'BR' } }],
      tool_choice: 'required',
      include: ['web_search_call.action.sources'],
      max_tool_calls: 4,
      max_output_tokens: 3000,
    }),
    signal: AbortSignal.timeout(75000),
  });
  const requestId = res.headers.get('x-request-id');
  if (!res.ok) {
    console.error('openai search failed', res.status, model, requestId, (await res.text().catch(() => '')).slice(0, 300));
    throw new Error(`BUSCA_INDISPONIVEL: a busca de ofertas não está disponível agora (OpenAI ${res.status}). Tente novamente em instantes.`);
  }
  const json = (await res.json()) as { model?: string; output?: Item[]; usage?: { input_tokens?: number; output_tokens?: number; input_tokens_details?: { cached_tokens?: number } } };
  const out = json.output ?? [];
  const sources: string[] = [];
  const images: string[] = [];
  let searchCalls = 0;
  let text = '';
  for (const it of out) {
    if (it.type === 'web_search_call') {
      if (!it.action?.type || it.action.type === 'search') searchCalls++;
      for (const s of it.action?.sources ?? []) {
        if (s.url) sources.push(s.url);
        if (s.image_url) images.push(s.image_url);
      }
    } else if (it.type === 'message') {
      for (const c of it.content ?? []) {
        if (c.type === 'output_text') {
          text += c.text ?? '';
          for (const a of c.annotations ?? []) if (a.type === 'url_citation' && a.url) sources.push(a.url);
        }
      }
    }
  }
  const offers = await withImages(sanitizeOffers(parseOffersJson(text), sources, images));
  const u = json.usage ?? {};
  const usage: Usage = { inputTokens: u.input_tokens ?? null, outputTokens: u.output_tokens ?? null, cachedInputTokens: u.input_tokens_details?.cached_tokens ?? null, reasoningTokens: null };
  const rate = usdBrlRate(process.env['USD_BRL_RATE']);
  const tokens = estimateCost(json.model ?? model, usage, rate);
  const toolUsd = searchCalls * SEARCH_CALL_USD;
  const costUsd = tokens.costUsd === null ? null : Math.round((tokens.costUsd + toolUsd) * 1e6) / 1e6;
  const record = {
    kind: 'ai_usage',
    tool: 'web_search',
    model: json.model ?? model,
    requested_model: model,
    request_id: requestId,
    input_tokens: usage.inputTokens,
    output_tokens: usage.outputTokens,
    cached_input_tokens: usage.cachedInputTokens,
    search_calls: searchCalls,
    search_cost_usd: toolUsd,
    cost_usd: costUsd,
    cost_brl: costUsd === null || rate === null ? null : Math.round(costUsd * rate * 1e6) / 1e6,
    usd_brl_rate: rate,
    price_source: costUsd === null ? null : PRICE_SOURCE,
    sources_consulted: new Set(sources).size,
    offers_shown: offers.length,
    offers_with_image: offers.filter((o) => o.imageUrl).length,
  };
  return { results: { query, queriedAt: new Date().toISOString(), offers }, record };
}

/** One paid search per user+question within 10 minutes; simultaneous identical requests share the same call. */
export async function searchProducts(userId: string, query: string): Promise<SearchOutcome & { cached: boolean }> {
  const key = cacheKey(userId, query);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return { ...hit.value, record: { ...hit.value.record, cache_hit: true, cost_usd: 0, cost_brl: 0 }, cached: true };
  let p = inflight.get(key);
  if (!p) {
    p = callSearch(query).finally(() => inflight.delete(key));
    inflight.set(key, p);
  }
  let value: SearchOutcome;
  try {
    value = await p;
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('BUSCA_INDISPONIVEL:')) throw e;
    console.error('openai search error', e instanceof Error ? e.message : e);
    throw new Error('BUSCA_INDISPONIVEL: a busca de ofertas demorou ou falhou. Tente novamente em instantes.');
  }
  cache.set(key, { at: Date.now(), value });
  if (cache.size > 200) for (const [k, v] of cache) if (Date.now() - v.at > CACHE_MS) cache.delete(k);
  return { ...value, cached: false };
}
