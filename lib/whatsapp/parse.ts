export type IncomingMedia = {
  id: string;
  mimeType: string;
  /** Texto que acompanhou a foto/documento (legenda). */
  legenda?: string;
  /** Nome do arquivo, quando o remetente mandou um documento. */
  nomeArquivo?: string;
};

export type IncomingMessage = {
  id: string | null;
  from: string;
  text: string | null;
  replyId: string | null;
  flow?: string;
  media: IncomingMedia | null;
};

type WebhookPayload = {
  entry?: {
    changes?: {
      value?: {
        messages?: {
          id?: string;
          from: string;
          type: string;
          text?: { body?: string };
          interactive?: {
            type: string;
            list_reply?: { id?: string };
            nfm_reply?: { response_json?: string };
            button_reply?: { id?: string };
          };
          image?: { id: string; mime_type: string; caption?: string };
          document?: { id: string; mime_type: string; caption?: string; filename?: string };
          audio?: { id: string; mime_type: string };
          video?: { id: string; mime_type: string; caption?: string };
        }[];
      };
    }[];
  }[];
};

type Entrada = NonNullable<WebhookPayload["entry"]>[number];
type Mudanca = NonNullable<Entrada["changes"]>[number];
type MensagemMeta = NonNullable<NonNullable<Mudanca["value"]>["messages"]>[number];

/** Ordem da entrega da Meta, incluindo todos os entries, changes e messages. */
export function parseIncomingMessages(payload: unknown): IncomingMessage[] {
  const saida: IncomingMessage[] = [];
  const entradas = (payload as WebhookPayload | null)?.entry;
  for (const entrada of Array.isArray(entradas) ? entradas : []) {
    for (const mudanca of Array.isArray(entrada?.changes) ? entrada.changes : []) {
      const lista = mudanca?.value?.messages;
      for (const mensagem of Array.isArray(lista) ? lista : []) {
        if (!mensagem || typeof mensagem.from !== "string" || !mensagem.from.trim()) {
          throw new Error("Mensagem da Meta sem remetente.");
        }
        saida.push(normalizar(mensagem));
      }
    }
  }
  return saida;
}

/** Compatibilidade com consumidores de uma única mensagem. */
export function parseIncomingMessage(payload: unknown): IncomingMessage | null {
  return parseIncomingMessages(payload)[0] ?? null;
}

function normalizar(message: MensagemMeta): IncomingMessage {

  const from: string = message.from;
  const id: string | null = message.id ?? null;

  if (message.type === "text") {
    return {
      id,
      from,
      text: message.text?.body?.trim() ?? null,
      replyId: null,
      media: null,
    };
  }

  if (message.type === "interactive") {
    const interactive = message.interactive;
    if (interactive?.type === "nfm_reply") return {id,from,text:null,replyId:"rev:flow",media:null,flow:interactive.nfm_reply?.response_json ?? ""};
    // Botao ou item de lista de uma lista numerada (n:<numero>) = a pessoa digitou o numero.
    const idDaResposta =
      interactive?.type === "list_reply"
        ? (interactive.list_reply?.id ?? null)
        : interactive?.type === "button_reply"
          ? (interactive.button_reply?.id ?? null)
          : null;
    if (idDaResposta !== null || interactive?.type === "list_reply" || interactive?.type === "button_reply") {
      if (idDaResposta?.startsWith("n:")) {
        return { id, from, text: idDaResposta.slice(2), replyId: null, media: null };
      }
      return { id, from, text: null, replyId: idDaResposta, media: null };
    }
  }

  if (message.type === "image" && message.image) {
    return {
      id,
      from,
      text: null,
      replyId: null,
      media: {
        id: message.image.id,
        mimeType: message.image.mime_type,
        ...(message.image.caption?.trim() ? { legenda: message.image.caption.trim() } : {}),
      },
    };
  }

  if (message.type === "document" && message.document) {
    return {
      id,
      from,
      text: null,
      replyId: null,
      media: {
        id: message.document.id,
        mimeType: message.document.mime_type,
        ...(message.document.caption?.trim() ? { legenda: message.document.caption.trim() } : {}),
        ...(message.document.filename ? { nomeArquivo: message.document.filename } : {}),
      },
    };
  }

  if (message.type === "video" && message.video) {
    return {
      id,
      from,
      text: null,
      replyId: null,
      media: {
        id: message.video.id,
        mimeType: message.video.mime_type,
        ...(message.video.caption?.trim() ? { legenda: message.video.caption.trim() } : {}),
      },
    };
  }

  if (message.type === "audio" && message.audio) {
    return {
      id,
      from,
      text: null,
      replyId: null,
      media: { id: message.audio.id, mimeType: message.audio.mime_type },
    };
  }

  return { id, from, text: null, replyId: null, media: null };
}
