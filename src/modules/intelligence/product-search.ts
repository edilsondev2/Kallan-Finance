/**
 * Kallan Compra Inteligente — pure rules (no network, no I/O), so they can be tested.
 *
 * Truth rule: an offer only reaches the user if its link comes from a page the web search actually opened/cited,
 * its price is a positive number, and everything else (frete, prazo, parcelas, imagem) is either confirmed or left as null.
 */

export type Shipping = { status: 'gratis' | 'valor' | 'nao_confirmado'; brl: number | null };

export type ProductOffer = {
  name: string;
  store: string;
  /** Preço à vista em R$. Nunca estimado. */
  priceBrl: number;
  url: string;
  imageUrl: string | null;
  shipping: Shipping;
  /** Prazo de entrega como a página informa (ex.: "3 a 5 dias úteis"), ou null. */
  delivery: string | null;
  /** Parcelamento como a página informa (ex.: "10x de R$ 299,90 sem juros"), ou null. */
  installments: string | null;
};

export type ProductResults = {
  query: string;
  /** ISO timestamp of the search. */
  queriedAt: string;
  offers: ProductOffer[];
};

// ---------- intent ----------

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** The user is asking about THEIR OWN money, not asking to look up a product in stores. */
const OWN_FINANCE = /\b(cabe|caber|orcamento|minha (fatura|conta|compra|despesa|meta)|gastei|gastos?|saldo|patrimonio|extrato|quanto (eu )?(gastei|sobrou)|posso (gastar|pagar))\b/;
const BUY_VERBS = /\b(preciso d[eao]|queria (uma?|um)|tem alguma?|tem algum|consegue|me (acha|ache|arruma|arrume|mostra|mostre)|quero (uma?|um)|ate r\$|quero comprar|vou comprar|pretendo comprar|preciso comprar|onde comprar|onde (acho|encontro|tem|vende)|melhor preco|menor preco|mais barat[oa]|pesquis[ae]r?|procur[ae]r?|busc[ae]r?|achar?|me (indica|indique|recomenda|recomende)|quanto custa|quanto (esta|ta) (custando|saindo)|preco d[aeo]s?|ofertas? d[aeo]s?|promocao d[aeo]s?|comparar? precos?)\b/;
const PRODUCT_HINT = /\b(tv|televisao|smart ?tv|celular|smartphone|iphone|galaxy|notebook|laptop|monitor|geladeira|fogao|microondas|maquina de lavar|lavadora|ar condicionado|fone|headphone|tablet|ipad|console|playstation|ps5|xbox|nintendo|bicicleta|bike|cadeira|sofa|colchao|ventilador|aspirador|air ?fryer|fritadeira|cafeteira|impressora|camera|teclado|mouse|ssd|placa de video|tenis|relogio|smartwatch|soundbar|caixa de som|liquidificador|batedeira|[0-9]+ ?(polegadas|"|pol))\b/;

export type Intent = { search: boolean; query: string };

/**
 * Only a real product-search request runs the (paid) web search. Questions about the user's own finances never do.
 * Needs a buying/looking verb AND something that reads as a product (or a price/store phrase with a noun after it).
 */
export function detectShoppingIntent(text: string): Intent {
  const raw = text.replace(/\s+/g, ' ').trim().slice(0, 400);
  const t = norm(raw);
  if (!t || t.length < 6) return { search: false, query: '' };
  if (OWN_FINANCE.test(t) && !/\bonde comprar\b|\bmelhor preco\b|\bmais barat/.test(t)) return { search: false, query: '' };
  const verb = BUY_VERBS.test(t);
  const product = PRODUCT_HINT.test(t);
  if (!verb || !product) return { search: false, query: '' };
  return { search: true, query: raw };
}

/** Stable key for the per-user cache (same question, same minute-window → one paid search). */
export function cacheKey(userId: string, query: string): string {
  return `${userId}:${norm(query).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()}`;
}

// ---------- validation ----------

const hostOf = (u: string): string | null => {
  try {
    const url = new URL(u);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.hostname.replace(/^www\./, '').toLowerCase() : null;
  } catch {
    return null;
  }
};

const strip = (s: unknown, max: number): string => (typeof s === 'string' ? s.replace(/[\r\n\t<>`]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '');
const orNull = (s: unknown, max: number): string | null => strip(s, max) || null;

/**
 * Turns what the model returned into offers we are willing to show.
 * `sourceUrls` are the pages the search tool really consulted (url_citation / sources); an offer whose link is not
 * on one of those hosts is dropped — it could be a made-up address. Images must be https and also come from a consulted page's
 * results (`imageUrls`), otherwise they are dropped (the card shows no picture).
 */
export function sanitizeOffers(raw: unknown, sourceUrls: string[], imageUrls: string[] = []): ProductOffer[] {
  if (!Array.isArray(raw)) return [];
  const allowedHosts = new Set(sourceUrls.map(hostOf).filter((h): h is string => !!h));
  void imageUrls;
  const out: ProductOffer[] = [];
  const seen = new Set<string>();
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    const url = typeof o['url'] === 'string' ? o['url'].trim().slice(0, 1000) : '';
    const host = hostOf(url);
    if (!host || !allowedHosts.has(host) || !url.startsWith('https://')) continue;
    const price = typeof o['price_brl'] === 'number' ? o['price_brl'] : Number.NaN;
    if (!Number.isFinite(price) || price <= 0 || price > 1_000_000) continue;
    const name = strip(o['name'], 140);
    const store = strip(o['store'], 60) || host;
    if (!name) continue;
    const key = `${host}|${url.split('#')[0]}`;
    if (seen.has(key)) continue;
    seen.add(key);

    let shipping: Shipping = { status: 'nao_confirmado', brl: null };
    const sh = o['shipping'];
    if (sh === 'gratis') shipping = { status: 'gratis', brl: 0 };
    else if (typeof o['shipping_brl'] === 'number' && Number.isFinite(o['shipping_brl']) && o['shipping_brl'] > 0 && o['shipping_brl'] < 100_000) {
      shipping = { status: 'valor', brl: Math.round(o['shipping_brl'] * 100) / 100 };
    }
    // Candidate only: the server fetches it and keeps it only if it really answers as an image (see withImages).
    const cand = typeof o['image_url'] === 'string' ? o['image_url'].trim().slice(0, 1000) : '';
    const candHost = hostOf(cand);
    const img = cand.startsWith('https://') && candHost && !isPrivateHost(candHost) ? cand : null;
    out.push({
      name,
      store,
      priceBrl: Math.round(price * 100) / 100,
      url,
      imageUrl: img,
      shipping,
      delivery: orNull(o['delivery'], 60),
      installments: orNull(o['installments'], 80),
    });
  }
  return out.sort((a, b) => a.priceBrl - b.priceBrl).slice(0, 5);
}

// ---------- analysis (deterministic: no model, no invented claim) ----------

const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export function totalCost(o: ProductOffer): number | null {
  return o.shipping.status === 'nao_confirmado' || o.shipping.brl === null ? null : Math.round((o.priceBrl + o.shipping.brl) * 100) / 100;
}

export function stamp(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** The text that goes with the cards (and is saved as the message content). */
export function buildAnalysis(res: ProductResults): string {
  const when = stamp(res.queriedAt);
  if (!res.offers.length) {
    return `Não encontrei ofertas confiáveis para "${res.query.slice(0, 80)}" agora (consulta em ${when}). Não vou inventar preço nem loja. Tente descrever melhor o produto (marca, modelo, tamanho) ou pesquise direto nas lojas.`;
  }
  const lines: string[] = [];
  lines.push(`Encontrei ${res.offers.length} ${res.offers.length === 1 ? 'oferta verificada' : 'ofertas verificadas'} (consulta em ${when}). Preços e estoque mudam rápido: confira na loja antes de comprar.`);
  const cheapest = res.offers[0]!;
  const allShip = res.offers.every((o) => totalCost(o) !== null);
  lines.push(`**Menor preço à vista:** ${cheapest.name} na ${cheapest.store}, por ${brl(cheapest.priceBrl)}.`);
  if (allShip) {
    const best = [...res.offers].sort((a, b) => (totalCost(a) ?? 0) - (totalCost(b) ?? 0))[0]!;
    lines.push(`**Menor custo total (preço + frete confirmado):** ${best.store}, ${brl(totalCost(best) ?? best.priceBrl)}.`);
  } else {
    lines.push('Não dá para apontar o menor custo total: o frete não foi confirmado em todas as ofertas. O valor do frete deve ser conferido na loja, com o seu CEP.');
  }
  const withInst = res.offers.filter((o) => o.installments);
  if (withInst.length) lines.push(`Parcelamento confirmado em ${withInst.length} de ${res.offers.length} ofertas. As demais não informaram.`);
  else lines.push('Nenhuma página confirmou parcelamento; só considere o valor à vista.');
  lines.push('Se quiser, pergunte "essa compra cabe no meu orçamento?" e eu comparo com os seus números, sem enviar nada seu para fora.');
  return lines.join('\n');
}

export const SHOPPING_SYSTEM_RULES = [
  'Você é um buscador de ofertas para consumidores no Brasil. Use SOMENTE a ferramenta de busca na web.',
  'Retorne APENAS um JSON, sem texto fora dele: {"offers":[{"name":"","store":"","price_brl":0,"url":"","image_url":null,"shipping":"gratis"|null,"shipping_brl":null,"delivery":null,"installments":null}]}.',
  'No máximo 5 ofertas, de lojas diferentes quando possível, de páginas de produto que você realmente abriu/consultou.',
  'price_brl é o preço à vista em reais exibido na página (número). Se não houver preço claro na página, NÃO inclua a oferta.',
  'url deve ser o link direto da página do produto (https). Nunca invente links, preços, lojas, prazos, parcelas ou imagens.',
  'shipping: "gratis" só se a página afirmar frete grátis; shipping_brl só se a página mostrar o valor. Caso contrário, null. Não presuma CEP/região.',
  'delivery e installments: copie o que a página informa; se não informar, null.',
  'image_url: endereço https da foto principal do produto, copiado da página da oferta (a imagem do próprio produto, nunca de outro); se não souber, null.',
  'Se não achar ofertas confiáveis, retorne {"offers":[]}.',
].join('\n');

/** Extracts the JSON object from the model's text (tolerates a code fence around it). */
export function parseOffersJson(text: string): unknown {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]) as { offers?: unknown };
    return j.offers ?? null;
  } catch {
    return null;
  }
}

// ---------- product image (read from the store's own product page) ----------

const META = /<meta\s+[^>]*>/gi;
const attr = (tag: string, name: string): string | null => {
  const m = tag.match(new RegExp(`${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i'));
  return m ? (m[2] ?? m[3] ?? '').trim() : null;
};

/** True for localhost, loopback, private and link-local addresses: never fetched (SSRF guard). */
export function isPrivateHost(host: string): boolean {
  const h = host.toLowerCase();
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal') || h === '[::1]' || h.startsWith('[')) return true;
  const m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

/** The picture the store itself declares for the product (og:image / twitter:image). https only; relative links are resolved. */
export function extractImageUrl(html: string, pageUrl: string): string | null {
  for (const tag of html.slice(0, 400_000).match(META) ?? []) {
    const key = (attr(tag, 'property') ?? attr(tag, 'name') ?? '').toLowerCase();
    if (key !== 'og:image' && key !== 'og:image:secure_url' && key !== 'twitter:image') continue;
    const content = attr(tag, 'content');
    if (!content) continue;
    try {
      const u = new URL(content.replace(/&amp;/g, '&'), pageUrl);
      if (u.protocol === 'https:' && !isPrivateHost(u.hostname) && u.href.length <= 1000) return u.href;
    } catch {
      /* next tag */
    }
  }
  return null;
}

/** Fallback: the first product image in the page's JSON-LD (schema.org Product). */
export function extractJsonLdImage(html: string, pageUrl: string): string | null {
  const blocks = html.slice(0, 600_000).match(/<script[^>]+application\/ld\+json[^>]*>[\s\S]*?<\/script>/gi) ?? [];
  const find = (n: unknown): string | null => {
    if (Array.isArray(n)) { for (const x of n) { const r = find(x); if (r) return r; } return null; }
    if (!n || typeof n !== 'object') return typeof n === 'string' ? n : null;
    const o = n as Record<string, unknown>;
    const img = o['image'];
    if (typeof img === 'string') return img;
    if (Array.isArray(img) && img.length) return find(img[0]);
    if (img && typeof img === 'object') return typeof (img as Record<string, unknown>)['url'] === 'string' ? ((img as Record<string, unknown>)['url'] as string) : null;
    for (const v of Object.values(o)) if (v && typeof v === 'object') { const r = find(v); if (r) return r; }
    return null;
  };
  for (const b of blocks) {
    try {
      const raw = b.replace(/^<script[^>]*>/i, '').replace(/<\/script>$/i, '');
      const u = new URL((find(JSON.parse(raw)) ?? '').trim(), pageUrl);
      if (u.protocol === 'https:' && !isPrivateHost(u.hostname)) return u.href;
    } catch { /* next block */ }
  }
  return null;
}


// ---------- general research (travel, prices, quotes, places…) ----------

const RESEARCH_TOPIC = /\b(hotel|hoteis|hospedagem|pousada|resort|airbnb|passagem|passagens|voo|voos|viagem|viajar|pacote|cruzeiro|ingresso|ingressos|show|festival|restaurante|aluguel de carro|locadora|cotacao|dolar|euro|bitcoin|previsao do tempo|lancamento|quando (sai|lanca|estreia)|roteiro|curso|faculdade|plano de saude|seguro (viagem|auto|carro)|carro (novo|usado|zero)|tabela fipe|financiamento|imovel|apartamento)\b/;
const RESEARCH_ASK = /\b(consult[ae]r?|pesquis[ae]r?|procur[ae]r?|busc[ae]r?|quanto (custa|fica|sai|esta|ta)|valor(es)?|preco(s)?|reserv[ae]r?|compar[ae]r?|melhor(es)?|me (ache|achar|mostre|mostra|indica|indique|recomenda|recomende|ajuda)|quero (viajar|ir|fazer|alugar|um|uma)|planej[ae]r?|vale a pena|cotacao)\b/;

export type ResearchIntent = { research: boolean; query: string };

/** Anything that needs the open web (not a product card, not the user's own money): hotels, trips, quotes, places, launches. */
export function detectResearchIntent(text: string): ResearchIntent {
  const raw = text.replace(/\s+/g, ' ').trim().slice(0, 400);
  const t = norm(raw);
  if (!t || t.length < 8) return { research: false, query: '' };
  if (OWN_FINANCE.test(t) && !/\bquanto custa\b|\bmelhor preco\b/.test(t)) return { research: false, query: '' };
  if (!RESEARCH_TOPIC.test(t) || !RESEARCH_ASK.test(t)) return { research: false, query: '' };
  return { research: true, query: raw };
}

export const RESEARCH_SYSTEM_RULES = [
  'Você é o pesquisador da Kallan IA para consumidores no Brasil. Use a ferramenta de busca na web e responda em português do Brasil.',
  'Responda de forma direta, em no máximo 900 caracteres: 3 a 5 opções ou fatos com valores e datas, só o que as páginas consultadas confirmam.',
  'Sempre informe de onde veio cada valor (nome do site) e avise que preços mudam e devem ser conferidos antes de pagar.',
  'Nunca invente preços, datas, disponibilidade, avaliações ou links. Se não achar com segurança, diga isso.',
  'Você NÃO consegue reservar, comprar nem pagar nada: quando o pedido for reservar, entregue as melhores opções com o site onde a pessoa pode concluir.',
  'Não peça nem use dados pessoais ou financeiros da pessoa.',
].join('\n');
