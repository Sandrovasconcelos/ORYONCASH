export const LIMITE_EXCLUSAO = 1000;

export function alternarItens(marcados: ReadonlySet<string>, ids: string[]) {
  const desmarcar = ids.every(id => marcados.has(id));
  const resultado = new Set(marcados);
  for (const id of ids) {
    if (desmarcar) resultado.delete(id);
    else resultado.add(id);
  }
  return resultado;
}

export function resumoDosItens(ids: Iterable<string>, valores: Record<string, number>) {
  const itens = [...new Set(ids)];
  const centavos = itens.reduce((soma, id) => soma + Math.round(valores[id] * 100), 0);
  return { quantidade: itens.length, valor: centavos / 100 };
}
