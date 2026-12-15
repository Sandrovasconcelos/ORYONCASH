import { DocumentoPopup } from "../documento-popup";
import Image from "next/image";
import Link from "next/link";
import { Fragment } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatBRL } from "@/lib/conversation/format";
import { formatDataBrasil, formatDataHoraBrasil } from "@/lib/format-date";
import { carregarNotas, valoresLiquidos } from "@/lib/despesas/notas";
import { ActionIcon, type ActionIconName } from "../../action-icon";
import { PrintButton } from "./print-button";
import { enviarRelatorioPdfWhatsAppAction } from "../../actions";
import { SubmitButton } from "../../submit-button";
import { consultarEmLotes } from "@/lib/supabase/emLotes";
import { IconeNome } from "../../icone-svg";

const PALETA_GRUPOS_NOTA = ["#296dd1", "#7c3aed", "#bd7600", "#0f766e", "#c2185b", "#4d7c0f"];

export const dynamic = "force-dynamic";

type Filtros = {
  obra?: string;
  categoria?: string;
  etapa?: string;
  material?: string;
  fornecedor?: string;
  ids?: string;
  whatsapp?: string;
  dataInicio?: string;
  dataFim?: string;
};

function nomeDe(relacao: unknown): string {
  return (relacao as { nome: string } | null)?.nome ?? "Sem classificação";
}

function agregarPorNome(itens: { nome: string; valor: number }[]) {
  const totais = new Map<string, number>();
  for (const item of itens) {
    totais.set(item.nome, (totais.get(item.nome) ?? 0) + item.valor);
  }
  return Array.from(totais.entries())
    .map(([nome, total]) => ({ nome, total }))
    .sort((a, b) => b.total - a.total);
}

function formatPeriodo(dataInicio: string, dataFim: string): string {
  if (dataInicio === dataFim) return formatDataBrasil(dataInicio);

  const [anoInicio, mesInicio] = dataInicio.split("-");
  const [anoFim, mesFim] = dataFim.split("-");
  const fim = formatDataBrasil(dataFim);

  if (anoInicio !== anoFim) {
    return `${formatDataBrasil(dataInicio)} – ${fim}`;
  }
  if (mesInicio !== mesFim) {
    return `${formatDataBrasil(dataInicio).slice(0, 5)} – ${fim}`;
  }
  return `${formatDataBrasil(dataInicio).slice(0, 2)} – ${fim}`;
}

function KpiCard({
  icone,
  label,
  valor,
  destaque,
  compacto,
}: {
  icone: ActionIconName;
  label: string;
  valor: string;
  destaque?: boolean;
  compacto?: boolean;
}) {
  return (
    <div className="report-block rounded-card border border-brand-gray-300/60 bg-white p-5 shadow-card print:shadow-none">
      <div className="flex h-[41px] w-[41px] items-center justify-center rounded-brand-sm bg-brand-gray-100 text-brand-gray-700">
        <ActionIcon name={icone} />
      </div>
      <p className="mt-4 text-[10px] font-bold uppercase tracking-[0.12em] text-brand-gray-500">
        {label}
      </p>
      <p
        className={
          compacto
            ? "mt-1 whitespace-nowrap font-display text-base font-black tracking-tight text-brand-black"
            : destaque
              ? "mt-1 font-display text-[23px] font-black tracking-tight text-brand-red"
              : "mt-1 font-display text-[23px] font-black tracking-tight text-brand-black"
        }
      >
        {valor}
      </p>
    </div>
  );
}

function BarraBreakdown({
  nome,
  total,
  totalGeral,
  maior,
}: {
  nome: string;
  total: number;
  totalGeral: number;
  maior: boolean;
}) {
  const percentual = totalGeral > 0 ? (total / totalGeral) * 100 : 0;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="truncate font-medium text-brand-gray-700">{nome}</span>
        <span className="shrink-0 font-semibold text-brand-black">{formatBRL(total)}</span>
      </div>
      <div className="h-2 w-full rounded-full bg-brand-gray-100">
        <div
          className={maior ? "h-2 rounded-full bg-brand-red" : "h-2 rounded-full bg-brand-gray-700/60"}
          style={{ width: `${Math.max(2, Math.min(100, percentual))}%` }}
        />
      </div>
      <p className="text-[11px] text-brand-gray-500">{percentual.toFixed(1)}% do total</p>
    </div>
  );
}

export default async function RelatorioDespesasPage({
  searchParams,
}: {
  searchParams: Promise<Filtros>;
}) {
  const params = await searchParams;
  const supabase = createAdminClient();

  const idsSelecionados = (params.ids ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  const usaSelecaoManual = idsSelecionados.length > 0;

  let query = supabase
    .from("despesas")
    .select(
      "id, valor, quantidade, valor_unitario, descricao, data, origem, created_at, obras(nome), categorias(nome), etapas(nome), materiais(nome), fornecedores(nome)"
    )
    .is("deleted_at", null)
    .order("data", { ascending: false })
    .order("created_at", { ascending: false });

  if (usaSelecaoManual) {
    query = query.in("id", idsSelecionados);
  } else {
    if (params.obra) query = query.eq("obra_id", params.obra);
    if (params.categoria) query = query.eq("categoria_id", params.categoria);
    if (params.etapa) query = query.eq("etapa_id", params.etapa);
    if (params.material) query = query.eq("material_id", params.material);
    if (params.fornecedor) query = query.eq("fornecedor_id", params.fornecedor);
    if (params.dataInicio) query = query.gte("data", params.dataInicio);
    if (params.dataFim) query = query.lte("data", params.dataFim);
  }

  const [{ data }, obraFiltro, categoriaFiltro, etapaFiltro, materialFiltro, fornecedorFiltro] =
    await Promise.all([
      query,
      !usaSelecaoManual && params.obra
        ? supabase.from("obras").select("nome").eq("id", params.obra).maybeSingle()
        : Promise.resolve({ data: null }),
      !usaSelecaoManual && params.categoria
        ? supabase.from("categorias").select("nome").eq("id", params.categoria).maybeSingle()
        : Promise.resolve({ data: null }),
      !usaSelecaoManual && params.etapa
        ? supabase.from("etapas").select("nome").eq("id", params.etapa).maybeSingle()
        : Promise.resolve({ data: null }),
      !usaSelecaoManual && params.material
        ? supabase.from("materiais").select("nome").eq("id", params.material).maybeSingle()
        : Promise.resolve({ data: null }),
      !usaSelecaoManual && params.fornecedor
        ? supabase.from("fornecedores").select("nome").eq("id", params.fornecedor).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

  const despesas = data ?? [];

  const idsDespesas = despesas.map((d) => d.id);
  const { data: comprovantesData } = await consultarEmLotes(idsDespesas, (lote) =>
    supabase.from("despesa_comprovantes").select("id, despesa_id, tipo_documento, storage_bucket, storage_path").in("despesa_id", lote)
  );
  // 7 dias em vez de 1 hora - esse relatorio costuma ser salvo em PDF ou
  // impresso pra consulta futura, entao o link precisa sobreviver mais
  // tempo que a sessao de quem gerou.
  const VALIDADE_LINK_DOCUMENTO = 60 * 60 * 24 * 7;
  const comprovantesComUrl = await Promise.all(
    (comprovantesData ?? []).map(async (c) => {
      const { data: signed } = await supabase.storage
        .from(c.storage_bucket)
        .createSignedUrl(c.storage_path, VALIDADE_LINK_DOCUMENTO);
      return { ...c, url: signed?.signedUrl ?? null };
    })
  );
  const documentosPorDespesa = new Map<
    string,
    { nota: string | null; comprovante: string | null }
  >();
  for (const c of comprovantesComUrl) {
    if (!c.despesa_id) continue;
    const atual = documentosPorDespesa.get(c.despesa_id) ?? { nota: null, comprovante: null };
    if (c.tipo_documento === "comprovante_pagamento") atual.comprovante = c.url;
    else atual.nota = c.url;
    documentosPorDespesa.set(c.despesa_id, atual);
  }
  // Varios itens de uma mesma nota viram varias despesas (uma por item), que
  // compartilham o mesmo arquivo em despesa_comprovantes - agrupa visualmente
  // igual na tela de Lançamentos, pra quem está conferindo o PDF conseguir
  // ver quais linhas vieram da mesma nota.
  const grupoNotaPorDespesa = new Map<string, { indice: number; total: number; cor: string }>();
  {
    const idsPorChave = new Map<string, string[]>();
    for (const d of despesas) {
      const comprovantesDaDespesa = (comprovantesData ?? []).filter((c) => c.despesa_id === d.id);
      const arquivoCompartilhado =
        comprovantesDaDespesa.find((c) => c.tipo_documento === "documento_cobranca") ??
        comprovantesDaDespesa.find((c) => c.tipo_documento === "comprovante_pagamento");
      if (!arquivoCompartilhado) continue;
      const chave = `${arquivoCompartilhado.storage_bucket}/${arquivoCompartilhado.storage_path}`;
      const lista = idsPorChave.get(chave) ?? [];
      lista.push(d.id);
      idsPorChave.set(chave, lista);
    }
    let corIndex = 0;
    for (const ids of idsPorChave.values()) {
      if (ids.length < 2) continue;
      const cor = PALETA_GRUPOS_NOTA[corIndex % PALETA_GRUPOS_NOTA.length];
      ids.forEach((despesaId, i) => {
        grupoNotaPorDespesa.set(despesaId, { indice: i + 1, total: ids.length, cor });
      });
      corIndex += 1;
    }
  }
  const notasCompletas = await carregarNotas(idsDespesas);
  const liquidos = valoresLiquidos(notasCompletas);
  const totalGasto = despesas.reduce((s, d) => s + Math.round((liquidos.get(d.id) ?? d.valor) * 100), 0) / 100;

  const quantidade = despesas.length;
  const ticketMedio = quantidade > 0 ? totalGasto / quantidade : 0;

  const datasOrdenadas = despesas.map((d) => d.data).sort();
  const periodo =
    datasOrdenadas.length > 0
      ? formatPeriodo(datasOrdenadas[0], datasOrdenadas[datasOrdenadas.length - 1])
      : "-";

  const porCategoria = agregarPorNome(
    despesas.map((d) => ({ nome: nomeDe(d.categorias), valor: liquidos.get(d.id) ?? d.valor }))
  ).slice(0, 8);
  const porEtapa = agregarPorNome(
    despesas.map((d) => ({ nome: nomeDe(d.etapas), valor: liquidos.get(d.id) ?? d.valor }))
  ).slice(0, 8);

  const maiorCategoria = Math.max(0, ...porCategoria.map((c) => c.total));
  const maiorEtapa = Math.max(0, ...porEtapa.map((c) => c.total));

  const filtrosAtivos = usaSelecaoManual
    ? [{ rotulo: "Seleção manual", valor: `${despesas.length} lançamento(s)` }]
    : ([
    params.obra
      ? { rotulo: "Obra", valor: (obraFiltro.data as { nome: string } | null)?.nome ?? "-" }
      : null,
    params.categoria
      ? {
          rotulo: "Categoria",
          valor: (categoriaFiltro.data as { nome: string } | null)?.nome ?? "-",
        }
      : null,
    params.etapa
      ? { rotulo: "Etapa", valor: (etapaFiltro.data as { nome: string } | null)?.nome ?? "-" }
      : null,
    params.material
      ? {
          rotulo: "Material",
          valor: (materialFiltro.data as { nome: string } | null)?.nome ?? "-",
        }
      : null,
    params.fornecedor
      ? {
          rotulo: "Fornecedor",
          valor: (fornecedorFiltro.data as { nome: string } | null)?.nome ?? "-",
        }
      : null,
    params.dataInicio || params.dataFim
      ? {
          rotulo: "Período filtrado",
          valor:
            params.dataInicio && params.dataFim
              ? `${formatDataBrasil(params.dataInicio)} a ${formatDataBrasil(params.dataFim)}`
              : params.dataInicio
                ? `A partir de ${formatDataBrasil(params.dataInicio)}`
                : `Até ${formatDataBrasil(params.dataFim!)}`,
        }
      : null,
  ].filter(Boolean) as { rotulo: string; valor: string }[]);

  const queryString = new URLSearchParams(
    Object.entries(params).filter(([chave, value]) => chave !== "whatsapp" && Boolean(value)) as [
      string,
      string,
    ][]
  ).toString();
  const queryStringSemPeriodo = new URLSearchParams(
    Object.entries(params).filter(
      ([chave, value]) => !["whatsapp", "dataInicio", "dataFim"].includes(chave) && Boolean(value)
    ) as [string, string][]
  ).toString();

  const geradoEm = formatDataHoraBrasil(new Date().toISOString());

  const WHATSAPP_FEEDBACK: Record<string, { texto: string; classe: string }> = {
    enviado: { texto: "Relatório enviado por WhatsApp.", classe: "border-status-success/30 bg-status-success/10 text-status-success" },
    erro: { texto: "Não deu pra enviar o relatório. Tente de novo.", classe: "border-status-danger/30 bg-status-danger/10 text-status-danger" },
    sem_numero: {
      texto: "Nenhum número de WhatsApp configurado em Configurações.",
      classe: "border-status-warning/30 bg-status-warning/10 text-status-warning",
    },
  };
  const feedbackWhatsapp = params.whatsapp ? WHATSAPP_FEEDBACK[params.whatsapp] : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href={`/dashboard/despesas${queryString ? `?${queryString}` : ""}`}
          className="text-sm font-semibold text-brand-gray-700 hover:text-brand-red"
        >
          ← Voltar aos lançamentos
        </Link>
        <div className="flex items-center gap-3">
          <form action={enviarRelatorioPdfWhatsAppAction}>
            <input type="hidden" name="obra" value={params.obra ?? ""} />
            <input type="hidden" name="categoria" value={params.categoria ?? ""} />
            <input type="hidden" name="etapa" value={params.etapa ?? ""} />
            <input type="hidden" name="material" value={params.material ?? ""} />
            <input type="hidden" name="fornecedor" value={params.fornecedor ?? ""} />
            <input type="hidden" name="ids" value={params.ids ?? ""} />
            <input type="hidden" name="dataInicio" value={params.dataInicio ?? ""} />
            <input type="hidden" name="dataFim" value={params.dataFim ?? ""} />
            <input type="hidden" name="query_string" value={queryString} />
            <SubmitButton className="oc-button oc-button-soft" pendingText="Enviando...">
              Enviar por WhatsApp
            </SubmitButton>
          </form>
          <Link
            href={`/dashboard/despesas/relatorio/csv${queryString ? `?${queryString}` : ""}`}
            className="oc-button oc-button-soft"
          >
            Exportar CSV
          </Link>
          <PrintButton />
        </div>
      </div>

      <form
        action="/dashboard/despesas/relatorio"
        method="get"
        className="flex flex-wrap items-end gap-3 rounded-brand-sm border border-brand-gray-300/60 bg-white p-4 shadow-card print:hidden"
      >
        <input type="hidden" name="obra" value={params.obra ?? ""} />
        <input type="hidden" name="categoria" value={params.categoria ?? ""} />
        <input type="hidden" name="etapa" value={params.etapa ?? ""} />
        <input type="hidden" name="material" value={params.material ?? ""} />
        <input type="hidden" name="fornecedor" value={params.fornecedor ?? ""} />
        <input type="hidden" name="ids" value={params.ids ?? ""} />
        <label className="flex flex-col gap-1 text-xs font-semibold text-brand-gray-700">
          Data início
          <input type="date" name="dataInicio" defaultValue={params.dataInicio ?? ""} className="oc-input" />
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-brand-gray-700">
          Data fim
          <input type="date" name="dataFim" defaultValue={params.dataFim ?? ""} className="oc-input" />
        </label>
        <button type="submit" className="oc-button oc-button-primary">
          Filtrar período
        </button>
        {(params.dataInicio || params.dataFim) && (
          <Link
            href={`/dashboard/despesas/relatorio${queryStringSemPeriodo ? `?${queryStringSemPeriodo}` : ""}`}
            className="text-xs font-semibold text-brand-gray-500 hover:text-brand-red"
          >
            Limpar período
          </Link>
        )}
      </form>

      {feedbackWhatsapp && (
        <div className={`rounded-brand-sm border p-3 text-xs font-semibold print:hidden ${feedbackWhatsapp.classe}`}>
          {feedbackWhatsapp.texto}
        </div>
      )}

      <div className="overflow-hidden rounded-card border border-brand-gray-300/60 bg-white shadow-card print:overflow-visible print:rounded-none print:border-0 print:shadow-none">
        <div className="oc-letterhead report-block flex flex-wrap items-center justify-between gap-4 bg-brand-black px-6 py-6 text-white sm:px-8">
          <div className="flex items-center gap-4">
            <Image
              src="/oryoncash-simbolo-oficial.png"
              alt=""
              width={265}
              height={250}
              className="h-14 w-14 object-contain"
            />
            <div>
              <p className="font-display text-xl font-extrabold tracking-tight text-white">
                OryonCash
              </p>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/55">
                Controle financeiro de obras
              </p>
            </div>
          </div>
          <div className="text-left sm:text-right">
            <h1 className="font-display text-2xl font-bold tracking-tight text-white">
              Relatório de Despesas
            </h1>
            <p className="mt-0.5 text-xs text-white/60">Gerado em {geradoEm}</p>
          </div>
        </div>

        <div className="p-6 print:p-0 sm:p-8">
        <div className="report-block flex flex-col gap-4 border-b border-brand-gray-300/70 pb-6 pt-6 print:pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-brand-gray-500">
            Filtros aplicados
          </p>
          <div className="flex flex-wrap gap-2 sm:justify-end">
            {filtrosAtivos.length > 0 ? (
              filtrosAtivos.map((filtro) => (
                <span
                  key={filtro.rotulo}
                  className="inline-flex items-center gap-1.5 rounded-full bg-brand-gray-100 px-3 py-1.5 text-xs font-semibold text-brand-gray-700"
                >
                  <span className="text-brand-gray-500">{filtro.rotulo}:</span> {filtro.valor}
                </span>
              ))
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-gray-100 px-3 py-1.5 text-xs font-semibold text-brand-gray-700">
                Todas as obras e categorias
              </span>
            )}
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <KpiCard icone="receipt" label="Total gasto" valor={formatBRL(totalGasto)} destaque />
          <KpiCard icone="layers" label="Lançamentos" valor={String(quantidade)} />
          <KpiCard icone="calculator" label="Ticket médio" valor={formatBRL(ticketMedio)} />
          <KpiCard icone="clock" label="Período" valor={periodo} compacto />
        </div>

        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <div className="report-block rounded-card border border-brand-gray-300/60 bg-white p-5 shadow-card print:shadow-none">
            <p className="mb-4 text-sm font-semibold text-brand-black">Gasto por categoria</p>
            <div className="flex flex-col gap-4">
              {porCategoria.length > 0 ? (
                porCategoria.map((item) => (
                  <BarraBreakdown
                    key={item.nome}
                    nome={item.nome}
                    total={item.total}
                    totalGeral={totalGasto}
                    maior={item.total === maiorCategoria}
                  />
                ))
              ) : (
                <p className="text-sm text-brand-gray-500">Nenhum registro para exibir.</p>
              )}
            </div>
          </div>

          <div className="report-block rounded-card border border-brand-gray-300/60 bg-white p-5 shadow-card print:shadow-none">
            <p className="mb-4 text-sm font-semibold text-brand-black">Gasto por etapa</p>
            <div className="flex flex-col gap-4">
              {porEtapa.length > 0 ? (
                porEtapa.map((item) => (
                  <BarraBreakdown
                    key={item.nome}
                    nome={item.nome}
                    total={item.total}
                    totalGeral={totalGasto}
                    maior={item.total === maiorEtapa}
                  />
                ))
              ) : (
                <p className="text-sm text-brand-gray-500">Nenhum registro para exibir.</p>
              )}
            </div>
          </div>
        </div>

        {notasCompletas.size > 0 && (
          <div className="report-block mt-6 flex items-start gap-2 rounded-brand-sm border border-brand-gray-300/60 bg-brand-gray-100/60 px-4 py-3 text-xs leading-5 text-brand-gray-600 print:bg-white">
            <span className="text-sm">🧾</span>
            <p>
              <strong className="text-brand-black">Lançamentos de uma mesma nota</strong> aparecem com a mesma barra
              colorida à esquerda e um resumo destacado acima do primeiro item (total da nota, desconto quando houver,
              e o valor de fato pago).
            </p>
          </div>
        )}

        <div className="oc-table-wrap mt-6 print:shadow-none">
          <div className="overflow-x-auto print:overflow-visible">
            <table className="oc-table w-full min-w-[880px] print:min-w-0 print:table-fixed">
              <thead>
                <tr>
                  <th className="print:w-[8%]">Data</th>
                  <th className="print:w-[10%]">Obra</th>
                  <th className="print:w-[10%]">Categoria</th>
                  <th className="print:w-[10%]">Etapa</th>
                  <th className="print:w-[10%]">Material</th>
                  <th className="print:w-[10%]">Fornecedor</th>
                  <th className="print:w-[16%]">Descrição</th>
                  <th className="print:w-[9%]">Qtd</th>
                  <th className="text-right print:w-[10%]">Valor</th>
                  <th className="print:w-[16%]">Documentos</th>
                </tr>
              </thead>
              <tbody>
                {despesas.map((d) => {
                  const documentos = documentosPorDespesa.get(d.id);
                  const grupoNota = grupoNotaPorDespesa.get(d.id);
                  const notaCompleta = notasCompletas.get(d.id);
                  return (
                    <Fragment key={d.id}>
                      {grupoNota && grupoNota.indice === 1 && notaCompleta && (
                        <tr style={{ background: `${grupoNota.cor}0f` }}>
                          <td
                            colSpan={10}
                            className="border-b-2 text-xs"
                            style={{ borderColor: grupoNota.cor }}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                              <p className="flex items-center gap-1.5 font-extrabold text-brand-black">
                                <span style={{ color: grupoNota.cor }}>🧾</span>
                                Nota com {notaCompleta.membros.length} itens · {nomeDe(d.fornecedores)}
                              </p>
                              <div className="flex flex-wrap items-center gap-2">
                                {notaCompleta.valorDesconto != null && (
                                  <span className="text-brand-gray-400 line-through">
                                    {formatBRL(notaCompleta.valorItensOriginal ?? 0)}
                                  </span>
                                )}
                                {notaCompleta.valorDesconto != null && notaCompleta.valorDesconto > 0 && (
                                  <span className="rounded-full bg-status-success/10 px-2 py-0.5 font-extrabold text-status-success">
                                    📉 -{formatBRL(notaCompleta.valorDesconto)}
                                  </span>
                                )}
                                {notaCompleta.valorDesconto != null && notaCompleta.valorDesconto < 0 && (
                                  <span className="rounded-full bg-status-warning/10 px-2 py-0.5 font-extrabold text-status-warning">
                                    📈 +{formatBRL(Math.abs(notaCompleta.valorDesconto))}
                                  </span>
                                )}
                                <span className="font-extrabold text-brand-black">
                                  {formatBRL(notaCompleta.total)} líquido
                                </span>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                      <tr
                        style={
                          grupoNota
                            ? {
                                boxShadow: `inset 4px 0 0 0 ${grupoNota.cor}`,
                                background: `${grupoNota.cor}08`,
                              }
                            : undefined
                        }
                      >
                        <td data-th="Data" className="whitespace-nowrap">{formatDataBrasil(d.data)}</td>
                        <td data-th="Obra" className="print:truncate">{nomeDe(d.obras)}</td>
                        <td data-th="Categoria" className="print:truncate">{nomeDe(d.categorias)}</td>
                        <td data-th="Etapa" className="print:truncate">{nomeDe(d.etapas)}</td>
                        <td data-th="Material" className="print:truncate">{nomeDe(d.materiais)}</td>
                        <td data-th="Fornecedor" className="print:truncate">
                          {nomeDe(d.fornecedores)}
                          {grupoNota && (
                            <span
                              className="ml-1.5 inline-flex w-fit items-center rounded-full px-1.5 py-0.5 text-[10px] font-extrabold"
                              style={{ background: `${grupoNota.cor}1a`, color: grupoNota.cor }}
                            >
                              {grupoNota.indice}/{notaCompleta?.membros.length ?? grupoNota.total}
                            </span>
                          )}
                        </td>
                        <td data-th="Descrição" className="break-words md:max-w-[240px]">
                          <span className="flex items-center gap-2">
                            <IconeNome
                              nomes={[nomeDe(d.materiais), d.descricao, nomeDe(d.categorias)]}
                              tamanho={26}
                              className="print:hidden"
                            />
                            <span className="min-w-0 md:truncate">{d.descricao ?? "-"}</span>
                          </span>
                        </td>
                        <td data-th="Qtd" className="whitespace-nowrap text-xs text-brand-gray-600">
                          {d.quantidade != null ? (
                            <>
                              {d.quantidade}
                              {d.valor_unitario != null ? ` × ${formatBRL(d.valor_unitario)}` : ""}
                            </>
                          ) : (
                            "-"
                          )}
                        </td>
                        <td data-th="Valor" className="text-right font-semibold">
                          {formatBRL(liquidos.get(d.id) ?? d.valor)}
                          {liquidos.has(d.id) && <small className="block">Bruto: {formatBRL(d.valor)}</small>}
                        </td>
                        <td data-th="Documentos">
                          <div className="flex flex-col gap-1 whitespace-nowrap text-xs font-semibold">
                            {documentos?.nota && (
                              <DocumentoPopup
                                href={documentos.nota}
                                titulo="Conta / nota"
                                className="text-status-info hover:underline print:text-brand-black print:underline"
                              >
                                📄 Nota
                              </DocumentoPopup>
                            )}
                            {documentos?.comprovante && (
                              <DocumentoPopup
                                href={documentos.comprovante}
                                titulo="Comprovante de pagamento"
                                className="text-status-success hover:underline print:text-brand-black print:underline"
                              >
                                💳 Comprovante
                              </DocumentoPopup>
                            )}
                            {!documentos?.nota && !documentos?.comprovante && (
                              <span className="text-brand-gray-400">-</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    </Fragment>
                  );
                })}

                {despesas.length === 0 && (
                  <tr>
                    <td colSpan={10} className="oc-empty">
                      Nenhuma despesa encontrada para os filtros selecionados.
                    </td>
                  </tr>
                )}
              </tbody>
              {despesas.length > 0 && (
                <tfoot>
                  <tr>
                    <td colSpan={8} className="text-right font-bold uppercase tracking-[0.08em] text-brand-gray-500">
                      Total
                    </td>
                    <td className="text-right font-display text-base font-black text-brand-red">
                      {formatBRL(totalGasto)}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>

        <p className="mt-6 text-center text-[11px] text-brand-gray-500">
          Documento gerado automaticamente pelo OryonCash em {geradoEm}. Não substitui nota fiscal
          ou comprovante de pagamento.
        </p>
        </div>
      </div>
    </div>
  );
}
