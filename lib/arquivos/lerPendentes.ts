import { createAdminClient } from "@/lib/supabase/admin";
import { baixarDoDrive, BUCKET_DRIVE } from "@/lib/google/drive";
import { classificarArquivo } from "@/lib/gemini/classificarArquivo";
import { hojeNoBrasil } from "@/lib/conversation/queries";

const LIMITE_LEITURA_BYTES = 12 * 1024 * 1024;
const ORCAMENTO_MS = 35_000;

const legivel = (mime: string | null) => !!mime && (mime === "application/pdf" || mime.startsWith("image/"));

/**
 * Arquivos enviados pelo painel nao passam pela IA na hora (o envio vai direto do navegador pro Drive).
 * Aqui eles sao lidos em segundo plano: o que a IA enxerga no documento vira texto de busca, pra
 * "manda o registro da casa 7" achar mesmo que a palavra so apareca dentro do documento.
 *
 * `texto_busca` vazio ("") quer dizer "ja tentei" (formato que a IA nao le, grande demais ou sem resultado):
 * so null entra na fila. Le poucos por vez (cada leitura leva ~10 s) e para quando o orcamento de tempo acaba.
 */
export async function lerArquivosPendentes(): Promise<{ lidos: number; ignorados: number }> {
  const inicio = Date.now();
  const admin = createAdminClient();
  const { data: fila, error } = await admin
    .from("arquivos")
    .select("id, nome, nome_arquivo, mime_type, tamanho_bytes, storage_bucket, storage_path, descricao")
    .is("texto_busca", null)
    .eq("origem", "dashboard")
    .order("created_at", { ascending: false })
    .limit(20);
  if (error || !fila?.length) return { lidos: 0, ignorados: 0 };

  const mime = (m: string | null) => (m ?? "").split(";")[0].trim().toLowerCase();
  const naoLe = fila.filter((a) => !legivel(mime(a.mime_type)) || (a.tamanho_bytes ?? 0) > LIMITE_LEITURA_BYTES);
  if (naoLe.length > 0) {
    await admin
      .from("arquivos")
      .update({ texto_busca: "" })
      .in("id", naoLe.map((a) => a.id));
  }

  let lidos = 0;
  for (const a of fila.filter((x) => !naoLe.includes(x))) {
    if (Date.now() - inicio > ORCAMENTO_MS) break;
    try {
      let buffer: Buffer;
      if (a.storage_bucket === BUCKET_DRIVE) {
        buffer = Buffer.from(await (await baixarDoDrive(a.storage_path)).arrayBuffer());
      } else {
        const baixado = await admin.storage.from(a.storage_bucket).download(a.storage_path);
        if (baixado.error || !baixado.data) throw new Error(baixado.error?.message ?? "sem dados");
        buffer = Buffer.from(await baixado.data.arrayBuffer());
      }
      const leitura = await classificarArquivo({
        buffer,
        mimeType: mime(a.mime_type),
        legenda: a.nome,
        nomeArquivo: a.nome_arquivo,
        obras: [],
        hoje: hojeNoBrasil(),
      });
      await admin
        .from("arquivos")
        .update({ texto_busca: leitura?.textoBusca ?? "", ...(a.descricao ? {} : { descricao: leitura?.resumo ?? null }) })
        .eq("id", a.id);
      lidos += 1;
    } catch (error) {
      // Deixa na fila (texto_busca continua null) pra tentar na proxima rodada.
      console.error("Erro ao ler arquivo pendente:", a.id, error);
    }
  }
  return { lidos, ignorados: naoLe.length };
}
