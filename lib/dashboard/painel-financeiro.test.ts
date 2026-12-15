import { describe, expect, it } from "vitest";
import { periodoFinanceiro, serieMensal, situacoes } from "./painel-financeiro";

describe("visão mensal", () => {
  it("limita o mês ao último dia inclusive no ano bissexto", () => {
    expect(periodoFinanceiro("2024-02","2026-12-15").fim).toBe("2024-02-29");
    expect(periodoFinanceiro("2026-13","2026-12-15").inicio).toBe("2026-12-01");
  });
  it("usa recebimento efetivo e acumula em centavos, sem inventar entradas sem data", () => {
    const dados = serieMensal(31, [{data:"2026-12-01",valor:0.1},{data:"2026-12-31",valor:0.2}],
      [{recebido_em:"2026-12-05",valor_recebido:0.8,valor:1},{recebido_em:null,valor:50,valor_recebido:null}]);
    expect(dados[3].saldo).toBe(-0.1);
    expect(dados[30]).toEqual({dia:31,saidas:0.3,entradas:0.8,saldo:0.5});
  });
  it("sem lançamentos não há saldo", () => {
    expect(serieMensal(28,[],[])[27].saldo).toBe(0);
  });
});
describe("situação do lançamento", () => {
  const vinculo = {despesa_id:"a",extratos_bancarios:{conta_bancaria_id:"spe"}};
  it("vínculo na conta errada não recebe selo verde", () => {
    expect(situacoes([{id:"a",conta_bancaria_id:"oryon"}],new Map(),[vinculo]).get("a")).toBe("Revisar");
  });
  it("reconhece o débito compartilhado entre itens sem incluir outra nota", () => {
    const grupo={todosIds:["a","b"]};
    const resultado=situacoes([{id:"a"},{id:"b"},{id:"c"}],new Map([["a",grupo],["b",grupo]]),[vinculo]);
    expect([...resultado.values()]).toEqual(["Conciliado","Conciliado","Revisar"]);
  });
  it("sem débito vinculado a nota permanece em revisão", () => {
    expect(situacoes([{id:"a"}],new Map(),[]).get("a")).toBe("Revisar");
  });
});
