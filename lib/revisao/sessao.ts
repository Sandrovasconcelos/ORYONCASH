import { randomUUID, createHash } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Session } from "@/lib/whatsapp/session";
import type { Json } from "@/lib/database.types";
import type { Revisao } from "./modelo";
export const ESTADO = "revisao_nota";
export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export function renovar(r: Revisao): Revisao {
  return { ...r, versao: randomUUID(), acesso: undefined, ate: undefined };
}
// O navegador e a conversa podem modificar o mesmo rascunho simultaneamente.
export async function substituir(
  s: Session,
  estado: string,
  dados: Record<string, Json>,
) {
  const r = s.dados_coletados.revisao as unknown as Revisao;
  const db = createAdminClient();
  const { data } = await db
    .from("whatsapp_sessions")
    .update({
      estado_atual: estado,
      dados_coletados: dados,
      updated_at: new Date().toISOString(),
    })
    .eq("telefone", s.telefone)
    .eq("estado_atual", ESTADO)
    .eq("dados_coletados->revisao->>versao", r.versao)
    .eq("updated_at", s.updated_at ?? "")
    .select("telefone")
    .maybeSingle()
    .throwOnError();
  return !!data;
}
