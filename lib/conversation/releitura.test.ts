import { createHash } from "node:crypto";
import { expect, it, vi, beforeEach } from "vitest";
import { handleIncomingMessage } from "./engine";
import { extractInvoiceData, type InvoiceData } from "@/lib/gemini/extractInvoice";
import { iniciar } from "@/lib/revisao/conversa";
import { saveSession } from "@/lib/whatsapp/session";
import { sendText } from "@/lib/whatsapp/messages";

const pdf = Buffer.from("arquivo simulado");
const arquivo = { bucket:"teste", path:"teste.pdf", mimeType:"application/pdf", tipoDocumento:"documento_cobranca",
  hash:createHash("sha256").update(pdf).digest("hex") };
const dados = { obraId:"obra", valor:7907.15, descricao:"Materiais de construção diversos conforme relação detalhada nas páginas 1 a 6", comprovante:arquivo };
const sessao = { telefone:"123", estado_atual:"despesa_categoria", updated_at:"v1", dados_coletados:dados };
vi.mock("@/lib/whatsapp/session",()=>({getSession:async()=>sessao, saveSession:vi.fn()}));
vi.mock("@/lib/whatsapp/messages",()=>({sendText:vi.fn(),sendButtons:vi.fn()}));
vi.mock("@/lib/revisao/conversa",()=>({iniciar:vi.fn(async()=>true)}));
vi.mock("@/lib/gemini/extractInvoice",()=>({extractInvoiceData:vi.fn()}));
vi.mock("@/lib/supabase/admin",()=>({createAdminClient:()=>({storage:{from:()=>({download:async()=>({data:new Blob([pdf])})})}})}));
const nota = {
  tipoDocumento:"documento_cobranca", valorProdutos:8025.10, valorTotalNota:7907.15, valorDesconto:117.95,
  itens:Array.from({length:114},(_,i)=>({descricao:"Produto "+i, quantidade:1, valorTotal:i===113?115.10:70, valorUnitario:null})),
} as InvoiceData;
beforeEach(()=>vi.clearAllMocks());
const solicitar = () => handleIncomingMessage({id:"teste",from:"123",text:"reler 114",replyId:null,media:null});
it("reabre revisão na obra escolhida sem perder PDF, itens ou desconto",async()=>{
  vi.mocked(extractInvoiceData).mockResolvedValueOnce(nota);
  await solicitar();
  expect(iniciar).toHaveBeenCalledWith("123",expect.objectContaining({notaItens:nota.itens,
    comprovante:{...arquivo,valorDesconto:117.95,valorItensOriginal:8025.1}}),"obra",expect.any(String),7907.15,nota.itens,undefined,undefined,sessao);
});
it.each([null,{...nota,itens:nota.itens.slice(0,113)},{...nota,valorDesconto:117},{...nota,valorTotalNota:7900},
  {...nota,itens:[{...nota.itens[0],descricao:dados.descricao},...nota.itens.slice(1)]},
  {...nota, tipoDocumento:"comprovante_pagamento"}])("preserva o rascunho em leitura inválida %#",async n=>{
  vi.mocked(extractInvoiceData).mockResolvedValueOnce(n as InvoiceData|null);
  await solicitar();
  expect(iniciar).not.toHaveBeenCalled();
  expect(saveSession).not.toHaveBeenCalled();
  expect(sendText).toHaveBeenCalledWith("123",expect.stringContaining("Mantive"));
});
