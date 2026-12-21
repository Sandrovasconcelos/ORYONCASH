import { sendWhatsAppMessage } from "@/lib/whatsapp/graph";
import { grupos, type Revisao, type Plano } from "./modelo";
export async function formulario(to: string, r: Revisao) {
  const op = (a: { nome: string }[]) =>
    a.map((c, p) => ({ id: String(p + 1), title: c.nome.slice(0, 30) }));
  const data = {
    alvo: [
      { id: "todos", title: "Todos os itens" },
      ...op(
        grupos(r).map((g, i) => ({
          nome: `G${i + 1} · ${g.itens.length} · ${g.nome}`,
        })),
      ),
    ],
    obra: op(r.obras),
    conta: r.contas.length
      ? op(r.contas)
      : [{ id: "0", title: "Sem conta cadastrada" }],
    categoria: op(r.categorias),
    etapa: r.etapas.length
      ? op(r.etapas)
      : [{ id: "0", title: "Sem etapas cadastradas" }],
  };
  await sendWhatsAppMessage({
    to,
    type: "interactive",
    interactive: {
      type: "flow",
      body: {
        text: "Ajuste um grupo ou a nota inteira. A confirmação será aqui na conversa.",
      },
      action: {
        name: "flow",
        parameters: {
          flow_message_version: "3",
          flow_token: r.versao,
          flow_id: process.env.WHATSAPP_REVISAO_FLOW_ID,
          flow_cta: "Corrigir nota",
          flow_action: "navigate",
          flow_action_payload: { screen: "REVISAO", data },
        },
      },
    },
  });
}
export function lerFormulario(r: Revisao, json: string): Plano {
  const f = JSON.parse(json);
  if (f.flow_token !== r.versao) throw Error();
  const itens =
    f.alvo === "todos"
      ? r.itens.map((_, p) => p + 1)
      : grupos(r)[Number(f.alvo) - 1]?.itens;
  const n = (v: unknown) => (v && v !== "0" ? Number(v) : undefined);
  return {
    obra: n(f.obra),
    conta: n(f.conta),
    mudancas:
      f.categoria || n(f.etapa)
        ? [{ itens, categoria: n(f.categoria), etapa: n(f.etapa) }]
        : [],
  };
}
