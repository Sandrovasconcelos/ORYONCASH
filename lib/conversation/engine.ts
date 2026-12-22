import { conferirNota, pareceResumo } from "@/lib/gemini/releitura";
import { createAdminClient } from "@/lib/supabase/admin";
import * as Sentry from "@sentry/nextjs";
import { createHash } from "node:crypto";
import { ehTelegram } from "@/lib/telegram/ids";
import { iniciar, responder } from "@/lib/revisao/conversa";
import { ESTADO as REVISAO } from "@/lib/revisao/sessao";
import { concluirRevisaoLote, loteDaSessao, receberArquivoLote, responderLote } from "./lote-fluxo";
import { documentoJaRegistradoEmLote } from "./lote-persistencia";
import type { IncomingMessage, IncomingMedia } from "@/lib/whatsapp/parse";
import { sendText, sendButtons } from "@/lib/whatsapp/messages";
import { getSession, saveSession, resetSession, type Session } from "@/lib/whatsapp/session";
import { downloadWhatsAppMedia } from "@/lib/whatsapp/media";
import { agendarLeituraPendente, type ComprovanteSalvo } from "@/lib/gemini/leiturasPendentes";
import { extractInvoiceData, type InvoiceItem, type InvoiceData } from "@/lib/gemini/extractInvoice";
import { detectarAjusteDesconto } from "@/lib/gemini/rateioDesconto";
import { extractOrcamentoData, type OrcamentoEtapa } from "@/lib/gemini/extractOrcamento";
import {
  extractDespesaDeAudio,
  extractDespesaDeTexto,
  type DespesaDeAudio,
} from "@/lib/gemini/extractDespesaAudio";
import { extractSpreadsheetAsText } from "@/lib/orcamento/parseSpreadsheet";
import { dataDePagamentoValida, formatBRL, parseDataCorrecao, parseValorBR } from "./format";
import { ESTADOS, MENU_IDS, CAMPO_IDS, TIPO_REMOVER_IDS, COMANDOS_CANCELAR, RECORRENCIA_IDS } from "./states";
import { sendMenuPrincipal } from "./menu";
import { sendListPeriodoRelatorio, gerarEEnviarRelatorio } from "./relatorio";
import { tentarRelatorioPorPergunta } from "./perguntaRelatorio";
import { getObrasVisiveisWhatsapp } from "@/lib/whatsapp/verify";
import { tentarAgenda } from "@/lib/agenda/servico";
import {
  aplicarCorrecao,
  guardarDaOferta,
  midiaDaOferta,
  oferecerGuardarComprovante,
  tentarArquivoRecebido,
  tentarPedidoDeArquivo,
  tratarBotaoDeArquivo,
} from "@/lib/arquivos/servico";
import {
  sendListObras,
  sendListCategorias,
  sendListEtapas,
  sendListFornecedores,
  sendListDespesasRecentes,
  sendListDespesasBusca,
  sendListCamposParaCorrigir,
  sendListMateriais,
  sendListMateriaisParaDespesa,
  sendListObrasParaRelatorio,
  sendListObrasParaContaAPagar,
  sendButtonsRecorrencia,
  sendListDiasAviso,
} from "./lists";
import {
  findObraById,
  findObraPorTexto,
  findCategoriaById,
  findCategoriaPorTexto,
  findEtapaById,
  findEtapaPorTexto,
  findObraPorPista,
  findCategoriaPorPista,
  findEtapaPorPista,
  findFornecedorPorTexto,
  findMaterialPorTexto,
  resolverPorNumeroOuNome,
  hojeNoBrasil,
  listObrasAtivas,
  createObra,
  createMaterial,
  createFornecedor,
  createDespesa,
  criarDespesasDaNota,
  getObraResumo,
  findOrCreateMaterial,
  findOrCreateFornecedorPorNota,
  upsertEtapasDeObra,
  findFornecedorById,
  findDespesaCompletaById,
  buscarDespesasPorTexto,
  buscarDespesasPorNumeroDocumento,
  updateDespesaCampo,
  deleteDespesaPorId,
  listDespesasRecentes,
  listMateriais,
  listMateriaisSemelhantes,
  findMaterialById,
  deleteObraPorId,
  deleteMaterialPorId,
  deleteFornecedorPorId,
  listFornecedores,
  uploadComprovanteWhatsApp,
  vincularComprovanteDespesa,
} from "./queries";
import { registrarAtividade, getNomePorTelefone } from "@/lib/atividades";
import { notificarComprovantePagamentoAnexado } from "@/lib/alertas/notificar";
import { criarContaAPagar } from "@/lib/contasAPagar/queries";
import { buscarTransacaoPendente, vincularTransacaoADespesa } from "@/lib/conciliacao/queries";
import { sugerirLancamentos } from "@/lib/conciliacao/sugestoes";
import { salvarRegra } from "@/lib/conciliacao/regras";
import { avisoPagamentosSemLancamento } from "@/lib/conciliacao/avisos";
import {
  MIME_TYPES_EXTRATO,
  listarContasBancarias,
  registrarEEProcessarExtrato,
} from "@/lib/conciliacao/enviarExtrato";
import { enviarComBotoes } from "@/lib/whatsapp/botoes";
import { CHAVE_LISTA_NA_SESSAO, mostrarPaginaDaLista } from "@/lib/whatsapp/listaNumerada";
import {
  PADRAO_ACAO_DE_BOTAO,
  desfazerLancamentoPorBotao,
  pagarContaPorBotao,
  resolverPagamentoPorBotao,
  type AcaoDePagamento,
} from "./acoes";
import { cartaoPorId } from "@/lib/conciliacao/avisos";
import { carregarNotas } from "@/lib/despesas/notas";
import { nomeDoBeneficiario } from "@/lib/conciliacao/classificar";

const MIME_TYPES_PLANILHA = [
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-excel",
];

type ItemNotaClassificado = InvoiceItem & {
  categoriaId: string;
  categoriaNome: string;
  etapaId: string | null;
  etapaNome: string;
};

type Dados = {
  revisaoConfirmada?: boolean;
  contaRevisada?: string;
  valor?: number;
  quantidade?: number | null;
  valorUnitario?: number | null;
  obraId?: string;
  obraNome?: string;
  categoriaId?: string;
  categoriaNome?: string;
  etapaId?: string;
  etapaNome?: string;
  descricao?: string | null;
  nome?: string;

  fornecedorId?: string;
  fornecedorNome?: string;
  notaItens?: InvoiceItem[];
  notaValorTotal?: number | null;
  /** Aviso pronto de desconto/frete identificado na nota, pra mostrar na confirmacao. */
  notaAvisoDesconto?: string;
  /** Diferenca entre soma dos itens (preco de tabela) e o total da nota - vira um lancamento a parte apos os itens. */
  notaItemIndiceAtual?: number;
  notaItensClassificados?: ItemNotaClassificado[];
  itemCategoriaIdTemp?: string;
  itemCategoriaNomeTemp?: string;

  notaPendente?: InvoiceData;

  orcamentoEtapas?: OrcamentoEtapa[];
  orcamentoValorTotal?: number | null;
  comprovante?: {
    hash?: string;
    bucket: string;
    path: string;
    mimeType: string;
    tipoDocumento?: "documento_cobranca" | "comprovante_pagamento" | "outro";
    mediaId?: string | null;
    nomeArquivo?: string | null;
    contaOrigemBanco?: string | null;
    contaOrigemTitular?: string | null;
    contaOrigemDocumento?: string | null;
    contaOrigemAgencia?: string | null;
    contaOrigemNumero?: string | null;
    metodoPagamento?: string | null;
    numeroDocumento?: string | null;
    /** Diferenca entre a soma dos itens (preco de tabela) e o total final da nota - positiva = desconto, negativa = acrescimo. */
    valorDesconto?: number | null;
    /** Soma dos itens antes do ajuste, so quando valorDesconto existe. */
    valorItensOriginal?: number | null;
  };

  despesaId?: string;
  // Lancamento vindo de um pagamento do extrato bancario.
  extratoTransacaoId?: string;
  extratoDescricao?: string;
  dataDespesa?: string;
  despesaIdsPagamento?: string[];
  materialId?: string;
  materialNomePendente?: string;

  tipoRemover?: "obra" | "material" | "fornecedor";
  itemRemoverId?: string;
  itemRemoverNome?: string;

  contaAPagarDescricao?: string;
  contaAPagarValor?: number;
  contaAPagarVencimento?: string;
  contaAPagarArquivo?: {
    bucket: string;
    path: string;
    mimeType: string;
    nomeArquivo: string | null;
  } | null;
  contaAPagarObraId?: string | null;
  contaAPagarObraNome?: string | null;
  contaAPagarRecorrencia?: "nenhuma" | "semanal" | "mensal";

  despesaAntes?: {
    id: string;
    obraId: string | null;
    obraNome: string;
    categoriaId: string;
    categoriaNome: string;
    etapaId: string | null;
    etapaNome: string;
    fornecedorId: string | null;
    fornecedorNome: string | null;
    valor: number;
    descricao: string | null;
  };
};

function idSemPrefixo(replyId: string | null, prefixo: string): string | null {
  if (!replyId || !replyId.startsWith(prefixo)) return null;
  return replyId.slice(prefixo.length);
}

/**
 * A lista de toque do WhatsApp so mostra as 10 primeiras etapas (limite da
 * API). Se o usuario tocou num item da lista, usa isso; senao, tenta casar
 * o texto digitado com o nome de uma etapa da obra - assim obras com mais
 * de 10 etapas continuam totalmente acessiveis.
 */
async function resolverEtapaDaMensagem(message: IncomingMessage, obraId: string) {
  const etapaId = idSemPrefixo(message.replyId, "etapa:");
  if (etapaId) return findEtapaById(etapaId);
  if (message.text) return findEtapaPorTexto(obraId, message.text);
  return null;
}

/**
 * Mesma ideia da etapa, mas pra despesa: a lista de toque so mostra os 10
 * lancamentos mais recentes. Se o usuario digitar em vez de tocar, busca
 * por descricao/fornecedor - achou um so, resolve direto; achou varios,
 * manda uma lista so com esses candidatos (e sinaliza que ja respondeu,
 * pra quem chamou nao mandar outra mensagem em cima).
 */
async function resolverDespesaDaMensagem(
  from: string,
  message: IncomingMessage
): Promise<{
  despesa: Awaited<ReturnType<typeof findDespesaCompletaById>>;
  jaRespondeu: boolean;
}> {
  const despesaId = idSemPrefixo(message.replyId, "despesa:");
  if (despesaId) {
    return { despesa: await findDespesaCompletaById(despesaId, from), jaRespondeu: false };
  }
  if (!message.text) return { despesa: null, jaRespondeu: false };

  const candidatos = await buscarDespesasPorTexto(message.text, 10, from);
  if (candidatos.length === 1) {
    return { despesa: await findDespesaCompletaById(candidatos[0].id, from), jaRespondeu: false };
  }
  if (candidatos.length > 1) {
    await sendListDespesasBusca(from, message.text);
    return { despesa: null, jaRespondeu: true };
  }
  return { despesa: null, jaRespondeu: false };
}

const MODELOS_MATERIAL: Record<string, string> = {
  cabo25: "Cabo eletrico 2,5mm",
  cabo40: "Cabo eletrico 4mm",
  cabo60: "Cabo eletrico 6mm",
  canoAgua50: "Cano PVC agua fria 50mm",
  canoEsgoto100: "Cano PVC esgoto 100mm",
  canoEsgoto75: "Cano PVC esgoto 75mm",
};

function modelosPorTexto(texto: string) {
  const normalizado = texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  if (normalizado.includes("cabo")) {
    return ["cabo25", "cabo40", "cabo60"];
  }
  if (normalizado.includes("cano") || normalizado.includes("tubo")) {
    return ["canoAgua50", "canoEsgoto100", "canoEsgoto75"];
  }
  return [];
}

function isMenuReply(replyId: string | null): boolean {
  return Boolean(
    replyId && (Object.values(MENU_IDS) as string[]).includes(replyId)
  );
}

export async function handleIncomingMessage(message: IncomingMessage) {
  const { from } = message;
  const session = await getSession(from);

  if (!ehTelegram(from) && session.estado_atual === REVISAO) {
    const r = await responder(session, message);
    if (!r) return;
    if (r === "cancelar") {
      await resetSession(from);
      return sendMenuPrincipal(from, "Revisão cancelada. Nenhuma despesa foi criada.");
    }
    const dados = session.dados_coletados as Dados;
    delete session.dados_coletados.revisao;
    if (session.dados_coletados.lote) return concluirRevisaoLote(from, session, r);
    if (r === "manual") return perguntarClassificacaoItemAtual(from, dados);
    const obra = r.obras[r.obra - 1];
    dados.obraId = obra.id;
    dados.obraNome = obra.nome;
    dados.revisaoConfirmada = true;
    dados.contaRevisada = r.contas[r.conta - 1]?.id;
    dados.notaItensClassificados = dados.notaItens!.map((item, p) => {
      const linha = r.itens[p];
      const categoria = r.categorias[linha.categoria - 1];
      const etapa = r.etapas[linha.etapa - 1];
      return { ...item, categoriaId: categoria.id, categoriaNome: categoria.nome,
        etapaId: etapa?.id ?? null, etapaNome: etapa?.nome ?? "Sem etapa" };
    });
    return handleNotaConfirmacao(from, { ...message, replyId: "confirm:sim" }, session);
  }
  if (message.replyId?.startsWith("rev:")) {
    await sendText(from, "Esta revisão já terminou ou expirou.");
    return;
  }

  // "Ver mais" / "Anterior" de uma lista do WhatsApp: so mostra outra pagina, sem mexer no fluxo.
  const pagina = message.replyId?.match(/^pg:([^:]+):(\d+)$/);
  if (pagina) {
    const ok = await mostrarPaginaDaLista(from, pagina[1], Number(pagina[2]));
    if (!ok) await sendText(from, "Essa lista expirou. Digite o número ou o nome da opção, ou *menu* pra recomeçar.");
    return;
  }
  // A lista guardada so serve pra paginar; nao vaza pros dados do fluxo.
  delete session.dados_coletados[CHAVE_LISTA_NA_SESSAO];

  if (message.media) {
    const lote = loteDaSessao(session);
    if (lote) {
      if (lote.fase !== "arquivos" || !(message.media.mimeType.startsWith("image/") || message.media.mimeType === "application/pdf")) {
        await sendText(from, "📎 O rascunho continua salvo. Envie uma nota ou um comprovante em imagem/PDF quando solicitado. Para rever o passo atual, digite *listar*.");
        return;
      }
      return handleNotaFiscalRecebida(from, message.media, {forcarNovaDespesa:true, loteEmColeta:true});
    }
    if (session.estado_atual === ESTADOS.ANEXAR_PAGAMENTO_ARQUIVO) {
      return handleAnexarPagamentoArquivo(from, message.media, session);
    }
    if (session.estado_atual === ESTADOS.CONTA_A_PAGAR_ARQUIVO) {
      return handleContaAPagarArquivoRecebido(from, message.media);
    }
    if (session.estado_atual === ESTADOS.CONCILIACAO_ARQUIVO) {
      return handleExtratoRecebido(from, message.media, session);
    }
    if (message.media.mimeType.startsWith("audio/")) {
      return handleAudioRecebido(from, message.media);
    }
    // Arquivo pra guardar (matricula, alvara, certidao...) x conta: so no menu e so pro dono.
    if (session.estado_atual === ESTADOS.MENU && (await tentarArquivoRecebido(from, message.media))) {
      return;
    }
    if (MIME_TYPES_PLANILHA.includes(message.media.mimeType)) {
      return handleOrcamentoRecebido(from, message.media);
    }
    return handleNotaFiscalRecebida(from, message.media, {
      forcarNovaDespesa: true,
    });
  }

  const textoNormalizado = message.text?.trim().toLowerCase();

  if (textoNormalizado && COMANDOS_CANCELAR.includes(textoNormalizado)) {
    await resetSession(from);
    await sendMenuPrincipal(from, "🏠 Ok, voltando ao menu principal.");
    return;
  }

  const lote = loteDaSessao(session);
  if (lote) return responderLote(from, message, lote, async d => {
    await processarDocumentoLido(from, d.leitura, { ...d.arquivo,tipoDocumento:"documento_cobranca" }, { forcarNovaDespesa:true, notaSimples:true });
  });
  if (message.replyId?.startsWith("lote:")) { await sendText(from, "📎 Esse rascunho não está mais aberto."); return; }

  // Pergunta de gasto ("quanto gastei com cimento?") e reconhecida em
  // qualquer estado, nao so no menu - nao faz sentido ficar presa a um
  // fluxo em andamento (ex: a pessoa pode perguntar isso no meio de um
  // cadastro). So em texto livre de verdade (sem replyId de botao/lista).
  if (!message.replyId && (await tentarRelatorioPorPergunta(from, message.text))) {
    return;
  }

  // Assistente pessoal: marcar/ver/cancelar compromissos. So no menu (sem fluxo
  // em andamento), pra nao sequestrar uma resposta de outro fluxo.
  if (!message.replyId && session.estado_atual === ESTADOS.MENU && (await tentarAgenda(from, message.text))) {
    return;
  }

  // Pedido de arquivo guardado ("manda a matricula do lote 12") ou de vencimentos.
  if (!message.replyId && session.estado_atual === ESTADOS.MENU && (await tentarPedidoDeArquivo(from, message.text))) {
    return;
  }

  // Botoes da biblioteca de arquivos (guardar, corrigir, excluir, abrir).
  if (message.replyId?.startsWith("arq:")) {
    return tratarBotaoDeArquivoNoChat(from, message.replyId, session);
  }

  // Botoes dos avisos (desfazer, corrigir, paguei, pagamentos do extrato). No
  // Telegram o webhook resolve antes de chegar aqui; no WhatsApp chegam por aqui.
  if (message.replyId && PADRAO_ACAO_DE_BOTAO.test(message.replyId)) {
    return tratarAcaoDeBotaoNoChat(from, message.replyId);
  }

  if (isMenuReply(message.replyId)) {
    return handleMenu(from, message);
  }

  if (
    session.estado_atual === ESTADOS.MENU &&
    textoNormalizado &&
    (textoNormalizado.includes("anexar pagamento") ||
      textoNormalizado.includes("comprovante de pagamento") ||
      textoNormalizado === "pagamento")
  ) {
    return iniciarAnexoPagamento(from);
  }

  switch (session.estado_atual) {
    case ESTADOS.MENU:
      return handleMenu(from, message);

    case ESTADOS.DESPESA_VALOR:
      return handleDespesaValor(from, message);
    case ESTADOS.DESPESA_OBRA:
      return handleDespesaObra(from, message, session);
    case ESTADOS.DESPESA_CATEGORIA:
      return handleDespesaCategoria(from, message, session);
    case ESTADOS.DESPESA_ETAPA:
      return handleDespesaEtapa(from, message, session);
    case ESTADOS.DESPESA_MATERIAL:
      return handleDespesaMaterial(from, message, session);
    case ESTADOS.DESPESA_MATERIAL_NOVO:
      return handleDespesaMaterialNovo(from, message, session);
    case ESTADOS.DESPESA_DESCRICAO_PROMPT:
      return handleDespesaDescricaoPrompt(from, message, session);
    case ESTADOS.DESPESA_DESCRICAO_TEXTO:
      return handleDespesaDescricaoTexto(from, message, session);
    case ESTADOS.DESPESA_CONFIRMACAO:
      return handleDespesaConfirmacao(from, message, session);
    case ESTADOS.ANEXAR_PAGAMENTO_ARQUIVO:
      return handleAnexarPagamentoTexto(from, message, session);
    case ESTADOS.ANEXAR_PAGAMENTO_SELECIONANDO_LANCAMENTO:
      return handleAnexarPagamentoSelecionandoLancamento(from, message, session);

    case ESTADOS.CADASTRO_OBRA_NOME:
      return handleCadastroObraNome(from, message);
    case ESTADOS.CADASTRO_OBRA_ORCAMENTO:
      return handleCadastroObraOrcamento(from, message, session);

    case ESTADOS.CADASTRO_MATERIAL_NOME:
      return handleCadastroMaterialNome(from, message);
    case ESTADOS.CADASTRO_MATERIAL_CATEGORIA:
      return handleCadastroMaterialCategoria(from, message, session);

    case ESTADOS.CADASTRO_FORNECEDOR_NOME:
      return handleCadastroFornecedorNome(from, message);
    case ESTADOS.CADASTRO_FORNECEDOR_CONTATO:
      return handleCadastroFornecedorContato(from, message, session);

    case ESTADOS.RESUMO_OBRA:
      return handleResumoObra(from, message);

    case ESTADOS.NOTA_DUPLICADA_CONFIRMACAO:
      return handleNotaDuplicadaConfirmacao(from, message, session);
    case ESTADOS.NOTA_AGUARDANDO_OBRA:
      return handleNotaAguardandoObra(from, message, session);
    case ESTADOS.NOTA_ITEM_CATEGORIA:
      return handleNotaItemCategoria(from, message, session);
    case ESTADOS.NOTA_ITEM_ETAPA:
      return handleNotaItemEtapa(from, message, session);
    case ESTADOS.NOTA_CONFIRMACAO:
      return handleNotaConfirmacao(from, message, session);

    case ESTADOS.ORCAMENTO_AGUARDANDO_OBRA:
      return handleOrcamentoAguardandoObra(from, message, session);
    case ESTADOS.ORCAMENTO_CONFIRMACAO:
      return handleOrcamentoConfirmacao(from, message, session);

    case ESTADOS.CONCILIACAO_CONTA:
      return handleConciliacaoConta(from, message);
    case ESTADOS.ARQUIVO_CORRIGIR:
      return aplicarCorrecao(from, message.text ?? "", session.dados_coletados);
    case ESTADOS.ARQUIVO_OFERTA:
      await sendText(from, "📎 Toque em um dos botões acima: *É uma conta* ou *Guardar arquivo*. Pra sair, digite *menu*.");
      return;

    case ESTADOS.CONCILIACAO_ARQUIVO:
      await sendText(from, "🏦 Envie o *PDF ou a foto do extrato* aqui no chat. Pra cancelar, digite *menu*.");
      return;

    case ESTADOS.CORRIGIR_SELECIONANDO_LANCAMENTO:
      return handleCorrigirSelecionandoLancamento(from, message);
    case ESTADOS.CORRIGIR_SELECIONANDO_CAMPO:
      return handleCorrigirSelecionandoCampo(from, message, session);
    case ESTADOS.CORRIGIR_VALOR_NOVO:
      return handleCorrigirValorNovo(from, message, session);
    case ESTADOS.CORRIGIR_DATA_NOVA:
      return handleCorrigirDataNova(from, message, session);
    case ESTADOS.CORRIGIR_DESCRICAO_NOVA:
      return handleCorrigirDescricaoNova(from, message, session);
    case ESTADOS.CORRIGIR_CATEGORIA_NOVA:
      return handleCorrigirCategoriaNova(from, message, session);
    case ESTADOS.CORRIGIR_ETAPA_NOVA:
      return handleCorrigirEtapaNova(from, message, session);
    case ESTADOS.CORRIGIR_MATERIAL_NOVO:
      return handleCorrigirMaterialNovo(from, message, session);
    case ESTADOS.CORRIGIR_FORNECEDOR_NOVO:
      return handleCorrigirFornecedorNovo(from, message, session);
    case ESTADOS.CORRIGIR_CONFIRMAR_EXCLUSAO:
      return handleCorrigirConfirmarExclusao(from, message, session);

    case ESTADOS.REMOVER_TIPO:
      return handleRemoverTipo(from, message);
    case ESTADOS.REMOVER_SELECIONANDO_ITEM:
      return handleRemoverSelecionandoItem(from, message, session);
    case ESTADOS.REMOVER_CONFIRMACAO:
      return handleRemoverConfirmacao(from, message, session);

    case ESTADOS.RELATORIO_OBRA:
      return handleRelatorioObra(from, message);
    case ESTADOS.RELATORIO_PERIODO:
      return handleRelatorioPeriodo(from, message, session);

    case ESTADOS.CONTA_A_PAGAR_ARQUIVO:
      return handleContaAPagarArquivoTexto(from, message);
    case ESTADOS.CONTA_A_PAGAR_DESCRICAO:
      return handleContaAPagarDescricao(from, message, session);
    case ESTADOS.CONTA_A_PAGAR_VALOR:
      return handleContaAPagarValorManual(from, message, session);
    case ESTADOS.CONTA_A_PAGAR_VENCIMENTO:
      return handleContaAPagarVencimento(from, message, session);
    case ESTADOS.CONTA_A_PAGAR_CONFIRMACAO:
      return handleContaAPagarConfirmacao(from, message, session);
    case ESTADOS.CONTA_A_PAGAR_OBRA:
      return handleContaAPagarObra(from, message, session);
    case ESTADOS.CONTA_A_PAGAR_RECORRENCIA:
      return handleContaAPagarRecorrencia(from, message, session);
    case ESTADOS.CONTA_A_PAGAR_DIAS_AVISO:
      return handleContaAPagarDiasAviso(from, message, session);

    default:
      await resetSession(from);
      await sendMenuPrincipal(from);
  }
}

// ---------- Menu ----------

async function handleMenu(from: string, message: IncomingMessage) {
  switch (message.replyId) {
    case MENU_IDS.REGISTRAR_DESPESA:
      await saveSession(from, ESTADOS.DESPESA_VALOR, {});
      await sendText(from, "💰 Qual o valor da despesa? (ex: 150,00)");
      return;
    case MENU_IDS.CADASTRAR_OBRA:
      await saveSession(from, ESTADOS.CADASTRO_OBRA_NOME, {});
      await sendText(from, "🏗️ Qual o nome da obra?");
      return;
    case MENU_IDS.CADASTRAR_MATERIAL:
      await saveSession(from, ESTADOS.CADASTRO_MATERIAL_NOME, {});
      await sendText(from, "📦 Qual o nome do material? (Ex: Cimento CP-II 50kg)");
      return;
    case MENU_IDS.CADASTRAR_FORNECEDOR:
      await saveSession(from, ESTADOS.CADASTRO_FORNECEDOR_NOME, {});
      await sendText(from, "🏢 Qual o nome do fornecedor?");
      return;
    case MENU_IDS.CONTA_A_PAGAR:
      await iniciarContaAPagar(from);
      return;
    case MENU_IDS.VER_RESUMO:
      await iniciarVerResumo(from);
      return;
    case MENU_IDS.CORRIGIR_LANCAMENTO:
      await iniciarCorrecaoLancamento(from);
      return;
    case MENU_IDS.REMOVER_CADASTRO:
      await iniciarRemoverCadastro(from);
      return;
    case MENU_IDS.RELATORIO:
      await iniciarRelatorio(from);
      return;
    case MENU_IDS.CONCILIACAO:
      await iniciarConciliacao(from);
      return;
    default:
      if (await tentarLancamentoRapido(from, message.text)) return;
      await sendMenuPrincipal(from);
  }
}

/**
 * Lancamento rapido por texto livre ("cimento 350 costa 02"): so tenta quando
 * o usuario esta no menu e a mensagem parece ter valor + descricao. Se a IA
 * nao entender (ou estiver fora do ar), cai no menu como sempre.
 */
async function tentarLancamentoRapido(from: string, texto: string | null): Promise<boolean> {
  const t = texto?.trim();
  if (!t || t.length < 5 || !/\d/.test(t) || !/[a-zA-ZÀ-ú]{3,}/.test(t)) return false;
  try {
    const extraido = await extractDespesaDeTexto(t);
    if (!extraido?.valor || !extraido.descricao) return false;
    await iniciarDespesaDeIA(from, extraido);
    return true;
  } catch (error) {
    console.error("Erro no lançamento rápido por texto:", error);
    return false;
  }
}

// ---------- Relatório por WhatsApp ----------

async function iniciarRelatorio(from: string) {
  await saveSession(from, ESTADOS.RELATORIO_OBRA, {});
  await sendListObrasParaRelatorio(from);
}

async function handleRelatorioObra(from: string, message: IncomingMessage) {
  const texto = message.text?.trim().toLowerCase();
  if (texto === "0" || texto === "todas") {
    if ((await getObrasVisiveisWhatsapp(from)) !== null) {
      await sendListObrasParaRelatorio(from);
      return;
    }
    await saveSession(from, ESTADOS.RELATORIO_PERIODO, { obraId: "todas", obraNome: "Todas as obras" });
    await sendListPeriodoRelatorio(from);
    return;
  }

  const obra = message.text ? await findObraPorTexto(message.text, from) : null;
  if (!obra) {
    await sendListObrasParaRelatorio(from);
    return;
  }

  await saveSession(from, ESTADOS.RELATORIO_PERIODO, { obraId: obra.id, obraNome: obra.nome });
  await sendListPeriodoRelatorio(from);
}

async function handleRelatorioPeriodo(from: string, message: IncomingMessage, session: Session) {
  const dados = session.dados_coletados as Dados;
  if (!message.replyId?.startsWith("periodo:")) {
    await sendListPeriodoRelatorio(from);
    return;
  }

  await sendText(from, "📄 Gerando o relatório, só um instante...");
  await gerarEEnviarRelatorio(from, dados.obraId === "todas" ? null : dados.obraId ?? null, message.replyId);
  await resetSession(from);
  await sendMenuPrincipal(from);
}

async function iniciarVerResumo(from: string) {
  const obras = await listObrasAtivas(from);

  if (obras.length === 0) {
    await sendText(
      from,
      "📭 Você ainda não tem nenhuma obra cadastrada. Cadastre uma obra primeiro."
    );
    await resetSession(from);
    await sendMenuPrincipal(from);
    return;
  }

  if (obras.length === 1) {
    await enviarResumoObra(from, obras[0].id);
    await resetSession(from);
    await sendMenuPrincipal(from);
    return;
  }

  await saveSession(from, ESTADOS.RESUMO_OBRA, {});
  await sendListObras(from);
}

async function enviarResumoObra(from: string, obraId: string) {
  const resumo = await getObraResumo(obraId, from);
  if (!resumo) {
    await sendText(from, "🏗️ Não encontrei essa obra.");
    return;
  }

  await sendText(
    from,
    `*${resumo.nome}*\n` +
      `💰 Orçamento total: ${formatBRL(resumo.orcamentoTotal)}\n` +
      `📉 Gasto total: ${formatBRL(resumo.gastoTotal)}\n` +
      `💵 Saldo restante: ${formatBRL(resumo.saldoRestante)}\n` +
      `📊 Investido: ${resumo.percentualInvestido.toFixed(1)}%`
  );
}

async function handleResumoObra(from: string, message: IncomingMessage) {
  const obraId = idSemPrefixo(message.replyId, "obra:");
  const obra = obraId
    ? await findObraById(obraId, from)
    : message.text
      ? await findObraPorTexto(message.text, from)
      : null;
  if (!obra) {
    await sendListObras(from);
    return;
  }
  await enviarResumoObra(from, obra.id);
  await resetSession(from);
  await sendMenuPrincipal(from);
}

// ---------- Registrar Despesa ----------

async function handleDespesaValor(from: string, message: IncomingMessage) {
  if (!message.text) {
    await sendText(from, "💰 Por favor, digite o valor da despesa (ex: 150,00).");
    return;
  }

  const valor = parseValorBR(message.text);
  if (valor === null) {
    await sendText(
      from,
      "💰 Não entendi o valor. Digite apenas o número, ex: 150,00"
    );
    return;
  }

  const obras = await listObrasAtivas(from);
  if (obras.length === 0) {
    await sendText(
      from,
      "📭 Você ainda não tem nenhuma obra cadastrada. Cadastre uma obra antes de registrar despesas."
    );
    await resetSession(from);
    await sendMenuPrincipal(from);
    return;
  }

  await saveSession(from, ESTADOS.DESPESA_OBRA, { valor });
  await sendListObras(from);
}

async function handleDespesaObra(
  from: string,
  message: IncomingMessage,
  session: Session
) {
  const obraId = idSemPrefixo(message.replyId, "obra:");
  const obra = obraId
    ? await findObraById(obraId, from)
    : message.text
      ? await findObraPorTexto(message.text, from)
      : null;
  if (!obra) {
    await sendListObras(from);
    return;
  }

  const dados: Dados = {
    ...session.dados_coletados,
    obraId: obra.id,
    obraNome: obra.nome,
  };
  await saveSession(from, ESTADOS.DESPESA_CATEGORIA, dados);
  if (!ehTelegram(from) && notaResumida(dados)) return oferecerReleitura(from);
  await sendListCategorias(from);
}

function notaResumida(d: Dados) {
  const c = d.comprovante;
  return c?.tipoDocumento === "documento_cobranca" && c.mimeType === "application/pdf" &&
    c.path && c.hash && pareceResumo(d.descricao);
}

async function oferecerReleitura(from: string) {
  await sendButtons(from, "O PDF veio resumido em uma única despesa. Posso separar os produtos. Se souber a quantidade, digite *reler* seguido do número de itens.", [
    { id: "pdf:reler", title: "Separar produtos" },
    { id: "pdf:unico", title: "Manter item único" },
  ]);
}

async function relerNota(from: string, session: Session, esperado?: number) {
  const d = session.dados_coletados as Dados;
  const c = d.comprovante;
  const falha = "Não consegui conferir os itens e o total. Mantive o rascunho. Tente novamente com *reler* e a quantidade de itens.";
  if (!c?.hash || !c.path || !d.obraId || !d.valor || !session.updated_at ||
      (esperado !== undefined && esperado < 2)) return sendText(from, falha);
  try {
    const { data } = await createAdminClient().storage.from(c.bucket).download(c.path);
    if (!data) return sendText(from, falha);
    const pdf = Buffer.from(await data.arrayBuffer());
    if (createHash("sha256").update(pdf).digest("hex") !== c.hash) return sendText(from, falha);
    const nota = await extractInvoiceData(pdf, c.mimeType, { reler: true });
    const total = Math.round((d.valor - (c.valorDesconto ?? 0)) * 100) / 100;
    const resultado = conferirNota(nota, total, esperado);
    if (!resultado) return sendText(from, falha);
    const { itens, ajuste } = resultado;
    const dados: Dados = {
      ...d, valor: undefined, descricao: undefined, quantidade: undefined, valorUnitario: undefined,
      notaItens: itens, notaValorTotal: total, notaItemIndiceAtual: 0, notaItensClassificados: [],
      comprovante: { ...c, valorDesconto: ajuste?.diferenca, valorItensOriginal: ajuste?.valorItens },
    };
    const ok = await iniciar(from, dados, d.obraId, "🧾 " + (d.fornecedorNome ?? "Nota"),
      total, itens, undefined, undefined, session);
    if (!ok) await sendText(from, "Não consegui abrir a revisão. Confira a última mensagem da conversa antes de tentar novamente.");
  } catch {
    console.error("Falha na releitura de PDF do WhatsApp");
    const atual = await getSession(from);
    if (atual.updated_at === session.updated_at) await sendText(from, falha);
  }
}

async function handleDespesaCategoria(
  from: string,
  message: IncomingMessage,
  session: Session
) {
  const original = session.dados_coletados as Dados;
  if (!ehTelegram(from) && notaResumida(original)) {
    const cmd = (message.replyId ?? message.text ?? "").trim().toLowerCase();
    const pedido = cmd.match(/^(?:pdf:)?reler(?:\s+(\d{1,5}))?$/);
    if (pedido) return relerNota(from, session, pedido[1] ? Number(pedido[1]) : undefined);
    if (cmd === "pdf:unico" || cmd === "item único") return sendListCategorias(from);
  }
  const categoriaId = idSemPrefixo(message.replyId, "categoria:");
  const categoria = categoriaId
    ? await findCategoriaById(categoriaId)
    : message.text
      ? await findCategoriaPorTexto(message.text)
      : null;
  if (!categoria) {
    await sendListCategorias(from);
    return;
  }

  const dados: Dados = {
    ...session.dados_coletados,
    categoriaId: categoria.id,
    categoriaNome: categoria.nome,
  };

  // Categorias que nao representam uma etapa fisica do cronograma (ex:
  // Despesas Administrativas) pulam direto pro passo seguinte, sem
  // perguntar etapa.
  if (categoria.usa_etapa === false) {
    await continuarAposEtapa(from, dados);
    return;
  }

  await saveSession(from, ESTADOS.DESPESA_ETAPA, dados);
  await sendListEtapas(from, dados.obraId!);
}

async function handleDespesaEtapa(
  from: string,
  message: IncomingMessage,
  session: Session
) {
  const etapa = await resolverEtapaDaMensagem(message, (session.dados_coletados as Dados).obraId!);
  if (!etapa) {
    await sendListEtapas(from, (session.dados_coletados as Dados).obraId!);
    return;
  }

  const dados: Dados = {
    ...session.dados_coletados,
    etapaId: etapa.id,
    etapaNome: etapa.nome,
  };
  await continuarAposEtapa(from, dados);
}

async function continuarAposEtapa(from: string, dados: Dados) {
  // Categoria "Material" sempre exige selecionar/cadastrar um material,
  // mesmo quando a descricao ja veio preenchida por IA (audio/comprovante) -
  // senao o lancamento fica sem material_id (aparece "-" no dashboard).
  if (dados.categoriaNome?.toLowerCase() === "material" && !dados.materialId) {
    await saveSession(from, ESTADOS.DESPESA_MATERIAL, dados);
    await sendListMateriaisParaDespesa(from);
    return;
  }

  // Se a descricao ja veio preenchida (extraida por IA de audio/comprovante),
  // deixa o usuario manter ou editar em vez de travar no texto automatico.
  if (dados.descricao) {
    await perguntarSeMantemOuEditaDescricao(from, dados, dados.descricao);
    return;
  }

  await saveSession(from, ESTADOS.DESPESA_DESCRICAO_PROMPT, dados);
  await sendButtons(from, "💸 Deseja adicionar uma descrição para esta despesa?", [
    { id: "desc:add", title: "Adicionar" },
    { id: "desc:skip", title: "Pular" },
  ]);
}

async function perguntarSeMantemOuEditaDescricao(
  from: string,
  dados: Dados,
  descricaoAtual: string
) {
  await saveSession(from, ESTADOS.DESPESA_DESCRICAO_PROMPT, dados);
  await sendButtons(
    from,
    `💸 Descrição atual: "${descricaoAtual}". Quer manter ou editar?`,
    [
      { id: "desc:manter", title: "Manter" },
      { id: "desc:add", title: "Editar" },
    ]
  );
}

async function finalizarSelecaoMaterial(
  from: string,
  dados: Dados,
  material: { id: string; nome: string }
) {
  const descricaoOriginal = dados.descricao;
  const novosDados: Dados = {
    ...dados,
    materialId: material.id,
    descricao: descricaoOriginal ?? material.nome,
    materialNomePendente: undefined,
  };

  if (descricaoOriginal) {
    await perguntarSeMantemOuEditaDescricao(from, novosDados, descricaoOriginal);
    return;
  }

  await saveSession(from, ESTADOS.DESPESA_CONFIRMACAO, novosDados);
  await enviarConfirmacao(from, novosDados);
}

async function handleDespesaMaterial(
  from: string,
  message: IncomingMessage,
  session: Session
) {
  const dados = session.dados_coletados as Dados;

  if (message.replyId === "material:novo_confirm" && dados.materialNomePendente) {
    const material = await findOrCreateMaterial(
      dados.materialNomePendente,
      dados.categoriaId!
    );
    await finalizarSelecaoMaterial(from, dados, material);
    return;
  }

  const modeloId = idSemPrefixo(message.replyId, "material:modelo:");
  if (modeloId && MODELOS_MATERIAL[modeloId]) {
    const material = await findOrCreateMaterial(
      MODELOS_MATERIAL[modeloId],
      dados.categoriaId!
    );
    await finalizarSelecaoMaterial(from, dados, material);
    return;
  }

  if (message.replyId === "material:novo" || message.text?.trim().toLowerCase() === "novo") {
    await saveSession(from, ESTADOS.DESPESA_MATERIAL_NOVO, dados);
    await sendText(
      from,
      "📦 Qual o material? Seja específico (ex: Cano PVC água fria 50mm, Cano PVC esgoto 100mm, Cabo elétrico 2,5mm, Cimento CP-II 50kg):"
    );
    return;
  }

  const materialId = idSemPrefixo(message.replyId, "material:");
  const material = materialId
    ? await findMaterialById(materialId)
    : message.text
      ? await findMaterialPorTexto(message.text)
      : null;
  if (!material) {
    await sendListMateriaisParaDespesa(from);
    return;
  }

  await finalizarSelecaoMaterial(from, dados, material);
}

async function handleDespesaMaterialNovo(
  from: string,
  message: IncomingMessage,
  session: Session
) {
  if (!message.text) {
    await sendText(from, "📦 Digite o nome do material.");
    return;
  }

  const dados = session.dados_coletados as Dados;
  const nome = message.text.trim();
  const sugestoes = await listMateriaisSemelhantes(nome, 2);

  if (sugestoes.length > 0) {
    await saveSession(from, ESTADOS.DESPESA_MATERIAL, {
      ...dados,
      materialNomePendente: nome,
    });
    await sendButtons(
      from,
      `📦 Encontrei material parecido com "${nome}". Quer usar um existente ou cadastrar esse novo?`,
      [
        ...sugestoes.map((m) => ({ id: `material:${m.id}`, title: m.nome.slice(0, 20) })),
        { id: "material:novo_confirm", title: "Cadastrar novo" },
      ]
    );
    return;
  }

  const modelos = modelosPorTexto(nome);
  if (modelos.length > 0) {
    await saveSession(from, ESTADOS.DESPESA_MATERIAL, {
      ...dados,
      materialNomePendente: nome,
    });
    await sendButtons(
      from,
      `👉 Escolha um tipo comum para "${nome}" ou cadastre exatamente como voce digitou.`,
      [
        ...modelos.slice(0, 2).map((id) => ({
          id: `material:modelo:${id}`,
          title: MODELOS_MATERIAL[id].slice(0, 20),
        })),
        { id: "material:novo_confirm", title: "Cadastrar texto" },
      ]
    );
    return;
  }

  const material = await findOrCreateMaterial(nome, dados.categoriaId!);
  await finalizarSelecaoMaterial(from, dados, material);
}

async function handleDespesaDescricaoPrompt(
  from: string,
  message: IncomingMessage,
  session: Session
) {
  if (message.replyId === "desc:add") {
    await saveSession(from, ESTADOS.DESPESA_DESCRICAO_TEXTO, session.dados_coletados);
    await sendText(
      from,
      "💳 Digite a descrição da despesa:\n(Ex: Compra de cimento, Pagamento pedreiro, etc.)"
    );
    return;
  }

  if (message.replyId === "desc:manter") {
    const dados = session.dados_coletados as Dados;
    await saveSession(from, ESTADOS.DESPESA_CONFIRMACAO, dados);
    await enviarConfirmacao(from, dados);
    return;
  }

  if (message.replyId === "desc:skip") {
    const dados: Dados = { ...session.dados_coletados, descricao: null };
    await saveSession(from, ESTADOS.DESPESA_CONFIRMACAO, dados);
    await enviarConfirmacao(from, dados);
    return;
  }

  await sendButtons(from, "💸 Deseja adicionar uma descrição para esta despesa?", [
    { id: "desc:add", title: "Adicionar" },
    { id: "desc:skip", title: "Pular" },
  ]);
}

async function handleDespesaDescricaoTexto(
  from: string,
  message: IncomingMessage,
  session: Session
) {
  if (!message.text) {
    await sendText(from, "💸 Digite a descrição da despesa.");
    return;
  }

  const dados: Dados = { ...session.dados_coletados, descricao: message.text };
  await saveSession(from, ESTADOS.DESPESA_CONFIRMACAO, dados);
  await enviarConfirmacao(from, dados);
}

async function enviarConfirmacao(from: string, dados: Dados) {
  let texto =
    `*Confirme os dados:*\n` +
    `💰 Valor: ${formatBRL(dados.valor!)}
` +
    `🏗️ Obra: ${dados.obraNome}
` +
    `📁 Categoria: ${dados.categoriaNome}`;

  if (dados.etapaNome) {
    texto += `
📐 Etapa: ${dados.etapaNome}`;
  }

  if (dados.fornecedorNome) {
    texto += `
🏢 Fornecedor: ${dados.fornecedorNome}`;
  }
  if (dados.descricao) {
    texto += `
📝 Descrição: ${dados.descricao}`;
  }
  if (dados.dataDespesa) {
    texto += `\n📅 Data do gasto: ${formatDataBR(dados.dataDespesa)}`;
  }

  await sendButtons(from, texto, [
    { id: "confirm:sim", title: "Confirmar" },
    { id: "confirm:nao", title: "Cancelar" },
  ]);
}

async function handleDespesaConfirmacao(
  from: string,
  message: IncomingMessage,
  session: Session
) {
  if (message.replyId === "confirm:sim") {
    const dados = session.dados_coletados as Dados;
    const autorNome = await getNomePorTelefone(from);
    const despesa = await createDespesa({
      obraId: dados.obraId!,
      categoriaId: dados.categoriaId!,
      etapaId: dados.etapaId ?? null,
      valor: dados.valor!,
      descricao: dados.descricao ?? null,
      quantidade: dados.quantidade ?? null,
      valorUnitario: dados.valorUnitario ?? null,
      fornecedorId: dados.fornecedorId ?? null,
      materialId: dados.materialId ?? null,
      criadoPorTelefone: from,
      criadoPorNome: autorNome,
      data: dados.dataDespesa,
      documentoAnexado:
        dados.comprovante?.tipoDocumento === "documento_cobranca" ||
        dados.comprovante?.tipoDocumento === "comprovante_pagamento"
          ? dados.comprovante.tipoDocumento
          : null,
    });
    if (dados.comprovante) {
      await vincularComprovanteDespesa({
        despesaId: despesa.id,
        comprovante: dados.comprovante,
      });
    }
    await registrarAtividade({
      tipo: "criacao",
      entidade: "despesa",
      entidadeId: despesa.id,
      origem: "whatsapp",
      autorTelefone: from,
      autorNome,
      resumo: `Despesa de ${formatBRL(dados.valor!)} (${dados.categoriaNome}, ${dados.obraNome}) registrada por ${autorNome}`,
      dadosDepois: dados,
    });
    // Veio de um pagamento do extrato: liga os dois, guarda a regra pra proxima
    // e nao pede comprovante (o proprio extrato ja prova o pagamento).
    if (dados.extratoTransacaoId) {
      await vincularTransacaoADespesa(dados.extratoTransacaoId, despesa.id);
      await salvarRegra({
        descricao: dados.extratoDescricao ?? null,
        acao: "lancar",
        obraId: dados.obraId,
        categoriaId: dados.categoriaId,
        fornecedorId: dados.fornecedorId ?? null,
      });
      await resetSession(from);
      await sendMenuPrincipal(from, "✅ Despesa registrada e conciliada com o extrato.");
      return;
    }

    const sucesso = "✅ Despesa registrada com sucesso!";
    if (dados.comprovante?.tipoDocumento === "comprovante_pagamento") {
      await resetSession(from);
      await sendMenuPrincipal(from, sucesso,
        "💳 Pagamento marcado como comprovado porque o arquivo enviado já era um comprovante de pagamento."
      );
      return;
    }

    await saveSession(from, ESTADOS.ANEXAR_PAGAMENTO_ARQUIVO, {
      despesaIdsPagamento: [despesa.id],
    });
    await enviarPedidoDeComprovante(
      from, sucesso,
      "💳 Se você já tiver o comprovante de pagamento dessa conta/nota, envie a imagem ou PDF agora. Se ainda não tiver, digite *pular* ou *menu*."
    );
    return;
  }

  if (message.replyId === "confirm:nao") {
    await resetSession(from);
    await sendMenuPrincipal(from, "🚫 Despesa cancelada.");
    return;
  }

  await enviarConfirmacao(from, session.dados_coletados);
}

async function enviarPedidoDeComprovante(from: string, sucesso: string, pedido: string) {
  if (ehTelegram(from) || sucesso.length + pedido.length + 2 > 4096) {
    await sendText(from, sucesso);
    return sendText(from, pedido);
  }
  return sendText(from, sucesso + "\n\n" + pedido, { listaEmTexto: true });
}

// ---------- Cadastrar Obra ----------

async function handleCadastroObraNome(from: string, message: IncomingMessage) {
  if (!message.text) {
    await sendText(from, "🏗️ Qual o nome da obra?");
    return;
  }
  await saveSession(from, ESTADOS.CADASTRO_OBRA_ORCAMENTO, { nome: message.text });
  await sendText(from, "🏗️ Qual o orçamento total dessa obra? (ex: 500000,00)");
}

async function handleCadastroObraOrcamento(
  from: string,
  message: IncomingMessage,
  session: Session
) {
  if (!message.text) {
    await sendText(from, "🏗️ Qual o orçamento total dessa obra? (ex: 500000,00)");
    return;
  }
  const valor = parseValorBR(message.text);
  if (valor === null) {
    await sendText(from, "💰 Não entendi o valor. Digite apenas o número, ex: 500000,00");
    return;
  }

  const nome = session.dados_coletados.nome as string;
  const obra = await createObra(nome, valor);
  const autorNome = await getNomePorTelefone(from);
  await registrarAtividade({
    tipo: "criacao",
    entidade: "obra",
    entidadeId: obra.id,
    origem: "whatsapp",
    autorTelefone: from,
    autorNome,
    resumo: `Obra "${nome}" cadastrada (orçamento ${formatBRL(valor)}) por ${autorNome}`,
    dadosDepois: { nome, orcamentoTotal: valor },
  });
  await sendText(
    from,
    `✅ Obra "${nome}" cadastrada com orçamento de ${formatBRL(valor)}.`
  );
  await resetSession(from);
  await sendMenuPrincipal(from);
}

// ---------- Cadastrar Material ----------

async function handleCadastroMaterialNome(from: string, message: IncomingMessage) {
  if (!message.text) {
    await sendText(from, "📦 Qual o nome do material?");
    return;
  }
  await saveSession(from, ESTADOS.CADASTRO_MATERIAL_CATEGORIA, {
    nome: message.text,
  });
  await sendListCategorias(from);
}

async function handleCadastroMaterialCategoria(
  from: string,
  message: IncomingMessage,
  session: Session
) {
  const categoriaId = idSemPrefixo(message.replyId, "categoria:");
  const categoria = categoriaId
    ? await findCategoriaById(categoriaId)
    : message.text
      ? await findCategoriaPorTexto(message.text)
      : null;
  if (!categoria) {
    await sendListCategorias(from);
    return;
  }

  const nome = session.dados_coletados.nome as string;
  const material = await createMaterial(nome, categoria.id);
  const autorNome = await getNomePorTelefone(from);
  await registrarAtividade({
    tipo: "criacao",
    entidade: "material",
    entidadeId: material.id,
    origem: "whatsapp",
    autorTelefone: from,
    autorNome,
    resumo: `Material "${nome}" cadastrado na categoria ${categoria.nome} por ${autorNome}`,
    dadosDepois: { nome, categoria: categoria.nome },
  });
  await sendText(
    from,
    `✅ Material "${nome}" cadastrado na categoria ${categoria.nome}.`
  );
  await resetSession(from);
  await sendMenuPrincipal(from);
}

// ---------- Cadastrar Fornecedor ----------

async function handleCadastroFornecedorNome(from: string, message: IncomingMessage) {
  if (!message.text) {
    await sendText(from, "🏢 Qual o nome do fornecedor?");
    return;
  }
  await saveSession(from, ESTADOS.CADASTRO_FORNECEDOR_CONTATO, {
    nome: message.text,
  });
  await sendText(
    from,
    "🏢 Qual o contato do fornecedor (telefone)? Digite 'pular' se não quiser informar."
  );
}

async function handleCadastroFornecedorContato(
  from: string,
  message: IncomingMessage,
  session: Session
) {
  if (!message.text) {
    await sendText(from, "☎️ Digite o contato do fornecedor ou 'pular'.");
    return;
  }

  const contato = message.text.trim().toLowerCase() === "pular" ? null : message.text;
  const nome = session.dados_coletados.nome as string;
  const fornecedor = await createFornecedor(nome, contato);
  const autorNome = await getNomePorTelefone(from);
  await registrarAtividade({
    tipo: "criacao",
    entidade: "fornecedor",
    entidadeId: fornecedor.id,
    origem: "whatsapp",
    autorTelefone: from,
    autorNome,
    resumo: `Fornecedor "${nome}" cadastrado por ${autorNome}`,
    dadosDepois: { nome, contato },
  });
  await resetSession(from);
  await sendMenuPrincipal(from, `✅ Fornecedor "${nome}" cadastrado.`);
}

// ---------- Nota Fiscal / Comprovante / Áudio ----------

async function handleNotaFiscalRecebida(
  from: string,
  media: IncomingMedia,
  options: { forcarNovaDespesa?: boolean; loteEmColeta?: boolean } = {}
) {
  await sendText(from, "📄 Recebi seu documento, analisando...");

  let invoice: InvoiceData | null = null;
  let comprovante: Dados["comprovante"] | undefined;
  let arquivo: { buffer: Buffer; mimeType: string } | null = null;
  // true so quando o Gemini LANCOU erro (indisponibilidade) - diferente de
  // "leu mas nao achou dados", que segue direto pro preenchimento manual.
  let falhaDoProvedor = false;

  // Download, leitura (Gemini) e upload no Storage ficam em blocos separados:
  // antes, uma falha no upload jogava fora uma leitura que tinha dado certo
  // e o usuario recebia "nao consegui ler" mesmo com a nota lida.
  try {
    arquivo = await downloadWhatsAppMedia(media.id, media.mimeType);
  } catch (error) {
    console.error("Erro ao baixar comprovante do WhatsApp:", error);
    Sentry.captureException(error, { tags: { fluxo: "nota_fiscal_recebida", etapa: "download" } });
  }

  if (arquivo) {
    const hash = createHash("sha256").update(arquivo.buffer).digest("hex");
    if (!ehTelegram(from) && await documentoJaRegistradoEmLote(hash)) {
      await sendText(from, "📎 Este arquivo já integra um lançamento confirmado. Nenhuma nova despesa foi criada.");
      return;
    }
    if (options.loteEmColeta) {
      const lote = loteDaSessao(await getSession(from));
      if (lote && [...lote.notas, ...(lote.pagamento ? [lote.pagamento] : [])].some(d => d.arquivo.hash===hash)) {
        await sendText(from,"📎 Este arquivo já está no seu rascunho. Envie apenas o documento que falta."); return;
      }
    }
    try {
      invoice = await extractInvoiceData(arquivo.buffer, arquivo.mimeType);
    } catch (error) {
      falhaDoProvedor = true;
      console.error("Erro ao ler comprovante com o Gemini:", error);
      Sentry.captureException(error, { tags: { fluxo: "nota_fiscal_recebida", etapa: "gemini" } });
    }

    try {
      const salvo = await uploadComprovanteWhatsApp({
        telefone: from,
        mediaId: media.id,
        buffer: arquivo.buffer,
        mimeType: arquivo.mimeType,
        tipoDocumento:
          invoice?.tipoDocumento === "comprovante_pagamento"
            ? "comprovante_pagamento"
            : "documento_cobranca",
        contaOrigemBanco: invoice?.contaOrigemBanco ?? null,
        contaOrigemTitular: invoice?.contaOrigemTitular ?? null,
        contaOrigemDocumento: invoice?.contaOrigemDocumento ?? null,
        contaOrigemAgencia: invoice?.contaOrigemAgencia ?? null,
        contaOrigemNumero: invoice?.contaOrigemNumero ?? null,
        metodoPagamento: invoice?.metodoPagamento ?? null,
        numeroDocumento: invoice?.numeroDocumento ?? null,
      });
      comprovante = { ...salvo, hash, nomeArquivo: media.nomeArquivo ?? salvo.nomeArquivo };
    } catch (error) {
      console.error("Erro ao salvar comprovante no Storage:", error);
      Sentry.captureException(error, { tags: { fluxo: "nota_fiscal_recebida", etapa: "upload" } });
    }
  }

  // Gemini indisponivel: em vez de largar o usuario no preenchimento manual,
  // o arquivo (ja salvo) entra na fila e uma cadeia de tentativas em segundo
  // plano le de novo e retoma a conversa sozinha quando conseguir.
  if (options.loteEmColeta && (!invoice || !comprovante)) {
    await sendText(from,"⚠️ Não consegui ler ou guardar este arquivo. O rascunho anterior está intacto. Reenvie apenas o arquivo que faltou.");
    return;
  }
  if (!invoice && falhaDoProvedor && comprovante) {
    const agendado = await agendarLeituraPendente({
      telefone: from,
      comprovante: comprovante as unknown as ComprovanteSalvo,
      forcarNovaDespesa: options.forcarNovaDespesa ?? false,
    });
    if (agendado) {
      await sendText(
        from,
        "⏳ O leitor automático está sobrecarregado agora. Guardei seu arquivo e vou tentar ler de novo sozinho nos próximos minutos — te aviso aqui assim que conseguir.\n\nSe preferir não esperar, é só usar o menu → Registrar Despesa."
      );
      return;
    }
  }

  await processarDocumentoLido(from, invoice, comprovante, options);
}

/**
 * Tudo que acontece DEPOIS de o documento ser lido (ou de a leitura falhar
 * de vez): comprovante de pagamento, fallback manual, duplicidade,
 * classificacao. Separado da leitura pra a fila de tentativas em segundo
 * plano poder retomar a conversa do ponto certo quando conseguir ler.
 */
export async function processarDocumentoLido(
  from: string,
  invoiceLido: InvoiceData | null,
  comprovante: Dados["comprovante"] | undefined,
  options: { forcarNovaDespesa?: boolean; notaSimples?: boolean; loteEmColeta?: boolean } = {}
) {
  let invoice = invoiceLido;
  if (options.notaSimples && comprovante?.hash && await documentoJaRegistradoEmLote(comprovante.hash)) {
    await sendText(from,"📎 Este documento já foi registrado em lote. Não lancei a nota novamente."); return;
  }
  if (!ehTelegram(from) && !options.notaSimples && comprovante?.hash && invoice &&
      (options.loteEmColeta || (invoice.tipoDocumento==="documento_cobranca" && invoice.itens.length>0))) {
    const sessao = await getSession(from);
    const lote = loteDaSessao(sessao);
    if (options.loteEmColeta && !lote) { await sendText(from,"📎 O rascunho não está mais aberto. Não registrei o documento."); return; }
    return receberArquivoLote(from, { leitura:invoice, arquivo:{...comprovante,hash:comprovante.hash} }, lote);
  }

  // O Gemini as vezes classifica certo como comprovante de pagamento mas
  // nao segue a instrucao de devolver um item unico (ex: recibo de Pix sem
  // "itens" discriminados) - sem isso a checagem abaixo jogava fora um
  // valorTotalNota perfeitamente valido e forcava preenchimento manual
  // completo. Sintetiza um item a partir do valor total antes de desistir.
  if (invoice && invoice.itens.length === 0 && invoice.valorTotalNota) {
    invoice = {
      ...invoice,
      itens: [
        {
          descricao:
            invoice.fornecedorNome && invoice.fornecedorNome !== "Não identificado"
              ? `Pagamento a ${invoice.fornecedorNome}`
              : "Pagamento",
          quantidade: 1,
          valorUnitario: invoice.valorTotalNota,
          valorTotal: invoice.valorTotalNota,
        },
      ],
    };
  }

  if (!options.forcarNovaDespesa && invoice?.tipoDocumento === "comprovante_pagamento" && comprovante) {
    await saveSession(from, ESTADOS.ANEXAR_PAGAMENTO_SELECIONANDO_LANCAMENTO, {
      comprovante,
      // Dia real do pagamento, lido do comprovante: acerta a data do lancamento escolhido.
      ...(dataDePagamentoValida(invoice.dataDocumento, hojeNoBrasil())
        ? { dataDespesa: dataDePagamentoValida(invoice.dataDocumento, hojeNoBrasil()) }
        : {}),
    });
    await sendText(
      from,
      "💳 Identifiquei este arquivo como comprovante de pagamento. Escolha qual lançamento ele deve quitar. Se sua intenção era criar uma nova despesa com esse comprovante, toque em Registrar Despesa e envie o arquivo novamente."
    );
    await sendListDespesasRecentes(from);
    return;
  }

  if (!invoice || invoice.itens.length === 0) {
    // Nao e uma conta: pro dono, oferece guardar na biblioteca de arquivos.
    if (comprovante && (await oferecerGuardarComprovante(from, comprovante))) return;
    await iniciarFallbackManual(
      from,
      "Não consegui ler os dados automaticamente. Vamos registrar manualmente: qual o valor da despesa? (ex: 150,00)",
      comprovante ? { comprovante } : {}
    );
    return;
  }

  if (!options.forcarNovaDespesa && invoice.numeroDocumento) {
    const duplicadas = await buscarDespesasPorNumeroDocumento(invoice.numeroDocumento);
    if (duplicadas.length > 0) {
      const dadosPendentes: Dados = { notaPendente: invoice, comprovante };
      await saveSession(from, ESTADOS.NOTA_DUPLICADA_CONFIRMACAO, dadosPendentes);
      const linhasExistentes = duplicadas
        .slice(0, 3)
        .map((d) => `• ${formatBRL(d.valor)} — ${d.obraNome} (${formatDataBR(d.data)})`)
        .join("\n");
      await sendButtons(
        from,
        `⚠️ *Nota já lançada antes?*\n\nO documento nº ${invoice.numeroDocumento} já tem despesa(s) registrada(s):\n${linhasExistentes}\n\nQuer lançar mesmo assim ou cancelar?`,
        [
          { id: "nota_duplicada:continuar", title: "Lançar mesmo assim" },
          { id: "nota_duplicada:cancelar", title: "Cancelar" },
        ]
      );
      return;
    }
  }

  await continuarProcessamentoNota(from, invoice, comprovante);
}

function formatDataBR(data: string): string {
  const [ano, mes, dia] = data.split("-");
  return `${dia}/${mes}/${ano}`;
}

async function handleNotaDuplicadaConfirmacao(
  from: string,
  message: IncomingMessage,
  session: Session
) {
  const dados = session.dados_coletados as Dados;

  if (message.replyId === "nota_duplicada:cancelar") {
    await resetSession(from);
    await sendMenuPrincipal(from, "🚫 Ok, não lancei essa nota de novo.");
    return;
  }

  if (message.replyId !== "nota_duplicada:continuar" || !dados.notaPendente) {
    await sendButtons(from, "⚠️ Lançar essa nota mesmo já tendo uma parecida registrada?", [
      { id: "nota_duplicada:continuar", title: "Lançar mesmo assim" },
      { id: "nota_duplicada:cancelar", title: "Cancelar" },
    ]);
    return;
  }

  await continuarProcessamentoNota(from, dados.notaPendente, dados.comprovante);
}

async function continuarProcessamentoNota(
  from: string,
  invoice: InvoiceData,
  comprovante: Dados["comprovante"] | undefined
) {
  const obras = await listObrasAtivas(from);
  if (obras.length === 0) {
    await sendText(
      from,
      "📭 Você ainda não tem nenhuma obra cadastrada. Cadastre uma obra antes de registrar despesas."
    );
    await resetSession(from);
    await sendMenuPrincipal(from);
    return;
  }

  const fornecedor = await findOrCreateFornecedorPorNota({
    nome: invoice.fornecedorNome,
    cnpj: invoice.fornecedorCnpj,
    cpf: invoice.fornecedorCpf,
    chavePix: invoice.fornecedorChavePix,
    contaBanco: invoice.fornecedorContaBanco,
    contaAgencia: invoice.fornecedorContaAgencia,
    contaNumero: invoice.fornecedorContaNumero,
  });

  // Documento com um único item: reaproveita o fluxo guiado de despesa
  // (obra -> categoria -> etapa -> confirma). Se o arquivo for comprovante
  // de pagamento e o usuário estava em Registrar Despesa, ele vira uma nova
  // despesa já paga, com o arquivo no ícone de pagamento.
  // Comprovante de pagamento: o gasto vale na data em que foi pago (nao no dia
  // em que o comprovante foi enviado, que pode ser dias depois).
  const dataDoPagamento =
    invoice.tipoDocumento === "comprovante_pagamento"
      ? dataDePagamentoValida(invoice.dataDocumento, hojeNoBrasil())
      : undefined;

  // Nota com desconto/frete nao itemizado: soma dos itens != total final da
  // nota (o que de fato foi pago). Os itens SEMPRE ficam com o preco de
  // tabela, igual ao impresso na nota (pra bater numa conferencia manual) -
  // nenhum item e alterado. O ajuste fica registrado no comprovante (mesmo
  // arquivo, todos os itens da nota) e o TOTAL DO GRUPO mostrado em
  // Lançamentos ja desconta isso, sem precisar de um lancamento negativo
  // (o banco nao aceita despesa com valor <= 0, de proposito).
  const ajusteDesconto = detectarAjusteDesconto(invoice.itens, invoice.valorTotalNota);
  const avisoDesconto = ajusteDesconto
    ? `\n\n${ajusteDesconto.diferenca > 0 ? "📉" : "📈"} *${ajusteDesconto.diferenca > 0 ? "Desconto" : "Acréscimo"} identificado:* ${formatBRL(Math.abs(ajusteDesconto.diferenca))} (itens somam ${formatBRL(ajusteDesconto.valorItens)}, total da nota é ${formatBRL(ajusteDesconto.valorFinal)}). Os itens abaixo ficam com o valor de tabela, igual na nota — o ajuste só muda o total mostrado da nota, não o valor de cada item.`
    : "";
  // Marca o comprovante com o ajuste pra aparecer em Lançamentos (não só
  // aqui na confirmação e em Atividades).
  const comprovanteComAjuste: Dados["comprovante"] =
    comprovante && ajusteDesconto
      ? { ...comprovante, valorDesconto: ajusteDesconto.diferenca, valorItensOriginal: ajusteDesconto.valorItens }
      : comprovante;

  if (invoice.itens.length === 1) {
    await iniciarDespesaUnicaExtraida(
      from,
      {
        valor: invoice.itens[0].valorTotal,
        descricao: invoice.itens[0].descricao,
        quantidade: invoice.itens[0].quantidade,
        valorUnitario: invoice.itens[0].valorUnitario,
        fornecedorId: fornecedor.id,
        fornecedorNome: fornecedor.nome,
        comprovante: comprovanteComAjuste,
      },
      { obra: null, categoria: null, etapa: null },
      {
        ...(dataDoPagamento ? { dados: { dataDespesa: dataDoPagamento } } : {}),
        ...(ajusteDesconto ? { titulo: `✅ *Identifiquei uma nova despesa*${avisoDesconto}` } : {}),
      }
    );
    return;
  }

  const dados: Dados = {
    dataDespesa: dataDoPagamento,
    fornecedorId: fornecedor.id,
    fornecedorNome: fornecedor.nome,
    notaItens: invoice.itens,
    notaValorTotal: invoice.valorTotalNota,
    notaAvisoDesconto: avisoDesconto || undefined,
    comprovante: comprovanteComAjuste,
  };

  await saveSession(from, ESTADOS.NOTA_AGUARDANDO_OBRA, dados);
  await sendListObras(from, `🏗️ Encontrei ${invoice.itens.length} itens do fornecedor *${fornecedor.nome}*. Em qual obra isso deve ser lançado?`);
}

async function handleAudioRecebido(from: string, media: IncomingMedia) {
  await sendText(from, "🎙️ Recebi seu áudio, entendendo...");

  let arquivo: Awaited<ReturnType<typeof downloadWhatsAppMedia>> | null = null;
  let extraido: DespesaDeAudio | null = null;
  let falhaDoProvedor = false;
  try {
    arquivo = await downloadWhatsAppMedia(media.id, media.mimeType);
    extraido = await extractDespesaDeAudio(arquivo.buffer, arquivo.mimeType);
  } catch (error) {
    falhaDoProvedor = Boolean(arquivo);
    console.error("Erro ao processar áudio:", error);
    Sentry.captureException(error, { tags: { fluxo: "audio_recebido" } });
  }

  // Gemini fora do ar: guarda o audio e le de novo em segundo plano.
  if (falhaDoProvedor && arquivo) {
    try {
      const tipoBase = arquivo.mimeType.split(";")[0].trim();
      const salvo = await uploadComprovanteWhatsApp({
        telefone: from,
        mediaId: media.id,
        buffer: arquivo.buffer,
        mimeType: tipoBase,
      });
      const agendado = await agendarLeituraPendente({
        telefone: from,
        comprovante: { ...(salvo as unknown as ComprovanteSalvo), tipo: "audio" },
        forcarNovaDespesa: false,
      });
      if (agendado) {
        await sendText(
          from,
          "⏳ O leitor automático está sobrecarregado agora. Guardei seu áudio e vou tentar de novo sozinho nos próximos minutos — te aviso aqui assim que entender.\n\nSe preferir não esperar, é só usar o menu → Registrar Despesa."
        );
        return;
      }
    } catch (error) {
      console.error("Não consegui guardar o áudio na fila:", error);
    }
  }

  await processarAudioLido(from, extraido);
}

/** Tudo que acontece depois de o audio ser entendido (ou de a leitura falhar de vez). */
export async function processarAudioLido(from: string, extraido: DespesaDeAudio | null) {
  if (!extraido || !extraido.valor || !extraido.descricao) {
    // Nao parece uma despesa (sem valor/descricao) - antes de desistir, ve
    // se a transcricao e uma pergunta de gasto ("quanto ja gastei com X?").
    if (await tentarRelatorioPorPergunta(from, extraido?.transcricao ?? null)) return;
    if (await tentarAgenda(from, extraido?.transcricao ?? null)) return;
    if (await tentarPedidoDeArquivo(from, extraido?.transcricao ?? null)) return;
    await iniciarFallbackManual(
      from,
      "Não consegui entender o valor e o que foi essa despesa no áudio. Pode digitar o valor? (ex: 150,00)"
    );
    return;
  }
  await iniciarDespesaDeIA(from, extraido);
}

/** Chamada pela fila quando finalmente entende o audio; so retoma se o usuario estiver no menu. */
export async function retomarAudioLido(
  from: string,
  extraido: DespesaDeAudio | null
): Promise<"retomado" | "ocupado"> {
  const session = await getSession(from);
  if (session.estado_atual !== ESTADOS.MENU) {
    const resumo = extraido?.valor
      ? ` (${formatBRL(extraido.valor)}${extraido.descricao ? ` — ${extraido.descricao}` : ""})`
      : "";
    await sendText(
      from,
      `✅ Consegui entender o áudio que você tinha enviado${resumo}.\n\nComo você está no meio de outra operação, não interrompi. Quando terminar, envie o áudio de novo — agora deve ser imediato.`
    );
    return "ocupado";
  }
  await sendText(from, "✅ Consegui entender o seu áudio. Vamos seguir:");
  await processarAudioLido(from, extraido);
  return "retomado";
}

/** Casa fornecedor citado e entra no fluxo guiado, pre-preenchendo o que a IA achou. */
async function iniciarDespesaDeIA(from: string, extraido: DespesaDeAudio) {
  let fornecedorId: string | undefined;
  let fornecedorNome: string | undefined;
  if (extraido.fornecedorNome) {
    const fornecedor = await findOrCreateFornecedorPorNota({ nome: extraido.fornecedorNome });
    fornecedorId = fornecedor.id;
    fornecedorNome = fornecedor.nome;
  }

  await iniciarDespesaUnicaExtraida(
    from,
    { valor: extraido.valor!, descricao: extraido.descricao!, fornecedorId, fornecedorNome },
    {
      obra: extraido.obraMencionada ?? null,
      categoria: extraido.categoriaMencionada ?? null,
      etapa: extraido.etapaMencionada ?? null,
    }
  );
}

/**
 * Ponto de entrada compartilhado para qualquer despesa unica extraida por
 * IA (recibo simples, comprovante de pagamento ou audio). Segue o mesmo
 * fluxo guiado da despesa manual (obra -> categoria -> etapa -> confirmar),
 * pre-preenchendo apenas o que a IA conseguiu extrair.
 */
async function iniciarDespesaUnicaExtraida(
  from: string,
  extraido: {
    valor: number;
    descricao: string;
    quantidade?: number | null;
    valorUnitario?: number | null;
    fornecedorId?: string;
    fornecedorNome?: string;
    comprovante?: Dados["comprovante"];
  },
  pistas: { obra: string | null; categoria: string | null; etapa: string | null } = {
    obra: null,
    categoria: null,
    etapa: null,
  },
  extras: { dados?: Partial<Dados>; titulo?: string } = {}
) {
  const obras = await listObrasAtivas(from);
  if (obras.length === 0) {
    await sendText(
      from,
      "📭 Você ainda não tem nenhuma obra cadastrada. Cadastre uma obra antes de registrar despesas."
    );
    await resetSession(from);
    await sendMenuPrincipal(from);
    return;
  }

  const dados: Dados = {
    valor: extraido.valor,
    descricao: extraido.descricao,
    quantidade: extraido.quantidade ?? null,
    valorUnitario: extraido.valorUnitario ?? null,
    fornecedorId: extraido.fornecedorId,
    fornecedorNome: extraido.fornecedorNome,
    comprovante: extraido.comprovante,
    ...extras.dados,
  };

  const resumo =
    `${extras.titulo ?? "✅ *Identifiquei uma nova despesa*"}\n` +
    `💰 *Valor:* ${formatBRL(extraido.valor)}\n` +
    `📝 *Descrição:* ${extraido.descricao}`;

  // Pistas ditas/digitadas ("costa 02", "material"): o que casar com um unico
  // cadastro ja vem preenchido e o fluxo so pergunta o que faltar.
  const obra = pistas.obra ? await findObraPorPista(pistas.obra, from) : null;
  if (!obra) {
    await saveSession(from, ESTADOS.DESPESA_OBRA, dados);
    await sendListObras(from, resumo);
    return;
  }
  dados.obraId = obra.id;
  dados.obraNome = obra.nome;

  const categoria = pistas.categoria ? await findCategoriaPorPista(pistas.categoria) : null;
  if (!categoria) {
    await saveSession(from, ESTADOS.DESPESA_CATEGORIA, dados);
    await sendListCategorias(from, `${resumo}\n🏗️ *Obra:* ${obra.nome}`);
    return;
  }
  dados.categoriaId = categoria.id;
  dados.categoriaNome = categoria.nome;
  const linhasSabidas = `${resumo}\n🏗️ *Obra:* ${obra.nome}\n📁 *Categoria:* ${categoria.nome}`;

  if (categoria.usa_etapa === false) {
    await sendText(from, linhasSabidas);
    await continuarAposEtapa(from, dados);
    return;
  }

  const etapa = pistas.etapa ? await findEtapaPorPista(obra.id, pistas.etapa) : null;
  if (!etapa) {
    await saveSession(from, ESTADOS.DESPESA_ETAPA, dados);
    await sendListEtapas(from, obra.id, linhasSabidas);
    return;
  }
  dados.etapaId = etapa.id;
  dados.etapaNome = etapa.nome;
  await sendText(from, `${linhasSabidas}\n📐 *Etapa:* ${etapa.nome}`);
  await continuarAposEtapa(from, dados);
}

async function tratarBotaoDeArquivoNoChat(from: string, replyId: string, session: Session) {
  if (replyId === "arq:conta") {
    const media = midiaDaOferta(session.dados_coletados);
    await resetSession(from);
    if (!media) {
      await sendText(from, "⚠️ Perdi o arquivo da conversa. Manda de novo?");
      return;
    }
    return handleNotaFiscalRecebida(from, media, { forcarNovaDespesa: true });
  }
  if (replyId === "arq:guardar") {
    if (session.estado_atual !== ESTADOS.ARQUIVO_OFERTA) {
      await sendText(from, "🤔 Esse pedido já foi atendido. Se quiser guardar um arquivo, é só mandá-lo de novo.");
      return;
    }
    return guardarDaOferta(from, session.dados_coletados);
  }
  if (replyId === "arq:manual") {
    const comprovante = session.dados_coletados.comprovante as Dados["comprovante"] | undefined;
    return iniciarFallbackManual(
      from,
      "Ok! Vamos lançar à mão: qual o valor da despesa? (ex: 150,00)",
      comprovante ? { comprovante } : {}
    );
  }
  return tratarBotaoDeArquivo(from, replyId);
}

async function iniciarFallbackManual(
  from: string,
  mensagem: string,
  dados: Pick<Dados, "comprovante"> = {}
) {
  await saveSession(from, ESTADOS.DESPESA_VALOR, dados);
  await sendText(from, mensagem);
}

async function handleAnexarPagamentoTexto(
  from: string,
  message: IncomingMessage,
  session: Session
) {
  const texto = message.text?.trim().toLowerCase();
  if (texto === "pular" || texto === "depois" || texto === "não" || texto === "nao") {
    await sendText(
      from,
      "💳 Ok. O lançamento ficou com pagamento pendente no dashboard. Quando quiser registrar o pagamento, envie o comprovante pelo fluxo de anexo."
    );
    await resetSession(from);
    await sendMenuPrincipal(from);
    return;
  }

  await saveSession(from, ESTADOS.ANEXAR_PAGAMENTO_ARQUIVO, session.dados_coletados);
  await sendText(
    from,
    "💳 Envie a imagem ou PDF do comprovante de pagamento agora. Se ainda não tiver, digite *pular*."
  );
}

async function iniciarAnexoPagamento(from: string) {
  await saveSession(from, ESTADOS.ANEXAR_PAGAMENTO_SELECIONANDO_LANCAMENTO, {});
  await sendText(from, "💳 Escolha o lançamento que deve receber o comprovante de pagamento.");
  await sendListDespesasRecentes(from);
}

async function handleAnexarPagamentoSelecionandoLancamento(
  from: string,
  message: IncomingMessage,
  session: Session
) {
  const { despesa, jaRespondeu } = await resolverDespesaDaMensagem(from, message);
  if (jaRespondeu) return;

  if (!despesa) {
    await sendText(from, "👉 Não encontrei esse lançamento. Escolha novamente.");
    await sendListDespesasRecentes(from);
    return;
  }

  const dados = session.dados_coletados as Dados;
  if (dados.comprovante) {
    const autorNome = await getNomePorTelefone(from);
    await vincularComprovanteDespesa({
      despesaId: despesa.id,
      comprovante: {
        ...dados.comprovante,
        tipoDocumento: "comprovante_pagamento",
      },
    });
    await registrarAtividade({
      tipo: "edicao",
      entidade: "despesa",
      entidadeId: despesa.id,
      origem: "whatsapp",
      autorTelefone: from,
      autorNome,
      resumo: `Comprovante de pagamento anexado ao lançamento de ${formatBRL(despesa.valor)} por ${autorNome}`,
      dadosDepois: { despesaId: despesa.id, comprovantePagamento: dados.comprovante },
    });
    notificarComprovantePagamentoAnexado({
      valor: despesa.valor,
      obraId: despesa.obraId,
      autorTelefone: from,
      autorNome,
    }).catch((error) => {
      console.error("Falha ao notificar comprovante de pagamento por WhatsApp:", error);
      Sentry.captureException(error);
    });
    let avisoData = "";
    if (dados.dataDespesa) {
      // A nota inteira (todos os itens) vale na data do pagamento.
      const nota = (await carregarNotas([despesa.id])).get(despesa.id);
      for (const id of nota?.membros ?? [despesa.id]) await updateDespesaCampo(id, { data: dados.dataDespesa });
      avisoData = ` A data do lançamento agora é ${formatDataBR(dados.dataDespesa)} (dia do pagamento no comprovante).`;
    }
    await resetSession(from);
    await sendMenuPrincipal(from, `✅ Comprovante de pagamento vinculado com sucesso.${avisoData}`);
    return;
  }

  await saveSession(from, ESTADOS.ANEXAR_PAGAMENTO_ARQUIVO, {
    despesaIdsPagamento: [despesa.id],
  });
  await sendText(
    from,
    `💳 Agora envie a imagem ou PDF do comprovante de pagamento de ${formatBRL(despesa.valor)}.`
  );
}

async function handleAnexarPagamentoArquivo(
  from: string,
  media: IncomingMedia,
  session: Session
) {
  const dados = session.dados_coletados as Dados;
  const despesaIds = dados.despesaIdsPagamento ?? [];

  if (despesaIds.length === 0) {
    await sendText(from, "💳 Não encontrei o lançamento para vincular esse pagamento.");
    await resetSession(from);
    await sendMenuPrincipal(from);
    return;
  }

  try {
    const { buffer, mimeType } = await downloadWhatsAppMedia(media.id, media.mimeType);
    if (!ehTelegram(from) && await documentoJaRegistradoEmLote(createHash("sha256").update(buffer).digest("hex"))) {
      await sendText(from, "📎 Este arquivo já integra um lançamento confirmado. Não anexei novamente."); return;
    }
    const pagamentoExtraido = await extractInvoiceData(buffer, mimeType);
    const comprovantePagamento = await uploadComprovanteWhatsApp({
      telefone: from,
      mediaId: media.id,
      buffer,
      mimeType,
      tipoDocumento: "comprovante_pagamento",
      contaOrigemBanco: pagamentoExtraido?.contaOrigemBanco ?? null,
      contaOrigemTitular: pagamentoExtraido?.contaOrigemTitular ?? null,
      contaOrigemDocumento: pagamentoExtraido?.contaOrigemDocumento ?? null,
      contaOrigemAgencia: pagamentoExtraido?.contaOrigemAgencia ?? null,
      contaOrigemNumero: pagamentoExtraido?.contaOrigemNumero ?? null,
      metodoPagamento: pagamentoExtraido?.metodoPagamento ?? null,
    });

    for (const despesaId of despesaIds) {
      await vincularComprovanteDespesa({
        despesaId,
        comprovante: comprovantePagamento,
      });
    }

    const autorNome = await getNomePorTelefone(from);
    await registrarAtividade({
      tipo: "edicao",
      entidade: "despesa",
      entidadeId: despesaIds[0],
      origem: "whatsapp",
      autorTelefone: from,
      autorNome,
      resumo:
        despesaIds.length > 1
          ? `Comprovante de pagamento anexado a ${despesaIds.length} lançamentos por ${autorNome}`
          : `Comprovante de pagamento anexado por ${autorNome}`,
      dadosDepois: { despesaIds, comprovantePagamento, pagamentoExtraido },
    });

    const despesasVinculadas = await Promise.all(despesaIds.map((id) => findDespesaCompletaById(id, from)));
    const valorTotalVinculado = despesasVinculadas.reduce((soma, d) => soma + (d?.valor ?? 0), 0);
    notificarComprovantePagamentoAnexado({
      valor: valorTotalVinculado,
      obraId: despesasVinculadas[0]?.obraId ?? null,
      autorTelefone: from,
      autorNome,
    }).catch((error) => {
      console.error("Falha ao notificar comprovante de pagamento por WhatsApp:", error);
      Sentry.captureException(error);
    });

    const valorLido = pagamentoExtraido?.valorTotalNota ?? pagamentoExtraido?.itens?.[0]?.valorTotal;
    const fornecedorLido =
      pagamentoExtraido?.fornecedorNome &&
      pagamentoExtraido.fornecedorNome !== "Não identificado"
        ? pagamentoExtraido.fornecedorNome
        : null;
    const tipoLido =
      pagamentoExtraido?.tipoDocumento === "comprovante_pagamento"
        ? "comprovante de pagamento"
        : pagamentoExtraido?.tipoDocumento
          ? "documento financeiro"
          : null;
    const contaOrigemLida = [
      pagamentoExtraido?.contaOrigemBanco,
      pagamentoExtraido?.contaOrigemTitular,
      pagamentoExtraido?.contaOrigemAgencia
        ? `Ag. ${pagamentoExtraido.contaOrigemAgencia}`
        : null,
      pagamentoExtraido?.contaOrigemNumero
        ? `Conta ${pagamentoExtraido.contaOrigemNumero}`
        : null,
    ]
      .filter(Boolean)
      .join(" | ");


    const resumoLeitura = [
      "✅ Comprovante de pagamento anexado com sucesso.",
      valorLido ? `💰 Valor identificado: ${formatBRL(valorLido)}` : null,
      fornecedorLido ? `🏢 Recebedor: ${fornecedorLido}` : null,
      contaOrigemLida ? `Banco/conta de origem: ${contaOrigemLida}` : null,
      pagamentoExtraido?.metodoPagamento
        ? `Metodo: ${pagamentoExtraido.metodoPagamento}`
        : null,
      tipoLido ? `📌 Tipo: ${tipoLido}` : null,
    ]
      .filter(Boolean)
      .join("\n");

    await sendText(from, resumoLeitura);
  } catch (error) {
    console.error("Erro ao anexar comprovante de pagamento:", error);
    await sendText(
      from,
      "💳 Não consegui salvar esse comprovante de pagamento. Tente enviar novamente em imagem ou PDF."
    );
    return;
  }

  await resetSession(from);
  await sendMenuPrincipal(from);
}

async function handleNotaAguardandoObra(
  from: string,
  message: IncomingMessage,
  session: Session
) {
  const obraId = idSemPrefixo(message.replyId, "obra:");
  const obra = obraId
    ? await findObraById(obraId, from)
    : message.text
      ? await findObraPorTexto(message.text, from)
      : null;
  if (!obra) {
    await sendListObras(from);
    return;
  }

  const dados: Dados = {
    ...session.dados_coletados,
    obraId: obra.id,
    obraNome: obra.nome,
    notaItemIndiceAtual: 0,
    notaItensClassificados: [],
  };
  const itens = dados.notaItens ?? [];
  if (!ehTelegram(from) && itens.length > 1 && await iniciar(from, dados, obra.id,
    `🧾 ${dados.fornecedorNome ?? "Nota"}${dados.notaAvisoDesconto ?? ""}${dados.dataDespesa ? " · " + formatDataBR(dados.dataDespesa) : ""}`,
    dados.notaValorTotal ?? itens.reduce((s, i) => s + i.valorTotal, 0), itens)) return;
  await perguntarClassificacaoItemAtual(from, dados);
}

/**
 * Nota fiscal com varios itens: cada item pode ser de uma etapa (e ate
 * categoria) diferente, entao classificamos um item por vez em vez de
 * aplicar uma unica categoria/etapa pra nota inteira.
 */
async function perguntarClassificacaoItemAtual(from: string, dados: Dados) {
  const itens = dados.notaItens ?? [];
  const indice = dados.notaItemIndiceAtual ?? 0;
  const item = itens[indice];

  await saveSession(from, ESTADOS.NOTA_ITEM_CATEGORIA, dados);
  await sendListCategorias(from,
    `💰 Item ${indice + 1}/${itens.length}: *${item.descricao}* — ${formatBRL(item.valorTotal)}`
  );
}

async function handleNotaItemCategoria(
  from: string,
  message: IncomingMessage,
  session: Session
) {
  const categoriaId = idSemPrefixo(message.replyId, "categoria:");
  const categoria = categoriaId
    ? await findCategoriaById(categoriaId)
    : message.text
      ? await findCategoriaPorTexto(message.text)
      : null;
  if (!categoria) {
    await sendListCategorias(from);
    return;
  }

  const dados: Dados = {
    ...session.dados_coletados,
    itemCategoriaIdTemp: categoria.id,
    itemCategoriaNomeTemp: categoria.nome,
  };
  await saveSession(from, ESTADOS.NOTA_ITEM_ETAPA, dados);
  await sendListEtapas(from, dados.obraId!);
}

async function handleNotaItemEtapa(
  from: string,
  message: IncomingMessage,
  session: Session
) {
  const etapa = await resolverEtapaDaMensagem(message, (session.dados_coletados as Dados).obraId!);
  if (!etapa) {
    await sendListEtapas(from, (session.dados_coletados as Dados).obraId!);
    return;
  }

  const dados = session.dados_coletados as Dados;
  const indice = dados.notaItemIndiceAtual ?? 0;
  const item = (dados.notaItens ?? [])[indice];

  const itemClassificado: ItemNotaClassificado = {
    ...item,
    categoriaId: dados.itemCategoriaIdTemp!,
    categoriaNome: dados.itemCategoriaNomeTemp!,
    etapaId: etapa.id,
    etapaNome: etapa.nome,
  };

  const novosDados: Dados = {
    ...dados,
    notaItensClassificados: [...(dados.notaItensClassificados ?? []), itemClassificado],
    notaItemIndiceAtual: indice + 1,
    itemCategoriaIdTemp: undefined,
    itemCategoriaNomeTemp: undefined,
  };

  if (novosDados.notaItemIndiceAtual! < (dados.notaItens ?? []).length) {
    await perguntarClassificacaoItemAtual(from, novosDados);
    return;
  }

  await saveSession(from, ESTADOS.NOTA_CONFIRMACAO, novosDados);
  await enviarConfirmacaoNota(from, novosDados);
}

async function enviarConfirmacaoNota(from: string, dados: Dados) {
  const itens = dados.notaItensClassificados ?? [];
  const linhasItens = itens
    .map((item, i) => {
      const qtdELinha =
        item.quantidade !== 1
          ? `${item.quantidade}x${item.valorUnitario ? ` de ${formatBRL(item.valorUnitario)}` : ""} = `
          : "";
      return `${i + 1}. ${item.descricao} — ${qtdELinha}${formatBRL(item.valorTotal)}\n   📁 ${item.categoriaNome} · 📐 ${item.etapaNome}`;
    })
    .join("\n");
  const somaItens = itens.reduce((soma, item) => soma + item.valorTotal, 0);

  const texto =
    `*Confirme os dados da nota:*\n` +
    `🏢 Fornecedor: ${dados.fornecedorNome}\n` +
    `🏗️ Obra: ${dados.obraNome}` +
    (dados.notaAvisoDesconto ?? "") +
    `\n\n*Itens:*\n${linhasItens}\n\n` +
    `💰 Total: ${formatBRL(dados.notaValorTotal ?? somaItens)}` +
    (dados.dataDespesa ? `\n📅 Data do pagamento: ${formatDataBR(dados.dataDespesa)}` : "");

  await sendButtons(from, texto, [
    { id: "confirm:sim", title: "Confirmar" },
    { id: "confirm:nao", title: "Cancelar" },
  ]);
}

async function handleNotaConfirmacao(
  from: string,
  message: IncomingMessage,
  session: Session
) {
  if (message.replyId === "confirm:nao") {
    await resetSession(from);
    await sendMenuPrincipal(from, "🚫 Registro da nota cancelado.");
    return;
  }

  if (message.replyId !== "confirm:sim") {
    await enviarConfirmacaoNota(from, session.dados_coletados as Dados);
    return;
  }

  const dados = session.dados_coletados as Dados;
  const autorNome = await getNomePorTelefone(from);
  const itens = dados.notaItensClassificados ?? [];
  const despesaIdsPagamento: string[] = [];

  // Move a sessao pra fora de NOTA_CONFIRMACAO ANTES de comecar a inserir -
  // se o usuario tocar "Confirmar" de novo (rede lenta, duplo toque) ou se
  // o loop quebrar no meio, um novo "confirm:sim" nao cai mais aqui e nao
  // relanca os itens que ja foram criados.
  await saveSession(from, ESTADOS.ANEXAR_PAGAMENTO_ARQUIVO, {
    despesaIdsPagamento: [],
  });

  try {
    const materiais = new Map<string, string>();
    const nomes = [...new Map(itens.filter(i => i.categoriaNome.toLowerCase() === "material")
      .map(i => [i.descricao.toLowerCase(), i])).values()];
    for (let p = 0; p < nomes.length; p += 8) {
      await Promise.all(nomes.slice(p, p + 8).map(async item => {
        const material = await findOrCreateMaterial(item.descricao, item.categoriaId);
        if (material) materiais.set(item.descricao.toLowerCase(), material.id);
      }));
    }
    const ids = await criarDespesasDaNota(itens.map(item => ({
        contaBancariaId: dados.contaRevisada,
        obraId: dados.obraId!,
        categoriaId: item.categoriaId,
        etapaId: item.etapaId,
        valor: item.valorTotal,
        descricao: item.descricao,
        quantidade: item.quantidade,
        valorUnitario: item.valorUnitario,
        materialId: item.categoriaNome.toLowerCase() === "material" ? materiais.get(item.descricao.toLowerCase()) ?? null : null,
        fornecedorId: dados.fornecedorId ?? null,
        criadoPorTelefone: from,
        criadoPorNome: autorNome,
        data: dados.dataDespesa,
        documentoAnexado:
        dados.comprovante?.tipoDocumento === "documento_cobranca" ||
        dados.comprovante?.tipoDocumento === "comprovante_pagamento"
          ? dados.comprovante.tipoDocumento
          : null,
    })), dados.revisaoConfirmada ? { total: dados.notaValorTotal ?? itens.reduce((v, i) => v + i.valorTotal, 0) } : undefined);
    despesaIdsPagamento.push(...ids);
    let falhouAnexo = false;
    for (let p = 0; p < itens.length; p += 8) {
      await Promise.all(itens.slice(p, p + 8).map(async (item, j) => {
      const despesa = { id: ids[p + j] };
      if (dados.comprovante) {
        await vincularComprovanteDespesa({
          despesaId: despesa.id,
          comprovante: dados.comprovante,
        }).catch(() => { falhouAnexo = true; });
      }

      await registrarAtividade({
        tipo: "criacao",
        entidade: "despesa",
        entidadeId: despesa.id,
        origem: "whatsapp",
        autorTelefone: from,
        autorNome,
        resumo: `Despesa de ${formatBRL(item.valorTotal)} (${item.descricao}, nota fiscal) registrada por ${autorNome}`,
        dadosDepois: item,
      });
      }));
    }
    if (falhouAnexo) throw new Error("Falha ao vincular anexos da nota");
  } catch (error) {
    console.error("Erro ao registrar itens da nota:", error);
    await saveSession(from, ESTADOS.ANEXAR_PAGAMENTO_ARQUIVO, {
      despesaIdsPagamento,
    });
    await sendText(
      from,
      `⚠️ ${despesaIdsPagamento.length ? "Itens gravados. Verifique os anexos e o histórico." : "Não consegui confirmar a gravação. Confira em Lançamentos antes de tentar novamente."}`
    );
    await sendMenuPrincipal(from);
    return;
  }

  await saveSession(from, ESTADOS.ANEXAR_PAGAMENTO_ARQUIVO, {
    despesaIdsPagamento,
  });
  await enviarPedidoDeComprovante(
    from,
    `✅ Nota registrada! ${itens.length} itens lançados na obra "${dados.obraNome}".`,
    "💳 Se você já tiver o comprovante de pagamento dessa nota/conta, envie a imagem ou PDF agora. Vou vincular o pagamento aos lançamentos dessa nota. Se ainda não tiver, digite *pular* ou *menu*."
  );
}

// ---------- Orçamento (planilha) ----------

async function handleOrcamentoRecebido(from: string, media: IncomingMedia) {
  await sendText(from, "📊 Recebi a planilha de orçamento, analisando...");

  let orcamento;
  try {
    const { buffer } = await downloadWhatsAppMedia(media.id, media.mimeType);
    const texto = extractSpreadsheetAsText(buffer);
    orcamento = await extractOrcamentoData(texto);
   } catch (error) {
    console.error("Erro ao processar orçamento:", error);
    orcamento = null;
  }

  if (!orcamento || orcamento.etapas.length === 0) {
    await sendText(
      from,
      "💰 Não consegui identificar as etapas nessa planilha. Confira se ela tem um resumo por etapa com os valores totais."
    );
    await resetSession(from);
    await sendMenuPrincipal(from);
    return;
  }

  const obras = await listObrasAtivas(from);
  if (obras.length === 0) {
    await sendText(
      from,
      "📭 Você ainda não tem nenhuma obra cadastrada. Cadastre uma obra antes de importar um orçamento."
    );
    await resetSession(from);
    await sendMenuPrincipal(from);
    return;
  }

  const dados: Dados = {
    orcamentoEtapas: orcamento.etapas,
    orcamentoValorTotal: orcamento.valorTotal,
  };

  await saveSession(from, ESTADOS.ORCAMENTO_AGUARDANDO_OBRA, dados);
  await sendListObras(from, `🏗️ Encontrei ${orcamento.etapas.length} etapas nesse orçamento. Para qual obra devo importar?`);
}

async function handleOrcamentoAguardandoObra(
  from: string,
  message: IncomingMessage,
  session: Session
) {
  const obraId = idSemPrefixo(message.replyId, "obra:");
  const obra = obraId
    ? await findObraById(obraId, from)
    : message.text
      ? await findObraPorTexto(message.text, from)
      : null;
  if (!obra) {
    await sendListObras(from);
    return;
  }

  const dados: Dados = {
    ...session.dados_coletados,
    obraId: obra.id,
    obraNome: obra.nome,
  };
  await saveSession(from, ESTADOS.ORCAMENTO_CONFIRMACAO, dados);
  await enviarConfirmacaoOrcamento(from, dados);
}

async function enviarConfirmacaoOrcamento(from: string, dados: Dados) {
  const etapas = dados.orcamentoEtapas ?? [];
  const linhasEtapas = etapas
    .slice(0, 10)
    .map((e) => `• ${e.nome} — ${formatBRL(e.valorOrcado)}`)
    .join("\n");
  const somaEtapas = etapas.reduce((soma, e) => soma + e.valorOrcado, 0);
  const extra = etapas.length > 10 ? `\n... e mais ${etapas.length - 10} etapas` : "";

  const texto =
    `*Confirme a importação do orçamento:*\n` +
    `🏗️ Obra: ${dados.obraNome}\n\n` +
    `*Etapas:*\n${linhasEtapas}${extra}\n\n` +
    `💰 Orçamento Total: ${formatBRL(dados.orcamentoValorTotal ?? somaEtapas)}\n\n` +
    `⚠️ Isso substitui o orçamento e as etapas atuais dessa obra.`;

  await sendButtons(from, texto, [
    { id: "confirm:sim", title: "Confirmar" },
    { id: "confirm:nao", title: "Cancelar" },
  ]);
}

async function handleOrcamentoConfirmacao(
  from: string,
  message: IncomingMessage,
  session: Session
) {
  if (message.replyId === "confirm:nao") {
    await sendText(from, "✨ Importação do orçamento cancelada.");
    await resetSession(from);
    await sendMenuPrincipal(from);
    return;
  }

  if (message.replyId !== "confirm:sim") {
    await enviarConfirmacaoOrcamento(from, session.dados_coletados as Dados);
    return;
  }

  const dados = session.dados_coletados as Dados;
  await upsertEtapasDeObra(dados.obraId!, dados.orcamentoEtapas ?? []);

  const autorNome = await getNomePorTelefone(from);
  await registrarAtividade({
    tipo: "edicao",
    entidade: "orcamento",
    entidadeId: dados.obraId,
    origem: "whatsapp",
    autorTelefone: from,
    autorNome,
    resumo: `Orçamento importado via WhatsApp para a obra "${dados.obraNome}" (${dados.orcamentoEtapas?.length ?? 0} etapas) por ${autorNome}`,
    dadosDepois: { etapas: dados.orcamentoEtapas },
  });

  await sendText(
    from,
    `✅ Orçamento importado! ${dados.orcamentoEtapas?.length ?? 0} etapas cadastradas na obra "${dados.obraNome}".`
  );
  await resetSession(from);
  await sendMenuPrincipal(from);
}

async function registrarEdicaoDespesa(
  from: string,
  dados: Dados,
  resumoAlteracao: string,
  dadosDepois: unknown
) {
  const autorNome = await getNomePorTelefone(from);
  await registrarAtividade({
    tipo: "edicao",
    entidade: "despesa",
    entidadeId: dados.despesaId,
    origem: "whatsapp",
    autorTelefone: from,
    autorNome,
    resumo: `${resumoAlteracao} (despesa de ${formatBRL(dados.despesaAntes?.valor ?? 0)}) por ${autorNome}`,
    dadosAntes: dados.despesaAntes,
    dadosDepois,
  });
}

// ---------- Conta a Pagar ----------

async function iniciarContaAPagar(from: string) {
  await saveSession(from, ESTADOS.CONTA_A_PAGAR_ARQUIVO, {});
  await sendText(
    from,
    "📅 Manda a foto/PDF da conta (boleto, luz, aluguel...), ou digite *manual* pra digitar os dados na mão."
  );
}

async function handleContaAPagarArquivoTexto(from: string, message: IncomingMessage) {
  const texto = message.text?.trim().toLowerCase();
  if (texto === "manual") {
    await saveSession(from, ESTADOS.CONTA_A_PAGAR_DESCRICAO, {});
    await sendText(from, "📝 Descreva a conta (ex: Aluguel da sala, Conta de luz):");
    return;
  }
  await sendText(
    from,
    "📅 Manda a foto/PDF da conta, ou digite *manual* pra digitar os dados na mão."
  );
}

async function handleContaAPagarArquivoRecebido(from: string, media: IncomingMedia) {
  await sendText(from, "📅 Recebi a conta, analisando...");

  try {
    const { buffer, mimeType } = await downloadWhatsAppMedia(media.id, media.mimeType);
    const extraido = await extractInvoiceData(buffer, mimeType);
    const arquivo = await uploadComprovanteWhatsApp({
      telefone: from,
      mediaId: media.id,
      buffer,
      mimeType,
      tipoDocumento: "documento_cobranca",
    });

    const dados: Dados = {
      contaAPagarDescricao: extraido?.fornecedorNome && extraido.fornecedorNome !== "Não identificado"
        ? extraido.fornecedorNome
        : extraido?.itens?.[0]?.descricao ?? "Conta",
      contaAPagarValor: extraido?.valorTotalNota ?? extraido?.itens?.[0]?.valorTotal ?? undefined,
      contaAPagarVencimento: extraido?.dataVencimento ?? undefined,
      contaAPagarArquivo: { bucket: arquivo.bucket, path: arquivo.path, mimeType: arquivo.mimeType, nomeArquivo: arquivo.nomeArquivo },
    };

    if (!dados.contaAPagarValor) {
      await saveSession(from, ESTADOS.CONTA_A_PAGAR_DESCRICAO, dados);
      await sendText(
        from,
        "📅 Não consegui identificar o valor nessa imagem. Digite a descrição da conta pra continuarmos manualmente:"
      );
      return;
    }

    if (!dados.contaAPagarVencimento) {
      await saveSession(from, ESTADOS.CONTA_A_PAGAR_VENCIMENTO, dados);
      await sendText(
        from,
        `💰 Valor identificado: ${formatBRL(dados.contaAPagarValor)}\n📆 Não achei a data de vencimento. Digite ela (ex: 05/09/2026):`
      );
      return;
    }

    await saveSession(from, ESTADOS.CONTA_A_PAGAR_CONFIRMACAO, dados);
    await sendButtons(
      from,
      `📅 *Identifiquei uma conta a pagar*\n💰 Valor: ${formatBRL(dados.contaAPagarValor)}\n📝 Descrição: ${dados.contaAPagarDescricao}\n📆 Vencimento: ${formatDataBR(dados.contaAPagarVencimento)}\n\nEstá correto?`,
      [
        { id: "confirm:sim", title: "Confirmar" },
        { id: "confirm:nao", title: "Cancelar" },
      ]
    );
  } catch (error) {
    console.error("Erro ao processar conta a pagar:", error);
    Sentry.captureException(error);
    await sendText(
      from,
      "📅 Não consegui ler essa imagem. Digite *manual* pra cadastrar a conta digitando os dados."
    );
  }
}

async function handleContaAPagarDescricao(from: string, message: IncomingMessage, session: Session) {
  if (!message.text) {
    await sendText(from, "📝 Digite a descrição da conta.");
    return;
  }
  const dados: Dados = { ...session.dados_coletados, contaAPagarDescricao: message.text.trim() };
  await saveSession(from, ESTADOS.CONTA_A_PAGAR_VALOR, dados);
  await sendText(from, "💰 Qual o valor? (ex: 1500,00)");
}

async function handleContaAPagarValorManual(from: string, message: IncomingMessage, session: Session) {
  const valor = message.text ? parseValorBR(message.text) : null;
  if (valor === null) {
    await sendText(from, "💰 Não entendi o valor. Digite apenas o número, ex: 1500,00");
    return;
  }
  const dados: Dados = { ...session.dados_coletados, contaAPagarValor: valor };
  await saveSession(from, ESTADOS.CONTA_A_PAGAR_VENCIMENTO, dados);
  await sendText(from, "📆 Qual a data de vencimento? (ex: 05/09/2026)");
}

function parseDataBR(texto: string): string | null {
  const match = texto.trim().match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/);
  if (!match) return null;
  const dia = Number(match[1]);
  const mes = Number(match[2]);
  let ano = match[3] ? Number(match[3]) : new Date().getFullYear();
  if (ano < 100) ano += 2000;
  if (dia < 1 || dia > 31 || mes < 1 || mes > 12) return null;
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

async function handleContaAPagarVencimento(from: string, message: IncomingMessage, session: Session) {
  const vencimento = message.text ? parseDataBR(message.text) : null;
  if (!vencimento) {
    await sendText(from, "📆 Não entendi a data. Digite no formato dd/mm/aaaa, ex: 05/09/2026");
    return;
  }
  const dados: Dados = { ...session.dados_coletados, contaAPagarVencimento: vencimento };

  if (!dados.contaAPagarValor || !dados.contaAPagarDescricao) {
    await saveSession(from, ESTADOS.CONTA_A_PAGAR_OBRA, dados);
    await sendListObrasParaContaAPagar(from);
    return;
  }

  await saveSession(from, ESTADOS.CONTA_A_PAGAR_CONFIRMACAO, dados);
  await sendButtons(
    from,
    `📅 *Confirma a conta a pagar?*\n💰 Valor: ${formatBRL(dados.contaAPagarValor)}\n📝 Descrição: ${dados.contaAPagarDescricao}\n📆 Vencimento: ${formatDataBR(vencimento)}`,
    [
      { id: "confirm:sim", title: "Confirmar" },
      { id: "confirm:nao", title: "Cancelar" },
    ]
  );
}

async function handleContaAPagarConfirmacao(from: string, message: IncomingMessage, session: Session) {
  const dados = session.dados_coletados as Dados;
  if (message.replyId === "confirm:nao") {
    await resetSession(from);
    await sendMenuPrincipal(from, "🚫 Cadastro cancelado.");
    return;
  }
  if (message.replyId !== "confirm:sim") {
    await sendButtons(from, "Está correto?", [
      { id: "confirm:sim", title: "Confirmar" },
      { id: "confirm:nao", title: "Cancelar" },
    ]);
    return;
  }
  await saveSession(from, ESTADOS.CONTA_A_PAGAR_OBRA, dados);
  await sendListObrasParaContaAPagar(from);
}

async function handleContaAPagarObra(from: string, message: IncomingMessage, session: Session) {
  const dados = session.dados_coletados as Dados;
  const texto = message.text?.trim();

  if (texto === "0") {
    await saveSession(from, ESTADOS.CONTA_A_PAGAR_RECORRENCIA, {
      ...dados,
      contaAPagarObraId: null,
      contaAPagarObraNome: null,
    });
    await sendButtonsRecorrencia(from);
    return;
  }

  const obra = message.text ? await findObraPorTexto(message.text, from) : null;
  if (!obra) {
    await sendListObrasParaContaAPagar(from);
    return;
  }

  await saveSession(from, ESTADOS.CONTA_A_PAGAR_RECORRENCIA, {
    ...dados,
    contaAPagarObraId: obra.id,
    contaAPagarObraNome: obra.nome,
  });
  await sendButtonsRecorrencia(from);
}

async function handleContaAPagarRecorrencia(from: string, message: IncomingMessage, session: Session) {
  const dados = session.dados_coletados as Dados;
  const mapa: Record<string, "nenhuma" | "semanal" | "mensal"> = {
    [RECORRENCIA_IDS.NENHUMA]: "nenhuma",
    [RECORRENCIA_IDS.SEMANAL]: "semanal",
    [RECORRENCIA_IDS.MENSAL]: "mensal",
  };
  const recorrencia = message.replyId ? mapa[message.replyId] : undefined;
  if (!recorrencia) {
    await sendButtonsRecorrencia(from);
    return;
  }

  await saveSession(from, ESTADOS.CONTA_A_PAGAR_DIAS_AVISO, { ...dados, contaAPagarRecorrencia: recorrencia });
  await sendListDiasAviso(from);
}

async function handleContaAPagarDiasAviso(from: string, message: IncomingMessage, session: Session) {
  const dados = session.dados_coletados as Dados;
  const texto = message.text?.trim();

  let dias: number | null = null;
  if (texto === "1") dias = 1;
  else if (texto === "2") dias = 3;
  else if (texto === "3") dias = 7;
  else if (texto === "4") dias = -1;
  else if (texto && /^\d+$/.test(texto)) dias = Number(texto);

  if (dias === null) {
    await sendListDiasAviso(from);
    return;
  }

  await finalizarContaAPagar(from, dados, dias);
}

async function finalizarContaAPagar(from: string, dados: Dados, avisarDiasAntes: number) {
  const autorNome = await getNomePorTelefone(from);

  const id = await criarContaAPagar({
    descricao: dados.contaAPagarDescricao!,
    valor: dados.contaAPagarValor!,
    dataVencimento: dados.contaAPagarVencimento!,
    obraId: dados.contaAPagarObraId ?? null,
    recorrencia: dados.contaAPagarRecorrencia ?? "nenhuma",
    avisarDiasAntes,
    arquivo: dados.contaAPagarArquivo ?? null,
    criadoPor: autorNome,
  });

  if (!id) {
    await sendText(from, "⚠️ Não consegui salvar essa conta a pagar. Tente de novo.");
    await resetSession(from);
    await sendMenuPrincipal(from);
    return;
  }

  await registrarAtividade({
    tipo: "criacao",
    entidade: "conta_a_pagar",
    entidadeId: id,
    origem: "whatsapp",
    autorTelefone: from,
    autorNome,
    resumo: `Conta a pagar "${dados.contaAPagarDescricao}" (${formatBRL(dados.contaAPagarValor ?? 0)}) cadastrada por ${autorNome}`,
    dadosDepois: dados,
  });

  const partes = [
    "✅ Conta a pagar cadastrada!",
    `📝 ${dados.contaAPagarDescricao}`,
    `💰 ${formatBRL(dados.contaAPagarValor ?? 0)}`,
    `📆 Vence ${formatDataBR(dados.contaAPagarVencimento!)}`,
    dados.contaAPagarObraNome ? `🏗️ ${dados.contaAPagarObraNome}` : "🏢 Sem obra (Administrativo)",
    avisarDiasAntes >= 0 ? `🔔 Aviso ${avisarDiasAntes} dia(s) antes` : "🔕 Sem aviso antecipado",
  ];
  await sendText(from, partes.join("\n"));
  await resetSession(from);
  await sendMenuPrincipal(from);
}

// ---------- Corrigir Lançamento ----------

async function iniciarCorrecaoLancamento(from: string) {
  const despesas = await listDespesasRecentes(10, from);

  if (despesas.length === 0) {
    await resetSession(from);
    await sendMenuPrincipal(from, "📭 Nenhuma despesa registrada ainda.");
    return;
  }

  await saveSession(from, ESTADOS.CORRIGIR_SELECIONANDO_LANCAMENTO, {});
  await sendListDespesasRecentes(from);
}

async function handleCorrigirSelecionandoLancamento(
  from: string,
  message: IncomingMessage
) {
  const { despesa, jaRespondeu } = await resolverDespesaDaMensagem(from, message);
  if (jaRespondeu) return;
  if (!despesa) {
    await sendListDespesasRecentes(from);
    return;
  }

  const dados: Dados = { despesaId: despesa.id, despesaAntes: despesa };
  await saveSession(from, ESTADOS.CORRIGIR_SELECIONANDO_CAMPO, dados);
  await sendText(
    from,
    `*Despesa selecionada:*\n` +
      `💰 Valor: ${formatBRL(despesa.valor)}\n` +
      `🏗️ Obra: ${despesa.obraNome}\n` +
      `📁 Categoria: ${despesa.categoriaNome}\n` +
      `📐 Etapa: ${despesa.etapaNome}\n` +
      `📦 Material: ${despesa.materialNome ?? "?"}
` +
      `🏢 Fornecedor: ${despesa.fornecedorNome ?? "?"}
` +
      `📝 Descrição: ${despesa.descricao ?? "?"}`
  );
  await sendListCamposParaCorrigir(from);
}

async function handleCorrigirSelecionandoCampo(
  from: string,
  message: IncomingMessage,
  session: Session
) {
  const dados = session.dados_coletados as Dados;

  switch (message.replyId) {
    case CAMPO_IDS.VALOR:
      await saveSession(from, ESTADOS.CORRIGIR_VALOR_NOVO, dados);
      await sendText(from, "💰 Qual o novo valor? (ex: 150,00)");
      return;
    case CAMPO_IDS.DATA:
      await saveSession(from, ESTADOS.CORRIGIR_DATA_NOVA, dados);
      await sendText(from, `📅 Qual a data correta do gasto? (ex: 19/08, 19/08/2026, *hoje* ou *ontem*)`);
      return;
    case CAMPO_IDS.DESCRICAO:
      await saveSession(from, ESTADOS.CORRIGIR_DESCRICAO_NOVA, dados);
      await sendText(from, "⌨️ Digite a nova descrição:");
      return;
    case CAMPO_IDS.CATEGORIA:
      await saveSession(from, ESTADOS.CORRIGIR_CATEGORIA_NOVA, dados);
      await sendListCategorias(from);
      return;
    case CAMPO_IDS.ETAPA: {
      const despesa = await findDespesaCompletaById(dados.despesaId!, from);
      if (!despesa?.obraId) {
        await sendText(from, "📐 Essa despesa não tem obra vinculada, não há etapa pra definir.");
        await sendListCamposParaCorrigir(from);
        return;
      }
      await saveSession(from, ESTADOS.CORRIGIR_ETAPA_NOVA, dados);
      await sendListEtapas(from, despesa.obraId);
      return;
    }
    case CAMPO_IDS.MATERIAL:
      await saveSession(from, ESTADOS.CORRIGIR_MATERIAL_NOVO, dados);
      await sendListMateriaisParaDespesa(from);
      return;
    case CAMPO_IDS.FORNECEDOR:
      await saveSession(from, ESTADOS.CORRIGIR_FORNECEDOR_NOVO, dados);
      await sendListFornecedores(from);
      return;
    case CAMPO_IDS.EXCLUIR:
      await saveSession(from, ESTADOS.CORRIGIR_CONFIRMAR_EXCLUSAO, dados);
      await sendButtons(from, "⚠️ Tem certeza que deseja excluir essa despesa?", [
        { id: "confirm:sim", title: "Excluir" },
        { id: "confirm:nao", title: "Cancelar" },
      ]);
      return;
    default:
      await sendListCamposParaCorrigir(from);
  }
}

async function handleCorrigirValorNovo(
  from: string,
  message: IncomingMessage,
  session: Session
) {
  if (!message.text) {
    await sendText(from, "💰 Digite o novo valor.");
    return;
  }
  const valor = parseValorBR(message.text);
  if (valor === null) {
    await sendText(from, "💰 Não entendi o valor. Digite apenas o número, ex: 150,00");
    return;
  }

  const dados = session.dados_coletados as Dados;
  await updateDespesaCampo(dados.despesaId!, { valor });
  await registrarEdicaoDespesa(from, dados, `Valor alterado para ${formatBRL(valor)}`, { valor });
  await resetSession(from);
  await sendMenuPrincipal(from, "✅ Valor atualizado.");
}

async function handleCorrigirDataNova(from: string, message: IncomingMessage, session: Session) {
  const data = message.text ? parseDataCorrecao(message.text, hojeNoBrasil()) : null;
  if (!data) {
    await sendText(from, "📅 Não entendi a data. Digite assim: 19/08, 19/08/2026, hoje ou ontem.");
    return;
  }
  const dados = session.dados_coletados as Dados;
  await updateDespesaCampo(dados.despesaId!, { data });
  await registrarEdicaoDespesa(from, dados, `Data alterada para ${data.split("-").reverse().join("/")}`, { data });
  await resetSession(from);
  await sendMenuPrincipal(from, "✅ Data atualizada.");
}

async function handleCorrigirDescricaoNova(
  from: string,
  message: IncomingMessage,
  session: Session
) {
  if (!message.text) {
    await sendText(from, "⌨️ Digite a nova descrição.");
    return;
  }

  const dados = session.dados_coletados as Dados;
  await updateDespesaCampo(dados.despesaId!, { descricao: message.text });
  await registrarEdicaoDespesa(from, dados, `Descrição alterada para "${message.text}"`, {
    descricao: message.text,
  });
  await resetSession(from);
  await sendMenuPrincipal(from, "✅ Descrição atualizada.");
}

async function handleCorrigirCategoriaNova(
  from: string,
  message: IncomingMessage,
  session: Session
) {
  const categoriaId = idSemPrefixo(message.replyId, "categoria:");
  const categoria = categoriaId
    ? await findCategoriaById(categoriaId)
    : message.text
      ? await findCategoriaPorTexto(message.text)
      : null;
  if (!categoria) {
    await sendListCategorias(from);
    return;
  }

  const dados = session.dados_coletados as Dados;
  await updateDespesaCampo(dados.despesaId!, { categoria_id: categoria.id });
  await registrarEdicaoDespesa(
    from,
    dados,
    `Categoria alterada para "${categoria.nome}"`,
    { categoriaId: categoria.id, categoriaNome: categoria.nome }
  );
  await resetSession(from);
  await sendMenuPrincipal(from, `✅ Categoria atualizada para "${categoria.nome}".`);
}

async function handleCorrigirEtapaNova(
  from: string,
  message: IncomingMessage,
  session: Session
) {
  const dados = session.dados_coletados as Dados;
  const despesa = await findDespesaCompletaById(dados.despesaId!, from);
  if (!despesa?.obraId) {
    await sendText(from, "📐 Essa despesa não tem obra vinculada, não há etapa pra definir.");
    await resetSession(from);
    await sendMenuPrincipal(from);
    return;
  }
  const etapa = await resolverEtapaDaMensagem(message, despesa.obraId);

  if (!etapa) {
    await sendListEtapas(from, despesa.obraId);
    return;
  }

  await updateDespesaCampo(dados.despesaId!, { etapa_id: etapa.id });
  await registrarEdicaoDespesa(from, dados, `Etapa alterada para "${etapa.nome}"`, {
    etapaId: etapa.id,
    etapaNome: etapa.nome,
  });
  await resetSession(from);
  await sendMenuPrincipal(from, `✅ Etapa atualizada para "${etapa.nome}".`);
}

async function handleCorrigirMaterialNovo(
  from: string,
  message: IncomingMessage,
  session: Session
) {
  const materialId = idSemPrefixo(message.replyId, "material:");
  const material = materialId
    ? await findMaterialById(materialId)
    : message.text
      ? await findMaterialPorTexto(message.text)
      : null;
  const dados = session.dados_coletados as Dados;

  if (!material) {
    await sendListMateriaisParaDespesa(from);
    return;
  }

  await updateDespesaCampo(dados.despesaId!, {
    material_id: material.id,
    descricao: material.nome,
  });
  await registrarEdicaoDespesa(from, dados, `Material alterado para "${material.nome}"`, {
    materialId: material.id,
    materialNome: material.nome,
  });
  await resetSession(from);
  await sendMenuPrincipal(from, `✅ Material atualizado para "${material.nome}".`);
}

async function handleCorrigirFornecedorNovo(
  from: string,
  message: IncomingMessage,
  session: Session
) {
  const fornecedorId = idSemPrefixo(message.replyId, "fornecedor:");
  const fornecedor = fornecedorId
    ? await findFornecedorById(fornecedorId)
    : message.text
      ? await findFornecedorPorTexto(message.text)
      : null;
  if (!fornecedor) {
    await sendListFornecedores(from);
    return;
  }

  const dados = session.dados_coletados as Dados;
  await updateDespesaCampo(dados.despesaId!, { fornecedor_id: fornecedor.id });
  await registrarEdicaoDespesa(
    from,
    dados,
    `Fornecedor alterado para "${fornecedor.nome}"`,
    { fornecedorId: fornecedor.id, fornecedorNome: fornecedor.nome }
  );
  await resetSession(from);
  await sendMenuPrincipal(from, `✅ Fornecedor atualizado para "${fornecedor.nome}".`);
}

async function handleCorrigirConfirmarExclusao(
  from: string,
  message: IncomingMessage,
  session: Session
) {
  const dados = session.dados_coletados as Dados;

  if (message.replyId === "confirm:sim") {
    await deleteDespesaPorId(dados.despesaId!);
    const autorNome = await getNomePorTelefone(from);
    await registrarAtividade({
      tipo: "exclusao",
      entidade: "despesa",
      entidadeId: dados.despesaId,
      origem: "whatsapp",
      autorTelefone: from,
      autorNome,
      resumo: `Despesa de ${formatBRL(dados.despesaAntes?.valor ?? 0)} (${dados.despesaAntes?.categoriaNome ?? "—"}) excluída por ${autorNome}`,
      dadosAntes: dados.despesaAntes,
    });
    await resetSession(from);
    await sendMenuPrincipal(from, "🗑️ Despesa excluída.");
    return;
  }

  if (message.replyId === "confirm:nao") {
    await resetSession(from);
    await sendMenuPrincipal(from, "✅ Ok, mantido sem alterações.");
    return;
  }

  await sendButtons(from, "⚠️ Tem certeza que deseja excluir essa despesa?", [
    { id: "confirm:sim", title: "Excluir" },
    { id: "confirm:nao", title: "Cancelar" },
  ]);
}

// ---------- Remover Cadastro (Obra / Material / Fornecedor) ----------

const TIPO_REMOVER_LABEL: Record<NonNullable<Dados["tipoRemover"]>, string> = {
  obra: "obra",
  material: "material",
  fornecedor: "fornecedor",
};

async function iniciarRemoverCadastro(from: string) {
  await saveSession(from, ESTADOS.REMOVER_TIPO, {});
  await sendButtons(from, "🗑️ O que você deseja remover?", [
    { id: TIPO_REMOVER_IDS.OBRA, title: "Obra" },
    { id: TIPO_REMOVER_IDS.MATERIAL, title: "Material" },
    { id: TIPO_REMOVER_IDS.FORNECEDOR, title: "Fornecedor" },
  ]);
}

async function enviarListaParaRemover(
  from: string,
  tipo: NonNullable<Dados["tipoRemover"]>
) {
  if (tipo === "obra") await sendListObras(from);
  if (tipo === "material") await sendListMateriais(from);
  if (tipo === "fornecedor") await sendListFornecedores(from);
}

async function handleRemoverTipo(from: string, message: IncomingMessage) {
  let tipo: Dados["tipoRemover"];
  if (message.replyId === TIPO_REMOVER_IDS.OBRA) tipo = "obra";
  else if (message.replyId === TIPO_REMOVER_IDS.MATERIAL) tipo = "material";
  else if (message.replyId === TIPO_REMOVER_IDS.FORNECEDOR) tipo = "fornecedor";

  if (!tipo) {
    await iniciarRemoverCadastro(from);
    return;
  }

  const [obras, materiais, fornecedores] = await Promise.all([
    tipo === "obra" ? listObrasAtivas(from) : Promise.resolve([]),
    tipo === "material" ? listMateriais() : Promise.resolve([]),
    tipo === "fornecedor" ? listFornecedores() : Promise.resolve([]),
  ]);
  const itens =
    tipo === "obra" ? obras : tipo === "material" ? materiais : fornecedores;

  if (itens.length === 0) {
    await resetSession(from);
    await sendMenuPrincipal(from, `📭 Nenhum(a) ${TIPO_REMOVER_LABEL[tipo]} cadastrado(a) ainda.`);
    return;
  }

  await saveSession(from, ESTADOS.REMOVER_SELECIONANDO_ITEM, { tipoRemover: tipo });
  await enviarListaParaRemover(from, tipo);
}

async function handleRemoverSelecionandoItem(
  from: string,
  message: IncomingMessage,
  session: Session
) {
  const dados = session.dados_coletados as Dados;
  const tipo = dados.tipoRemover!;
  const prefixo = `${tipo}:`;
  const itemId = idSemPrefixo(message.replyId, prefixo);

  const item = itemId
    ? tipo === "obra"
      ? await findObraById(itemId, from)
      : tipo === "material"
        ? await findMaterialById(itemId)
        : await findFornecedorById(itemId)
    : message.text
      ? tipo === "obra"
        ? await findObraPorTexto(message.text, from)
        : tipo === "material"
          ? await findMaterialPorTexto(message.text)
          : await findFornecedorPorTexto(message.text)
      : null;

  if (!item) {
    await enviarListaParaRemover(from, tipo);
    return;
  }

  const novosDados: Dados = {
    tipoRemover: tipo,
    itemRemoverId: item.id,
    itemRemoverNome: item.nome,
  };
  await saveSession(from, ESTADOS.REMOVER_CONFIRMACAO, novosDados);

  const aviso =
    tipo === "obra"
      ? "⚠️ Isso vai apagar a obra e TODAS as despesas e etapas registradas nela. Essa ação não pode ser desfeita."
      : "Essa ação não pode ser desfeita.";

  await sendButtons(
    from,
    `🗑️ Remover ${TIPO_REMOVER_LABEL[tipo]} "${item.nome}"?\n${aviso}`,
    [
      { id: "confirm:sim", title: "Remover" },
      { id: "confirm:nao", title: "Cancelar" },
    ]
  );
}

async function handleRemoverConfirmacao(
  from: string,
  message: IncomingMessage,
  session: Session
) {
  const dados = session.dados_coletados as Dados;

  if (message.replyId === "confirm:nao") {
    await resetSession(from);
    await sendMenuPrincipal(from, "✅ Ok, nada foi removido.");
    return;
  }

  if (message.replyId !== "confirm:sim") {
    await sendButtons(
      from,
      `🗑️ Remover ${TIPO_REMOVER_LABEL[dados.tipoRemover!]} "${dados.itemRemoverNome}"?`,
      [
        { id: "confirm:sim", title: "Remover" },
        { id: "confirm:nao", title: "Cancelar" },
      ]
    );
    return;
  }

  try {
    if (dados.tipoRemover === "obra") await deleteObraPorId(dados.itemRemoverId!);
    if (dados.tipoRemover === "material") await deleteMaterialPorId(dados.itemRemoverId!);
    if (dados.tipoRemover === "fornecedor") await deleteFornecedorPorId(dados.itemRemoverId!);

    const autorNome = await getNomePorTelefone(from);
    await registrarAtividade({
      tipo: "exclusao",
      entidade: dados.tipoRemover!,
      entidadeId: dados.itemRemoverId,
      origem: "whatsapp",
      autorTelefone: from,
      autorNome,
      resumo: `${TIPO_REMOVER_LABEL[dados.tipoRemover!]} "${dados.itemRemoverNome}" removido(a) por ${autorNome}`,
      dadosAntes: { nome: dados.itemRemoverNome },
    });

    await sendText(
      from,
      `🗑️ ${TIPO_REMOVER_LABEL[dados.tipoRemover!]} "${dados.itemRemoverNome}" removido(a) com sucesso.`
    );
   } catch (error) {
    console.error("Erro ao remover cadastro:", error);
    await sendText(
      from,
      `🗑️ Não consegui remover "${dados.itemRemoverNome}". Provavelmente existem despesas vinculadas a esse cadastro — corrija ou remova essas despesas primeiro (menu "Corrigir Lançamento").`
    );
  }

  await resetSession(from);
  await sendMenuPrincipal(from);
}

// ---------- Retomada de leituras que ficaram na fila ----------

/**
 * Quando o arquivo foi salvo sem leitura, o comprovante ficou como "documento
 * de cobranca" sem dados da conta de origem. Depois que a leitura tardia
 * funciona, completa esses campos - eles alimentam a vinculacao ao lancamento.
 */
export function enriquecerComprovante(
  comprovante: NonNullable<Dados["comprovante"]>,
  invoice: InvoiceData
): NonNullable<Dados["comprovante"]> {
  return {
    ...comprovante,
    tipoDocumento:
      invoice.tipoDocumento === "comprovante_pagamento" ? "comprovante_pagamento" : "documento_cobranca",
    contaOrigemBanco: invoice.contaOrigemBanco ?? null,
    contaOrigemTitular: invoice.contaOrigemTitular ?? null,
    contaOrigemDocumento: invoice.contaOrigemDocumento ?? null,
    contaOrigemAgencia: invoice.contaOrigemAgencia ?? null,
    contaOrigemNumero: invoice.contaOrigemNumero ?? null,
    metodoPagamento: invoice.metodoPagamento ?? null,
    numeroDocumento: invoice.numeroDocumento ?? null,
  };
}

/**
 * Chamada pela fila de tentativas quando finalmente consegue ler o documento.
 * So retoma o fluxo se o usuario estiver parado no menu - sobrescrever a
 * sessao no meio de outro lancamento corromperia o que ele esta fazendo.
 */
export async function retomarDocumentoLido(
  from: string,
  invoice: InvoiceData,
  comprovanteBase: NonNullable<Dados["comprovante"]>,
  forcarNovaDespesa: boolean
): Promise<"retomado" | "ocupado"> {
  const comprovante = enriquecerComprovante(comprovanteBase, invoice);
  const session = await getSession(from);

  if (session.estado_atual !== ESTADOS.MENU) {
    const total = invoice.valorTotalNota ? ` — ${formatBRL(invoice.valorTotalNota)}` : "";
    await sendText(
      from,
      `✅ Consegui ler o documento que você tinha enviado (${invoice.fornecedorNome ?? "sem fornecedor"}${total}).\n\nComo você está no meio de outra operação, não interrompi. Quando terminar, envie o documento de novo — agora a leitura deve ser imediata.`
    );
    return "ocupado";
  }

  await sendText(from, "✅ Consegui ler o documento que você tinha enviado. Vamos seguir:");
  await processarDocumentoLido(from, invoice, comprovante, { forcarNovaDespesa });
  return "retomado";
}

/**
 * Botoes "Corrigir" e "Comprovante" do aviso de lancamento: pula a lista de
 * escolha e entra direto no fluxo com a despesa ja selecionada (o toque
 * explicito sobrescreve qualquer fluxo em andamento).
 */
export async function abrirAcaoDeDespesa(
  from: string,
  acao: "corrigir" | "anexar",
  despesaId: string
): Promise<void> {
  const despesa = await findDespesaCompletaById(despesaId, from);
  if (!despesa) {
    await sendText(from, "Não encontrei esse lançamento (pode ter sido excluído).");
    return;
  }
  await saveSession(
    from,
    acao === "corrigir"
      ? ESTADOS.CORRIGIR_SELECIONANDO_LANCAMENTO
      : ESTADOS.ANEXAR_PAGAMENTO_SELECIONANDO_LANCAMENTO,
    {}
  );
  await handleIncomingMessage({
    id: null,
    from,
    text: null,
    replyId: `despesa:${despesaId}`,
    media: null,
  });
}

/**
 * Botao "Lançar" de um pagamento do extrato sem lançamento: abre o fluxo
 * normal de despesa com valor, data, fornecedor, obra e categoria ja
 * preenchidos (sugestao da regra aprendida ou do historico do fornecedor).
 * Ao confirmar, o lancamento fica ligado ao extrato.
 */
export async function iniciarLancamentoDeTransacao(from: string, transacaoId: string): Promise<void> {
  const transacao = await buscarTransacaoPendente(transacaoId);
  if (!transacao) {
    await sendText(from, "Esse pagamento já foi resolvido (lançado ou ignorado).");
    return;
  }

  const sugestao = (await sugerirLancamentos([transacao]).catch(() => new Map())).get(transacao.id);
  const [obra, categoria] = await Promise.all([
    sugestao?.obraId ? findObraById(sugestao.obraId, from) : Promise.resolve(null),
    sugestao?.categoriaId ? findCategoriaById(sugestao.categoriaId) : Promise.resolve(null),
  ]);

  const descricao =
    sugestao?.fornecedorNome ?? nomeDoBeneficiario(transacao.descricao) ?? transacao.descricao ?? "Pagamento";
  const dia = transacao.data.split("-").reverse().slice(0, 2).join("/");

  await iniciarDespesaUnicaExtraida(
    from,
    {
      valor: transacao.valor,
      descricao,
      fornecedorId: sugestao?.fornecedorId ?? undefined,
      fornecedorNome: sugestao?.fornecedorNome,
    },
    { obra: obra?.nome ?? null, categoria: categoria?.nome ?? null, etapa: null },
    {
      titulo: `🏦 *Pagamento do extrato de ${dia}*`,
      dados: {
        extratoTransacaoId: transacao.id,
        extratoDescricao: transacao.descricao ?? undefined,
        dataDespesa: transacao.data,
      },
    }
  );
}

// ---------- Conciliação bancária ----------

async function iniciarConciliacao(from: string) {
  // 1) O que ja esta pendente, com botao pra lancar/ignorar cada pagamento.
  const aviso = await avisoPagamentosSemLancamento().catch(() => null);
  if (aviso) {
    await enviarComBotoes(from, aviso.mensagem, aviso.botoes);
  } else {
    await sendText(from, "✅ Nenhum pagamento do extrato está sem lançamento.");
  }

  // 2) Enviar um extrato novo.
  const contas = await listarContasBancarias();
  if (contas.length === 0) {
    await sendText(from, "Cadastre uma conta bancária no dashboard antes de enviar um extrato.");
    await resetSession(from);
    return;
  }
  if (contas.length === 1) {
    await saveSession(from, ESTADOS.CONCILIACAO_ARQUIVO, { contaBancariaId: contas[0].id, contaBancariaNome: contas[0].nome } as Dados);
    await sendText(
      from,
      `📤 Pra conciliar um extrato novo da conta *${contas[0].nome}*, envie o *PDF ou a foto do extrato* aqui no chat. (Ou digite *menu* pra sair.)`
    );
    return;
  }

  await saveSession(from, ESTADOS.CONCILIACAO_CONTA, {});
  await sendText(
    from,
    `📤 *Enviar um extrato novo — de qual conta?*\n\n${contas.map((c, i) => `${i + 1}. ${c.nome}`).join("\n")}\n\nResponda com o número ou digite o nome. (Ou digite *menu* pra sair.)`
  );
}

async function handleConciliacaoConta(from: string, message: IncomingMessage) {
  const contas = await listarContasBancarias();
  const conta = message.text ? resolverPorNumeroOuNome(contas, message.text) : null;
  if (!conta) {
    await sendText(
      from,
      `Não achei essa conta. Escolha:\n\n${contas.map((c, i) => `${i + 1}. ${c.nome}`).join("\n")}\n\nResponda com o número ou digite o nome.`
    );
    return;
  }
  await saveSession(from, ESTADOS.CONCILIACAO_ARQUIVO, { contaBancariaId: conta.id, contaBancariaNome: conta.nome } as Dados);
  await sendText(from, `📤 Conta *${conta.nome}*. Agora envie o *PDF ou a foto do extrato* aqui no chat.`);
}

async function handleExtratoRecebido(from: string, media: IncomingMedia, session: Session) {
  const dados = session.dados_coletados as { contaBancariaId?: string; contaBancariaNome?: string };
  if (!dados.contaBancariaId) {
    await resetSession(from);
    await iniciarConciliacao(from);
    return;
  }

  const mimeBase = media.mimeType.split(";")[0].trim();
  if (!MIME_TYPES_EXTRATO.includes(mimeBase)) {
    await sendText(from, "Esse tipo de arquivo não serve pro extrato. Envie um *PDF* ou uma *foto* do extrato.");
    return;
  }

  await sendText(from, "🏦 Recebi o extrato, lendo e conciliando… isso pode levar até 1 minuto.");
  try {
    const arquivo = await downloadWhatsAppMedia(media.id, media.mimeType);
    const autorNome = await getNomePorTelefone(from);
    const r = await registrarEEProcessarExtrato({
      buffer: arquivo.buffer,
      mimeType: mimeBase,
      contaBancariaId: dados.contaBancariaId,
      autorNome,
    });
    await registrarAtividade({
      tipo: "criacao",
      entidade: "extrato_bancario",
      entidadeId: r.extratoId,
      origem: "whatsapp",
      autorTelefone: from,
      autorNome,
      resumo: `Extrato bancário enviado por ${autorNome} (pelo chat) para conciliação`,
    });
    await resetSession(from);
    await sendText(
      from,
      `✅ *Extrato lido!*\n\n📄 ${r.totalTransacoes} transações\n🔗 ${r.totalConciliadas} conciliadas com lançamentos\n🙈 ${r.ignoradas} descartadas (entradas, aplicações, regras)`
    );
    const aviso = await avisoPagamentosSemLancamento().catch(() => null);
    if (aviso) {
      await enviarComBotoes(from, aviso.mensagem, aviso.botoes);
    } else {
      await sendText(from, "🎉 Todos os pagamentos do extrato têm lançamento no app.");
    }
  } catch (error) {
    console.error("Erro ao processar extrato pelo chat:", error);
    Sentry.captureException(error, { tags: { fluxo: "extrato_chat" } });
    await resetSession(from);
    await sendText(
      from,
      "😕 Não consegui ler esse extrato agora (o leitor pode estar sobrecarregado ou o arquivo é muito grande). Tente de novo em alguns minutos, ou envie pelo dashboard em Conciliação."
    );
  }
}

// ---------- Botoes dos avisos, resolvidos no proprio chat ----------

/**
 * Acoes dos botoes dos avisos automaticos quando o toque chega pelo motor
 * (WhatsApp): mesma regra do Telegram (lib/conversation/acoes.ts), so que a
 * resposta vai como mensagem de texto em vez de toast + edicao da mensagem.
 */
async function tratarAcaoDeBotaoNoChat(from: string, replyId: string) {
  const acao = replyId.slice(0, 2);
  const alvo = replyId.slice(3);

  switch (acao) {
    case "dz": {
      const r = await desfazerLancamentoPorBotao(from, alvo);
      await sendText(from, r.texto);
      return;
    }
    case "cp": {
      const r = await pagarContaPorBotao(from, alvo);
      await sendText(from, r.texto);
      return;
    }
    case "cr":
      return abrirAcaoDeDespesa(from, "corrigir", alvo);
    case "ap":
      return abrirAcaoDeDespesa(from, "anexar", alvo);
    case "xp": {
      const cartao = await cartaoPorId(alvo);
      if (!cartao) {
        await sendText(from, "Esse pagamento já foi resolvido.");
        return;
      }
      await enviarComBotoes(from, cartao.mensagem, cartao.botoes);
      return;
    }
    default: {
      const r = await resolverPagamentoPorBotao(from, acao as AcaoDePagamento, alvo);
      await sendText(from, r.texto);
      if (r.status === "ok" && acao === "xl") await iniciarLancamentoDeTransacao(from, alvo);
    }
  }
}
