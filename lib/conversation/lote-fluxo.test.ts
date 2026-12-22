import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Revisao } from "@/lib/revisao/modelo";
import type { InvoiceData } from "@/lib/gemini/extractInvoice";
import { contaDoPagamento, fornecedorDoDocumento, type DocLote, type RascunhoLote } from "./lote-rascunho";
import { concluirRevisaoLote, receberArquivoLote, responderLote } from "./lote-fluxo";
import { registrarLoteNotas } from "./lote-persistencia";
import { sendButtons } from "@/lib/whatsapp/messages";
import { saveSession, resetSession } from "@/lib/whatsapp/session";
import { resolverPorNumeroOuNome } from "./queries";
import { listObrasAtivas } from "./queries";

vi.mock("@/lib/gemini/chamarGemini",()=>({chamarGemini:async()=>Response.json({candidates:[{content:{parts:[{text:JSON.stringify({mudancas:[{itens:[1,2,3],categoria:1,etapa:1}]})}]}}]})}));
vi.mock("@/lib/whatsapp/session",()=>({saveSession:vi.fn(),resetSession:vi.fn()}));
vi.mock("@/lib/whatsapp/graph",()=>({sendWhatsAppMessage:vi.fn()}));
vi.mock("@/lib/whatsapp/messages",()=>({sendText:vi.fn(),sendButtons:vi.fn()}));
vi.mock("./menu",()=>({sendMenuPrincipal:vi.fn()}));
vi.mock("@/lib/atividades",()=>({getNomePorTelefone:async()=>"Pessoa de teste"}));
vi.mock("./queries-lote",()=>({listarIdentidadesLote:async()=>({fornecedores:[],contas:[]})}));
vi.mock("@/lib/conciliacao/enviarExtrato",()=>({listarContasBancarias:async()=>[{id:"conta",nome:"Conta"}]}));
vi.mock("./queries",()=>({
  listFornecedores:async()=>[{id:"f1",nome:"Fornecedor 1"},{id:"f2",nome:"Fornecedor 2"}],
  listCategorias:async()=>[{id:"cat",nome:"Material"}],listEtapasParaObra:async()=>[{id:"et",nome:"Piso"}],
  listObrasAtivas:vi.fn(async()=>[{id:"obra",nome:"Obra permitida"}]), hojeNoBrasil:()=>"2026-12-08",resolverPorNumeroOuNome:vi.fn()
}));
vi.mock("./lote-persistencia",()=>({registrarLoteNotas:vi.fn().mockResolvedValue(["a","b","c"]),LoteDuplicadoError:class extends Error{},LoteValidacaoError:class extends Error{}}));

const pessoa = "telefone-sintetico";
const doc = (k:string,v:number,precos:number[],tipo:InvoiceData["tipoDocumento"]="documento_cobranca"):DocLote=>({
  arquivo:{hash:k.repeat(64),bucket:"teste",path:"rascunho/"+k,mimeType:"application/pdf"},
  leitura:{tipoDocumento:tipo,fornecedorNome:"Fornecedor de teste",valorTotalNota:v,dataDocumento:"2026-12-07",
    itens:precos.map((valorTotal,i)=>({descricao:"Item "+i,quantidade:1,valorUnitario:valorTotal,valorTotal})),
  } as InvoiceData,
});
const rascunho=()=>structuredClone(vi.mocked(saveSession).mock.calls.at(-1)![2]!.lote as unknown as RascunhoLote);
const nota1=doc("a",97,[60,40]),nota2=doc("b",50,[50]),pag=doc("c",140,[],"comprovante_pagamento");
nota1.leitura.valorDesconto=3;
const simples=vi.fn();
const digitar=(text:string,replyId:string|null=null)=>responderLote(pessoa,{from:pessoa,id:"wamid",text,replyId,media:null},rascunho(),simples);
beforeEach(()=>{
  vi.stubEnv("WHATSAPP_REVISAO","0");
  vi.clearAllMocks();
  vi.mocked(resolverPorNumeroOuNome).mockImplementation((lista,texto)=>lista[Number(texto)-1]??null);
});

describe("lançamento conjunto por WhatsApp",()=>{
  it("não trata uma leitura incoerente como desconto",async()=>{
    await receberArquivoLote(pessoa,doc("d",83,[30,60]));
    expect(saveSession).not.toHaveBeenCalled(); expect(registrarLoteNotas).not.toHaveBeenCalled();
  });
  it("só identifica a conta e o fornecedor quando a evidência é inequívoca",()=>{
    const contas=[{id:"c1",nome:"Conta 1",banco:"Caixa",titular:"SPE",numero:"123-4"},{id:"c2",nome:"Conta 2",banco:"Caixa",titular:"SPE",numero:"234-5"}];
    expect(contaDoPagamento(contas,{...pag.leitura,contaOrigemBanco:"Caixa",contaOrigemTitular:"SPE"})).toBeUndefined();
    expect(contaDoPagamento(contas,{...pag.leitura,contaOrigemNumero:"1234",contaOrigemBanco:"Caixa"})).toEqual({id:"c1",nome:"Conta 1"});
    const fs=[{id:"x",nome:"Loja",cnpj:"00.000.000/0001-00"},{id:"y",nome:"Loja",cnpj:"00.000.000/0002-00"}];
    expect(fornecedorDoDocumento(fs,{...nota1.leitura,fornecedorNome:"Loja"})).toBeUndefined();
    expect(fornecedorDoDocumento(fs,{...nota1.leitura,fornecedorCnpj:"00000000000200"})).toEqual({id:"y",nome:"Loja"});
  });
  it("preserva o fluxo de uma única nota e rejeita botão de outro rascunho",async()=>{
    await receberArquivoLote(pessoa,nota1);
    await digitar("", "lote:antigo:simples");
    expect(simples).not.toHaveBeenCalled();
    await digitar("Só esta nota");
    expect(simples).toHaveBeenCalledWith(nota1);
    expect(registrarLoteNotas).not.toHaveBeenCalled();
  });
  it("não duplica documento, mantém lote em erro, e não grava antes da confirmação",async()=>{
    await receberArquivoLote(pessoa,nota1);
    await receberArquivoLote(pessoa,nota1,rascunho());
    expect(rascunho().notas).toHaveLength(1);
    await receberArquivoLote(pessoa,doc("x",99,[],"outro"),rascunho());
    expect(rascunho().notas).toHaveLength(1);
    await receberArquivoLote(pessoa,pag,rascunho());
    await receberArquivoLote(pessoa,nota2,rascunho());
    expect(rascunho().fase).toBe("fornecedor");
    for(const resposta of ["1","2","1","1","1","1","pular","1","1"]) await digitar(resposta);
    expect(rascunho().fase).toBe("motivo");
    await digitar("Desconto no Pix");
    expect(rascunho().fase).toBe("confirmar");
    expect(registrarLoteNotas).not.toHaveBeenCalled();
    await digitar("Confirmar");
    expect(registrarLoteNotas).toHaveBeenCalledTimes(1);
    const payload=vi.mocked(registrarLoteNotas).mock.calls[0][0];
    expect(payload).toMatchObject({pagamento:{valor:140,data:"2026-12-07"},motivoDiferenca:"Desconto no Pix",contaBancariaId:"conta",obraId:"obra"});
    expect(payload.notas.map(n=>[n.fornecedorId,n.valor,n.arquivo.valorDesconto,n.itens.map(i=>i.valorTotal)])).toEqual([["f1",97,3,[60,40]],["f2",50,0,[50]]]);
    expect(resetSession).toHaveBeenCalled();
  });
  it("permite corrigir arquivo, mantém os outros e cancela sem efeitos financeiros",async()=>{
    await receberArquivoLote(pessoa,nota1);
    await receberArquivoLote(pessoa,nota2,rascunho());
    await receberArquivoLote(pessoa,pag,rascunho());
    await digitar("corrigir"); await digitar("pagamento");
    expect(rascunho().notas).toHaveLength(2);
    expect(rascunho().pagamento).toBeUndefined();
    await receberArquivoLote(pessoa,doc("d",147,[],"comprovante_pagamento"),rascunho());
    expect(rascunho().pagamento?.leitura.valorTotalNota).toBe(147);
    await digitar("cancelar");
    expect(resetSession).toHaveBeenCalled(); expect(registrarLoteNotas).not.toHaveBeenCalled();
  });
  it("recebe nota → nota → pagamento sem diferença e revalida a obra antes da RPC",async()=>{
    await receberArquivoLote(pessoa,nota1);
    await receberArquivoLote(pessoa,nota2,rascunho());
    expect(rascunho().notas.map(n=>n.arquivo.hash)).toEqual([nota1.arquivo.hash,nota2.arquivo.hash]);
    await receberArquivoLote(pessoa,doc("d",147,[],"comprovante_pagamento"),rascunho());
    for(const resposta of ["1","2","1","1","1","1","pular","1","1"]) await digitar(resposta);
    expect(rascunho().fase).toBe("confirmar");
    expect(vi.mocked(sendButtons).mock.calls.at(-1)?.[1]).toContain("corresponde à soma das duas notas");
    vi.mocked(listObrasAtivas).mockResolvedValueOnce([]);
    await digitar("1");
    expect(rascunho().fase).toBe("obra"); expect(registrarLoteNotas).not.toHaveBeenCalled();
  });
});

it("revisa as duas notas juntas e ainda exige motivo e confirmação do Pix",async()=>{
  vi.stubEnv("WHATSAPP_REVISAO","1");
  await receberArquivoLote(pessoa,nota1);
  await receberArquivoLote(pessoa,pag,rascunho());
  await receberArquivoLote(pessoa,nota2,rascunho());
  for(const resposta of ["1","2","1"]) await digitar(resposta);
  const [,estado,dados]=vi.mocked(saveSession).mock.calls.at(-1)!;
  expect(estado).toBe("revisao_nota");
  const r=dados!.revisao as Revisao;
  expect(r.itens.map(i=>i.nota)).toEqual([1,1,2]);
  await concluirRevisaoLote(pessoa,{telefone:pessoa,estado_atual:estado,dados_coletados:dados!},r);
  expect(rascunho().fase).toBe("motivo");
  await digitar("Desconto no Pix");
  expect(registrarLoteNotas).not.toHaveBeenCalled();
  await digitar("Confirmar");
  expect(registrarLoteNotas).toHaveBeenCalledOnce();
  expect(vi.mocked(registrarLoteNotas).mock.calls[0][0].notas.map(n=>n.itens.length)).toEqual([2,1]);
});
