import { assinarArquivos } from "@/lib/despesas/links";
import { carregarNotas } from "@/lib/despesas/notas";
import type { createAdminClient } from "@/lib/supabase/admin";
import { consultarEmLotes } from "@/lib/supabase/emLotes";

type Cliente = ReturnType<typeof createAdminClient>;
type Documentos = {
  nota: string | null;
  comprovante: string | null;
  chaveNota?: string;
  chavePagamento?: string;
};

async function linksRelatorio(supabase: Cliente, ids: string[]) {
  const { data } = await consultarEmLotes(ids, lote =>
    supabase.from("despesa_comprovantes")
      .select("despesa_id, tipo_documento, storage_bucket, storage_path").in("despesa_id", lote)
  );
  const arquivos = data.filter(c => c.despesa_id).map(c => ({ ...c, url: null as string | null }));
  await assinarArquivos(supabase.storage, arquivos, 7 * 24 * 60 * 60);
  const documentos = new Map<string, Documentos>();
  for (const c of arquivos) {
    if (!c.despesa_id) continue;
    const atual: Documentos = documentos.get(c.despesa_id) ?? { nota: null, comprovante: null };
    const chave = c.storage_bucket + "/" + c.storage_path;
    // Para agrupar, manter o primeiro arquivo de cada tipo, mesmo sem link.
    if (c.tipo_documento === "comprovante_pagamento") {
      atual.chavePagamento ??= chave;
      atual.comprovante = c.url ?? atual.comprovante;
    } else {
      if (c.tipo_documento === "documento_cobranca") atual.chaveNota ??= chave;
      atual.nota = c.url ?? atual.nota;
    }
    documentos.set(c.despesa_id, atual);
  }
  return documentos;
}

export function documentosRelatorio(supabase: Cliente, ids: string[], apenasAjustes = false) {
  return Promise.all([linksRelatorio(supabase, ids), carregarNotas(ids, apenasAjustes)]);
}
