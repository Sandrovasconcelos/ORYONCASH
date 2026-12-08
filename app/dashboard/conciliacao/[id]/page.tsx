import Link from "next/link";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatBRL } from "@/lib/conversation/format";
import { formatDataBrasil, formatDataHoraBrasil } from "@/lib/format-date";
import { aceitarTodasSugestoesAction, aceitarVinculoAction, desvincularTransacaoAction, reconciliarExtratoAction } from "../actions";
import { buscarVinculosPorValor } from "@/lib/conciliacao/vinculosPorValor";
import { carregarGruposBanco } from "@/lib/conciliacao/pagamentos";
import { SubmitButton } from "../../submit-button";
import { RevisaoTransacaoModal } from "./revisao-transacao-modal";
import { sugerirLancamentos } from "@/lib/conciliacao/sugestoes";
import { IconeNome } from "../../icone-svg";
import { ClassificarEntradaModal } from "./classificar-entrada-modal";
import { carregarVendasParaConciliacao } from "@/lib/vendas/queries";
import { sugerirParcelas } from "@/lib/vendas/parcelas";
import { ehClassificacao, rotuloCurto } from "@/lib/caixa/tipos";

export const dynamic = "force-dynamic";

const STATUS_LABEL: Record<string, { texto: string; classe: string }> = {
  conciliado: { texto: "Conciliado", classe: "bg-status-success/15 text-status-success" },
  pendente: { texto: "Sem lançamento", classe: "bg-status-danger/15 text-status-danger" },
  ignorado: { texto: "Ignorado", classe: "bg-brand-gray-300/40 text-brand-gray-600" },
};

export default async function ConciliacaoDetalhePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ filtro?: string }>;
}) {
  const { id } = await params;
  const { filtro } = await searchParams;
  const supabase = createAdminClient();

  const { data: extrato } = await supabase
    .from("extratos_bancarios")
    .select("*, contas_bancarias(id, nome)")
    .eq("id", id)
    .maybeSingle();

  if (!extrato) notFound();

  const [{ data: transacoes }, { data: obras }, { data: categorias }, vendasEParcelas] = await Promise.all([
    supabase
      .from("extrato_transacoes")
      .select(
        "id, data, descricao, valor, tipo, status, despesa_id, classificacao, observacao, parcela_id, despesas(id, descricao, valor, data, obras(nome), categorias(nome)), parcelas_venda(numero, tipo, vendas(cliente_nome, unidade))"
      )
      .eq("extrato_id", id)
      .order("data"),
    supabase.from("obras").select("id, nome").is("deleted_at", null).order("nome"),
    supabase.from("categorias").select("id, nome").is("deleted_at", null).order("nome"),
    carregarVendasParaConciliacao(),
  ]);

  const conta = (extrato as { contas_bancarias?: { id: string; nome: string } | null }).contas_bancarias;

  // Inclui despesas SEM conta bancária definida como candidatas tambem -
  // a maioria dos lancamentos (WhatsApp, e muitos do dashboard) nunca
  // preenche esse campo, entao restringir so a mesma conta do extrato
  // deixava a lista vazia quase sempre ("nenhum lancamento pra vincular")
  // mesmo com o lancamento certo existindo no sistema.
  const contaId = extrato.conta_bancaria_id;
  const carregarPagina = (de: number) => {
    const consulta = supabase.from("despesas")
      .select("id, descricao, valor, data, conta_bancaria_id, obras(nome), categorias(nome), fornecedores(nome)")
      .is("deleted_at", null);
    return (contaId ? consulta.or(`conta_bancaria_id.eq.${contaId},conta_bancaria_id.is.null`) : consulta.is("conta_bancaria_id", null))
      .order("data", { ascending: false }).order("id").range(de, de + 499).throwOnError();
  };
  const despesasCandidatas = (await carregarPagina(0)).data ?? [];
  while (despesasCandidatas.length && despesasCandidatas.length % 500 === 0) {
    const pagina = (await carregarPagina(despesasCandidatas.length)).data ?? [];
    if (!pagina.length) break;
    despesasCandidatas.push(...pagina);
  }

  const pendentes = (transacoes ?? []).filter((t) => t.status === "pendente" && t.tipo === "debito");
  const totalPendente = pendentes.reduce((soma, t) => soma + t.valor, 0);
  const entradasPendentes = (transacoes ?? []).filter((t) => t.status === "pendente" && t.tipo === "credito");
  const totalEntradasPendentes = entradasPendentes.reduce((soma, t) => soma + t.valor, 0);
  const sugestoes = await sugerirLancamentos(pendentes).catch(() => new Map());
  const vinculosPorValor = await buscarVinculosPorValor(pendentes).catch(() => new Map());
  const transacoesVisiveis = filtro === "pendente" ? [...pendentes, ...entradasPendentes].sort((a, b) => a.data.localeCompare(b.data)) : (transacoes ?? []);

  const idsLigados = (transacoes ?? []).map((t) => t.despesa_id).filter((id): id is string => Boolean(id));
  // Nota com varios itens = um pagamento so no banco: o vinculo vale pra nota toda.
  const notasPorDespesa = await carregarGruposBanco([...idsLigados, ...despesasCandidatas.map((d) => d.id)]);
  const idsJaVinculados = new Set(idsLigados.flatMap(id => notasPorDespesa.get(id)?.todosIds ?? [id]));
  const inicio = extrato.periodo_inicio, fim = extrato.periodo_fim;
  const podeConferir = Boolean(contaId && inicio && fim && extrato.status === "concluido");
  const semDebito = [];
  if (podeConferir && contaId && inicio && fim) {
    // Considere também os outros extratos da conta: o débito pode cair em outro mês.
    const ligados = new Set<string>();
    for (let de = 0; ; de += 500) {
      const { data } = await supabase.from("extrato_transacoes")
        .select("despesa_id, extratos_bancarios!inner(conta_bancaria_id)")
        .eq("extratos_bancarios.conta_bancaria_id", contaId).eq("tipo", "debito")
        .eq("status", "conciliado").not("despesa_id", "is", null)
        .order("id").range(de, de + 499).throwOnError();
      for (const t of data) if (t.despesa_id) ligados.add(t.despesa_id);
      if (data.length < 500) break;
    }
    for (const id of ligados) {
      for (const membro of notasPorDespesa.get(id)?.todosIds ?? [id]) idsJaVinculados.add(membro);
    }
    const vistas = new Set<string>();
    for (const d of despesasCandidatas) {
      const nota = notasPorDespesa.get(d.id);
      const data = nota?.conjunto ? nota.data : d.data;
      if (d.conta_bancaria_id !== contaId || data < inicio || data > fim) continue;
      if (ligados.has(d.id) || (nota && (vistas.has(nota.chave) || nota.todosIds.some(m => ligados.has(m))))) continue;
      if (nota) vistas.add(nota.chave);
      semDebito.push({ ...d, data, valor: nota?.total ?? d.valor });
    }
  }
  const jaMostrada = new Set<string>();
  const candidatasDisponiveis = (despesasCandidatas ?? [])
    .filter((d) => !idsJaVinculados.has(d.id))
    .flatMap((d) => {
      const nota = notasPorDespesa.get(d.id);
      if (!nota) return [d];
      if (jaMostrada.has(nota.chave)) return [];
      jaMostrada.add(nota.chave);
      return [{ ...d, pagamentoConjunto: nota.conjunto, data: nota.data, valor: nota.total, descricao: `${nota.descricao}${d.descricao ? ` (ex.: ${d.descricao})` : ""}` }];
    });

  const listaCompleta = Boolean(transacoes?.length && transacoes.length === extrato.total_transacoes);
  const ignoradas = (transacoes ?? []).filter(t => t.status === "ignorado").length;
  const completo = podeConferir && listaCompleta && !semDebito.length && transacoes!.every(t => t.status === "conciliado");
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <Link href="/dashboard/conciliacao" className="text-xs font-bold text-brand-gray-500 hover:text-brand-black">
            ← Voltar
          </Link>
          <h1 className="mt-1 text-xl font-black text-brand-black">
            {conta?.nome ?? "Extrato"}
            {extrato.periodo_inicio && extrato.periodo_fim && (
              <span className="ml-2 text-sm font-semibold text-brand-gray-500">
                {formatDataBrasil(extrato.periodo_inicio)} a {formatDataBrasil(extrato.periodo_fim)}
              </span>
            )}
          </h1>
          <p className="mt-1 text-xs text-brand-gray-500">
            Enviado em {formatDataHoraBrasil(extrato.created_at)}
            {extrato.created_by ? ` por ${extrato.created_by}` : ""}
          </p>
        </div>
      </div>
      {extrato.status === "concluido" && (
        <section className={`rounded-card border-l-4 p-4 shadow-card ${completo ? "border-emerald-700 bg-emerald-50 text-emerald-900" : "border-amber-600 bg-amber-50 text-amber-950"}`}>
          <h2 className="text-xl font-black">{completo ? "✓ 100% conciliado" : !podeConferir || !listaCompleta ? "Conferência incompleta" : pendentes.length || entradasPendentes.length || semDebito.length ? "Conciliação com pendências" : "Extrato com movimentos ignorados"}</h2>
          <p className="mt-1 text-sm">{completo ? "Todas as movimentações estão conciliadas nos dois sentidos para esta conta e período." : `Banco: ${pendentes.length + entradasPendentes.length} pendente(s) · Oryon Cash: ${podeConferir ? semDebito.length + " sem débito vinculado" : "não conferido"} · Ignorados: ${ignoradas}`}</p>
        </section>
      )}

      {extrato.status === "erro" && (
        <div className="rounded-card border border-status-danger/30 bg-status-danger/10 p-5 text-sm text-brand-gray-700 shadow-card">
          <p className="font-semibold text-brand-black">Falha ao processar este extrato</p>
          <p className="mt-1">{extrato.erro}</p>
        </div>
      )}

      {extrato.status === "processando" && (
        <div className="rounded-card border border-status-warning/30 bg-status-warning/10 p-5 text-sm text-brand-gray-700 shadow-card">
          Ainda processando — se ficar muito tempo assim, o processamento pode ter caído (extrato
          muito grande). Exclua e tente enviar de novo em partes menores.
        </div>
      )}

      {podeConferir && (
        <details className="rounded-card bg-white p-4 shadow-card">
          <summary className="cursor-pointer font-bold">
            Oryon Cash → banco: {semDebito.length} lançamento(s) sem débito vinculado · {formatBRL(semDebito.reduce((s, d) => s + d.valor, 0))}
          </summary>
          <p className="my-3 text-sm">Despesas desta conta no período do extrato. Um item aqui não significa pagamento ausente: pode faltar o vínculo, ou o pagamento pode estar em outro período ainda não importado. Despesas sem conta informada não entram nesta conferência.</p>
          {semDebito.map(d => <div key={d.id} className="flex flex-wrap gap-3 border-t py-2 text-sm">
            <span>{formatDataBrasil(d.data)}</span><strong>{formatBRL(d.valor)}</strong>
            <span>{[d.fornecedores?.nome, d.descricao, d.obras?.nome].filter(Boolean).join(" · ")}</span>
            <Link className="text-brand-red underline" href={`/dashboard/despesas?data=${d.data}`}>Ver lançamentos do dia</Link>
          </div>)}
        </details>
      )}
      {entradasPendentes.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-status-danger/30 bg-status-danger/10 p-4 text-sm text-brand-gray-700 shadow-card">
          <p>
            <strong className="text-brand-black">{entradasPendentes.length} entrada(s) sem classificação</strong>, somando{" "}
            <strong className="text-brand-black">{formatBRL(totalEntradasPendentes)}</strong>. Toque em <strong>Classificar</strong> para dizer se é
            venda (de qual cliente e casa), aporte de sócio, rendimento ou outra.
          </p>
          <Link
            href={filtro === "pendente" ? `/dashboard/conciliacao/${extrato.id}` : `/dashboard/conciliacao/${extrato.id}?filtro=pendente`}
            className="text-xs font-bold text-brand-red hover:underline"
          >
            {filtro === "pendente" ? "Ver todas as transações" : "Ver só o que falta classificar"}
          </Link>
        </div>
      )}

      {pendentes.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-status-danger/30 bg-status-danger/10 p-4 text-sm text-brand-gray-700 shadow-card">
          <p>
            <strong className="text-brand-black">{pendentes.length} pagamento(s) sem lançamento</strong> no app, somando{" "}
            <strong className="text-brand-black">{formatBRL(totalPendente)}</strong>.
          </p>
          <div className="flex items-center gap-4">
            <form action={reconciliarExtratoAction}>
              <input type="hidden" name="extrato_id" value={extrato.id} />
              <SubmitButton className="text-xs font-bold text-brand-black hover:underline" pendingText="Conferindo…">
                Conciliar novamente
              </SubmitButton>
            </form>
          <Link
            href={filtro === "pendente" ? `/dashboard/conciliacao/${extrato.id}` : `/dashboard/conciliacao/${extrato.id}?filtro=pendente`}
            className="text-xs font-bold text-brand-red hover:underline"
          >
            {filtro === "pendente" ? "Ver todas as transações" : "Ver só os sem lançamento"}
          </Link>
          </div>
        </div>
      )}

      {vinculosPorValor.size > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-status-warning/30 bg-status-warning/10 p-4 text-sm text-brand-gray-700 shadow-card">
          <p>
            <strong className="text-brand-black">{vinculosPorValor.size} pagamento(s) têm lançamento de mesmo valor com data diferente</strong>
            {" "}(lançados dias depois). Aceite pra vincular e acertar a data do lançamento pela data do pagamento no banco.
          </p>
          <form action={aceitarTodasSugestoesAction}>
            <input type="hidden" name="extrato_id" value={extrato.id} />
            <SubmitButton className="rounded-brand-sm bg-brand-black px-3 py-2 text-xs font-bold text-white" pendingText="Vinculando…">
              Aceitar todas e acertar as datas
            </SubmitButton>
          </form>
        </div>
      )}

      {transacoesVisiveis.length > 0 && (
        <div className="md:overflow-hidden rounded-card border border-black/5 bg-white shadow-card">
          <table className="block w-full text-sm md:table">
            <thead className="hidden bg-brand-gray-100 text-left text-[11px] font-bold uppercase tracking-wide text-brand-gray-500 md:table-header-group">
              <tr>
                <th className="px-4 py-3">Data</th>
                <th className="px-4 py-3">Descrição</th>
                <th className="px-4 py-3 text-right">Valor</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Lançamento vinculado</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="block divide-y-0 md:table-row-group md:divide-y md:divide-black/5">
              {transacoesVisiveis.map((t) => {
                const statusInfo = STATUS_LABEL[t.status] ?? STATUS_LABEL.pendente;
                const despesa = (
                  t as {
                    despesas?: {
                      id: string;
                      descricao: string | null;
                      valor: number;
                      data: string;
                      obras?: { nome: string } | null;
                      categorias?: { nome: string } | null;
                    } | null;
                  }
                ).despesas;
                const classe = ehClassificacao(t.classificacao) ? t.classificacao : null;
                const parcela = (
                  t as {
                    parcelas_venda?: { numero: number; tipo: string; vendas?: { cliente_nome: string; unidade: string | null } | null } | null;
                  }
                ).parcelas_venda;
                const parcelasSugeridas =
                  t.tipo === "credito" && !classe && t.status === "pendente"
                    ? sugerirParcelas({ valor: t.valor, data: t.data, descricao: t.descricao }, vendasEParcelas.parcelasAbertas).map((p) => p.id)
                    : [];

                return (
                  <tr
                    key={t.id}
                    className="mb-3 block rounded-card border border-black/5 p-4 shadow-sm last:mb-0 md:mb-0 md:table-row md:rounded-none md:border-0 md:p-0 md:shadow-none md:align-top"
                  >
                    <td className="mb-1 block w-full text-xs text-brand-gray-600 md:mb-0 md:table-cell md:whitespace-nowrap md:px-4 md:py-3 md:text-sm">
                      {formatDataBrasil(t.data)}
                    </td>
                    <td className="mb-1 block w-full text-brand-black md:mb-0 md:table-cell md:px-4 md:py-3">
                      {t.descricao ?? "—"}
                    </td>
                    <td
                      className={`mb-2 block w-full font-bold md:mb-0 md:table-cell md:whitespace-nowrap md:px-4 md:py-3 md:text-right ${
                        t.tipo === "credito" ? "text-status-success" : "text-brand-black"
                      }`}
                    >
                      {t.tipo === "credito" ? "+" : "-"} {formatBRL(t.valor)}
                    </td>
                    <td className="mb-2 block w-full md:mb-0 md:table-cell md:whitespace-nowrap md:px-4 md:py-3">
                      {t.status === "conciliado" ? (
                        <span className="inline-block rounded-full bg-emerald-700 px-3 py-1 text-xs font-bold text-white">✓ Conciliado</span>
                      ) : classe ? (
                        <span
                          className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                            t.tipo === "credito" ? "bg-status-success/15 text-status-success" : "bg-status-info/15 text-status-info"
                          }`}
                        >
                          {rotuloCurto(classe)}
                        </span>
                      ) : t.tipo === "credito" && t.status === "pendente" ? (
                        <span className="rounded-full bg-status-danger/15 px-2.5 py-1 text-[11px] font-bold text-status-danger">Sem classificação</span>
                      ) : (
                        <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${statusInfo.classe}`}>{statusInfo.texto}</span>
                      )}
                    </td>
                    <td className="mb-2 block w-full border-t border-black/5 pt-2 text-xs text-brand-gray-600 md:mb-0 md:border-0 md:pt-0 md:table-cell md:px-4 md:py-3">
                      {classe && !despesa ? (
                        <div className="flex flex-col gap-0.5">
                          <p className="font-semibold text-brand-black">{rotuloCurto(classe)}</p>
                          {parcela?.vendas && (
                            <p>
                              {parcela.vendas.cliente_nome}
                              {parcela.vendas.unidade ? ` · ${parcela.vendas.unidade}` : ""} ·{" "}
                              {parcela.tipo === "outra" ? "pagamento avulso" : parcela.numero === 0 ? "entrada" : `parcela ${parcela.numero}`}
                            </p>
                          )}
                          {t.observacao && <p className="text-brand-gray-500">{t.observacao}</p>}
                        </div>
                      ) : despesa ? (
                        <div className="flex items-start gap-2.5">
                          <IconeNome nomes={[despesa.descricao, despesa.categorias?.nome]} tamanho={32} />
                          <div className="min-w-0">
                          <p className="font-semibold text-brand-black">
                            {formatBRL(notasPorDespesa.get(despesa.id)?.total ?? despesa.valor)}
                          </p>
                          {notasPorDespesa.get(despesa.id) && (
                            <p className="font-semibold text-brand-red">
                              🧾 {notasPorDespesa.get(despesa.id)!.descricao}
                            </p>
                          )}
                          <p>
                            {despesa.obras?.nome ?? "—"} · {despesa.categorias?.nome ?? "—"}
                          </p>
                          {despesa.descricao && <p className="text-brand-gray-500">{despesa.descricao}</p>}
                          </div>
                        </div>
                      ) : vinculosPorValor.get(t.id) ? (
                        <div className="flex flex-col gap-1">
                          <p className="font-semibold text-status-warning">Possível lançamento (data diferente)</p>
                          <p>
                            {vinculosPorValor.get(t.id)!.despesaData.split("-").reverse().join("/")} · {formatBRL(vinculosPorValor.get(t.id)!.despesaValor)}{vinculosPorValor.get(t.id)!.itens > 1 ? ` · nota com ${vinculosPorValor.get(t.id)!.itens} itens` : ""}
                            {vinculosPorValor.get(t.id)!.despesaDescricao ? ` · ${vinculosPorValor.get(t.id)!.despesaDescricao}` : ""}
                          </p>
                          <div className="flex flex-wrap gap-x-3 gap-y-1">
                            {["sim", "nao"].map((ajustar) => (
                              <form key={ajustar} action={aceitarVinculoAction}>
                                <input type="hidden" name="transacao_id" value={t.id} />
                                <input type="hidden" name="despesa_id" value={vinculosPorValor.get(t.id)!.despesaId} />
                                <input type="hidden" name="extrato_id" value={extrato.id} />
                                <input type="hidden" name="ajustar_data" value={ajustar} />
                                <button type="submit" className="font-bold text-brand-red hover:underline">
                                  {ajustar === "sim" ? "Vincular e acertar a data" : "Só vincular"}
                                </button>
                              </form>
                            ))}
                          </div>
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="block w-full border-t border-black/5 pt-2 text-right md:table-cell md:whitespace-nowrap md:border-0 md:px-4 md:py-3 md:pt-0">
                      {t.status === "conciliado" ? (
                        <form action={desvincularTransacaoAction}>
                          <input type="hidden" name="transacao_id" value={t.id} />
                          <input type="hidden" name="extrato_id" value={extrato.id} />
                          <button type="submit" className="text-xs font-bold text-brand-gray-500 hover:text-brand-red">
                            Desvincular
                          </button>
                        </form>
                      ) : t.tipo === "credito" ? (
                        <ClassificarEntradaModal
                          transacaoId={t.id}
                          extratoId={extrato.id}
                          tipo="credito"
                          valor={t.valor}
                          data={t.data}
                          descricao={t.descricao}
                          vendas={vendasEParcelas.vendas}
                          parcelasAbertas={vendasEParcelas.parcelasAbertas}
                          parcelasSugeridas={parcelasSugeridas}
                          obras={obras ?? []}
                        />
                      ) : t.tipo === "debito" ? (
                        <div className="flex items-center justify-end gap-2">
                        <ClassificarEntradaModal
                          transacaoId={t.id}
                          extratoId={extrato.id}
                          tipo="debito"
                          valor={t.valor}
                          data={t.data}
                          descricao={t.descricao}
                          vendas={[]}
                          parcelasAbertas={[]}
                          parcelasSugeridas={[]}
                          obras={[]}
                        />
                        <RevisaoTransacaoModal
                          transacaoId={t.id}
                          extratoId={extrato.id}
                          contaBancariaId={extrato.conta_bancaria_id}
                          transacaoValor={t.valor}
                          transacaoData={t.data}
                          transacaoDescricao={t.descricao}
                          despesasCandidatas={candidatasDisponiveis}
                          obras={obras ?? []}
                          categorias={categorias ?? []}
                          sugestao={sugestoes.get(t.id) ?? null}
                        />
                        </div>
                      ) : (
                        <span className="text-xs text-brand-gray-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
