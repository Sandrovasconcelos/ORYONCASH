export type Opcao = { id: string; nome: string; usa_etapa?: boolean | null };
export type Linha = {
  descricao: string;
  valorTotal: number;
  nota: number;
  categoria: number;
  etapa: number;
};
export type Revisao = {
  versao: string;
  obra: number;
  conta: number;
  obras: Opcao[];
  contas: Opcao[];
  categorias: Opcao[];
  etapas: Opcao[];
  itens: Linha[];
  titulo: string;
  total: number;
  lote: boolean;
  acesso?: string;
  ate?: number;
  triagem?: boolean;
  parcial?: boolean;
};
export type Mudanca = { itens: number[]; categoria?: number; etapa?: number };
export type Plano = { mudancas: Mudanca[]; obra?: number; conta?: number };
export function pendente(r: Revisao, i: Linha) {
  return (
    !r.categorias[i.categoria - 1] ||
    (r.categorias[i.categoria - 1].usa_etapa !== false &&
      !r.etapas[i.etapa - 1])
  );
}
export function grupos(r: Revisao) {
  const mapa = new Map<
    string,
    { nome: string; itens: number[]; centavos: number }
  >();
  r.itens.forEach((i, p) => {
    const c = r.categorias[i.categoria - 1],
      e = r.etapas[i.etapa - 1];
    const nome =
      (c?.nome ?? "Sem categoria") +
      (c?.usa_etapa === false ? "" : " / " + (e?.nome ?? "Sem etapa"));
    const familia = pendente(r, i)
      ? (i.descricao
          .trim()
          .toUpperCase()
          .match(
            /^(ADITIVO PLASTIFICANTE|ARAME RECOZIDO|PREGO|ROLDANA POCO|DISCO DIAM|LUVA ALGODAO)\b/,
          )?.[1] ?? i.descricao.trim().toUpperCase())
      : "";
    const k = JSON.stringify([
      i.categoria,
      i.etapa,
      familia,
      familia ? i.nota : 0,
    ]);
    const g = mapa.get(k) ?? {
      nome: familia || nome,
      itens: [] as number[],
      centavos: 0,
    };
    g.itens.push(p + 1);
    g.centavos += Math.round(i.valorTotal * 100);
    mapa.set(k, g);
  });
  return [...mapa.values()];
}
export function indice(n: unknown, lista: unknown[]): n is number {
  return (
    typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= lista.length
  );
}
// Numeração externa começa em 1. Nunca aceitar descrições, preços ou IDs vindos do cliente.
export function aplicar(r: Revisao, plano: Plano): Revisao {
  if (!Array.isArray(plano?.mudancas) || plano.mudancas.length > r.itens.length)
    throw Error();
  const novos = r.itens.map((i) => ({ ...i })),
    vistos = new Set<number>();
  for (const m of plano.mudancas) {
    if (
      !Array.isArray(m.itens) ||
      !m.itens.length ||
      (!m.categoria && !m.etapa)
    )
      throw Error();
    if (
      (m.categoria != null && !indice(m.categoria, r.categorias)) ||
      (m.etapa != null && !indice(m.etapa, r.etapas))
    )
      throw Error();
    for (const p of m.itens) {
      if (!indice(p, novos) || vistos.has(p)) throw Error();
      vistos.add(p);
      const i = novos[p - 1];
      i.categoria = m.categoria ?? i.categoria;
      i.etapa =
        r.categorias[i.categoria - 1]?.usa_etapa === false
          ? 0
          : (m.etapa ?? i.etapa);
    }
  }
  if (plano.conta != null && !indice(plano.conta, r.contas)) throw Error();
  return { ...r, itens: novos, conta: plano.conta ?? r.conta };
}
