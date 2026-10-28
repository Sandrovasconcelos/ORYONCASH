import JSZip from "jszip";
import { createAdminClient } from "@/lib/supabase/admin";
import { baixarDoDrive, BUCKET_DRIVE } from "@/lib/google/drive";
import { ehArea } from "./tipos";
import { nomeParaDownload } from "./nomes";
import { arquivoEstaNaPasta, nomesUnicos, repartirEmZips, type FiltroDePasta } from "./pastaPedido";

/** Limite por ZIP: o WhatsApp aceita documentos de ate 100 MB; o Telegram, por link, bem menos. */
export const LIMITE_ZIP_WHATSAPP = 70 * 1024 * 1024;
export const LIMITE_ZIP_TELEGRAM = 40 * 1024 * 1024;

export type ArquivoDoZip = {
  id: string;
  nome: string;
  nome_arquivo: string | null;
  mime_type: string | null;
  tipo: string;
  area: string;
  obra_id: string | null;
  pasta: string | null;
  tamanho_bytes: number | null;
  storage_bucket: string;
  storage_path: string;
  obras: { nome: string } | null;
};

const COLUNAS = "id, nome, nome_arquivo, mime_type, tipo, area, obra_id, pasta, tamanho_bytes, storage_bucket, storage_path, obras(nome)";

/** Arquivos de uma pasta (e subpasta/tipo, se o filtro tiver). */
export async function arquivosDaPasta(filtro: FiltroDePasta): Promise<ArquivoDoZip[]> {
  if (!ehArea(filtro.area)) return [];
  let consulta = createAdminClient().from("arquivos").select(COLUNAS).eq("area", filtro.area);
  if (filtro.obraId) consulta = consulta.eq("obra_id", filtro.obraId);
  const { data, error } = await consulta.limit(5000);
  if (error) {
    console.error("Erro ao listar a pasta:", error.message);
    return [];
  }
  return ((data ?? []) as unknown as ArquivoDoZip[]).filter((a) => arquivoEstaNaPasta({ ...a, area: filtro.area }, filtro));
}

/** Parte `n` (0, 1, ...) da pasta, ja repartida pelo limite de tamanho. */
export async function planoDaPasta(filtro: FiltroDePasta, limite: number) {
  const todos = await arquivosDaPasta(filtro);
  return { todos, ...repartirEmZips(todos, limite) };
}

const JA_COMPACTADOS = /^(image\/(jpeg|png|webp|heic|gif)|video\/|application\/(pdf|zip|x-zip-compressed)|application\/vnd\.openxmlformats)/i;

async function conteudoDoArquivo(a: ArquivoDoZip): Promise<Buffer> {
  if (a.storage_bucket === BUCKET_DRIVE) {
    const res = await baixarDoDrive(a.storage_path);
    return Buffer.from(await res.arrayBuffer());
  }
  const { data, error } = await createAdminClient().storage.from(a.storage_bucket).download(a.storage_path);
  if (error || !data) throw new Error(`Nao consegui ler ${a.nome}: ${error?.message ?? "sem dados"}`);
  return Buffer.from(await data.arrayBuffer());
}

/** Baixa varios arquivos ao mesmo tempo (poucos de cada vez, pra nao estourar a memoria). */
async function emLotes<T, R>(itens: T[], simultaneos: number, fazer: (item: T) => Promise<R>): Promise<R[]> {
  const resultados: R[] = new Array(itens.length);
  let proximo = 0;
  async function trabalhador() {
    while (proximo < itens.length) {
      const i = proximo++;
      resultados[i] = await fazer(itens[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(simultaneos, itens.length) }, trabalhador));
  return resultados;
}

/**
 * Monta o ZIP com os arquivos. Com mais de um tipo na lista, cada tipo vira uma subpasta dentro do ZIP.
 * Um arquivo que nao puder ser lido nao derruba o resto: entra um "LEIA-ME" avisando quais faltaram.
 */
export async function montarZip(arquivos: ArquivoDoZip[]): Promise<Buffer> {
  const comSubpastas = new Set(arquivos.map((a) => a.tipo)).size > 1;
  const nomes = nomesUnicos(arquivos.map((a) => `${comSubpastas ? `${a.tipo.replace(/[\\/:*?"<>|]+/g, "-")}/` : ""}${nomeParaDownload(a)}`));

  const lidos = await emLotes(arquivos, 4, async (a) => {
    try {
      return { buffer: await conteudoDoArquivo(a) };
    } catch (error) {
      console.error("Arquivo fora do ZIP:", error);
      return { buffer: null };
    }
  });

  const zip = new JSZip();
  const faltaram: string[] = [];
  arquivos.forEach((a, i) => {
    const buffer = lidos[i].buffer;
    if (!buffer) {
      faltaram.push(nomes[i]);
      return;
    }
    zip.file(nomes[i], buffer, { createFolders: false, compression: JA_COMPACTADOS.test(a.mime_type ?? "") ? "STORE" : "DEFLATE", compressionOptions: { level: 3 } });
  });
  if (faltaram.length > 0) {
    zip.file("LEIA-ME.txt", `Estes arquivos nao puderam ser incluidos (tente baixar pelo painel):\n\n${faltaram.join("\n")}\n`);
  }
  return zip.generateAsync({ type: "nodebuffer" });
}

/** Nome do .zip: "Villa Borghese.zip" ou "Villa Borghese - parte 2 de 3.zip". */
export function nomeDoZip(nomeDaPasta: string, parte: number, total: number): string {
  const base = nomeDaPasta.replace(/[\\/:*?"<>|›]+/g, "-").replace(/\s+/g, " ").trim().slice(0, 80) || "Arquivos";
  return total > 1 ? `${base} - parte ${parte + 1} de ${total}.zip` : `${base}.zip`;
}
