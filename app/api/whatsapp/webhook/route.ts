import { NextRequest, NextResponse } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { verifyWebhookSignature, isAllowedNumber } from "@/lib/whatsapp/verify";
import { parseIncomingMessages } from "@/lib/whatsapp/parse";
import { handleIncomingMessage } from "@/lib/conversation/engine";
import { excedeuLimiteDeTaxa } from "@/lib/whatsapp/rateLimit";
import { registrarEventosMeta } from "@/lib/whatsapp/registrarEventosMeta";
import { filaWhatsapp, processarEntrega } from "@/lib/whatsapp/fila";

// O lease da fila dura 90s, superior a toda a execução (incluindo mídia/IA).
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const mode = params.get("hub.mode");
  const token = params.get("hub.verify_token");
  const challenge = params.get("hub.challenge");

  if (mode === "subscribe" && token === process.env.WHATSAPP_VERIFY_TOKEN) {
    return new NextResponse(challenge, { status: 200 });
  }

  return new NextResponse("Forbidden", { status: 403 });
}

export async function POST(request: NextRequest) {
  const inicio = Date.now();
  const rawBody = await request.text();
  const signature = request.headers.get("x-hub-signature-256");

  if (!verifyWebhookSignature(rawBody, signature)) {
    return new NextResponse("Invalid signature", { status: 401 });
  }

  try {
    const payload: unknown = JSON.parse(rawBody);
    const mensagens = parseIncomingMessages(payload);
    // Eventos de conta / entrega não alimentam a máquina de estados.
    // A fila é obrigatória para mensagens. Nunca recuar para dedup em memória.
    if (mensagens.length) {
      const resultado = await processarEntrega(mensagens, filaWhatsapp(),
        async m => {
          if (!(await isAllowedNumber(m.from, true))) return false;
          return await excedeuLimiteDeTaxa(m.from) ? "adiar" : true;
        },
        handleIncomingMessage,
        () => Date.now() - inicio < 12_000,
      );
      if (resultado === "repetir") return NextResponse.json({ ok: false }, {
        status: 503, headers: { "Retry-After": "5" },
      });
    }
    await registrarEventosMeta(payload);
  } catch (error) {
    console.error("Falha na entrega do WhatsApp; verificar fila/migrações.");
    Sentry.captureException(error);
    return NextResponse.json({ ok: false }, { status: 503, headers: { "Retry-After": "5" } });
  }

  return NextResponse.json({ ok: true });
}
