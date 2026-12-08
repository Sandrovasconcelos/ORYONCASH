import type { createClient } from "@/lib/supabase/server";

export async function desvincularAnexo(db: Awaited<ReturnType<typeof createClient>>, despesaId: string, anexoId: string) {
  const { data: arquivo } = await db.from("despesa_comprovantes")
    .delete().eq("id", anexoId).eq("despesa_id", despesaId).select("*").maybeSingle().throwOnError();
  if (!arquivo) return null;

  // O WhatsApp reaproveita o mesmo objeto para os itens de uma nota (até em
  // rascunhos ainda não confirmados). O vínculo pode sair, o objeto não.
  // Só uploads com caminho exclusivo criado pelo próprio formulário são
  // candidatos à remoção física. Erro ou dúvida na contagem preserva o arquivo.
  if (arquivo.origem === "dashboard" && arquivo.storage_bucket === "comprovantes" &&
      arquivo.storage_path.startsWith(`dashboard/${despesaId}/`)) {
    const { count, error } = await db.from("despesa_comprovantes")
      .select("id", { count: "exact", head: true })
      .eq("storage_bucket", arquivo.storage_bucket).eq("storage_path", arquivo.storage_path);
    if (!error && count === 0) {
      await db.storage.from(arquivo.storage_bucket).remove([arquivo.storage_path]);
    }
  }
  return arquivo;
}
