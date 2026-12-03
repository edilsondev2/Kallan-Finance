import { describe, expect, it } from "vitest";
import { suggestCategory } from "@/modules/open-finance/categorize";

describe("suggestCategory", () => {
  it("reconhece comerciantes comuns", () => {
    expect(suggestCategory("MERCADO LIVRE*PEDIDO", "out")).toBe("Compras");
    expect(suggestCategory("Netflix.com", "out")).toBe("Assinaturas");
    expect(suggestCategory("IFOOD *RESTAURANTE", "out")).toBe("Alimentação");
    expect(suggestCategory("UBER *TRIP", "out")).toBe("Transporte");
    expect(suggestCategory("DROGASIL 123", "out")).toBe("Saúde");
  });
  it("entradas", () => {
    expect(suggestCategory("PAGAMENTO DE SALARIO", "in")).toBe("Salário");
    expect(suggestCategory("RENDIMENTO CDB", "in")).toBe("Rendimentos");
    expect(suggestCategory("PIX RECEBIDO FULANO", "in")).toBe("Outros recebimentos");
  });
  it("sem regra cai no genérico", () => {
    expect(suggestCategory("PAGAMENTO-BOLETO BANCARIO", "out")).toBe("Outros gastos");
  });
});
