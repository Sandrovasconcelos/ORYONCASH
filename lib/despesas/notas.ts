import { createAdminClient } from "@/lib/supabase/admin";
import { todasPaginas } from "./todas-paginas";

/**
 * Uma nota com varios itens vira varias despesas (uma por item), todas ligadas
 * ao MESMO arquivo em despesa_comprovantes. O banco, porem, mostra um unico
 * pagamento com o total da nota - entao pra conciliar (e pra explicar a tela)
 * o app precisa enxergar o grupo inteiro: mesmo arquivo = mesma nota.
 */

export type GrupoNota = {
  chave: string;
  /** Todos os itens (despesas ativas) da nota, em ordem estavel. Cada um com o preco de tabela, igual na nota impressa. */
  membros: string[];
  /** Valores de tabela por item, inclusive os que estão fora da página. */
  valoresPorId: Record<string, number>;
  /** Soma dos itens JA DESCONTANDO o ajuste (valorDesconto), quando a nota tem um - e o que de fato foi pago. */
  total: number;
  /** Data do item mais antigo do grupo. */
  data: string;
  /** Desconto (positivo) ou acrescimo nao itemizado (negativo) identificado na nota, se houver. */
  valorDesconto: number | null;
  /** Soma dos itens antes do ajuste (= soma dos membros, preco de tabela) - so quando valorDesconto existe. */
  valorItensOriginal: number | null;
};

const LOTE = 120;

function emLotes<T>(itens: T[]): T[][] {
  const lotes: T[][] = [];
  for (let i = 0; i < itens.length; i += LOTE) lotes.push(itens.slice(i, i + LOTE));
  return lotes;
}

type LinhaComprovante = {
  despesa_id: string | null;
  tipo_documento: string;
  storage_bucket: string;
  storage_path: string;
  valor_desconto: number | null;
  valor_itens_original: number | null;
};

/**
 * Pra cada despesa de uma nota com 2+ itens ou ajuste documentado, devolve o grupo
 * (chave = arquivo compartilhado). Despesas sem grupo nao aparecem no mapa.
 */
export async function carregarNotas(despesaIds: string[], apenasAjustes = false): Promise<Map<string, GrupoNota>> {
  const resultado = new Map<string, GrupoNota>();
  if (despesaIds.length === 0) return resultado;
  const supabase = createAdminClient();

  // 1) arquivo de cada despesa: a nota (cobranca) vale mais que o comprovante de pagamento.
  const doMeuArquivo = new Map<string, string>();
  const descontoPorChave = new Map<string, { valorDesconto: number; valorItensOriginal: number }>();
  for (const lote of emLotes(despesaIds)) {
    const data = await todasPaginas((de, ate) => supabase
      .from("despesa_comprovantes")
      .select("despesa_id, tipo_documento, storage_bucket, storage_path, valor_desconto, valor_itens_original")
      .in("despesa_id", lote).order("id").range(de, ate));
    if (!data) return resultado;
    const porDespesa = new Map<string, LinhaComprovante[]>();
    for (const c of (data ?? []) as LinhaComprovante[]) {
      if (!c.despesa_id) continue;
      porDespesa.set(c.despesa_id, [...(porDespesa.get(c.despesa_id) ?? []), c]);
    }
    for (const [id, linhas] of porDespesa) {
      const escolhida =
        linhas.find((l) => l.tipo_documento === "documento_cobranca") ??
        linhas.find((l) => l.tipo_documento === "comprovante_pagamento");
      if (!escolhida) continue;
      const chave = `${escolhida.storage_bucket}/${escolhida.storage_path}`;
      doMeuArquivo.set(id, chave);
      if (escolhida.tipo_documento === "documento_cobranca" && escolhida.valor_desconto != null && escolhida.valor_itens_original != null) {
        descontoPorChave.set(chave, {
          valorDesconto: escolhida.valor_desconto,
          valorItensOriginal: escolhida.valor_itens_original,
        });
      }
    }
  }
  if (doMeuArquivo.size === 0) return resultado;

  // 2) todos os itens que dividem esses arquivos (mesmo fora da lista original).
  const chaves = apenasAjustes ? descontoPorChave.keys() : doMeuArquivo.values();
  const caminhos = [...new Set([...chaves].map((c) => c.slice(c.indexOf("/") + 1)))];
  const membrosPorChave = new Map<string, Set<string>>();
  for (const lote of emLotes(caminhos)) {
    const data = await todasPaginas((de, ate) => supabase
      .from("despesa_comprovantes")
      .select("despesa_id, storage_bucket, storage_path")
      .in("storage_path", lote).order("id").range(de, ate));
    if (!data) return resultado;
    for (const c of data) {
      if (!c.despesa_id) continue;
      const chave = `${c.storage_bucket}/${c.storage_path}`;
      const conjunto = membrosPorChave.get(chave) ?? new Set<string>();
      conjunto.add(c.despesa_id);
      membrosPorChave.set(chave, conjunto);
    }
  }

  // 3) so itens ativos contam; valor e data vem das despesas.
  const todosIds = [...new Set([...membrosPorChave.values()].flatMap((s) => [...s]))];
  const despesas = new Map<string, { valor: number; data: string }>();
  for (const lote of emLotes(todosIds)) {
    const { data, error } = await supabase.from("despesas").select("id, valor, data").in("id", lote).is("deleted_at", null);
    if (error) return resultado;
    for (const d of data ?? []) despesas.set(d.id, { valor: d.valor, data: d.data });
  }

  const grupos = new Map<string, GrupoNota>();
  for (const [chave, conjunto] of membrosPorChave) {
    const membros = [...conjunto].filter((id) => despesas.has(id)).sort();
    if (!membros.length) continue;
    const somaMembros = Math.round(membros.reduce((s, id) => s + despesas.get(id)!.valor, 0) * 100) / 100;
    const data = membros.map((id) => despesas.get(id)!.data).sort()[0];
    const ajuste = descontoPorChave.get(chave);
    // Não descontar de novo um valor já editado ou aplicar o ajuste inteiro
    // aos itens que sobraram depois de uma exclusão parcial.
    const desconto = ajuste && ajuste.valorDesconto !== 0 &&
      Math.round(ajuste.valorItensOriginal * 100) === Math.round(somaMembros * 100) &&
      ajuste.valorDesconto < somaMembros ? ajuste : null;
    if (!desconto && (membros.length === 1 || apenasAjustes)) continue;
    // Itens ficam a preco de tabela; o total do grupo (usado pra conciliar com
    // o banco) ja desconta o ajuste identificado na nota, se houver.
    const total = desconto ? Math.round((somaMembros - desconto.valorDesconto) * 100) / 100 : somaMembros;
    grupos.set(chave, {
      chave,
      membros,
      valoresPorId: Object.fromEntries(membros.map(id => [id, despesas.get(id)!.valor])),
      total,
      data,
      valorDesconto: desconto?.valorDesconto ?? null,
      valorItensOriginal: desconto?.valorItensOriginal ?? null,
    });
  }

  for (const [id, chave] of doMeuArquivo) {
    const grupo = grupos.get(chave);
    if (grupo && grupo.membros.includes(id)) resultado.set(id, grupo);
  }
  return resultado;
}

/** Valores de leitura, nunca de edição. O rateio é calculado sobre a nota
 * completa em ordem estável, antes de filtros e paginação. Arredondar o
 * acumulado evita perder ou duplicar centavos entre categorias. */
export function valoresLiquidos(notas: ReadonlyMap<string, GrupoNota>) {
  const valores = new Map<string, number>();
  for (const nota of new Set(notas.values())) {
    if (!nota.valorDesconto || !nota.valorItensOriginal) continue;
    const bruto = Math.round(nota.valorItensOriginal * 100);
    const total = Math.round(nota.total * 100);
    let acumulado = 0;
    let anterior = 0;
    for (const id of nota.membros) {
      acumulado += Math.round(nota.valoresPorId[id] * 100);
      const parcial = Math.round(acumulado * total / bruto);
      valores.set(id, (parcial - anterior) / 100);
      anterior = parcial;
    }
  }
  return valores;
}
