import { NextRequest, NextResponse } from "next/server";
import { lerLinkDePastaZip } from "@/lib/arquivos/linkAssinado";
import { montarZip, nomeDoZip, planoDaPasta } from "@/lib/arquivos/pastaZip";
import { ehArea, rotuloDaArea } from "@/lib/arquivos/tipos";

export const maxDuration = 60;

/** Link temporario assinado (enviado pelo bot): entrega uma pasta inteira, ou uma parte dela, num ZIP. */
export async function GET(request: NextRequest) {
  const p = request.nextUrl.searchParams;
  const pedido = lerLinkDePastaZip(p.get("d"), p.get("exp"), p.get("sig"));
  if (!pedido || !ehArea(pedido.a)) return NextResponse.json({ error: "Link inválido ou expirado" }, { status: 403 });

  const filtro = { area: pedido.a, obraId: pedido.o, pasta: pedido.p, tipo: pedido.t };
  const plano = await planoDaPasta(filtro, pedido.m);
  const parte = plano.partes[pedido.n];
  if (!parte) return NextResponse.json({ error: "Essa pasta não tem mais arquivos nessa parte" }, { status: 404 });

  try {
    const zip = await montarZip(parte);
    const nomeDaPasta = parte[0].obras?.nome ?? parte[0].pasta ?? rotuloDaArea(pedido.a);
    const nome = nomeDoZip(pedido.t ? `${nomeDaPasta} ${pedido.t}` : nomeDaPasta, pedido.n, plano.partes.length);
    return new Response(new Uint8Array(zip), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Length": String(zip.length),
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(nome)}`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("Erro ao montar o ZIP da pasta:", error);
    return NextResponse.json({ error: "Não consegui montar o ZIP" }, { status: 502 });
  }
}
