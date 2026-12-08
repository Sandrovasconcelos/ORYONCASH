import type { Json } from "@/lib/database.types";
import { createAdminClient } from "@/lib/supabase/admin";

export type ArquivoLote = {
  hash: string; bucket: string; path: string; mimeType: string;
  mediaId?: string | null; nomeArquivo?: string | null; numeroDocumento?: string | null;
  contaOrigemBanco?: string | null; contaOrigemTitular?: string | null; contaOrigemDocumento?: string | null;
  contaOrigemAgencia?: string | null; contaOrigemNumero?: string | null; metodoPagamento?: string | null;
  valorDesconto?: number | null;
};
export type LoteNotasInput = {
  obraId: string; criadoPorTelefone: string; criadoPorNome: string | null; contaBancariaId?: string | null;
  motivoDiferenca?: string | null;
  pagamento: { arquivo: ArquivoLote; valor: number; data: string };
  notas: Array<{
    arquivo: ArquivoLote; fornecedorId?: string | null; data: string; valor: number;
    itens: Array<{
      descricao: string; valorTotal: number; quantidade?: number | null; valorUnitario?: number | null;
      categoriaId: string; etapaId?: string | null; materialId?: string | null;
    }>;
  }>;
};
export class LoteDuplicadoError extends Error {}
export class LoteValidacaoError extends Error {}

/** Chamado no fluxo individual para não relançar um arquivo já confirmado em lote. */
export async function documentoJaRegistradoEmLote(hash: string): Promise<boolean> {
  if (!/^[a-f0-9]{64}$/.test(hash)) throw new Error("Impressão do documento inválida.");
  const { data, error } = await createAdminClient().from("whatsapp_lote_documentos")
    .select("hash").eq("hash", hash).maybeSingle();
  if (error) throw new Error("Não foi possível conferir o histórico do documento.");
  return data !== null;
}

/** Único ponto de escrita do lote confirmado. Nunca cair em insert por item após falha da RPC. */
export async function registrarLoteNotas(input: LoteNotasInput): Promise<string[]> {
  const { data, error } = await createAdminClient().rpc("registrar_lote_notas_whatsapp", {
    p: input as Json,
  });
  if (error?.code === "P4201") throw new LoteDuplicadoError(error.message);
  if (error && (error.code === "P0001" || error.code.startsWith("22") || ["23502","23503","23514"].includes(error.code))) {
    throw new LoteValidacaoError(error.code === "P0001" ? error.message : "Alguns dados do lote são inválidos. Revise os valores e os cadastros.");
  }
  if (error) throw new Error(error.message);
  if (!Array.isArray(data) || data.length === 0) throw new Error("Registro do lote não confirmado.");
  return data;
}
