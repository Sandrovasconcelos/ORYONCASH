"use client";

import { useState } from "react";
import { ChartColumn, Table2 } from "lucide-react";
import { BarChart, Bar, CartesianGrid, Tooltip, XAxis, YAxis, ResponsiveContainer } from "recharts";
import type { PontoTendencia } from "@/lib/dashboard/queries";
import { formatBRL } from "@/lib/conversation/format";
import { eixo, dica, compacto } from "../fluxo-mensal";
import s from "../visao.module.css";

export function TendenciaMensalChart({pontos}:{pontos:PontoTendencia[]}) {
  const [tabela, alternar] = useState(false);
  const pico = pontos.reduce((a,b)=>a.valor>=b.valor?a:b,pontos[0]);
  const diario = /^\d/.test(pico?.mes ?? "");
  const dados = pontos.map(p=>({...p,fill:p===pico?"#d92232":"#6275ca"}));
  return <section className={s.panel}>
    <div className={s.head}>
      <h3><ChartColumn/>Evolução das despesas</h3>
      {pico && <button type="button" className={s.switcher} onClick={()=>alternar(!tabela)}>
        {tabela ? <><ChartColumn/>Ver gráfico</> : <><Table2/>Ver tabela</>}
      </button>}
    </div>
    {!pico ? <p className={s.empty}>Sem despesas registradas.</p> : <>
      <div className={s.caption}>
        <span>Gastos por {diario?"dia":"mês"} com lançamentos</span>
        <span className="font-semibold text-red-700">Pico em {pico.mes} · {formatBRL(pico.valor)}</span>
      </div>
      {tabela ? <div className={s.values}>
        {pontos.map(p=><div key={p.mes}><span>{p.mes}</span><strong>{formatBRL(p.valor)}</strong></div>)}
      </div> : <div className={s.graph}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={dados} margin={{top:8,left:0,right:12,bottom:0}}>
            <CartesianGrid vertical={false} stroke="#e2e6ed" strokeDasharray="4 4"/>
            <XAxis {...eixo} dataKey="mes" minTickGap={16} interval="preserveStartEnd"/>
            <YAxis {...eixo} tickFormatter={compacto} width={56}/>
            <Tooltip {...dica} cursor={{fill:"#f3f5fa"}}/>
            <Bar dataKey="valor" name="Gasto" maxBarSize={56} radius={[5,5,0,0]} isAnimationActive={false}/>
          </BarChart>
        </ResponsiveContainer>
      </div>}
    </>}
  </section>;
}
