import { Building2, ChevronDown, ChevronRight, Package, Tags, Truck } from "lucide-react";
import Link from "next/link";
import type { CategoriaBreakdown } from "@/lib/dashboard/queries";
import { formatBRL } from "@/lib/conversation/format";
import s from "../visao.module.css";

const grupos = {
  categoria: { nome:"Gastos por categoria", Icon:Tags, cor:"#4864ca" },
  material: { nome:"Materiais", Icon:Package, cor:"#187e82" },
  fornecedor: { nome:"Principais fornecedores", Icon:Truck, cor:"#6550b7" },
  obra: { nome:"Comparativo entre obras", Icon:Building2, cor:"#435470" },
};
const cores = ["#435ac6","#177e80","#df8833","#9160c2","#ce5372"];

export const percentual = (n:number) => n > 0 && n < 0.1 ? "<0,1%" :
  n.toLocaleString("pt-BR",{maximumFractionDigits:1})+"%";

export function ListaCurta({linhas}: {linhas:React.ReactNode[]}) {
  return <>
    {linhas.slice(0,5)}
    {linhas.length > 5 && <details className={s.more}>
      <summary><span>Ver mais ({linhas.length-5})</span><span>Mostrar menos</span><ChevronDown size={16}/></summary>
      {linhas.slice(5)}
    </details>}
  </>;
}

export function GastoPorCategoriaChart({itens, obra, tipo}: {
  itens:CategoriaBreakdown[]; obra:string; tipo:keyof typeof grupos;
}) {
  const {nome, Icon, cor} = grupos[tipo];
  const dados = itens.filter(i=>i.total>0).sort((a,b)=>b.total-a.total);
  const categoria = tipo==="categoria";
  const comparar = tipo==="obra";
  return <section className={s.panel}>
    <h3><Icon/>{nome}</h3>
    <p className={s.sub}>{comparar ? "Participação no gasto de todas as obras" : "Participação no gasto total da obra"}</p>
    {!dados.length ? <p className={s.empty}>Sem despesas registradas.</p> : <>
      {categoria && <div className={s.segments} aria-hidden="true">
        {dados.slice(0,5).map((item,i)=><span key={item.id} style={{width:item.percentual+"%",background:cores[i]}}/>)}
      </div>}
      <ListaCurta linhas={dados.map((item,i)=>{
        const ativa = comparar && item.id===obra;
        const href = comparar ? {obra:item.id} : {obra,[tipo]:item.id};
        return <Link key={item.id} href={{pathname:"/dashboard/despesas",query:href}} prefetch={false} className={s.ranking}>
          <div className={s.row}>
            {categoria ? <i style={{background:cores[i] ?? "#c2cad7"}}/> : <span className={s.rank}>{i+1}</span>}
            <div className={s.name}>{item.nome}{ativa && <small>Selecionada</small>}</div>
            <strong>{formatBRL(item.total)}</strong>
            <span className={s.share}>{percentual(item.percentual)}</span>
            <ChevronRight size={15}/>
          </div>
          {!categoria && <div className={s.track}>
            <span style={{width: Math.min(100,item.percentual)+"%",background:ativa?"#d92332":cor}}/>
          </div>}
        </Link>;
      })}/>
    </>}
  </section>;
}
