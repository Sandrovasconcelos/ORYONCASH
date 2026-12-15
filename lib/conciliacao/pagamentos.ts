import { createAdminClient } from "@/lib/supabase/admin";
import { carregarNotas } from "@/lib/despesas/notas";

/** A tela de despesas agrupa por NOTA; o banco agrupa por PAGAMENTO. */
export type GrupoBanco = {
  chave: string; membros: string[]; todosIds: string[]; total: number; data: string;
  conjunto: boolean; descricao: string;
};
type Cabecalho = { id: string; valor_pago: number; data_pagamento: string };
type Item = { id: string; lote_pagamento_id: string | null; deleted_at: string | null };
type Candidata = { id: string; data: string; valor: number; descricao?: string | null };
type Janela = { inicio: string; fim: string; conta?: string };

function lotes(ids: string[]) {
  const unicos = [...new Set(ids)];
  return Array.from({ length: Math.ceil(unicos.length / 100) }, (_, i) => unicos.slice(i * 100, i * 100 + 100));
}
// Permite publicar o código antes da migração sem derrubar a conciliação legada.
function semMigracao(codigo: string) {
  return ["42703", "42P01", "PGRST204", "PGRST205"].includes(codigo);
}

export function indexarPagamentos(cabecalhos: Cabecalho[], itens: Item[]) {
  const mapa = new Map<string, GrupoBanco>();
  const porLote = new Map<string, Item[]>();
  for (const item of itens) {
    if (!item.lote_pagamento_id) continue;
    const lista = porLote.get(item.lote_pagamento_id) ?? [];
    lista.push(item);
    porLote.set(item.lote_pagamento_id, lista);
  }
  for (const cab of cabecalhos) {
    const registros = porLote.get(cab.id) ?? [];
    const ativos = registros.filter(i => !i.deleted_at).map(i => i.id).sort();
    if (!ativos.length) continue;
    const grupo = { chave: cab.id, membros: ativos, todosIds: registros.map(i => i.id),
      total: cab.valor_pago, data: cab.data_pagamento, conjunto: true, descricao: "Pagamento conjunto de notas" };
    // Um vínculo bancário anterior pode apontar para um item agora na lixeira.
    for (const id of grupo.todosIds) mapa.set(id, grupo);
  }
  return mapa;
}

export async function carregarGruposBanco(ids: string[], janela?: Janela) {
  const banco = createAdminClient();
  const cabecalhos = new Map<string, Cabecalho>();
  const chaves = new Set<string>();
  for (const parte of lotes(ids)) {
    const { data, error } = await banco.from("despesas").select("lote_pagamento_id")
      .in("id", parte).not("lote_pagamento_id", "is", null);
    if (error) { if (semMigracao(error.code)) break; throw error; }
    for (const row of data) if (row.lote_pagamento_id) chaves.add(row.lote_pagamento_id);
  }
  for (const parte of lotes([...chaves])) {
    const {data} = await banco.from("whatsapp_lotes_pagamento").select("id,valor_pago,data_pagamento")
      .in("id", parte).throwOnError();
    for (const row of data) cabecalhos.set(row.id, row);
  }
  // As notas podem ter sido emitidas meses antes do Pix.
  if (janela) {
    for (let offset = 0; ; offset += 500) {
      let q = banco.from("whatsapp_lotes_pagamento").select("id,valor_pago,data_pagamento")
        .gte("data_pagamento", janela.inicio).lte("data_pagamento", janela.fim);
      if (janela.conta) q = q.eq("conta_bancaria_id", janela.conta);
      const { data, error } = await q.order("id").range(offset, offset + 499);
      if (error) { if (semMigracao(error.code)) break; throw error; }
      for (const row of data) cabecalhos.set(row.id, row);
      if (data.length < 500) break;
    }
  }
  const itens: Item[] = [];
  for (const parte of lotes([...cabecalhos.keys()])) {
    for (let offset = 0; ; offset += 500) {
      const {data} = await banco.from("despesas").select("id,lote_pagamento_id,deleted_at")
        .in("lote_pagamento_id", parte).order("id").range(offset, offset + 499).throwOnError();
      itens.push(...data);
      if (data.length < 500) break;
    }
  }
  const mapa = indexarPagamentos([...cabecalhos.values()], itens);
  const legado = await carregarNotas([...new Set(ids)].filter(id => !mapa.has(id)));
  for (const [id, g] of legado) mapa.set(id, { ...g, todosIds: g.membros, conjunto: false,
    descricao: g.membros.length === 1 ? "Nota com ajuste" : `Nota com ${g.membros.length} itens` });
  return mapa;
}

export async function candidatasPorPagamento(despesas: Candidata[], janela: Janela) {
  const mapa = await carregarGruposBanco(despesas.map(d => d.id), janela);
  const grupos = new Map([...mapa.values()].map(g => [g.chave, g]));
  return [...despesas.filter(d => !mapa.has(d.id)).map(d => ({ ...d, descricao: d.descricao ?? null, membros: [d.id] })),
    ...[...grupos.values()].map(g => ({ id: g.membros[0], data: g.data, valor: g.total, descricao: g.descricao, membros: g.membros }))];
}

export async function expandirPagamentos(ids: string[]) {
  const todos = new Set(ids);
  const mapa = await carregarGruposBanco(ids);
  for (const g of new Set(mapa.values())) for (const id of g.todosIds) todos.add(id);
  return todos;
}
