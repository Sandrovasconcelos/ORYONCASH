import { describe, expect, it } from "vitest";
import { listarPastas, listarTipos, type ArquivoDePasta } from "./pastas";

const arq = (over: Partial<ArquivoDePasta>): ArquivoDePasta => ({
  area: "licitacao",
  obra_id: null,
  obraNome: null,
  pasta: "Concorrência 04/2026",
  tipo: "Edital",
  validade: null,
  avisar_dias_antes: 30,
  ...over,
});

describe("pasta criada vazia (Nova pasta)", () => {
  it("aparece na lista, com 0 arquivos e o id pra poder apagar", () => {
    const pastas = listarPastas([arq({})], "licitacao", "2026-10-28", [], [{ id: "v1", chave: "Pregão 12/2026", nome: "Pregão 12/2026" }]);
    expect(pastas.map((p) => [p.nome, p.total, p.marcadorId])).toEqual([
      ["Concorrência 04/2026", 1, undefined],
      ["Pregão 12/2026", 0, "v1"],
    ]);
  });
  it("depois de ter arquivo deixa de ser 'vazia' (nao pode apagar)", () => {
    const pastas = listarPastas([arq({ pasta: "Pregão 12/2026" })], "licitacao", "2026-10-28", [], [{ id: "v1", chave: "Pregão 12/2026", nome: "Pregão 12/2026" }]);
    expect(pastas).toHaveLength(1);
    expect(pastas[0].total).toBe(1);
    expect(pastas[0].marcadorId).toBeUndefined();
  });
  it("obra cadastrada nao duplica", () => {
    const pastas = listarPastas([], "obra", "2026-10-28", [{ id: "o1", nome: "Aurora" }], [{ id: "v1", chave: "o1", nome: "Aurora" }]);
    expect(pastas).toHaveLength(1);
    expect(pastas[0].marcadorId).toBe("v1");
  });
  it("subpasta (tipo) vazia aparece junto das que tem arquivo", () => {
    const tipos = listarTipos([arq({})], "2026-10-28", [{ id: "t1", chave: "Habilitação", nome: "Habilitação" }]);
    expect(tipos.map((t) => [t.nome, t.total, t.marcadorId])).toEqual([
      ["Edital", 1, undefined],
      ["Habilitação", 0, "t1"],
    ]);
  });
});
