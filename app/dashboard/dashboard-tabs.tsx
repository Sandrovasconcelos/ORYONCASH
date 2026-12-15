"use client";

import { useState } from "react";
import { ChartNoAxesCombined, History, ListFilter } from "lucide-react";
import s from "./visao.module.css";

const abas = [
  { label: "Resumo", Icon: ChartNoAxesCombined },
  { label: "Detalhes", Icon: ListFilter },
  { label: "Atividades", Icon: History },
];

export function DashboardTabs({ resumo, detalhes, atividades }: {
  resumo: React.ReactNode; detalhes: React.ReactNode; atividades: React.ReactNode;
}) {
  const [aba, selecionar] = useState(0);
  return <>
    <div className={s.tabs} role="tablist" aria-label="Seções do painel">
      {abas.map(({label, Icon}, i) =>
        <button key={label} type="button" role="tab" id={"aba-"+i} aria-selected={aba===i}
          aria-controls="conteudo-painel" tabIndex={aba===i ? 0 : -1} onClick={()=>selecionar(i)}
          onKeyDown={e=>{
            const n = abas.length;
            const destino = ({ArrowLeft:(i+n-1)%n, ArrowRight:(i+1)%n, Home:0, End:n-1} as Record<string,number>)[e.key];
            if (destino == null) return;
            e.preventDefault();
            selecionar(destino);
            document.getElementById("aba-"+destino)?.focus();
          }}>
          <Icon size={17}/>{label}
        </button>
      )}
    </div>
    <div id="conteudo-painel" role="tabpanel" aria-labelledby={"aba-"+aba}>
      {[resumo, detalhes, atividades][aba]}
    </div>
  </>;
}
