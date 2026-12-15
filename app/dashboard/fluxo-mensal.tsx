"use client";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatBRL } from "@/lib/conversation/format";
import { useRouter } from "next/navigation";

export function Mes({obra,mes}:{obra:string;mes:string}) {
  const router = useRouter();
  return <input aria-label="Mês de referência" type="month" min="1900-01" max="2099-12" value={mes}
    className="min-h-11 min-w-0 max-w-full rounded-lg border border-gray-200 bg-white px-3"
    onChange={e=>{if(e.target.value && e.target.validity.valid) router.push("/dashboard?obra="+obra+"&mes="+e.target.value)}}/>;
}
export function FluxoMensal({pontos}:{pontos:{dia:number;entradas:number;saidas:number}[]}) {
  return <div className="mt-4 h-60 min-w-0">
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={pontos} margin={{left:0,right:12,top:8,bottom:0}}>
        <CartesianGrid vertical={false} stroke="#dde2eb" strokeDasharray="4 4"/>
        <XAxis dataKey="dia" tickLine={false} axisLine={false} fontSize={12} minTickGap={18} interval="preserveStartEnd"/>
        <YAxis axisLine={false} tickLine={false} fontSize={12} width={62} tickFormatter={n=>Intl.NumberFormat("pt-BR",{notation:"compact"}).format(n)}/>
        <Tooltip labelFormatter={dia=>"Dia "+dia} formatter={v=>formatBRL(Number(v))}/>
        <Area dataKey="entradas" name="Entradas" type="monotone" strokeWidth={3} stroke="#158752" fill="#158752" fillOpacity={0.06} isAnimationActive={false}/>
        <Area dataKey="saidas" name="Saídas" type="monotone" strokeWidth={3} stroke="#e11b22" fill="#e11b22" fillOpacity={0.06} isAnimationActive={false}/>
      </AreaChart>
    </ResponsiveContainer>
  </div>;
}
