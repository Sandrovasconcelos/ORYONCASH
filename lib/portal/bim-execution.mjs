export const emptyState=()=>({links:{},measurements:[],audit:[]});
const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const text=(v,n)=>typeof v==='string'&&v.trim().length>0&&v.length<=n;
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export function applyAction(previous,action,budget,actor,today,allowedModel){
 const state=structuredClone(previous||emptyState()),item=budget.items.find(i=>i.item===action.code);
 if(!item||item.quantity<=0)throw Error('Item do orçamento indisponível.');
 const code=item.item,now=new Date().toISOString();
 if(action.type==='link'){
  if(state.measurements.some(m=>m.code===code))throw Error('Este vínculo já possui histórico de medições. Preserve a revisão utilizada.');
  const rows=action.rows;
  if(!Array.isArray(rows)||!rows.length||rows.length>5000||!text(action.method,250))throw Error('Selecione de 1 a 5.000 elementos e informe o critério.');
  const ids=new Set();for(const e of rows){if(!text(e.id,1000)||!text(e.modelId,500)||!e.id.startsWith(e.modelId+':')||!allowedModel(e.modelId)||ids.has(e.id))throw Error('Elemento duplicado ou fora dos modelos desta obra.');ids.add(e.id);
   if(e.quantity!==null&&(!Number.isFinite(e.quantity)||e.quantity<0||e.quantity>1e12))throw Error('Quantidade extraída inválida.');
   if(e.quantity!==null&&String(e.unit).toLowerCase()!==String(item.unit).toLowerCase().replace('²','2').replace('³','3').replace(/^(und|unid)$/,'un'))throw Error('A unidade extraída deve coincidir com a unidade do orçamento.');
  }
  state.links[code]={kind:action.kind==='pipes'?'pipes':'generic',rows:rows.map(e=>({id:e.id,modelId:e.modelId,name:String(e.name||'').slice(0,180),quantity:e.quantity,unit:String(e.unit||'').slice(0,12),property:String(e.property||'').slice(0,300),raw:String(e.raw||'').slice(0,100),guid:String(e.guid||'').slice(0,100)})),method:action.method,at:now,actor};
 }else if(action.type==='measure'){
  if(!uuid(action.id))throw Error('Identificador da medição inválido.');
  if(state.measurements.some(m=>m.id===action.id))return state;
  if(!state.links[code]?.rows.length)throw Error('Vincule os elementos antes de medir.');
  if(!validDate(action.date)||action.date>today)throw Error('Informe uma data válida, até hoje.');
  if(!text(action.note,2000))throw Error('Descreva o serviço executado e a evidência da medição.');
  if(!Number.isFinite(action.quantity)||action.quantity<=0)throw Error('Informe uma quantidade positiva.');
  let allocations;
  if(state.links[code].kind==='pipes'){
   if(!Array.isArray(action.allocations)||!action.allocations.length||action.allocations.length>5000)throw Error('Selecione os trechos executados.');
   const seen=new Set();allocations=action.allocations.map(a=>{const row=state.links[code].rows.find(r=>r.id===a.id);if(!row||seen.has(a.id)||!Number.isFinite(a.quantity)||a.quantity<=0)throw Error('Trecho ou comprimento inválido.');seen.add(a.id);const used=state.measurements.filter(m=>m.code===code&&m.status!=='estornada').flatMap(m=>m.allocations||[]).filter(v=>v.id===a.id).reduce((n,v)=>n+v.quantity,0);if(used+a.quantity>row.quantity+1e-8)throw Error('Este trecho já foi medido ou o comprimento excede o saldo.');return {id:a.id,quantity:a.quantity}});
   if(Math.abs(allocations.reduce((n,a)=>n+a.quantity,0)-action.quantity)>1e-7)throw Error('A medição deve ser a soma dos trechos selecionados.');
  }
  const reserved=state.measurements.filter(m=>m.code===code&&m.status!=='estornada').reduce((s,m)=>s+m.quantity,0);
  if(reserved+action.quantity>item.quantity+1e-8)throw Error('Quantidade acima do orçamento, considerando medições aprovadas e pendentes.');
  if(state.measurements.length>=2000)throw Error('Limite de registros desta revisão atingido.');
  state.measurements.push({id:action.id,code,...(allocations?{allocations}:{}),quantity:action.quantity,date:action.date,note:action.note.trim(),status:'pendente',createdAt:now,createdBy:actor});
 }else if(['approve','reverse','publish'].includes(action.type)){
  const m=state.measurements.find(m=>m.id===action.id&&m.code===code);if(!m)throw Error('Medição não encontrada.');
  if(action.type==='publish'){if(m.status!=='aprovada')throw Error('Somente medições aprovadas podem ser publicadas.');m.published=action.published===true;}else if(action.type==='approve'){
   if(m.status==='aprovada')return state;if(m.status!=='pendente')throw Error('Medição estornada não pode ser aprovada.');
   const total=state.measurements.filter(x=>x.code===code&&x.status==='aprovada').reduce((s,x)=>s+x.quantity,0);
   if(total+m.quantity>item.quantity+1e-8)throw Error('A aprovação ultrapassa o orçamento.');
   m.status='aprovada';m.approvedAt=now;m.approvedBy=actor;
  }else{
   if(m.status==='estornada')return state;if(!text(action.reason,1000))throw Error('Informe o motivo do estorno.');
   m.status='estornada';m.reversedAt=now;m.reversedBy=actor;m.reason=action.reason;
  }
 }else throw Error('Ação não reconhecida.');
 state.audit.push({at:now,actor,action:action.type,code,id:action.id||null});return state;
}
export function executionProjection(state,budget,stages,actor,today){
 const records=[],advances=[];
 for(const stage of stages){const items=budget.items.filter(i=>i.stageName===stage.nome);if(!items.length)continue;
  let earned=0,hasApproved=false;
  for(const item of items){const rows=state.links[item.item]?.rows||[];if(!rows.length)continue;
   const approved=state.measurements.filter(m=>m.code===item.item&&m.status==='aprovada').sort((a,b)=>a.date.localeCompare(b.date)||a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id));
   if(!approved.length){const reversed=state.measurements.filter(m=>m.code===item.item&&m.approvedAt&&m.status==='estornada').sort((a,b)=>a.reversedAt.localeCompare(b.reversedAt)).at(-1);if(reversed)approved.push({...reversed,quantity:0,date:today,note:'Estorno: '+reversed.reason});}
   const elementQuantities=Object.fromEntries(rows.map(r=>[r.id,0]));
   let sum=0,sequence=0;for(const m of approved){sum+=m.quantity;if(m.quantity>0)for(const a of m.allocations||[])elementQuantities[a.id]=(elementQuantities[a.id]||0)+a.quantity;hasApproved=true;const percent=Math.min(100,sum/item.quantity*100);records.push({id:m.id,publicado:m.published===true,tipo:'evolucao',titulo:`${item.item} · ${item.description}`.slice(0,160),modelos:[...new Set(rows.map(r=>r.modelId))],dados:{gerado_medicao:true,medicao_ordem:++sequence,orcamento_item_id:item.item,etapa_id:stage.id,etapa_nome:stage.nome,data_evolucao:m.date,percentual:percent,...(state.links[item.item]?.kind==='pipes'?{percentuais_elementos:Object.fromEntries(rows.map(r=>[r.id,Math.min(100,100*elementQuantities[r.id]/r.quantity)]))}:{}),peso:Math.max(.01,item.total/1000),elementos:rows.map(r=>r.id),descricao:m.note,responsavel:'',prazo:'',status:percent===100?'concluido':'em-execucao',anexo:'',inicio_previsto:stage.data_inicio_prevista,fim_previsto:stage.data_fim_prevista},criado_por:actor});}
   earned+=item.total*Math.min(1,sum/item.quantity);
  }
  // Recompute a managed stage even when all its measurements have been reversed.
  if(hasApproved||state.measurements.some(m=>items.some(i=>i.item===m.code)&&m.approvedAt))advances.push({id:stage.id,percent:Math.min(100,earned/items.reduce((s,i)=>s+i.total,0)*100)||0});
 }
 return {records,advances};
}
