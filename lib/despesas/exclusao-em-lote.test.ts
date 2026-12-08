import { beforeEach, describe, expect, it, vi } from "vitest";
import { alternarItens, resumoDosItens } from "./selecao";
import { todasPaginas } from "./todas-paginas";

const { equipe, revalidar } = vi.hoisted(() => ({ equipe: vi.fn(), revalidar: vi.fn() }));
vi.mock("@/lib/portal/equipe", () => ({ exigirEquipe: equipe }));
vi.mock("next/cache", () => ({ revalidatePath: revalidar }));
import { enviarDespesasParaLixeira } from "@/app/dashboard/despesas/exclusao-em-lote";

const a = "10000000-0000-4000-a000-000000000001";
const b = "10000000-0000-4000-a000-000000000002";
const outro = "10000000-0000-4000-a000-000000000003";

describe("seleção em lote", () => {
  beforeEach(() => { equipe.mockReset(); revalidar.mockReset(); });

  it("seleciona item, nota completa ou página sem duplicar nem perder avulsos", () => {
    const valores = { [a]: 11.11, [b]: 33.13, [outro]: 1 };
    const parcial = new Set([outro, a]);
    expect(resumoDosItens(parcial, valores)).toEqual({ quantidade: 2, valor: 12.11 });
    const inteira = alternarItens(parcial, [a, b]);
    expect(resumoDosItens(inteira, valores)).toEqual({ quantidade: 3, valor: 45.24 });
    expect(alternarItens(inteira, [a, b])).toEqual(new Set([outro]));
  });

  it("nega usuários fora da equipe antes de ler ou alterar despesas", async () => {
    equipe.mockRejectedValue(new Error("Acesso restrito"));
    await expect(enviarDespesasParaLixeira([a])).rejects.toThrow("Acesso restrito");
    expect(revalidar).not.toHaveBeenCalled();
  });

  it.each([{ ids: [] }, { ids: [a, "inválido"] }, { ids: Array(1001).fill(a) }])("rejeita seleção inválida sem mutação", async ({ ids }) => {
    equipe.mockResolvedValue({ db: {} });
    expect((await enviarDespesasParaLixeira(ids)).removidos).toHaveLength(0);
    expect(revalidar).not.toHaveBeenCalled();
  });

  it("envia somente o ID escolhido à lixeira, mantém anexos e audita apenas itens alterados", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [a], error: null });
    equipe.mockResolvedValue({ db: { rpc } });
    const res = await enviarDespesasParaLixeira([a, a]);
    expect(res.removidos).toEqual([a]);
    expect(rpc).toHaveBeenCalledExactlyOnceWith("enviar_despesas_para_lixeira", {p_ids:[a]});
    expect(revalidar).toHaveBeenCalledWith("/dashboard/lixeira");
  });

  it("não registra como excluídos itens que já estavam na lixeira", async () => {
    equipe.mockResolvedValue({ db: { rpc: vi.fn().mockResolvedValue({ data: [], error: null }) } });
    const res = await enviarDespesasParaLixeira([a]);
    expect(res.removidos).toEqual([]);
    expect(res.mensagem).toContain("já não estavam disponíveis");
    expect(res.concluido).toBe(true);
  });

  it("não apresenta sucesso se a transação falhar", async () => {
    equipe.mockResolvedValue({db:{rpc:vi.fn().mockResolvedValue({data:null,error:{message:"audit"}})}});
    expect(await enviarDespesasParaLixeira([a,b])).toMatchObject({concluido:false, removidos:[]});
    expect(revalidar).not.toHaveBeenCalled();
  });

  it("lê todos os itens, inclusive além da milésima linha; rejeita nota incompleta", async () => {
    const ids = Array.from({length:1043}, (_,i)=>i);
    expect(await todasPaginas(async (de,ate)=>({data:ids.slice(de,ate+1),error:null}))).toEqual(ids);
    expect(await todasPaginas(async (de,ate)=>de === 1000 ? {data:null,error:"falha"} : {data:ids.slice(de,ate+1),error:null})).toBeNull();
  });
});
