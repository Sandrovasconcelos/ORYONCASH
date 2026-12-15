"use client";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatBRL } from "@/lib/conversation/format";
import s from "./visao.module.css";
import { useRouter } from "next/navigation";

export function Mes({obra,mes}:{obra:string;mes:string}) {
  const router = useRouter();
  return <input aria-label="Mês de referência" type="month" min="1900-01" max="2099-12" value={mes}
    className="min-h-11 min-w-0 max-w-full rounded-lg border border-gray-200 bg-white px-3"
    onChange={e=>{if(e.target.value && e.target.validity.valid) router.push("/dashboard?obra="+obra+"&mes="+e.target.value)}}/>;
}

const moedaCurta = Intl.NumberFormat("pt-BR",{notation:"compact",maximumFractionDigits:1});
export const compacto = (v:number) => moedaCurta.format(v);
export const eixo = {tickLine:false,axisLine:false,fontSize:12,tick:{fill:"#606b7d"}};
export const dica = {
  formatter:(v:unknown)=>formatBRL(Number(v)),
  contentStyle:{borderRadius:12,border:"1px solid #dde3ec",fontSize:13,boxShadow:"0 4px 20px #111b3214"},
  labelStyle:{fontWeight:600},
};

export function FluxoMensal({pontos}:{pontos:{dia:number;entradas:number;saidas:number}[]}) {
  return <div className={s.graph}>
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={pontos} margin={{left:0,right:14,top:8,bottom:0}}>
        <CartesianGrid vertical={false} stroke="#e2e6ed" strokeDasharray="4 4"/>
        <XAxis {...eixo} dataKey="dia" minTickGap={18} interval="preserveStartEnd"/>
        <YAxis {...eixo} width={56} tickFormatter={compacto}/>
        <Tooltip {...dica} labelFormatter={dia=>"Dia "+dia}/>
        <Area dataKey="entradas" name="Entradas" type="stepAfter" strokeWidth={2.5} stroke="#09815d" fill="#09815d" fillOpacity={0.09} isAnimationActive={false}/>
        <Area dataKey="saidas" name="Saídas" type="stepAfter" strokeWidth={2.5} stroke="#d92232" fill="#d92232" fillOpacity={0.05} isAnimationActive={false}/>
      </AreaChart>
    </ResponsiveContainer>
  </div>;
}
