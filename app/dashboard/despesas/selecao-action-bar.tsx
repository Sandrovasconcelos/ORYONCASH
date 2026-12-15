"use client";

import { useSelecaoLancamentos } from "./selecao-context";
import { useState, useTransition } from "react";
import { AppModal } from "../app-modal";
import { enviarDespesasParaLixeira } from "./exclusao-em-lote";
import { LIMITE_EXCLUSAO, resumoDosItens } from "@/lib/despesas/selecao";
import { formatBRL } from "@/lib/conversation/format";

export function SelecaoActionBar({ valores }: { valores: Record<string, number> }) {
  const { selecionados, limpar, remover } = useSelecaoLancamentos();
  const [confirmacao, setConfirmacao] = useState<{ ids: string[]; valor: number } | null>(null);
  const [mensagem, setMensagem] = useState("");
  const [pendente, iniciar] = useTransition();
  const ids = Array.from(selecionados);
  const { valor } = resumoDosItens(ids, valores);
  const idsParam = ids.join(",");
  const fechar = () => { if (!pendente) setConfirmacao(null); };
  function confirmar() {
    if (!confirmacao || pendente) return;
    const idsConfirmados = confirmacao.ids;
    iniciar(async () => {
      try {
        const resposta = await enviarDespesasParaLixeira(idsConfirmados);
        if (resposta.concluido) remover(idsConfirmados);
        setMensagem(resposta.mensagem);
      } catch {
        setMensagem("Não foi possível confirmar a exclusão. Atualize a página e confira a Lixeira antes de tentar novamente.");
      } finally {
        setConfirmacao(null);
      }
    });
  }
  return (
    <>
    {(ids.length > 0 || mensagem) && <><div aria-hidden="true" className="h-48 sm:h-24" />
    <div className="oc-selection fixed inset-x-2 bottom-2 z-30 mx-auto flex max-w-3xl flex-wrap items-center justify-center gap-2 rounded-card border border-brand-gray-300/60 bg-brand-black px-3 py-3 text-white shadow-card md:bottom-5 md:w-fit md:px-5">
      {mensagem && <div role="status" className="flex w-full items-center justify-between gap-2 text-sm">{mensagem}
        <button aria-label="Fechar aviso" onClick={() => setMensagem("")} className="p-2">×</button>
      </div>}
      {ids.length > 0 && <>
      <span className="whitespace-nowrap text-sm font-semibold">
        {ids.length} selecionado(s){Number.isFinite(valor) ? ` · ${formatBRL(valor)}` : " · Atualize a seleção"}
      </span>
      <a
        href={`/api/despesas/zip?ids=${idsParam}`}
        className="whitespace-nowrap rounded-brand-sm bg-brand-red px-3 py-1.5 text-xs font-bold hover:bg-brand-red-700"
      >
        Baixar ZIP
      </a>
      {ids.length > LIMITE_EXCLUSAO && <p role="alert" className="w-full text-center text-xs">Selecione no máximo 1.000 itens por exclusão.</p>}
      <button type="button" disabled={!Number.isFinite(valor) || ids.length > LIMITE_EXCLUSAO} onClick={() => {
        setMensagem("");
        setConfirmacao({ ids, valor });
      }} className="min-h-10 rounded-brand-sm bg-brand-red px-3 text-xs font-bold disabled:opacity-50">
        Excluir selecionados
      </button>
      <a
        href={`/dashboard/despesas/relatorio?ids=${idsParam}`}
        className="whitespace-nowrap rounded-brand-sm border border-white/25 px-3 py-1.5 text-xs font-bold hover:border-white/50"
      >
        Gerar relatório
      </a>
      <button
        type="button"
        onClick={limpar}
        className="whitespace-nowrap text-xs font-semibold text-brand-gray-300 hover:text-white"
      >
        Limpar
      </button>
      </>}
    </div></>}
    <AppModal open={Boolean(confirmacao)} onClose={fechar} eyebrow="Lixeira" title="Excluir os itens selecionados?" tone="danger"
      footer={<><button type="button" disabled={pendente} onClick={fechar} className="oc-button oc-button-soft">Cancelar</button>
        <button type="button" disabled={pendente} onClick={confirmar} className="oc-button oc-button-primary">{pendente ? "Enviando…" : "Confirmar exclusão"}</button></>}>
      {confirmacao && <div className="space-y-2 text-sm">
        <p><strong>{confirmacao.ids.length} item(ns) · {formatBRL(confirmacao.valor)}</strong> em valores dos lançamentos selecionados.</p>
        <p>Somente esses itens irão para a Lixeira. Se marcou a nota inteira, estão incluídos os itens dela que não aparecem nesta página.</p>
        <p>Os documentos são preservados e os lançamentos podem ser restaurados na Lixeira.</p>
      </div>}
    </AppModal>
    </>
  );
}
