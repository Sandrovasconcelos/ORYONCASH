import React,{useState} from 'react';
import {pipeReserved} from './pipes';
const fmt=n=>Number(n).toLocaleString('pt-BR',{maximumFractionDigits:3});
export function PipeMeasurement({binding,records,selected,items,onLocate,onChange,values}){
 const [filter,setFilter]=useState('');const loaded=new Set(items.map(i=>i.id));
 const remaining=r=>Math.max(0,r.quantity-pipeReserved(records,r.id));
 const change=(id,value)=>onChange({...values,[id]:value});
 const selectedRow=binding.rows.find(r=>r.id===selected?.id);
 return <div className="pipe-measurement"><p>Marque os trechos executados. Para execução parcial, ajuste os metros do trecho. Só eles avançam no 3D após aprovação.</p><button type="button" disabled={!selectedRow||remaining(selectedRow)<=1e-8} onClick={()=>change(selectedRow.id,remaining(selectedRow))}>Adicionar tubo selecionado no 3D</button>
 <label>Filtrar trechos<input value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Pavimento ou número do trecho"/></label>
 <details open><summary>Trechos deste serviço ({binding.rows.length})</summary><div className="pipe-segments">{binding.rows.filter(r=>r.name.toLowerCase().includes(filter.toLowerCase())).map(r=><article key={r.id}><label><input type="checkbox" checked={Number(values[r.id])>0} disabled={remaining(r)<=1e-8||!loaded.has(r.id)} onChange={e=>change(r.id,e.target.checked?remaining(r):'')}/><span>{r.name}<small>{fmt(r.quantity)} m · disponível {fmt(remaining(r))} m{!loaded.has(r.id)?' · carregue o modelo':''}</small></span></label><button type="button" disabled={!loaded.has(r.id)} onClick={()=>onLocate([r])}>Localizar</button>{values[r.id]!==undefined&&values[r.id]!==''&&<label>Executado agora (m)<input type="number" min="0.000001" step="any" max={remaining(r)} value={values[r.id]} onChange={e=>change(r.id,e.target.value)}/></label>}</article>)}</div></details><strong>Total desta medição: {fmt(Object.values(values).reduce((n,q)=>n+Number(q||0),0))} m</strong></div>;
}
