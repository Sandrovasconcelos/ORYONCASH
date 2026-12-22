"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Clock, X, Eye, Pencil, FileText, CreditCard, CalendarDays, Building2, Layers, Tag, User, Package } from "lucide-react";
import { FecharModalContext } from "../modal-context";
import { DocumentoPopup } from "./documento-popup";
import { SituacaoBanco } from "../situacao";
import type { Situacao } from "@/lib/dashboard/painel-financeiro";
import { formatDataHoraBrasil } from "@/lib/format-date";

type Dados = {
  valor:string; fornecedor:string; descricao:string; data:string; registro:string|null; obra:string;
  conta:string; categoria:string; etapa:string; material:string; autor:string;
  situacao?:Situacao;
  ajuste?:string;
  arquivos:{id:string; nome:string; pagamento:boolean; url:string|null}[];
  historico:{created_at:string; resumo:string}[] | null;
};

export function PainelLancamento({dados, children, formulario, inicial=false}:{
  dados?:Dados; children:ReactNode; formulario:ReactNode; inicial?:boolean;
}) {
  const [aberto, abrir] = useState(inicial);
  const [edita, editar] = useState(!dados);
  const [aba, selecionar] = useState("Dados");
  const dialog = useRef<HTMLDialogElement>(null);
  const alterado = useRef(false);
  const rolagem = useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if (!aberto) return;
    dialog.current?.showModal();
  },[aberto]);
  function fechar() {
    dialog.current?.close();
    abrir(false);
    editar(!dados);
    selecionar("Dados");
    alterado.current=false;
  }
  function cancelar() {
    if (!alterado.current || window.confirm("Descartar as alterações não salvas?")) fechar();
  }
  const titulo = !dados ? "Novo lançamento" : edita ? "Editar lançamento" : "Detalhes do lançamento";
  const linhas = dados ? [
    [CalendarDays,"Data da despesa",dados.data],
    [Clock,"Lançado em",dados.registro ?? "Horário indisponível"],
    [Building2,"Obra",dados.obra],[CreditCard,"Conta de saída",dados.conta],
    [Tag,"Categoria",dados.categoria],[Layers,"Etapa",dados.etapa],[Package,"Material",dados.material],
    [User,"Registrado por",dados.autor],
  ] as const : [];
  return <>
    <button type="button" onClick={()=>abrir(true)} aria-haspopup="dialog"
      className={dados ? "block w-full min-w-0 text-left hover:text-brand-red" : "oc-button oc-button-primary"}>
      {children}
    </button>
    {aberto && <dialog ref={dialog} aria-label={titulo}
      onCancel={e=>{if(e.target===dialog.current){e.preventDefault();cancelar()}}}
      onClick={e=>{if(e.target===dialog.current && e.clientX<e.currentTarget.getBoundingClientRect().left) cancelar()}}
      className="oc-drawer fixed inset-y-0 right-0 ml-auto mr-0 h-dvh max-h-none w-full max-w-[560px] flex-col overflow-hidden bg-white text-left text-brand-black shadow-xl open:flex backdrop:bg-slate-950/30">
      <div className="flex items-center justify-between gap-2 border-b border-gray-200 px-5 py-3">
        <h2 className="text-xl font-bold">{titulo}</h2>
        <button type="button" onClick={cancelar} aria-label="Fechar painel" className="grid size-11 place-items-center rounded-lg hover:bg-gray-100"><X/></button>
      </div>
      <div ref={rolagem} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 sm:px-7"
        onChangeCapture={()=>{if(edita) alterado.current=true}}>
        {edita || !dados ? <FecharModalContext.Provider value={fechar}>{formulario}</FecharModalContext.Provider> :
          <>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <strong className="text-3xl tracking-tight">{dados.valor}</strong><SituacaoBanco valor={dados.situacao}/>
            </div>
            {dados.ajuste && <p className="mb-2 text-sm text-gray-600">{dados.ajuste}</p>}
            <p className="break-words text-xl font-bold">{dados.fornecedor}</p>
            <p className="break-words text-base text-gray-600">{dados.descricao}</p>
            <div className="my-4 flex flex-wrap gap-3 border-b border-gray-200 sm:gap-6">
              {["Dados","Documentos","Histórico"].map(nome=><button type="button" key={nome} aria-pressed={nome===aba} onClick={()=>selecionar(nome)}
                className="min-h-11 border-b-3 border-transparent text-sm font-semibold aria-pressed:border-brand-red">
                {nome}{nome==="Documentos" && " ("+dados.arquivos.length+")"}
              </button>)}
            </div>
            {aba==="Dados" && <dl className="divide-y divide-gray-100">
              {linhas.map(([Icon,rotulo,valor])=><div key={rotulo} className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-3 text-sm">
                <dt className="flex items-center gap-2 text-gray-600"><Icon size={17}/>{rotulo}</dt>
                <dd className="min-w-0 max-w-full text-right font-medium [overflow-wrap:anywhere]">{valor}</dd>
              </div>)}
            </dl>}
            {aba==="Histórico" ? <div className="space-y-4">
              {dados.historico?.map((h,i)=><div key={i}><time className="text-xs text-gray-500">{formatDataHoraBrasil(h.created_at)}</time><p className="break-words">{h.resumo}</p></div>)}
              {!dados.historico?.length && <p>{dados.historico ? "Sem atividades recentes." : "Histórico indisponível."}</p>}
            </div> : <section className="mt-5">
              <h3 className="mb-2 text-lg font-bold">Anexos</h3>
              {!dados.arquivos.length && <p>Sem anexos. Use Editar lançamento para anexar.</p>}
              {dados.arquivos.map(a=>{
                const tipo = a.pagamento ? "Comprovante de pagamento" : "Conta / nota";
                return a.url ? <DocumentoPopup key={a.id} href={a.url} titulo={tipo}
                  className="flex min-h-12 w-full items-center gap-3 border-b border-gray-200 py-2 text-left hover:bg-gray-50">
                  {a.pagamento?<CreditCard size={20} className="shrink-0 text-status-success"/>:<FileText size={20} className="shrink-0 text-blue-600"/>}
                  <span className="min-w-0 flex-1">{tipo}{aba==="Documentos" && <small className="block truncate">{a.nome}</small>}</span><Eye size={18}/>
                </DocumentoPopup> : <p key={a.id}>{tipo} indisponível</p>;
              })}
            </section>}
          </>}
      </div>
      {!edita && dados && <footer className="flex shrink-0 flex-wrap justify-between gap-2 border-t border-gray-200 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <button type="button" onClick={cancelar} className="oc-button oc-button-soft">Fechar</button>
        <button type="button" onClick={()=>{editar(true);rolagem.current?.scrollTo(0,0)}} className="oc-button oc-button-primary"><Pencil size={16}/>Editar lançamento</button>
      </footer>}
    </dialog>}
  </>;
}
