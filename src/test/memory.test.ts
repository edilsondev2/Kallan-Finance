import { describe, expect, it } from "vitest";
import { bumpTopics, cleanFact, extractMemory, mergeFacts, profileBlock, type AiProfile } from "@/modules/intelligence/memory";

describe("memória da Kallan IA", () => {
  it("tira a linha de memória do texto e guarda o fato", () => {
    const r = extractMemory("Boa! Vamos montar essa reserva.\n[[memoria: Quer juntar R$ 10 mil para a viagem de julho]]");
    expect(r.text).toBe("Boa! Vamos montar essa reserva.");
    expect(r.facts).toEqual(["Quer juntar R$ 10 mil para a viagem de julho"]);
  });
  it("não guarda dado sensível, documento, contato nem conta", () => {
    for (const t of ["CPF dela é 123.456.789-09", "Tem depressão e toma remédio", "Escreve para ana@email.com", "Conta 12345-6 agência 0001", "Vota no partido X", "Senha do banco é abc"]) expect(cleanFact(t)).toBeNull();
    expect(extractMemory("ok [[memoria: Pix chave 11999998888]]").facts).toEqual([]);
  });
  it("limita a 2 fatos por resposta e a 12 no total, trocando o mais antigo", () => {
    expect(extractMemory("x [[memoria: fato número um aqui]] [[memoria: fato número dois aqui]] [[memoria: fato número três]]").facts).toHaveLength(2);
    let list = mergeFacts([], Array.from({ length: 2 }, (_, i) => `fato antigo ${i} bem distinto`));
    for (let i = 0; i < 14; i++) list = mergeFacts(list, [`preferência diferente numero ${i}${"abcdefghijklmnop"[i]}`]);
    expect(list.length).toBe(12);
    expect(list.some((f) => f.t.includes("antigo 0"))).toBe(false);
  });
  it("a versão nova de um fato substitui a antiga", () => {
    const l = mergeFacts(mergeFacts([], ["Trabalha como designer"]), ["Trabalha como designer autônomo"]);
    expect(l).toHaveLength(1);
    expect(l[0]!.t).toBe("Trabalha como designer autônomo");
  });
  it("aprende os assuntos mais perguntados", () => {
    let t: Record<string, number> = {};
    t = bumpTopics(t, "quanto gastei no mercado?"); t = bumpTopics(t, "como está minha meta de viagem?"); t = bumpTopics(t, "gastei muito esse mês?");
    expect(t["gastos do dia a dia"]).toBe(2);
    expect(t["metas e objetivos"]).toBe(1);
  });
  it("só entra no contexto quando ligado e com algo aprendido", () => {
    const p: AiProfile = { on: true, facts: [{ t: "Quer quitar o cartão", at: "2026-12-01" }], topics: { investimentos: 3 }, answers: 7 };
    expect(profileBlock(p)).toContain("Quer quitar o cartão");
    expect(profileBlock({ ...p, on: false })).toBe("");
    expect(profileBlock({ on: true, facts: [], topics: {}, answers: 0 })).toBe("");
  });
});
