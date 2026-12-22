import { beforeEach, expect, it, vi } from "vitest";
import { handleIncomingMessage } from "./engine";
import { getSession, saveSession } from "@/lib/whatsapp/session";
import { iniciar, responder } from "@/lib/revisao/conversa";
import { sendButtons } from "@/lib/whatsapp/messages";
import { createDespesa, findOrCreateMaterial } from "./queries";

vi.mock("@/lib/whatsapp/session",()=>({getSession:vi.fn(),saveSession:vi.fn(),resetSession:vi.fn()}));
vi.mock("@/lib/whatsapp/messages",()=>({sendText:vi.fn(),sendButtons:vi.fn()}));
vi.mock("@/lib/revisao/conversa",()=>({iniciar:vi.fn(async()=>true), responder:vi.fn()}));
vi.mock("@/lib/atividades",()=>({getNomePorTelefone:async()=>"Teste",registrarAtividade:vi.fn()}));
vi.mock("./menu",()=>({sendMenuPrincipal:vi.fn()}));
vi.mock("./queries",()=>({
  findObraById:async()=>({id:"o",nome:"Obra"}),
  findOrCreateMaterial:vi.fn(async()=>({id:"m"})),createDespesa:vi.fn(async()=>({id:"simulado"})),vincularComprovanteDespesa:vi.fn(),
}));
const d = { obraId:"o", obraNome:"Obra", descricao:"Joelho PVC", valor:40,
  categoriaId:"c", categoriaNome:"Material", etapaId:"e", etapaNome:"Hidráulica" };
const msg = {id:"msg",from:"123",text:"site",replyId:null,media:null};
beforeEach(()=>vi.clearAllMocks());
it.each(["despesa_material","despesa_material_novo"])("recupera %s sem pedir material nem gravar",async estado_atual=>{
  vi.mocked(getSession).mockResolvedValueOnce({ telefone:"123",estado_atual,dados_coletados:{...d,materialNomePendente:"Joelho"} });
  await handleIncomingMessage(msg);
  expect(iniciar).toHaveBeenCalledWith("123",expect.objectContaining({...d,revisaoUnica:true}),"o",expect.any(String),40,[{descricao:"Joelho PVC",valorTotal:40}]);
  expect(saveSession).not.toHaveBeenCalled();
  expect(findOrCreateMaterial).not.toHaveBeenCalled();
  expect(createDespesa).not.toHaveBeenCalled();
});
it.each([{}, {descricao:"Cabo"}, {comprovante:{tipoDocumento:"comprovante_pagamento"}}])("abre a tela após escolher obra %#",async campos=>{
  vi.mocked(getSession).mockResolvedValueOnce({telefone:"123",estado_atual:"despesa_obra",dados_coletados:JSON.parse(JSON.stringify({valor:40,...campos}))});
  await handleIncomingMessage({...msg,text:null,replyId:"obra:o"});
  expect(iniciar).toHaveBeenCalledOnce();
  expect(sendButtons).not.toHaveBeenCalled();
  expect(createDespesa).not.toHaveBeenCalled();
});
it("não grava ao enviar alterações sem confirmar", async()=>{
  vi.mocked(getSession).mockResolvedValueOnce({telefone:"123",estado_atual:"revisao_nota",dados_coletados:{...d,revisaoUnica:true}});
  vi.mocked(responder).mockResolvedValueOnce(undefined);
  await handleIncomingMessage(msg);
  expect(createDespesa).not.toHaveBeenCalled();
  expect(findOrCreateMaterial).not.toHaveBeenCalled();
});
it.each(["documento_cobranca","comprovante_pagamento"])("só vincula material da nota e mantém os dados de %s",async tipoDocumento=>{
  vi.mocked(getSession).mockResolvedValueOnce({telefone:"123",estado_atual:"revisao_nota",
    dados_coletados:{...d,revisaoUnica:true,comprovante:{tipoDocumento},quantidade:2,valorUnitario:20}});
  vi.mocked(responder).mockResolvedValueOnce({
    versao:"v",obra:1,obras:[{id:"o",nome:"Obra"}],conta:0,contas:[],categorias:[{id:"c",nome:"Material"}],
    etapas:[{id:"e2",nome:"Elétrica"}],itens:[{descricao:d.descricao,valorTotal:40,nota:1,categoria:1,etapa:1}],
    titulo:"Teste",total:40,lote:false,
  });
  await handleIncomingMessage({...msg,text:null,replyId:"rev:v:ok"});
  expect(findOrCreateMaterial).toHaveBeenCalledTimes(tipoDocumento==="documento_cobranca"?1:0);
  expect(createDespesa).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    descricao:d.descricao,etapaId:"e2",categoriaId:"c",valor:40,quantidade:2,valorUnitario:20,
    materialId:tipoDocumento==="documento_cobranca"?"m":null,documentoAnexado:tipoDocumento,
  }));
});
