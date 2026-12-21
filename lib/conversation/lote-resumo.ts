import { formatBRL } from "./format";
import { sendButtons, sendText } from "@/lib/whatsapp/messages";
import { diferencaLote, totalDocumento, type DocLote, type RascunhoLote } from "./lote-rascunho";

export const nf = (d: DocLote, i: number) => `Nota ${i + 1}${d.leitura.numeroDocumento ? " · nº " + d.leitura.numeroDocumento : ""}`;
export const docInfo = (d: DocLote, i: number) => `${nf(d, i)} · ${formatBRL(totalDocumento(d))} · ${d.fornecedor?.nome ?? d.leitura.fornecedorNome}`;

export async function enviarResumoParaConfirmacao(from: string, l: RascunhoLote) {
  const resumo = l.notas.map(docInfo).join("\n");
  const soma = l.notas.reduce((s,n)=>s+Math.round(totalDocumento(n)*100),0)/100;
  if (l.revisado !== "grupos") {
    let pos = 0;
    const itens = l.notas.flatMap((n,indice) => [nf(n,indice), ...n.leitura.itens.map(item => {
      const c = l.classificacoes[pos++];
      return `• ${item.descricao} · ${item.quantidade} un. · ${formatBRL(item.valorTotal)} · ${c.categoria.nome}${c.etapa ? " / " + c.etapa.nome : ""}`;
    })]);
    // Text messages support 4096 characters; never truncate the last items.
    let bloco = "📦 *Itens das notas*";
    for (const linha of itens) {
      if ((bloco + linha).length > 3400) {
        await sendText(from, bloco, { listaEmTexto: true });
        bloco = "📦 Itens (continuação)";
      }
      bloco += "\n" + linha;
    }
    await sendText(from, bloco, {listaEmTexto:true});
  }
  return sendButtons(from, `🧾 *Conferir lançamento conjunto*\n${resumo}\nTotal das notas: ${formatBRL(soma)}\n💳 Um pagamento: ${formatBRL(totalDocumento(l.pagamento!))} em ${l.dataPagamento!.split("-").reverse().join("/")}\n🏗️ ${l.obra!.nome} · 🏦 ${l.conta!.nome}${l.motivo ? "\nDiferença: "+formatBRL(diferencaLote(l))+" · "+l.motivo : "\n✅ O pagamento corresponde à soma das duas notas."}`, ["Confirmar","Corrigir","Cancelar"].map((acao,i)=>({id:`lote:${l.chave}:${acao.toLocaleLowerCase("pt-BR")}`,title:(i+1)+" · "+acao})));
}
