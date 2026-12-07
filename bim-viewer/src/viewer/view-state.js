import * as THREE from 'three';
export const defaultSection=()=>({enabled:false,kind:'plane',axis:'z',position:.5,inverted:false,box:{x:[0,1],y:[0,1],z:[0,1]}});
export function validateSection(s){return s&&['plane','box'].includes(s.kind)&&['x','y','z'].includes(s.axis)&&Number.isFinite(s.position)&&s.position>=0&&s.position<=1&&['x','y','z'].every(k=>s.box?.[k]?.length===2&&s.box[k].every(v=>Number.isFinite(v)&&v>=0&&v<=1)&&s.box[k][0]<s.box[k][1]);}
export function clippingPlanes(box,s){if(!validateSection(s))throw Error('Limites de corte inválidos. O mínimo deve ser menor que o máximo.');if(!s.enabled||box.isEmpty())return [];const indices={x:0,y:2,z:1};
 const coordinate=(axis,t)=>{const i=indices[axis];return box.min.getComponent(i)+(box.max.getComponent(i)-box.min.getComponent(i))*(axis==='y'?1-t:t);};
 const at=(axis,t,positive)=>{const n=new THREE.Vector3();n.setComponent(indices[axis],positive?1:-1);return new THREE.Plane(n,(positive?-1:1)*coordinate(axis,t));};
 if(s.kind==='plane')return [at(s.axis,s.position,s.inverted!==(s.axis==='y'))];
 return ['x','y','z'].flatMap(k=>[at(k,s.box[k][0],k!=='y'),at(k,s.box[k][1],k==='y')]);
}
export function groupElements(items){const roots=new Map();for(const item of items){const p=item.properties||{},level=item.storey||p.Element?.Level||p.Element?.['Base Level']||p.Item?.Layer;const floor=typeof level==='string'?`${item.storey?'Pavimento':'Nível / camada'}: ${level}`:'Sem pavimento informado';if(!roots.has(item.modelId))roots.set(item.modelId,new Map());const floors=roots.get(item.modelId);if(!floors.has(floor))floors.set(floor,new Map());const categories=floors.get(floor),category=(item.category||'Outros').split(':')[0];if(!categories.has(category))categories.set(category,[]);categories.get(category).push(item);}return [...roots].map(([modelId,floors])=>({modelId,floors:[...floors].sort(([a],[b])=>a.localeCompare(b,'pt-BR',{numeric:true})).map(([name,categories])=>({name,categories:[...categories].map(([name,items])=>({name,items}))}))}));}

// Convert world-space selected bounds to the section editor's project axes.
export function sectionAround(world,selected,kind){
 const s=defaultSection();s.enabled=true;s.kind=kind;
 if(world.isEmpty())return s;
 const target=selected.isEmpty()?world:selected;
 const span=world.getSize(new THREE.Vector3());
 for(const [axis,index] of [['x',0],['y',2],['z',1]]){
  const length=span.getComponent(index);
  if(length<1e-9){s.box[axis]=[0,1];continue;}
  let low=(target.min.getComponent(index)-world.min.getComponent(index))/length;
  let high=(target.max.getComponent(index)-world.min.getComponent(index))/length;
  if(axis==='y')[low,high]=[1-high,1-low];
  const pad=Math.max((high-low)*.05,.002);
  s.box[axis]=[Math.max(0,low-pad),Math.min(1,high+pad)];
 }
 s.position=span.y>1e-9?Math.max(0,Math.min(1,(target.getCenter(new THREE.Vector3()).y-world.min.y)/span.y)):.5;
 return s;
}
