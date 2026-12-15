import Link from "next/link";
import { ChevronRight, Layers, Wallet } from "lucide-react";
import type { DashboardData, EtapaBreakdown } from "@/lib/dashboard/queries";
import { formatBRL } from "@/lib/conversation/format";
import { ListaCurta, percentual } from "./gasto-por-categoria-chart";
import s from "../visao.module.css";

export function OrcamentoObra({obra}:{obra:NonNullable<DashboardData["obraAtual"]>}) {
  const temOrcamento = obra.orcamentoTotal > 0;
  const excedeu = temOrcamento && obra.saldoRestante < 0;
  return <section className={s.panel}>
    <div className={s.head}>
      <h3><Wallet/>Orçamento da obra</h3>
      {temOrcamento && <strong className={excedeu ? s.alert : s.tag}>
        {percentual(obra.percentualInvestido)} utilizado
      </strong>}
    </div>
    <dl className={s.budget}>
      <div><dt>Orçado</dt><dd>{temOrcamento ? formatBRL(obra.orcamentoTotal) : "Não definido"}</dd></div>
      <div><dt>Gasto total</dt><dd>{formatBRL(obra.gastoTotal)}</dd></div>
      <div><dt>{excedeu ? "Acima do orçamento" : "Saldo restante"}</dt>
        <dd className={excedeu ? "text-red-700" : ""}>{temOrcamento ? formatBRL(Math.abs(obra.saldoRestante)) : "—"}</dd>
      </div>
    </dl>
    {temOrcamento && <div className={s.meter}>
      <span style={{width:Math.min(100,obra.percentualInvestido)+"%",background:excedeu?"#cf273b":"#435ac6"}}/>
    </div>}
  </section>;
}

export function OrcadoExecutadoChart({itens,obra}:{itens:EtapaBreakdown[];obra:string}) {
  const etapas = itens.filter(e=>(e.valorOrcado ?? 0)>0)
    .sort((a,b)=>Number(b.estourado)-Number(a.estourado) || b.total-a.total);
  const excessos = etapas.filter(e=>e.estourado).length;
  return <section className={s.panel}>
    <div className={s.head}>
      <h3><Layers/>Orçado × executado</h3>
      {excessos>0 && <span className={s.alert}>{excessos} acima do limite</span>}
    </div>
    <p className={s.sub}>Gasto por etapa em relação ao orçamento</p>
    {!etapas.length ? <p className={s.empty}>Sem orçamento definido por etapa.</p> :
      <ListaCurta linhas={etapas.map(e=>{
        const limite = e.valorOrcado!;
        const usado = e.total / limite * 100;
        return <Link className={s.ranking} key={e.id} prefetch={false}
          href={{pathname:"/dashboard/despesas",query:{obra,etapa:e.id}}}>
          <div className={s.row}>
            <span className={s.name}>{e.nome}</span>
            <strong className={e.estourado?"text-red-700":""}>{percentual(usado)}</strong>
            <ChevronRight size={15}/>
          </div>
          <div className={s.track}>
            <span style={{width:Math.min(usado,100)+"%",background:e.estourado?"#cf273b":"#435ac6"}}/>
          </div>
          <div className={s.caption}>
            <span>{formatBRL(e.total)} de {formatBRL(limite)}</span>
            {e.estourado && <strong className="text-red-700">{formatBRL(e.total-limite)} acima</strong>}
          </div>
        </Link>;
      })}/>}
  </section>;
}
