import { createAdminClient } from "@/lib/supabase/admin";
import { extractBankStatement } from "@/lib/gemini/extractBankStatement";
import { casarTransacoes } from "@/lib/conciliacao/matching";
import { ehMovimentoFinanceiro } from "@/lib/conciliacao/classificar";
import { classificarAutomaticamente } from "@/lib/caixa/auto";
import { aplicarRegrasDeIgnorar } from "@/lib/conciliacao/regras";
import { candidatasPorPagamento, expandirPagamentos } from "./pagamentos";

const JANELA_BUSCA_DESPESA_DIAS = 3;

function subtrairDias(dataISO: string, dias: number): string {
  const data = new Date(`${dataISO}T00:00:00Z`);
  data.setUTCDate(data.getUTCDate() - dias);
  return data.toISOString().slice(0, 10);
}

function somarDias(dataISO: string, dias: number): string {
  const data = new Date(`${dataISO}T00:00:00Z`);
  data.setUTCDate(data.getUTCDate() + dias);
  return data.toISOString().slice(0, 10);
}

/**
 * Extratos de periodos que se sobrepoem (ex: parcial do dia 27 e o mes inteiro)
 * duplicariam as mesmas transacoes. Compara por data + valor + tipo (a
 * descricao muda de um formato de extrato pra outro) contando repeticoes:
 * se o extrato anterior ja tem 6 PIX de R$ 3.690 no dia, so entram os que
 * passarem de 6.
 */
async function descartarJaImportadas<T extends { data: string; valor: number; tipo: string }>(
  contaBancariaId: string | null,
  extratoIdAtual: string,
  transacoes: T[]
): Promise<T[]> {
  if (!contaBancariaId || transacoes.length === 0) return transacoes;
  const supabase = createAdminClient();
  const datas = transacoes.map((t) => t.data).sort();
  const { data: existentes } = await supabase
    .from("extrato_transacoes")
    .select("data, valor, tipo, extratos_bancarios!inner(conta_bancaria_id)")
    .eq("extratos_bancarios.conta_bancaria_id", contaBancariaId)
    .neq("extrato_id", extratoIdAtual)
    .gte("data", datas[0])
    .lte("data", datas[datas.length - 1])
    .limit(5000);
  if (!existentes || existentes.length === 0) return transacoes;

  const chave = (t: { data: string; valor: number; tipo: string }) => `${t.data}|${Math.round(t.valor * 100)}|${t.tipo}`;
  const jaTem = new Map<string, number>();
  for (const e of existentes) jaTem.set(chave(e), (jaTem.get(chave(e)) ?? 0) + 1);

  return transacoes.filter((t) => {
    const k = chave(t);
    const restante = jaTem.get(k) ?? 0;
    if (restante > 0) {
      jaTem.set(k, restante - 1);
      return false;
    }
    return true;
  });
}

/**
 * Baixa o arquivo do extrato ja enviado pro Storage, extrai as transacoes
 * via Gemini, grava tudo e tenta casar automaticamente com despesas
 * existentes da mesma conta. Roda de forma sincrona dentro da server action
 * de upload (pode levar dezenas de segundos com um extrato grande de
 * varias paginas).
 */
export async function processarExtrato(extratoId: string): Promise<void> {
  const supabase = createAdminClient();
  const { data: extrato, error: erroExtrato } = await supabase
    .from("extratos_bancarios")
    .select("*")
    .eq("id", extratoId)
    .single();

  if (erroExtrato || !extrato) return;

  try {
    const { data: arquivo, error: erroDownload } = await supabase.storage
      .from(extrato.storage_bucket)
      .download(extrato.storage_path);
    if (erroDownload || !arquivo) throw erroDownload ?? new Error("Arquivo não encontrado no Storage.");

    const buffer = Buffer.from(await arquivo.arrayBuffer());
    const lidas = await extractBankStatement(buffer, arquivo.type || "application/pdf");
    // Linhas de saldo/total podem escapar com valor zero.
    const validas = lidas.filter((t) => t.valor > 0);
    const transacoesExtraidas = await descartarJaImportadas(extrato.conta_bancaria_id, extratoId, validas);

    if (transacoesExtraidas.length === 0) {
      await supabase
        .from("extratos_bancarios")
        .update({
          status: "erro",
          erro:
            validas.length > 0
              ? "Todas as transações desse arquivo já estavam em outro extrato desta conta (períodos repetidos)."
              : "Não foi possível identificar nenhuma transação no arquivo.",
        })
        .eq("id", extratoId);
      return;
    }

    const { data: transacoesInseridas, error: erroInsert } = await supabase
      .from("extrato_transacoes")
      .insert(
        transacoesExtraidas.map((t) => {
          // Resgate, rendimento e aplicacao se reconhecem pelo texto. O resto das
          // entradas (venda, aporte...) fica pendente ate o dono classificar.
          const auto = classificarAutomaticamente(t.descricao, t.tipo);
          const financeiro = t.tipo === "debito" && ehMovimentoFinanceiro(t.descricao);
          return {
            extrato_id: extratoId,
            data: t.data,
            descricao: t.descricao,
            valor: t.valor,
            tipo: t.tipo,
            classificacao: auto,
            observacao: auto === "outra_saida" ? "Tarifa de Pix" : null,
            status:
              t.tipo === "credito"
                ? auto
                  ? ("conciliado" as const)
                  : ("pendente" as const)
                : auto === "outra_saida" ? ("conciliado" as const) : auto || financeiro
                  ? ("ignorado" as const)
                  : ("pendente" as const),
          };
        })
      )
      .select("id, data, valor, tipo, status");

    if (erroInsert || !transacoesInseridas) throw erroInsert ?? new Error("Falha ao gravar transações.");

    // Regras aprendidas (ex: "sempre ignorar transferencia pra mim mesmo").
    await aplicarRegrasDeIgnorar(extratoId);

    const datas = transacoesExtraidas.map((t) => t.data).sort();
    const periodoInicio = datas[0];
    const periodoFim = datas[datas.length - 1];

    const totalConciliadas = extrato.conta_bancaria_id
      ? await conciliarAutomaticamente({
          contaBancariaId: extrato.conta_bancaria_id,
          periodoInicio,
          periodoFim,
          transacoes: transacoesInseridas.filter(t => t.status === "pendente"),
        })
      : 0;

    await supabase
      .from("extratos_bancarios")
      .update({
        status: "concluido",
        periodo_inicio: extrato.periodo_inicio ?? periodoInicio,
        periodo_fim: extrato.periodo_fim ?? periodoFim,
        total_transacoes: transacoesInseridas.length,
        total_conciliadas: totalConciliadas + transacoesInseridas.filter(t => t.status === "conciliado").length,
      })
      .eq("id", extratoId);
  } catch (error) {
    await supabase
      .from("extratos_bancarios")
      .update({
        status: "erro",
        erro: error instanceof Error ? error.message : "Erro desconhecido ao processar o extrato.",
      })
      .eq("id", extratoId);
    throw error;
  }
}

/**
 * Extrato enviado por cima de um periodo que ja estava em outro extrato da
 * mesma conta (versao anterior do app, ou arquivo reenviado) traz as mesmas
 * transacoes de novo - o pagamento ja conciliado la aparecia aqui como "sem
 * lancamento". Remove desta lista as que ja existem em extratos mais antigos
 * (mesma data, valor e tipo, contando repeticoes). So mexe em pendentes e
 * ignoradas: o que ja foi conciliado nunca e apagado.
 */
async function removerDuplicadasDeExtratosAnteriores(extratoId: string, contaBancariaId: string | null): Promise<number> {
  if (!contaBancariaId) return 0;
  const supabase = createAdminClient();

  const { data: atual } = await supabase.from("extratos_bancarios").select("created_at").eq("id", extratoId).maybeSingle();
  const { data: minhas } = await supabase
    .from("extrato_transacoes")
    .select("id, data, valor, tipo, status")
    .eq("extrato_id", extratoId)
    .limit(5000);
  if (!atual || !minhas || minhas.length === 0) return 0;

  const { data: anteriores } = await supabase
    .from("extrato_transacoes")
    .select("data, valor, tipo, extratos_bancarios!inner(conta_bancaria_id, created_at)")
    .eq("extratos_bancarios.conta_bancaria_id", contaBancariaId)
    .lt("extratos_bancarios.created_at", atual.created_at)
    .neq("extrato_id", extratoId)
    .limit(5000);
  if (!anteriores || anteriores.length === 0) return 0;

  const chave = (t: { data: string; valor: number; tipo: string }) => `${t.data}|${Math.round(t.valor * 100)}|${t.tipo}`;
  const jaTem = new Map<string, number>();
  for (const t of anteriores) jaTem.set(chave(t), (jaTem.get(chave(t)) ?? 0) + 1);

  const remover: string[] = [];
  for (const t of minhas) {
    if (t.status === "conciliado") continue;
    const k = chave(t);
    const restante = jaTem.get(k) ?? 0;
    if (restante > 0) {
      jaTem.set(k, restante - 1);
      remover.push(t.id);
    }
  }
  if (remover.length === 0) return 0;

  await supabase.from("extrato_transacoes").delete().in("id", remover);
  const [{ count: total }, { count: conciliadas }] = await Promise.all([
    supabase.from("extrato_transacoes").select("id", { count: "exact", head: true }).eq("extrato_id", extratoId),
    supabase
      .from("extrato_transacoes")
      .select("id", { count: "exact", head: true })
      .eq("extrato_id", extratoId)
      .eq("status", "conciliado"),
  ]);
  await supabase
    .from("extratos_bancarios")
    .update({ total_transacoes: total ?? 0, total_conciliadas: conciliadas ?? 0 })
    .eq("id", extratoId);
  return remover.length;
}

/**
 * Roda o casamento de novo so nas transacoes que continuam sem lancamento.
 * Serve porque o lancamento costuma ser feito DEPOIS de o extrato ser enviado
 * (o extrato de agosto so era conciliado no upload e nunca mais).
 */
export async function reconciliarExtrato(extratoId: string): Promise<number> {
  const supabase = createAdminClient();
  const { data: extrato } = await supabase
    .from("extratos_bancarios")
    .select("conta_bancaria_id")
    .eq("id", extratoId)
    .maybeSingle();
  if (!extrato?.conta_bancaria_id) return 0;

  await removerDuplicadasDeExtratosAnteriores(extratoId, extrato.conta_bancaria_id);
  const { data: semClasse, error: erroLeitura } = await supabase.from("extrato_transacoes")
    .select("id, descricao, tipo").eq("extrato_id", extratoId).eq("status", "pendente")
    .is("classificacao", null).is("despesa_id", null);
  if (erroLeitura) throw erroLeitura;
  let automaticas = 0;
  for (const classe of ["resgate", "outra_saida"] as const) {
    const ids = (semClasse ?? []).filter(t => classificarAutomaticamente(t.descricao, t.tipo) === classe).map(t => t.id);
    if (ids.length) await supabase.from("extrato_transacoes").update({
      classificacao: classe, status: "conciliado", observacao: classe === "outra_saida" ? "Tarifa de Pix" : null,
    }).eq("status", "pendente").is("classificacao", null).is("despesa_id", null).in("id", ids).throwOnError();
    automaticas += ids.length;
  }
  await aplicarRegrasDeIgnorar(extratoId);

  const { data: pendentes } = await supabase
    .from("extrato_transacoes")
    .select("id, data, valor, tipo")
    .eq("extrato_id", extratoId)
    .eq("status", "pendente")
    .eq("tipo", "debito");
  if (!pendentes || pendentes.length === 0) {
    if (automaticas) await atualizarTotaisDoExtrato(extratoId);
    return automaticas;
  }

  const datas = pendentes.map((t) => t.data).sort();
  const novas = await conciliarAutomaticamente({
    contaBancariaId: extrato.conta_bancaria_id,
    periodoInicio: datas[0],
    periodoFim: datas[datas.length - 1],
    transacoes: pendentes,
  });

  if (novas + automaticas > 0) {
    const { count } = await supabase
      .from("extrato_transacoes")
      .select("id", { count: "exact", head: true })
      .eq("extrato_id", extratoId)
      .eq("status", "conciliado");
    await supabase.from("extratos_bancarios").update({ total_conciliadas: count ?? 0 }).eq("id", extratoId);
  }
  return novas + automaticas;
}

/** Reconcilia todos os extratos concluidos (usado pelo lembrete diario). */
export async function reconciliarTodosOsExtratos(): Promise<number> {
  const { data } = await createAdminClient().from("extratos_bancarios").select("id").eq("status", "concluido");
  let total = 0;
  for (const e of data ?? []) total += await reconciliarExtrato(e.id).catch(() => 0);
  return total;
}

async function conciliarAutomaticamente(input: {
  contaBancariaId: string;
  periodoInicio: string;
  periodoFim: string;
  transacoes: { id: string; data: string; valor: number; tipo: "debito" | "credito" }[];
}): Promise<number> {
  const supabase = createAdminClient();

  // Inclui despesas sem conta bancaria definida - a maioria dos
  // lancamentos (WhatsApp, e boa parte do dashboard) nunca preenche esse
  // campo, entao exigir a mesma conta do extrato deixava o casamento
  // automatico praticamente sempre vazio.
  const { data: despesasCandidatas } = await supabase
    .from("despesas")
    .select("id, data, valor, descricao")
    .or(`conta_bancaria_id.eq.${input.contaBancariaId},conta_bancaria_id.is.null`)
    .is("deleted_at", null)
    .gte("data", subtrairDias(input.periodoInicio, JANELA_BUSCA_DESPESA_DIAS))
    .lte("data", somarDias(input.periodoFim, JANELA_BUSCA_DESPESA_DIAS));

  const { data: jaVinculadas } = await supabase
    .from("extrato_transacoes")
    .select("despesa_id")
    .not("despesa_id", "is", null);
  // Uma nota com varios itens e UM pagamento no banco: os itens viram uma
  // candidata com o valor somado, e se um item ja foi ligado a nota toda esta.
  const idsJaVinculados = await expandirPagamentos(
    (jaVinculadas ?? []).map((v) => v.despesa_id).filter((id): id is string => Boolean(id))
  );

  const candidatas = await candidatasPorPagamento(despesasCandidatas ?? [], {
    inicio: subtrairDias(input.periodoInicio, JANELA_BUSCA_DESPESA_DIAS),
    fim: somarDias(input.periodoFim, JANELA_BUSCA_DESPESA_DIAS), conta: input.contaBancariaId,
  });
  const despesasDisponiveis = candidatas.filter((c) => !c.membros.some((m) => idsJaVinculados.has(m)));

  const casamentos = casarTransacoes(input.transacoes, despesasDisponiveis);
  if (casamentos.size === 0) return 0;

  let confirmados = 0;
  for (const [transacaoId, despesaId] of casamentos) {
    const { data, error } = await supabase
      .from("extrato_transacoes")
      .update({ despesa_id: despesaId, status: "conciliado" })
      .eq("id", transacaoId).eq("status", "pendente").select("id").maybeSingle();
    if (error?.code === "23505") continue; // Outro extrato já vinculou o pagamento.
    if (error) throw error;
    if (data) confirmados++;
  }

  return confirmados;
}

/** Transacao de debito ainda sem lancamento (null se ja foi resolvida ou nao existe). */
export async function buscarTransacaoPendente(id: string) {
  const { data } = await createAdminClient()
    .from("extrato_transacoes")
    .select("id, extrato_id, data, descricao, valor, tipo, status")
    .eq("id", id)
    .maybeSingle();
  return data && data.status === "pendente" && data.tipo === "debito" ? data : null;
}

/** Liga a transacao ao lancamento e atualiza os totais do extrato. */
export async function vincularTransacaoADespesa(transacaoId: string, despesaId: string): Promise<void> {
  const supabase = createAdminClient();
  const { data: transacao } = await supabase
    .from("extrato_transacoes")
    .update({ despesa_id: despesaId, status: "conciliado" })
    .eq("id", transacaoId)
    .eq("status", "pendente")
    .select("extrato_id")
    .single().throwOnError();
  await atualizarTotaisDoExtrato(transacao.extrato_id);
}

/** Descarta a transacao (nao e despesa de obra). */
export async function ignorarTransacao(transacaoId: string): Promise<void> {
  const supabase = createAdminClient();
  const { data: transacao } = await supabase
    .from("extrato_transacoes")
    .update({ status: "ignorado", despesa_id: null })
    .eq("id", transacaoId)
    .select("extrato_id")
    .maybeSingle();
  if (transacao) await atualizarTotaisDoExtrato(transacao.extrato_id);
}

async function atualizarTotaisDoExtrato(extratoId: string): Promise<void> {
  const supabase = createAdminClient();
  const [{ count: total }, { count: conciliadas }] = await Promise.all([
    supabase.from("extrato_transacoes").select("id", { count: "exact", head: true }).eq("extrato_id", extratoId),
    supabase
      .from("extrato_transacoes")
      .select("id", { count: "exact", head: true })
      .eq("extrato_id", extratoId)
      .eq("status", "conciliado"),
  ]);
  await supabase
    .from("extratos_bancarios")
    .update({ total_transacoes: total ?? 0, total_conciliadas: conciliadas ?? 0 })
    .eq("id", extratoId);
}
