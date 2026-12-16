import type { createAdminClient } from "@/lib/supabase/admin";
import { dividirEmLotes } from "@/lib/supabase/emLotes";

type Arquivo = { storage_bucket: string; storage_path: string; url: string | null };
type Storage = ReturnType<typeof createAdminClient>["storage"];

// Apenas nesta chamada. Nunca reutilizar links entre usuários ou prazos.
export async function assinarArquivos(storage: Storage, arquivos: Arquivo[], segundos: number) {
  const buckets = new Map<string, Map<string, Arquivo[]>>();
  for (const arquivo of arquivos) {
    const caminhos = buckets.get(arquivo.storage_bucket) ?? new Map<string, Arquivo[]>();
    buckets.set(arquivo.storage_bucket, caminhos);
    const refs = caminhos.get(arquivo.storage_path) ?? [];
    refs.push(arquivo);
    caminhos.set(arquivo.storage_path, refs);
  }

  await Promise.all([...buckets].map(async ([nome, caminhos]) => {
    const bucket = storage.from(nome);
    function atribuir(path: string, url: string | null) {
      for (const arquivo of caminhos.get(path) ?? []) arquivo.url = url;
    }
    for (const lote of dividirEmLotes([...caminhos.keys()])) {
      const pendentes = new Set(lote);
      if (lote.length > 1) {
        const { data } = await bucket.createSignedUrls(lote, segundos);
        // A ordem da resposta pode mudar. Só aceitar caminhos deste lote.
        for (const item of data ?? []) {
          if (item.path && item.signedUrl && !item.error && pendentes.delete(item.path)) {
            atribuir(item.path, item.signedUrl);
          }
        }
      }
      // Caminho único ou falha parcial do Storage. Uma tentativa por arquivo.
      await Promise.all([...pendentes].map(async path => {
        const { data } = await bucket.createSignedUrl(path, segundos);
        atribuir(path, data?.signedUrl ?? null);
      }));
    }
  }));
}
