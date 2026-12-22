import { grupos, pendente, type Revisao, type Plano } from "./modelo";

export function duvidas(r: Revisao) {
  return grupos(r).filter((g) => pendente(r, r.itens[g.itens[0] - 1]));
}
export const botao = (r: Revisao, cmd: string, title: string) => ({
  id: `rev:${r.versao}:${cmd}`,
  title,
});
export function escolhaAntiga(r: Revisao, cmd: string): Plano | undefined {
  const [, pos, pag, escolha] = cmd.split("-");
  const fila = duvidas(r),
    g = fila[Number(pos)];
  if (!g) return;
  const item = r.itens[g.itens[0] - 1];
  const c = r.categorias[item.categoria - 1];
  const opcoes = c ? r.etapas : r.categorias;
  const offset = 7 * Number(pag);
  if (escolha) {
    const n = Number(escolha);
    if (!opcoes[n - 1] || n <= offset || n > offset + 7) return;
    return {
      mudancas: [{ itens: g.itens, ...(c ? { etapa: n } : { categoria: n }) }],
    };
  }
}
