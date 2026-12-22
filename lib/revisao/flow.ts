import { sendWhatsAppMessage } from "@/lib/whatsapp/graph";
import { pendente, grupos, type Revisao, type Plano } from "./modelo";
import { duvidas } from "./guiada";
export const TAMANHO_LOTE = 14;
const op = (a: { nome: string }[]) =>
  a.map((c, p) => ({ id: String(p + 1), title: c.nome.slice(0, 30) }));
export async function formulario(to: string, r: Revisao, resumo?: string) {
  const data = {
    alvo: [
      ...(resumo ? [] : [{ id: "todos", title: "Todos os itens" }]),
      ...grupos(r).flatMap((g, i) =>
        resumo && !pendente(r, r.itens[g.itens[0] - 1])
          ? []
          : [
              {
                id: String(i + 1),
                title: `G${i + 1} · ${g.itens.length} · ${g.nome}`.slice(0, 30),
              },
            ],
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
        text:
          resumo ??
          "Ajuste um grupo ou a nota inteira. A confirmação será aqui na conversa.",
      },
      action: {
        name: "flow",
        parameters: {
          flow_message_version: "3",
          flow_token: resumo ? "grupo:" + r.versao : r.versao,
          flow_id: process.env.WHATSAPP_REVISAO_FLOW_ID,
          flow_cta: resumo ? "Revisar no WhatsApp" : "Corrigir nota",
          flow_action: "navigate",
          flow_action_payload: { screen: "REVISAO", data },
        },
      },
    },
  });
}
export function lerFormulario(r: Revisao, json: string): Plano {
  const f = JSON.parse(json);
  if (f.flow_token === "lote:" + r.versao) return lerLote(r, f);
  const grupo = f.flow_token === "grupo:" + r.versao;
  if (!grupo && f.flow_token !== r.versao) throw Error();
  if (grupo) {
    const g = grupos(r)[Number(f.alvo) - 1];
    if (
      !g ||
      !pendente(r, r.itens[g.itens[0] - 1]) ||
      (f.obra && Number(f.obra) !== r.obra) ||
      (Number(f.conta) && Number(f.conta) !== r.conta)
    )
      throw Error();
  }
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

export async function formularioLote(to: string, r: Revisao, text: string) {
  const fila = duvidas(r);
  const data: Record<string, unknown> = {
    categorias: op(r.categorias),
    etapas: op(r.etapas),
  };
  for (let i = 0; i < TAMANHO_LOTE; i++) {
    const g = fila[i],
      item = g && r.itens[g.itens[0] - 1];
    data["mostrar" + i] = !!g;
    data["pedir" + i] = !!item && !r.categorias[item.categoria - 1];
    data["titulo" + i] = g
      ? `${r.lote ? "Nota " + item.nota + " · " : ""}${g.nome.slice(0, 50)} · ${g.itens.length === 1 ? "item" : "itens"} ${g.itens.slice(0, 5).join(", ")}${g.itens.length > 5 ? "… (" + g.itens.length + " no total)" : ""}`
      : "—";
  }
  await sendWhatsAppMessage({
    to,
    type: "interactive",
    interactive: {
      type: "flow",
      body: { text },
      action: {
        name: "flow",
        parameters: {
          flow_message_version: "3",
          flow_token: "lote:" + r.versao,
          flow_id: process.env.WHATSAPP_LOTE_FLOW_ID,
          flow_cta: "Revisar no WhatsApp",
          flow_action: "navigate",
          flow_action_payload: { screen: "LOTE", data },
        },
      },
    },
  });
}
function lerLote(r: Revisao, f: Record<string, unknown>): Plano {
  const fila = duvidas(r).slice(0, TAMANHO_LOTE);
  const mudancas: Plano["mudancas"] = [];
  for (const [k, v] of Object.entries(f)) {
    if (k === "flow_token" || v == null || v === "") continue;
    if (
      !/^[ce](0|[1-9]\d*)$/.test(k) ||
      !fila[Number(k.slice(1))] ||
      typeof v !== "string" ||
      !/^\d+$/.test(v) ||
      Number(v) < 1
    )
      throw Error();
  }
  for (const [i, g] of fila.entries()) {
    const categoria = Number(f["c" + i]) || undefined,
      etapa = Number(f["e" + i]) || undefined;
    if (!categoria && !etapa) continue;
    const atual = r.itens[g.itens[0] - 1].categoria;
    if (
      (categoria && r.categorias[atual - 1]) ||
      !r.categorias[(categoria ?? atual) - 1] ||
      (etapa && !r.etapas[etapa - 1])
    )
      throw Error();
    mudancas.push({ itens: g.itens, categoria, etapa });
  }
  if (!mudancas.length) throw Error();
  return { mudancas };
}
