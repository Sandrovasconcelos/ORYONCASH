"use server";

import { revalidatePath } from "next/cache";
import { exigirEquipe } from "@/lib/portal/equipe";
import { LIMITE_EXCLUSAO } from "@/lib/despesas/selecao";

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// Nunca expandir os IDs aqui: selecionar um item da nota não autoriza remover os outros.
export async function enviarDespesasParaLixeira(ids: string[]) {
  const { db } = await exigirEquipe();
  if (!Array.isArray(ids) || !ids.length || ids.length > LIMITE_EXCLUSAO ||
      !ids.every(id => typeof id === "string" && UUID.test(id))) {
    return { concluido: false, removidos: [], mensagem: "Seleção inválida. Selecione de 1 a 1.000 itens por vez." };
  }
  const unicos = [...new Set(ids)];
  const { data: removidos, error } = await db.rpc("enviar_despesas_para_lixeira", { p_ids: unicos });
  if (error || !removidos) {
    return { concluido: false, removidos: [], mensagem: "Não foi possível confirmar a exclusão. Confira a Lixeira antes de tentar novamente." };
  }
  for (const rota of ["/dashboard", "/dashboard/despesas", "/dashboard/despesas/relatorio", "/dashboard/despesas/calendario", "/dashboard/lixeira", "/dashboard/atividades", "/dashboard/conciliacao"]) revalidatePath(rota);
  revalidatePath("/dashboard/conciliacao/[id]", "page");
  const resumo = removidos.length === 1 ? "1 item enviado à lixeira." : `${removidos.length} itens enviados à lixeira.`;
  const aviso = removidos.length !== unicos.length ? " Alguns itens já não estavam disponíveis." : "";
  return { concluido: true, removidos, mensagem: resumo + aviso };
}
