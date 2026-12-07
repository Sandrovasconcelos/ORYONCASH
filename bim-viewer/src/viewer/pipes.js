export function pipeGroups(catalog,items){
 const loaded=new Map(items.map(i=>[i.id,i]));const groups=new Map();
 for(const row of catalog?.rows||[]){const id=`${catalog.modelId}:${row.expressId}`,item=loaded.get(id);if(!item||item.guid!==row.guid||item.sourceFingerprint!==catalog.federationSha256)continue;
  const key=JSON.stringify([row.type,row.system,row.diameterMm]);let group=groups.get(key);
  if(!group){group={key,type:row.type,system:row.system,diameter:row.diameterMm,rows:[],total:0};groups.set(key,group)}
  group.rows.push({...row,id,modelId:catalog.modelId,name:`${row.type} · ${row.floor} · #${row.expressId}`,quantity:row.length,unit:'m'});group.total+=row.length;
 }
 return [...groups.values()].sort((a,b)=>a.system.localeCompare(b.system)||a.type.localeCompare(b.type)||a.diameter-b.diameter);
}
export function pipeProgress(binding,measurements){
 const values={};for(const r of binding?.rows||[])values[r.id]=0;
 for(const m of measurements.filter(m=>m.status==='aprovada'))for(const a of m.allocations||[])if(a.id in values)values[a.id]+=a.quantity;
 return Object.fromEntries((binding?.rows||[]).map(r=>[r.id,Math.min(100,100*values[r.id]/r.quantity)]));
}
export function pipeReserved(records,id){return records.filter(m=>m.status!=='estornada').flatMap(m=>m.allocations||[]).filter(a=>a.id===id).reduce((n,a)=>n+a.quantity,0)}
