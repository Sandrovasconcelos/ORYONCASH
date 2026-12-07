const unwrap=v=>v&&typeof v==='object'&&'value'in v?v.value:v;
export function quantityProperties(value,path='',out=[]){
 if(!value||typeof value!=='object')return out;
 // IFC quantity sets use Name + LengthValue/AreaValue/VolumeValue.
 const label=unwrap(value.Name);
 for(const key of ['LengthValue','AreaValue','VolumeValue','MassValue','CountValue'])if(value[key]!==undefined){const n=Number(unwrap(value[key]));if(Number.isFinite(n)&&n>=0)out.push({path:path+'/'+(label||key),value:n,unit:key==='CountValue'?'un':'',kind:key,raw:String(n)});}
 for(const [key,v] of Object.entries(value)){
  if(/^(Transform|Geometry|Material|IFC Material|Internal|TimeLiner)$/i.test(key))continue;
  if(['LengthValue','AreaValue','VolumeValue','MassValue','CountValue'].includes(key))continue;
  const name=path?path+' / '+key:key,raw=unwrap(v);
  if(/length|comprimento|area|área|volume|capacity|capacidade|diameter|diâmetro|netlength|grossarea|height|altura|width|largura|weight|mass|peso/i.test(key)){
   const match=typeof raw==='string'?raw.match(/^(DoubleLength|DoubleArea|DoubleVolume|DoubleMass|Double|Int32):([+-]?[\d.,]+(?:E[+-]?\d+)?)$/i):null;
   const n=match?Number(match[2].replace(',','.')):typeof raw==='number'?raw:NaN;
   if(Number.isFinite(n)&&n>=0)out.push({path:name,value:n,unit:unwrap(v?.unit||v?.Unit)||'',kind:match?.[1]||key,raw:String(raw)});
  }
  if(v&&typeof v==='object')quantityProperties(v,name,out);
 }
 return out;
}
export function normalizedUnit(unit){return String(unit||'').trim().toLowerCase().replace('²','2').replace('³','3').replace(/^(und|unid|unidade|unidades)$/,'un');}
export function convertQuantity(value,from,to){
 const units={un:['count',1],m:['length',1],cm:['length',.01],mm:['length',.001],m2:['area',1],cm2:['area',.0001],mm2:['area',.000001],m3:['volume',1],l:['volume',.001],litro:['volume',.001],kg:['mass',1],g:['mass',.001],t:['mass',1000]};
 const a=units[normalizedUnit(from)],b=units[normalizedUnit(to)];
 if(!a||!b||a[0]!==b[0]||!Number.isFinite(value))throw Error('Unidades incompatíveis ou não confirmadas.');return value*a[1]/b[1];
}
export function extractGroup(items,path,sourceUnit,targetUnit){
 const seen=new Set(),rows=[],missing=[];
 for(const e of items){if(seen.has(e.id))continue;seen.add(e.id);const q=path==='count'?{value:1,path:'Contagem de objetos',unit:'un'}:quantityProperties(e.properties).find(q=>q.path===path);
  if(!q){missing.push(e.id);continue;}
  rows.push({id:e.id,modelId:e.modelId,name:e.name,guid:e.guid||'',source:e.source,quantity:convertQuantity(q.value,q.unit||sourceUnit,targetUnit),unit:normalizedUnit(targetUnit),property:q.path,raw:q.raw||'1'});
 }
 return {rows,missing,total:rows.reduce((s,r)=>s+r.quantity,0)};
}
