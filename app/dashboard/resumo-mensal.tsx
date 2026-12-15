import Link from "next/link";
import { ArrowDown, ArrowUp, Coins, ReceiptText } from "lucide-react";
import { lerMes, periodoFinanceiro } from "@/lib/dashboard/painel-financeiro";
import { formatBRL } from "@/lib/conversation/format";
import { formatDataBrasil } from "@/lib/format-date";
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
  return <>
    <div className="oc-panel grid divide-y divide-gray-200 md:grid-cols-3 md:divide-x md:divide-y-0">
      {([["Entradas",valores.entradas,ArrowDown,"text-status-success"],["Saídas",valores.saidas,ArrowUp,"text-brand-red"],["Saldo do mês",valores.saldo,Coins,""]] as const)
        .map(([label,v,Icon,cor])=><div key={label} className="flex flex-wrap items-center justify-between gap-1 p-4 md:block xl:p-6">
          <span className="flex items-center gap-2 font-medium"><Icon size={20} className={cor}/>{label}</span>
          <strong className="block text-xl tracking-tight [overflow-wrap:anywhere] md:mt-2 xl:text-[clamp(21px,2vw,32px)]">{formatBRL(v)}</strong>
        </div>)}
    </div>
    <div className="grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(245px,1fr)]">
      <section className="oc-panel p-4 xl:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl font-bold">Fluxo de caixa</h2>
          <span className="text-xs"><span className="text-emerald-800">● Entradas</span>　<span className="text-red-700">● Saídas</span></span>
        </div>
        <p className="mt-1 text-sm text-gray-600">Vendas recebidas e despesas lançadas, acumuladas no mês.</p>
        <FluxoMensal pontos={pontos}/>
      </section>
      <section className="oc-panel flex flex-col items-center justify-between gap-4 p-5">
        <h2 className="self-start text-xl font-bold">Conciliação</h2>
        {!estados ? <p>Consulta indisponível</p> : !n ? <p>Sem lançamentos no mês</p> :
          <div className="grid size-44 place-items-center rounded-full" style={{background:"conic-gradient(#158752 "+ok/n*100+"%, #f6b438 0)"}}>
            <div className="grid size-36 place-content-center rounded-full bg-white text-center">
              <strong className="text-xl">{ok} de {n}</strong><span className="text-sm">conciliados</span>
            </div>
          </div>}
        <Link href="/dashboard/conciliacao" className="font-semibold text-brand-red hover:underline">
          {estados && n>ok ? "Revisar "+(n-ok)+" pendência"+(n-ok===1?"":"s") : "Ver conciliação"} →
        </Link>
      </section>
    </div>
    <section className="oc-panel px-4 py-3 xl:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2 py-2">
        <h2 className="text-xl font-bold">Últimos lançamentos</h2><Link href={link} className="font-semibold text-brand-red">Ver todos →</Link>
      </div>
      {!n && <p className="py-4 text-gray-600">Nenhuma despesa neste período.</p>}
      {despesas.slice(0,4).map(d=><Link key={d.id} prefetch={false} href={"/dashboard/despesas?obra="+obra+"&data="+d.data+"&detalhe="+d.id}
        className="grid items-center gap-2 border-t border-gray-100 py-3 text-sm hover:bg-gray-50 sm:grid-cols-[auto_auto_minmax(0,1fr)_auto_115px]">
        <ReceiptText className="hidden sm:block" size={18}/><span>{formatDataBrasil(d.data)}</span>
        <div className="min-w-0 truncate"><strong>{d.fornecedores?.nome || "Sem fornecedor"}</strong> · {d.descricao}</div>
        <strong className="sm:mr-3">{formatBRL(d.valor)}</strong><SituacaoBanco valor={estados?.get(d.id)}/>
      </Link>)}
    </section>
  </>;
}
