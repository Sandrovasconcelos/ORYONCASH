import { sendWhatsAppMessage } from "./graph";
import { ehTelegram } from "@/lib/telegram/ids";
import { botoesDeListaNumerada, extrairItensNumerados } from "@/lib/telegram/interativo";
import { enviarListaNumerada } from "./listaNumerada";
import {
  sendTelegramText,
  sendTelegramDocument,
  sendTelegramList,
  sendTelegramButtons,
} from "@/lib/telegram/messages";

function truncate(text: string, max: number) {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export type ListRow = { id: string; title: string; description?: string };
export type ListSection = { title?: string; rows: ListRow[] };

/**
 * Manda um texto. Por padrao, uma lista numerada dentro do texto vira botoes ou lista nativa
 * ("Ver opcoes"). Com `listaEmTexto`, a lista segue como texto puro numerado no WhatsApp
 * (a pessoa responde com o numero ou o nome) - usado em categorias e etapas, que sao muitas.
 */
export async function sendText(to: string, body: string, opcoes: { listaEmTexto?: boolean } = {}) {
  if (ehTelegram(to)) return sendTelegramText(to, body);

  if (opcoes.listaEmTexto) {
    return sendWhatsAppMessage({
      to,
      type: "text",
      text: { body },
    });
  }

  // Lista numerada curta (2-3 opcoes pequenas) vira botoes.
  const curta = botoesDeListaNumerada(body);
  if (curta) return sendButtons(to, curta.corpo, curta.botoes);

  // Demais listas numeradas: lista nativa paginada (Ver mais / Anterior).
  const itens = extrairItensNumerados(body);
  if (itens.length >= 2) return enviarListaNumerada(to, body, itens);

  return sendWhatsAppMessage({
    to,
    type: "text",
    text: { body },
  });
}

/** Manda um documento (PDF, etc.) por link publico/assinado. Precisa de uma URL acessivel sem login. */
export async function sendDocument(to: string, link: string, filename: string, caption?: string) {
  if (ehTelegram(to)) return sendTelegramDocument(to, link, filename, caption);
  return sendWhatsAppMessage({
    to,
    type: "document",
    document: { link, filename, caption },
  });
}

export async function sendList(
  to: string,
  opts: {
    headerText?: string;
    bodyText: string;
    buttonText: string;
    sections: ListSection[];
  }
) {
  if (ehTelegram(to)) return sendTelegramList(to, opts);
  return sendWhatsAppMessage({
    to,
    type: "interactive",
    interactive: {
      type: "list",
      header: opts.headerText
        ? { type: "text", text: truncate(opts.headerText, 60) }
        : undefined,
      body: { text: truncate(opts.bodyText, 1024) },
      action: {
        button: truncate(opts.buttonText, 20),
        sections: opts.sections.map((section) => ({
          title: section.title ? truncate(section.title, 24) : undefined,
          rows: section.rows.map((row) => ({
            id: row.id,
            title: truncate(row.title, 24),
            description: row.description
              ? truncate(row.description, 72)
              : undefined,
          })),
        })),
      },
    },
  });
}

export async function sendButtons(
  to: string,
  bodyText: string,
  buttons: { id: string; title: string }[]
) {
  if (ehTelegram(to)) return sendTelegramButtons(to, bodyText, buttons);
  return sendWhatsAppMessage({
    to,
    type: "interactive",
    interactive: {
      type: "button",
      body: { text: truncate(bodyText, 1024) },
      action: {
        buttons: buttons.slice(0, 3).map((button) => ({
          type: "reply",
          reply: { id: button.id, title: truncate(button.title, 20) },
        })),
      },
    },
  });
}
