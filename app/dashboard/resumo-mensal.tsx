import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, ArrowRight, Wallet, ReceiptText, ChartSpline, CircleCheck, ChevronRight } from "lucide-react";
import { lerMes, periodoFinanceiro } from "@/lib/dashboard/painel-financeiro";
import { formatBRL } from "@/lib/conversation/format";
import { formatDataBrasil } from "@/lib/format-date";
import s from "./visao.module.css";
import { FluxoMensal } from "./fluxo-mensal";
import { SituacaoBanco } from "./situacao";

export async function ResumoMensal({obra,periodo}:{obra:string;periodo:ReturnType<typeof periodoFinanceiro>}) {
  const dados = await lerMes(obra,periodo);
  if (!dados) return <p role="status">Resumo mensal indisponível. Veja os indicadores da obra abaixo.</p>;
  const { despesas, estados, pontos } = dados;
  const valores = pontos[pontos.length-1];
  const n = despesas.length;
  const ok = despesas.filter(d=>estados?.get(d.id)==="Conciliado").length;
  const link = "/dashboard/despesas?obra="+obra+"&dataInicio="+periodo.inicio+"&dataFim="+periodo.fim;
  const taxa = n ? ok/n*100 : 0;
  const percentual = ok===n ? "100" : Math.min(99.9,taxa).toLocaleString("pt-BR",{maximumFractionDigits:1});
  return <>
    <dl className={s.metrics}>
      {([["Entradas", valores.entradas, ArrowDownLeft, "entrada"],
         ["Saídas", valores.saidas, ArrowUpRight, "saida"],
         ["Saldo do mês", valores.saldo, Wallet, "saldo"]] as const)
        .map(([label,v,Icon,tom])=><div key={label}>
          <dt><span className={s.icon} data-tone={tom}><Icon size={19}/></span>{label}</dt>
          <dd className={v<0?"text-red-700":""}>{formatBRL(v)}</dd>
        </div>)}
    </dl>
    <div className={s.month}>
      <section className={s.panel}>
        <div className={s.head}>
          <h3><ChartSpline/>Fluxo de caixa</h3>
          <div className={s.legend}>
            <span><i style={{background:"#09815d"}}/>Entradas</span>
            <span><i style={{background:"#d92232"}}/>Saídas</span>
          </div>
        </div>
        <p className={s.sub}>Recebimentos e despesas acumulados no mês</p>
        {valores.entradas || valores.saidas ? <FluxoMensal pontos={pontos}/> :
          <p className={s.empty}>Sem movimentações neste mês.</p>}
      </section>
      <section className={s.panel+" "+s.bank}>
        <h3><CircleCheck/>Conciliação</h3>
        {!estados ? <p className={s.empty}>Consulta indisponível</p> : !n ?
          <p className={s.empty}>Sem lançamentos no mês</p> : <>
          <div className={s.ring} style={{background:"conic-gradient(#09815d "+taxa+"%, #edac42 0)"}}>
            <div><strong>{percentual}%</strong><span>{ok} de {n}</span></div>
          </div>
          <div className={s.legend}>
            <span><i style={{background:"#09815d"}}/>Conciliados <b>{ok}</b></span>
            <span><i style={{background:"#edac42"}}/>A revisar <b>{n-ok}</b></span>
          </div>
        </>}
        <Link href="/dashboard/conciliacao" className={s.bankLink}>
          {estados && n>ok ? "Revisar pendências" : "Ver conciliação"} <ArrowRight size={16}/>
        </Link>
      </section>
    </div>
    <section className={s.panel}>
      <div className={s.head}>
        <h3><ReceiptText/>Últimos lançamentos</h3>
        <Link href={link} className={s.link}>Ver todos <ArrowRight/></Link>
      </div>
      {!n && <p className={s.empty}>Nenhuma despesa neste período.</p>}
      {despesas.slice(0,4).map(d=><Link key={d.id} prefetch={false}
        href={"/dashboard/despesas?obra="+obra+"&data="+d.data+"&detalhe="+d.id}
        className={s.entry}>
        <time dateTime={d.data}>{formatDataBrasil(d.data)}</time>
        <div><strong>{d.fornecedores?.nome || "Sem fornecedor"}</strong>
          <p>{d.descricao}</p></div>
        <strong>{formatBRL(d.valor)}</strong>
        <SituacaoBanco valor={estados?.get(d.id)}/>
        <ChevronRight size={16}/>
      </Link>)}
    </section>
  </>;
}
