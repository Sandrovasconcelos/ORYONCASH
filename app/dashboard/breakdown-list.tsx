"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight, Layers, Package, Search, Tags } from "lucide-react";
import { formatBRL } from "@/lib/conversation/format";
import type { CategoriaBreakdown, EtapaBreakdown } from "@/lib/dashboard/queries";
import s from "./visao.module.css";

const opcoes = [
  {titulo:"Categorias", chave:"categoria", Icon:Tags},
  {titulo:"Etapas", chave:"etapa", Icon:Layers},
  {titulo:"Materiais", chave:"material", Icon:Package},
] as const;

const normalizar = (v:string)=>v.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim();

export function BreakdownList({obra,categorias,etapas,materiais}:{
  obra:string; categorias:CategoriaBreakdown[]; etapas:EtapaBreakdown[]; materiais:CategoriaBreakdown[];
}) {
  const [indice, selecionar] = useState(0);
  const [busca, buscar] = useState("");
  const {chave} = opcoes[indice];
  const termo = normalizar(busca);
  const itens = [categorias,etapas,materiais][indice]
    .filter(i=>normalizar(i.nome).includes(termo)).sort((a,b)=>b.total-a.total);
  return <section className={s.panel}>
    <h2>Detalhes da obra</h2>
    <p className={s.sub}>Todos os períodos · Selecione uma linha para abrir os lançamentos.</p>
    <div className={s.filters}>
      <div>
        {opcoes.map(({titulo,Icon},i)=><button type="button" key={titulo} aria-pressed={indice===i}
          onClick={()=>{selecionar(i);buscar("")}}><Icon size={16}/>{titulo}</button>)}
      </div>
      <label><Search size={17}/><input aria-label="Buscar por nome" placeholder="Buscar por nome" type="search"
        value={busca} onChange={e=>buscar(e.target.value)}/></label>
    </div>
    {!itens.length && <p className={s.empty} role="status">{termo?"Nenhum resultado para esta busca.":"Nenhum registro ainda."}</p>}
    {itens.map(item=>{
      const etapa = item as Partial<EtapaBreakdown>;
      const limite = etapa.valorOrcado ?? 0;
      const taxa = limite>0 ? item.total/limite*100 : item.percentual;
      return <Link key={item.id} className={s.ranking} prefetch={false}
        href={{pathname:"/dashboard/despesas",query:{obra,[chave]:item.id}}}>
        <div className={s.row}>
          <div className={s.name}>{item.nome}
            {etapa.estourado ? <small className={s.alert}>Acima do orçamento</small> : item.maiorGasto && <small>Maior gasto</small>}
          </div>
          <strong>{formatBRL(item.total)}</strong><ChevronRight size={16}/>
        </div>
        <div className={s.track}><span style={{width:Math.min(100,taxa)+"%",background:etapa.estourado?"#cf273b":"#435ac6"}}/></div>
        <div className={s.caption}>{taxa.toLocaleString("pt-BR",{maximumFractionDigits:1})}%
          {limite>0 ? " de "+formatBRL(limite)+" orçados" : " das despesas"}
        </div>
      </Link>;
    })}
  </section>;
}
