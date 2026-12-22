import { sendWhatsAppMessage } from "@/lib/whatsapp/graph";
import { sendButtons, sendText } from "@/lib/whatsapp/messages";
import { grupos, pendente, type Revisao, type Plano } from "./modelo";

export function duvidas(r: Revisao) {
  return grupos(r).filter((g) => pendente(r, r.itens[g.itens[0] - 1]));
}
export const botao = (r: Revisao, cmd: string, title: string) => ({
  id: `rev:${r.versao}:${cmd}`,
  title,
});
export async function guiar(
  to: string,
  r: Revisao,
  cmd: string,
): Promise<Plano | undefined> {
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
  const acao = c ? "etapa" : "categoria";
  const id = (page: number) => `rev:${r.versao}:guia-${pos}-${page}`;
  const rows = opcoes.slice(offset, offset + 7).map((o, i) => ({
    id: id(Number(pag)) + "-" + (offset + i + 1),
    title: o.nome.slice(0, 24),
    ...(o.nome.length > 24 ? { description: o.nome.slice(0, 72) } : {}),
  }));
  if (offset) rows.push({ id: id(+pag - 1), title: "← Anteriores" });
  if (offset + 7 < opcoes.length)
    rows.push({ id: id(+pag + 1), title: "Mais opções →" });
  if (fila.length > 1)
    rows.push({
      id: `rev:${r.versao}:guia-${(+pos + 1) % fila.length}-0`,
      title: "Pular este grupo",
    });
  const nomes = [...new Set(g.itens.map((p) => r.itens[p - 1].descricao))].join(
    "\n",
  );
  const corpo = `${fila.length === 1 ? "Falta" : "Faltam"} ${fila.length} ${fila.length === 1 ? "grupo" : "grupos"} para revisar.\n*${nomes.slice(0, 400)}*\n${g.itens.length === 1 ? "Item" : "Itens"} ${g.itens.slice(0, 16).join(", ")}${g.itens.length > 16 ? "…" : ""}${c ? " · " + c.nome : ""}\n\n${c ? "Em qual etapa da obra foi usado esse produto?" : "Qual é a categoria desse produto?"}${g.itens.length > 1 ? "\nA escolha vale para as " + g.itens.length + " linhas acima." : ""}\n\nPara voltar, digite *resumo*.`;
  if (rows.length && opcoes.length)
    try {
      await sendWhatsAppMessage({
        to,
        type: "interactive",
        interactive: {
          type: "list",
          body: { text: corpo },
          action: { button: "Escolher " + acao, sections: [{ rows }] },
        },
      });
      return;
    } catch {
      /* A conversa continua mesmo sem listas interativas. */
    }
  await sendText(
    to,
    corpo + "\nVocê também pode enviar um áudio ou abrir o formulário.",
    { listaEmTexto: true },
  );
  await sendButtons(to, "Como prefere continuar?", [
    botao(r, "formulário", "Abrir formulário"),
    botao(r, "site", "Revisar no site"),
    botao(r, "resumo", "Voltar ao resumo"),
  ]);
}
