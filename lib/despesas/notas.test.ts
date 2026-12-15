import { describe, expect, it, vi } from "vitest";
import { carregarNotas, valoresLiquidos } from "./notas";

const banco = vi.hoisted(() => ({
  despesas: [] as Record<string, unknown>[],
  despesa_comprovantes: [] as Record<string, unknown>[],
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({
  from(t: keyof typeof banco) {
    let rows = banco[t];
    const q = {
      select() { return q; }, order() { return q; },
      in(k: string, ids: unknown[]) { rows = rows.filter(r => ids.includes(r[k])); return q; },
      range(a: number, b: number) { return Promise.resolve({data:rows.slice(a,b+1)}); },
      is(k: string, v: unknown) { return Promise.resolve({data:rows.filter(r => r[k] === v)}); },
    };
    return q;
  },
}) }));

function montar(itens: number[], bruto: number, desconto: number) {
  banco.despesas = itens.map((valor,i) => ({id:String(i), valor, data:"2026-01-01", deleted_at:null}));
  banco.despesa_comprovantes = banco.despesas.map(d => ({
    despesa_id:d.id, storage_bucket:"teste", storage_path:"nota",
    tipo_documento:"documento_cobranca", valor_itens_original:bruto, valor_desconto:desconto,
  }));
}

describe("Valor líquido de uma nota", () => {
  it("inclui uma nota de um item na conciliação sem modificar o original", async () => {
    montar([750], 750, 100);
    const notas = await carregarNotas(["0"]);
    expect(notas.get("0")).toMatchObject({total:650, valoresPorId:{"0":750}});
    expect(valoresLiquidos(notas).get("0")).toBe(650);
  });
  it("o rateio fecha em centavos e independe da página ou filtro", async () => {
    montar([10,10,10],30,1);
    const todos = valoresLiquidos(await carregarNotas(["2","0","1"]));
    expect([...todos.values()]).toEqual([9.67,9.66,9.67]);
    expect(valoresLiquidos(await carregarNotas(["1"],true)).get("1")).toBe(todos.get("1"));
  });
  it("não aplica novamente um desconto após edição manual ou exclusão parcial", async () => {
    montar([90],100,10);
    expect((await carregarNotas(["0"])).size).toBe(0);
    montar([70,30],100,10);
    banco.despesas[1].deleted_at = "2026-01-02";
    expect((await carregarNotas(["0"])).size).toBe(0);
  });
  it("não infere desconto só pelo comprovante", async () => {
    montar([100],100,10);
    banco.despesa_comprovantes[0].tipo_documento = "comprovante_pagamento";
    expect((await carregarNotas(["0"])).size).toBe(0);
  });
  it("preserva o acréscimo identificado na nota", async () => {
    montar([100],100,-10);
    expect(valoresLiquidos(await carregarNotas(["0"])).get("0")).toBe(110);
  });
});
