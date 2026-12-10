import { describe, expect, it } from "vitest";
import { extractJsonLdImage, extractImageUrl, isPrivateHost, buildAnalysis, cacheKey, detectShoppingIntent, parseOffersJson, sanitizeOffers, totalCost } from "@/modules/intelligence/product-search";

// Synthetic fixtures only: these are NOT real products, prices or stores. They exercise the rules, not the web.
const SRC = ["https://loja-a.example/produto/1", "https://loja-b.example/p/2"];
const base = { name: "Produto X", store: "Loja A", price_brl: 2500, url: "https://loja-a.example/produto/1" };

describe("detectShoppingIntent", () => {
  it("detects a product search", () => {
    expect(detectShoppingIntent('Quero comprar uma TV 55" 4K até R$ 3.000').search).toBe(true);
    expect(detectShoppingIntent("onde comprar um notebook mais barato").search).toBe(true);
  });
  it("ignores questions about own finances and normal chat", () => {
    expect(detectShoppingIntent("essa compra cabe no meu orçamento?").search).toBe(false);
    expect(detectShoppingIntent("quanto gastei com mercado este mês").search).toBe(false);
    expect(detectShoppingIntent("oi, tudo bem?").search).toBe(false);
    expect(detectShoppingIntent("como crio uma meta").search).toBe(false);
  });
});

describe("sanitizeOffers", () => {
  it("keeps only offers whose host the search consulted", () => {
    const r = sanitizeOffers([base, { ...base, url: "https://inventada.example/x" }], SRC);
    expect(r).toHaveLength(1);
  });
  it("drops invalid price, http link, no name", () => {
    expect(sanitizeOffers([{ ...base, price_brl: 0 }, { ...base, price_brl: "10" }, { ...base, url: "http://loja-a.example/produto/1" }, { ...base, name: "" }], SRC)).toHaveLength(0);
  });
  it("marks shipping, delivery and installments as unconfirmed when absent", () => {
    const [o] = sanitizeOffers([base], SRC);
    expect(o?.shipping.status).toBe("nao_confirmado");
    expect(o?.delivery).toBeNull();
    expect(o?.installments).toBeNull();
    expect(o?.imageUrl).toBeNull();
  });
  it("keeps an https image candidate (verified later by the server) and drops http/private ones", () => {
    const img = "https://cdn.example/a.jpg";
    expect(sanitizeOffers([{ ...base, image_url: img }], SRC)[0]?.imageUrl).toBe(img);
    expect(sanitizeOffers([{ ...base, image_url: "http://cdn.example/a.jpg" }], SRC)[0]?.imageUrl).toBeNull();
    expect(sanitizeOffers([{ ...base, image_url: "https://10.0.0.1/a.jpg" }], SRC)[0]?.imageUrl).toBeNull();
  });
  it("sorts by price, dedupes and caps at 5", () => {
    const many = Array.from({ length: 8 }, (_, i) => ({ ...base, price_brl: 3000 - i * 100, url: `https://loja-a.example/produto/${i}` }));
    const r = sanitizeOffers([...many, many[0]], SRC);
    expect(r).toHaveLength(5);
    expect(r[0]!.priceBrl).toBeLessThanOrEqual(r[1]!.priceBrl);
  });
});

describe("buildAnalysis", () => {
  const at = "2026-12-09T12:00:00Z";
  it("says clearly when there are no reliable results", () => {
    expect(buildAnalysis({ query: "tv", queriedAt: at, offers: [] })).toMatch(/Não encontrei ofertas confiáveis/);
  });
  it("never names a cheapest total when shipping is unconfirmed", () => {
    const offers = sanitizeOffers([base, { ...base, store: "B", url: "https://loja-b.example/p/2", price_brl: 2400 }], SRC);
    const t = buildAnalysis({ query: "tv", queriedAt: at, offers });
    expect(t).not.toMatch(/Menor custo total \(/);
    expect(t).toMatch(/frete não foi confirmado/);
    expect(t).toMatch(/Nenhuma página confirmou parcelamento/);
  });
  it("compares total cost only with confirmed shipping", () => {
    const offers = sanitizeOffers([{ ...base, shipping: "gratis" }, { ...base, url: "https://loja-b.example/p/2", price_brl: 2400, shipping_brl: 200 }], SRC);
    expect(offers.every((o) => totalCost(o) !== null)).toBe(true);
    expect(buildAnalysis({ query: "tv", queriedAt: at, offers })).toMatch(/Menor custo total/);
  });
});

describe("misc", () => {
  it("cache key is per user and normalised", () => {
    expect(cacheKey("u1", "TV 55!")).toBe(cacheKey("u1", "tv 55"));
    expect(cacheKey("u1", "tv")).not.toBe(cacheKey("u2", "tv"));
  });
  it("parses JSON inside a fence and rejects garbage", () => {
    expect(parseOffersJson('```json\n{"offers":[]}\n```')).toEqual([]);
    expect(parseOffersJson("sem json")).toBeNull();
  });
});

describe("product image", () => {
  const page = "https://loja-a.example/produto/1";
  it("reads og:image, resolves relative links, https only", () => {
    expect(extractImageUrl('<meta property="og:image" content="/img/a.jpg">', page)).toBe("https://loja-a.example/img/a.jpg");
    expect(extractImageUrl("<meta content='https://cdn.example/b.png' property='og:image'>", page)).toBe("https://cdn.example/b.png");
    expect(extractImageUrl('<meta property="og:image" content="http://cdn.example/c.png">', page)).toBeNull();
    expect(extractImageUrl("<html>sem meta</html>", page)).toBeNull();
  });
  it("blocks private hosts", () => {
    expect(isPrivateHost("localhost")).toBe(true);
    expect(isPrivateHost("192.168.0.5")).toBe(true);
    expect(isPrivateHost("169.254.169.254")).toBe(true);
    expect(isPrivateHost("loja-a.example")).toBe(false);
    expect(extractImageUrl('<meta property="og:image" content="https://10.0.0.1/x.png">', page)).toBeNull();
  });
});

describe("json-ld image", () => {
  it("reads the Product image", () => {
    const html = '<script type="application/ld+json">{"@type":"Product","image":["https://cdn.example/p.jpg"]}</script>';
    expect(extractJsonLdImage(html, "https://loja-a.example/p")).toBe("https://cdn.example/p.jpg");
    expect(extractJsonLdImage("<p>nada</p>", "https://loja-a.example/p")).toBeNull();
  });
});
