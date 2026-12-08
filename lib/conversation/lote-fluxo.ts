import { randomUUID } from "node:crypto";
import type { IncomingMessage } from "@/lib/whatsapp/parse";
import { sendButtons, sendText } from "@/lib/whatsapp/messages";
import { resetSession, saveSession, type Session } from "@/lib/whatsapp/session";
import type { Json } from "@/lib/database.types";
import { getNomePorTelefone } from "@/lib/atividades";
import { listarContasBancarias } from "@/lib/conciliacao/enviarExtrato";
import { dataDePagamentoValida, formatBRL, parseDataCorrecao } from "./format";
import { ESTADOS } from "./states";
import { sendMenuPrincipal } from "./menu";
import { listCategorias, listEtapasParaObra, listFornecedores, listObrasAtivas, resolverPorNumeroOuNome, hojeNoBrasil } from "./queries";
import { registrarLoteNotas, LoteDuplicadoError, LoteValidacaoError } from "./lote-persistencia";
import { incluirDocumento, diferencaLote, itensLote, totalDocumento, ajusteDocumentado, fornecedorDoDocumento, contaDoPagamento, type DocLote, type Escolha, type RascunhoLote } from "./lote-rascunho";
import { listarIdentidadesLote } from "./queries-lote";

export function loteDaSessao(s: Session) {
  return s.estado_atual === ESTADOS.LOTE_NOTAS ? s.dados_coletados.lote as unknown as RascunhoLote : undefined;
}
const salvar = (from: string, l: RascunhoLote) => saveSession(from, ESTADOS.LOTE_NOTAS, { lote: l as unknown as Json });
const nf = (d: DocLote, i: number) => `Nota ${i + 1}${d.leitura.numeroDocumento ? " · nº " + d.leitura.numeroDocumento : ""}`;
const avisoArquivos = (l: RascunhoLote) => `📎 ${l.notas.length}/2 notas · ${l.pagamento ? "pagamento recebido" : "falta o comprovante"}. Envie ${l.notas.length < 2 ? "a outra nota" : "o comprovante do pagamento"}. Para sair sem lançar, digite *cancelar*.`;
const normal = (t: string) => t.trim().toLocaleLowerCase("pt-BR");
const docInfo = (d: DocLote, i: number) => `${nf(d, i)} · ${formatBRL(totalDocumento(d))} · ${d.fornecedor?.nome ?? d.leitura.fornecedorNome}`;
function proximaIdentidade(l:RascunhoLote) {
  const i = l.notas.findIndex(n=>!n.fornecedor);
  l.indice = Math.max(i,0);
  l.fase = i>=0 ? "fornecedor" : !l.obra ? "obra" : !l.conta ? "conta" : "categoria";
}

export async function receberArquivoLote(from: string, doc: DocLote, atual?: RascunhoLote) {
  const base = atual ?? { chave: randomUUID().slice(0, 12), notas: [], fase: "arquivos", indice: 0, classificacoes: [] };
  if (base.fase !== "arquivos") {
    await sendText(from, "📎 Já recebi os três arquivos. Use *corrigir* para revisar os documentos ou *cancelar* para sair.");
    return;
  }
  const l = incluirDocumento(base, doc);
  if (typeof l === "string") { await sendText(from, `⚠️ ${l}`); return; }
  if (l.notas.length === 2 && l.pagamento) {
    l.fase = "preparar";
    await salvar(from, l);
    await sendText(from, `📁 Recebi as duas notas e um único pagamento. Nenhum lançamento foi gravado.\n${l.notas.map(docInfo).join("\n")}\n💳 Pago: ${formatBRL(totalDocumento(l.pagamento))}`);
    return perguntar(from, l);
  }
  await salvar(from, l);
  if (l.notas.length === 1 && !l.pagamento) {
    return sendButtons(from, `🧾 ${docInfo(l.notas[0], 0)}\nVai lançar só esta nota? Para juntar duas notas ao mesmo pagamento, envie a segunda nota e o comprovante aqui.`, [
      { id: `lote:${l.chave}:simples`, title: "Só esta nota" }, { id: `lote:${l.chave}:cancelar`, title: "Cancelar" }
    ]);
  }
  return sendText(from, avisoArquivos(l));
}

async function opcoes(from: string, l: RascunhoLote): Promise<Escolha[]> {
  switch(l.fase) {
    case "fornecedor": return listFornecedores();
    case "obra": return listObrasAtivas(from);
    case "conta": return listarContasBancarias();
    case "categoria": return listCategorias();
    case "etapa": return listEtapasParaObra(l.obra!.id);
    default: return [];
  }
}
async function perguntar(from: string, l: RascunhoLote) {
  switch(l.fase) {
    case "preparar": {
      const [{fornecedores,contas},obras] = await Promise.all([listarIdentidadesLote(),listObrasAtivas(from)]);
      for(const n of l.notas) n.fornecedor = fornecedorDoDocumento(fornecedores,n.leitura);
      l.conta = contaDoPagamento(contas,l.pagamento!.leitura);
      l.obra = obras.length===1 ? {id:obras[0].id,nome:obras[0].nome} : undefined;
      proximaIdentidade(l);
      await salvar(from,l);
      return perguntar(from,l);
    }
    case "arquivos": return sendText(from, avisoArquivos(l));
    case "data": return sendText(from, "📅 Qual a data em que o pagamento foi efetuado? Digite DD/MM/AAAA.");
    case "motivo": return sendText(from, `⚠️ O pagamento ficou ${formatBRL(Math.abs(diferencaLote(l)))} ${diferencaLote(l)>0?"acima":"abaixo"} das duas notas. Qual é o motivo? Escreva a explicação ou digite *corrigir*. Os itens não serão alterados.`);
    case "corrigir": return sendText(from, "✏️ O que deseja corrigir? Digite *nota 1*, *nota 2* ou *pagamento* para substituir o arquivo, *dados* para rever fornecedor, obra, conta e itens, ou *data* para alterar a data do pagamento. Para sair sem gravar, digite *cancelar*.");
    case "confirmar": {
      const resumo = l.notas.map(docInfo).join("\n");
      const soma = l.notas.reduce((s,n)=>s+Math.round(totalDocumento(n)*100),0)/100;
      let pos = 0;
      const itens = l.notas.flatMap((n,indice) => [nf(n,indice), ...n.leitura.itens.map(item => {
        const c = l.classificacoes[pos++];
        return `• ${item.descricao} · ${item.quantidade} un. · ${formatBRL(item.valorTotal)} · ${c.categoria.nome}${c.etapa ? " / " + c.etapa.nome : ""}`;
      })]);
      // Text messages support 4096 characters; never truncate the last items.
      let bloco = "📦 *Itens das notas*";
      for (const linha of itens) { if ((bloco+linha).length > 3400) { await sendText(from, bloco, {listaEmTexto:true}); bloco = "📦 Itens (continuação)"; } bloco += "\n"+linha; }
      await sendText(from, bloco, {listaEmTexto:true});
      return sendButtons(from, `🧾 *Conferir lançamento conjunto*\n${resumo}\nTotal das notas: ${formatBRL(soma)}\n💳 Um pagamento: ${formatBRL(totalDocumento(l.pagamento!))} em ${l.dataPagamento!.split("-").reverse().join("/")}\n🏗️ ${l.obra!.nome} · 🏦 ${l.conta!.nome}${l.motivo ? "\nDiferença: "+formatBRL(diferencaLote(l))+" · "+l.motivo : "\n✅ O pagamento corresponde à soma das duas notas."}`, ["Confirmar","Corrigir","Cancelar"].map((acao,i)=>({id:`lote:${l.chave}:${normal(acao)}`,title:(i+1)+" · "+acao})));
    }
    default: {
      const itens = await opcoes(from, l);
      l.opcoesIds=itens.slice(0,35).map(i=>i.id);
      await salvar(from,l);
      const q = l.fase === "fornecedor" ? `🏢 ${nf(l.notas[l.indice], l.indice)}: fornecedor lido: ${l.notas[l.indice].leitura.fornecedorNome}. Selecione o cadastro correto.`
        : l.fase === "obra" ? "🏗️ Em qual obra registrar as duas notas?"
        : l.fase === "conta" ? `🏦 De qual conta saiu o pagamento?${l.pagamento?.leitura.contaOrigemBanco ? "\nBanco lido: "+l.pagamento.leitura.contaOrigemBanco : ""}`
        : l.fase === "categoria" ? `📁 Item ${l.indice+1}/${itensLote(l).length}: ${itensLote(l)[l.indice].descricao} · ${formatBRL(itensLote(l)[l.indice].valorTotal)}. Qual a categoria?`
        : "📐 Qual a etapa? Digite *pular* para não informar.";
      if (!itens.length) return sendText(from, q + (l.fase === "etapa" ? "\nNenhuma etapa cadastrada." : "\nNão há opções disponíveis. Cadastre no app e digite *listar* para atualizar, ou *cancelar*."));
      await sendText(from, q+"\n\n"+itens.slice(0,35).map((v,i)=>(i+1)+". "+v.nome).join("\n")+"\n\nResponda pelo número ou pelo nome. Outros cadastros também podem ser buscados pelo nome.",{listaEmTexto:true});
    }
  }
}

export async function responderLote(from: string, m: IncomingMessage, l: RascunhoLote, simples: (d: DocLote)=>Promise<void>) {
  const prefixo = `lote:${l.chave}:`;
  if (m.replyId && !m.replyId.startsWith(prefixo)) return sendText(from, "⚠️ Essa opção não pertence ao passo atual. Digite *listar* para rever as opções ou *cancelar*.");
  const t = m.replyId ? m.replyId.slice(prefixo.length) : (m.text ?? "").trim();
  const cmd = l.fase==="confirmar" && /^[123]$/.test(t) ? ["confirmar","corrigir","cancelar"][Number(t)-1] : normal(t);
  if (cmd === "cancelar") { await resetSession(from); await sendText(from, "🚫 Rascunho cancelado. Nenhuma despesa foi criada."); return sendMenuPrincipal(from); }
  if (cmd === "listar") return perguntar(from,l);
  if (l.fase==="preparar") return perguntar(from,l);
  if (cmd === "corrigir" && l.notas.length===2 && l.pagamento) {
    l.fase="corrigir";
    // A confirmação exibida antes da correção não autoriza o novo resumo.
    l.chave=randomUUID().slice(0,12);
  }
  else if (l.fase === "arquivos") {
    if (["simples","só esta nota","so esta nota"].includes(cmd) && l.notas.length===1 && !l.pagamento) return simples(l.notas[0]);
    return perguntar(from,l);
  } else if (l.fase === "corrigir") {
    if (cmd === "dados") { for(const n of l.notas) delete n.fornecedor; delete l.obra; delete l.conta; l.fase="fornecedor"; l.indice=0; l.classificacoes=[]; }
    else if (cmd === "data") { l.fase="data"; }
    else if (["nota 1","nota 2","pagamento"].includes(cmd)) {
      if (cmd === "pagamento") {delete l.pagamento; l.esperado="pagamento";} else {l.notas.splice(cmd==="nota 1"?0:1,1); l.esperado="nota";}
      l.classificacoes=[]; l.indice=0; delete l.dataPagamento; delete l.motivo; l.fase="arquivos";
      await salvar(from,l); return sendText(from,"📎 Agora envie o arquivo correto. Os demais foram preservados.");
    } else return perguntar(from,l);
  } else if (l.fase === "data") {
    const dia = parseDataCorrecao(t, hojeNoBrasil());
    if (!dia || dia > hojeNoBrasil()) return perguntar(from,l);
    l.dataPagamento=dia;
    l.fase = l.classificacoes.length!==itensLote(l).length ? "fornecedor" : diferencaLote(l)!==0 && !l.motivo ? "motivo" : "confirmar";
    if (l.fase==="fornecedor") { l.indice=0; l.classificacoes=[]; }
  } else if (l.fase === "motivo") {
    if(t.length<3 || t.length>240 || m.replyId) return perguntar(from,l);
    l.motivo=t; l.fase="confirmar";
  } else if (l.fase === "confirmar") {
    if(cmd!=="confirmar") return perguntar(from,l);
    if (!(await listObrasAtivas(from)).some(o=>o.id===l.obra!.id)) {delete l.obra; l.fase="obra"; l.indice=0; l.classificacoes=[]; l.chave=randomUUID().slice(0,12); await salvar(from,l); return perguntar(from,l);}
    if (!(await listarContasBancarias()).some(c=>c.id===l.conta!.id)) {delete l.conta; l.fase="conta"; l.chave=randomUUID().slice(0,12); await salvar(from,l); return perguntar(from,l);}
    const pag = l.pagamento!;
    let i=0;
    try {
      await registrarLoteNotas({obraId:l.obra!.id, contaBancariaId:l.conta!.id, criadoPorTelefone:from, criadoPorNome:await getNomePorTelefone(from), motivoDiferenca:l.motivo??null,
        pagamento:{arquivo:pag.arquivo, valor:totalDocumento(pag), data:l.dataPagamento!},
        notas:l.notas.map(n=>({arquivo:{...n.arquivo,valorDesconto:ajusteDocumentado(n)}, fornecedorId:n.fornecedor!.id, valor:totalDocumento(n), data:n.leitura.dataDocumento && /^\d{4}-\d{2}-\d{2}$/.test(n.leitura.dataDocumento) && n.leitura.dataDocumento <= hojeNoBrasil() ? n.leitura.dataDocumento : l.dataPagamento!,
          itens:n.leitura.itens.map(item=>{const c=l.classificacoes[i++]; return {...item,categoriaId:c.categoria.id,etapaId:c.etapa?.id??null};})}))});
    } catch(e) {
      if(e instanceof LoteDuplicadoError) return sendText(from,"⚠️ Um documento já está registrado. Confira no app; use *corrigir* para substituir o arquivo ou *cancelar*. Não dupliquei o lançamento.");
      if(e instanceof LoteValidacaoError) {
        l.fase="corrigir"; l.chave=randomUUID().slice(0,12);
        await salvar(from,l);
        await sendText(from,"⚠️ O cadastro ou os dados do lote não passaram na validação. As despesas não foram gravadas e o rascunho continua aqui.");
        return perguntar(from,l);
      }
      throw e;
    }
    await resetSession(from); await sendText(from,"✅ Duas notas registradas com seus itens e vinculadas a um único pagamento."); return sendMenuPrincipal(from);
  } else {
    const pular = l.fase==="etapa" && cmd==="pular";
    const permitidos=pular?[]:await opcoes(from,l);
    const e= pular ? undefined : /^\d+$/.test(t) ? permitidos.find(v=>v.id===l.opcoesIds?.[Number(t)-1]) : resolverPorNumeroOuNome(permitidos,t);
    if (!pular && !e) return perguntar(from,l);
    if(l.fase==="fornecedor"){ l.notas[l.indice].fornecedor=e!; proximaIdentidade(l); }
    else if(l.fase==="obra"){ l.obra=e!; proximaIdentidade(l); }
    else if(l.fase==="conta"){ l.conta=e!; l.fase="categoria"; l.indice=0; l.classificacoes=[]; }
    else if(l.fase==="categoria"){ l.categoria=e!; l.fase="etapa"; }
    else if(l.fase==="etapa"){
      l.classificacoes.push({categoria:l.categoria!, ...(e?{etapa:e}:{})}); delete l.categoria;
      if (++l.indice<itensLote(l).length) l.fase="categoria";
      else { l.dataPagamento ??= dataDePagamentoValida(l.pagamento!.leitura.dataDocumento,hojeNoBrasil()) ?? undefined;
        l.fase=!l.dataPagamento?"data":diferencaLote(l)!==0?"motivo":"confirmar"; }
    }
  }
  await salvar(from,l); return perguntar(from,l);
}
