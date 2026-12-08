import { describe, expect, it, vi } from "vitest";
import { indexarPagamentos, candidatasPorPagamento, expandirPagamentos } from "./pagamentos";

const tabelas = vi.hoisted(() => ({
  despesas: [
    { id: "a", lote_pagamento_id: "pix", deleted_at: "2026-01-05" },
    { id: "b", lote_pagamento_id: "pix", deleted_at: null },
    { id: "c", lote_pagamento_id: "pix", deleted_at: null },
  ],
  whatsapp_lotes_pagamento: [{ id: "pix", data_pagamento: "2026-05-10", valor_pago: 3000, conta_bancaria_id: "conta" }],
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({
  from: (t: keyof typeof tabelas) => {
    let rows: Record<string, unknown>[] = [...tabelas[t]];
    const q = {
      select() { return q; }, not() { return q; }, order() { return q; },
      in(k: string, v: unknown[]) { rows = rows.filter(r => v.includes(r[k])); return q; },
      eq(k: string, v: unknown) { rows = rows.filter(r => r[k] === v); return q; },
      gte(k: string, v: string) { rows = rows.filter(r => String(r[k]) >= v); return q; },
      lte(k: string, v: string) { rows = rows.filter(r => String(r[k]) <= v); return q; },
      range(a: number, b: number) { rows = rows.slice(a, b + 1); return q; },
      throwOnError() { return Promise.resolve({data: rows}); },
      then(f: (v: {data: typeof rows}) => unknown) { return Promise.resolve({ data: rows }).then(f); },
    };
    return q;
  },
}) }));
vi.mock("@/lib/despesas/notas", () => ({ carregarNotas: async () => new Map() }));

describe("um comprovante para duas notas na conciliação", () => {
  it("apresenta um único pagamento no mês do Pix, mesmo se as notas forem anteriores", async () => {
    const r = await candidatasPorPagamento([], { inicio: "2026-05-01", fim: "2026-05-31", conta: "conta" });
    expect(r).toEqual([{ id:"b", membros:["b","c"], descricao:"Pagamento conjunto de notas", data:"2026-05-10", valor:3000 }]);
    expect(await candidatasPorPagamento([], { inicio: "2026-05-01", fim: "2026-05-31", conta:"outra" })).toEqual([]);
  });
  it("usa o valor do Pix com diferença explicada, não soma itens nem cria uma segunda saída", async () => {
    const r = await candidatasPorPagamento([{id:"b", data:"2026-01-01",valor:2018},{id:"c",data:"2026-02-01",valor:999}],
      { inicio:"2026-05-01", fim:"2026-05-31" });
    expect(r).toHaveLength(1);
    expect(r[0].valor).toBe(3000);
  });
  it("reconhece vínculo prévio mesmo se o representante estiver na lixeira", async () => {
    expect(await expandirPagamentos(["a"])).toEqual(new Set(["a","b","c"]));
    expect(indexarPagamentos(tabelas.whatsapp_lotes_pagamento, [tabelas.despesas[0]]).size).toBe(0);
  });
});
