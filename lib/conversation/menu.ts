import { ehTelegram } from "@/lib/telegram/ids";
import { sendText, sendList } from "@/lib/whatsapp/messages";
import { MENU_IDS } from "./states";

export async function sendMenuPrincipal(to: string, ...avisos: string[]) {
  const pergunta = "O que você quer fazer agora?";
  const corpo = [...avisos, pergunta].join("\n\n");
  // O corpo interativo tem limite de 1024. Não truncar uma confirmação.
  const juntar = !ehTelegram(to) && corpo.length <= 1024;
  if (!juntar) {
    for (const aviso of avisos) await sendText(to, aviso);
  }
  await sendList(to, {
    headerText: "🏠 Menu Principal",
    bodyText: juntar ? corpo : pergunta,
    buttonText: "📋 Ver opções",
    sections: [
      {
        rows: [
          {
            id: MENU_IDS.REGISTRAR_DESPESA,
            title: "💸 Registrar despesa",
            description: "Enviar nota, comprovante, texto ou áudio",
          },
          {
            id: MENU_IDS.CADASTRAR_OBRA,
            title: "🏗️ Cadastrar obra",
            description: "Adicionar um novo projeto",
          },
          {
            id: MENU_IDS.CADASTRAR_MATERIAL,
            title: "📦 Cadastrar material",
            description: "Adicionar item ao catálogo",
          },
          {
            id: MENU_IDS.CADASTRAR_FORNECEDOR,
            title: "🏢 Cadastrar fornecedor",
            description: "Adicionar loja, prestador ou empresa",
          },
          {
            id: MENU_IDS.CONTA_A_PAGAR,
            title: "📅 Conta a pagar",
            description: "Cadastrar boleto/conta com vencimento futuro",
          },
          {
            id: MENU_IDS.VER_RESUMO,
            title: "📊 Ver resumo",
            description: "Orçamento x gasto de uma obra",
          },
          {
            id: MENU_IDS.CORRIGIR_LANCAMENTO,
            title: "✏️ Corrigir lançamento",
            description: "Editar ou excluir uma despesa",
          },
          {
            id: MENU_IDS.REMOVER_CADASTRO,
            title: "🗑️ Remover cadastro",
            description: "Enviar obra, material ou fornecedor para remoção",
          },
          {
            id: MENU_IDS.CONCILIACAO,
            title: "🏦 Conciliação",
            description: "Pagamentos do banco sem lançamento e envio de extrato",
          },
          {
            id: MENU_IDS.RELATORIO,
            title: "📄 Relatório",
            description: "Gerar e receber o PDF de despesas por aqui",
          },
        ],
      },
    ],
  });
}
