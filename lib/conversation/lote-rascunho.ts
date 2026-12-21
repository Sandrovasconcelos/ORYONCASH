import type { InvoiceData, InvoiceItem } from "@/lib/gemini/extractInvoice";
import type { ArquivoLote } from "./lote-persistencia";

export type Escolha = { id: string; nome: string };
type IdentidadeFornecedor = Escolha & { cnpj?:string|null; cpf?:string|null };
type IdentidadeConta = Escolha & { documento?:string|null; banco?:string|null; agencia?:string|null; numero?:string|null; titular?:string|null };
const normalizar = (t?:string|null) => (t??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");
const digitos = (t?:string|null) => (t??"").replace(/\D/g,"");
const unico = (lista:Escolha[]) => lista.length===1 ? {id:lista[0].id,nome:lista[0].nome} : undefined;
export function fornecedorDoDocumento(f:IdentidadeFornecedor[], d:InvoiceData) {
  const doc=digitos(d.fornecedorCnpj||d.fornecedorCpf);
  if(doc) return unico(f.filter(v=>[digitos(v.cnpj),digitos(v.cpf)].includes(doc)));
  const nome=normalizar(d.fornecedorNome);
  return nome && nome!=="naoidentificado" ? unico(f.filter(v=>normalizar(v.nome)===nome)) : undefined;
}
export function contaDoPagamento(contas:IdentidadeConta[], d:InvoiceData) {
  const banco=normalizar(d.contaOrigemBanco),titular=normalizar(d.contaOrigemTitular);
  const doc=digitos(d.contaOrigemDocumento),numero=digitos(d.contaOrigemNumero),agencia=digitos(d.contaOrigemAgencia);
  return unico(contas.filter(c=>{
    const cb=normalizar(c.banco),ct=normalizar(c.titular),cd=digitos(c.documento), cn=digitos(c.numero),ca=digitos(c.agencia);
    if ((banco && cb && banco!==cb)||(doc && cd && doc!==cd)||(numero && cn && numero!==cn)||(agencia&&ca&&agencia!==ca)||(titular&&ct&&titular!==ct)) return false;
    return !!((numero && numero===cn && ((banco&&banco===cb)||(doc&&doc===cd)||(agencia&&agencia===ca)))
      || (banco && banco===cb && ((doc && doc===cd) || (titular && titular===ct))));
  }));
}
export type ClassificacaoLote = { categoria: Escolha; etapa?: Escolha };
export type DocLote = { leitura: InvoiceData; arquivo: ArquivoLote; fornecedor?: Escolha };
export type RascunhoLote = {
  revisado?: "manual" | "grupos";
  chave: string;
  fase: "arquivos" | "preparar" | "fornecedor" | "obra" | "conta" | "categoria" | "etapa" | "data" | "motivo" | "confirmar" | "corrigir";
  notas: DocLote[]; pagamento?: DocLote; obra?: Escolha; conta?: Escolha;
  esperado?: "nota" | "pagamento"; classificacoes: ClassificacaoLote[];
  categoria?: Escolha; indice: number; dataPagamento?: string; motivo?: string;
  opcoesIds?: string[];
};

export function itensLote(lote: RascunhoLote): InvoiceItem[] {
  return lote.notas.flatMap(n => n.leitura.itens);
}
export function totalDocumento(d: DocLote) {
  return d.leitura.valorTotalNota ?? d.leitura.itens.reduce((s, i) => s + Math.round(i.valorTotal * 100), 0) / 100;
}
export function ajusteDocumentado(d: DocLote): number | null {
  const centavos = d.leitura.itens.reduce((s,i)=>s+Math.round(100*i.valorTotal),0) - Math.round(100*totalDocumento(d));
  if (!centavos) return 0; // O documento pode já discriminar itens com desconto.
  const ajuste = Math.round(100*(d.leitura.valorDesconto ?? 0)) - Math.round(100*(d.leitura.valorFrete ?? 0));
  return centavos === ajuste ? centavos/100 : null;
}
export function diferencaLote(l: RascunhoLote) {
  return (Math.round(totalDocumento(l.pagamento!) * 100) - l.notas.reduce((s, n) => s + Math.round(totalDocumento(n) * 100), 0)) / 100;
}
export function incluirDocumento(l: RascunhoLote, doc: DocLote): RascunhoLote | string {
  const cobranca = doc.leitura.tipoDocumento === "documento_cobranca";
  const docs = [...l.notas, ...(l.pagamento ? [l.pagamento] : [])];
  if (docs.some(d => d.arquivo.hash === doc.arquivo.hash ||
      (d.arquivo.mediaId && d.arquivo.mediaId === doc.arquivo.mediaId))) return "Este arquivo já está neste lançamento.";
  const emitente = (d: DocLote) => (d.leitura.fornecedorCnpj || d.leitura.fornecedorCpf || "").replace(/\D/g,"");
  if (cobranca && doc.leitura.numeroDocumento && emitente(doc) && l.notas.some(n =>
    emitente(n)===emitente(doc) && n.leitura.numeroDocumento===doc.leitura.numeroDocumento)) return "Uma nota com este número e emitente já está no rascunho.";
  if ((!cobranca && doc.leitura.tipoDocumento !== "comprovante_pagamento") ||
      doc.leitura.valorTotalNota == null ||
      !Number.isFinite(totalDocumento(doc)) || totalDocumento(doc) <= 0 ||
      (cobranca && (!doc.leitura.itens.length || doc.leitura.itens.some(i => !i.descricao?.trim() || !Number.isFinite(i.valorTotal) || i.valorTotal <= 0)))) {
    return "Não consegui identificar o documento, seus itens ou o valor. Envie um arquivo legível.";
  }
  if (cobranca && ajusteDocumentado(doc) === null) return "A soma dos itens não fecha com o total da nota e não identifiquei desconto ou frete que explique a diferença. Reenvie a nota completa ou corrigida; não alterei os itens.";
  if (cobranca && l.notas.length >= 2) return "As duas notas já estão aqui. Envie apenas o comprovante do pagamento.";
  if (!cobranca && l.pagamento) return "O pagamento já foi recebido. Envie a nota que falta.";
  if (l.esperado && l.esperado !== (cobranca ? "nota" : "pagamento")) return "Esse arquivo não corresponde ao tipo solicitado. O rascunho foi preservado.";
  return { ...l, esperado: undefined, ...(cobranca ? { notas: [...l.notas, doc] } : { pagamento: doc }) };
}
