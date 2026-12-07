export const floorOf=i=>String(i.storey||i.properties?.Element?.Level||i.properties?.Element?.['Base Level']||i.properties?.Item?.Layer||'Sem pavimento');
export function compareRevisions(a,b){
 const index=rows=>{const m=new Map();for(const r of rows){if(!r.guid)continue;const list=m.get(r.guid)||[];list.push(r);m.set(r.guid,list);}return m;};
 const old=index(a),next=index(b),out=[];let unresolved=a.filter(r=>!r.guid).length+b.filter(r=>!r.guid).length;
 for(const key of new Set([...old.keys(),...next.keys()])){const x=old.get(key)||[],y=next.get(key)||[];if(x.length>1||y.length>1){unresolved+=x.length+y.length;continue;}const before=x[0],after=y[0];out.push({before,after,status:!before?'adicionado':!after?'removido':before.signature!==after.signature||before.name!==after.name||before.category!==after.category?'alterado':'igual'});}
 return {rows:out,unresolved};
}
export function potentialClashes(a,b,tolerance=0,limit=1000){
 const ordered=[...b].sort((x,y)=>x.min[0]-y.min[0]);const rows=[];let capped=false;
 outer:for(const x of a)for(const y of ordered){if(y.min[0]>x.max[0])break;if(y.max[0]<x.min[0]||x.id===y.id)continue;const overlap=x.min.map((v,k)=>Math.min(x.max[k],y.max[k])-Math.max(v,y.min[k]));if(overlap.every(n=>n>tolerance)){if(rows.length===limit){capped=true;break outer;}rows.push({a:x,b:y,overlap});}}
 return {rows,capped};
}
export function polygonMetrics(points){if(points.length<3)return {area:0,perimeter:0,planar:false};let nx=0,ny=0,nz=0,perimeter=0;for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length];nx+=(a[1]-b[1])*(a[2]+b[2]);ny+=(a[2]-b[2])*(a[0]+b[0]);nz+=(a[0]-b[0])*(a[1]+b[1]);perimeter+=Math.hypot(...a.map((v,k)=>v-b[k]));}const norm=Math.hypot(nx,ny,nz),n=[nx,ny,nz].map(v=>v/(norm||1)),p=points[0];return {area:norm/2,perimeter,planar:norm>1e-9&&points.every(a=>Math.abs(a.reduce((v,x,k)=>v+(x-p[k])*n[k],0))<.005)};}
export function quantityRows(value,path='',out=[]){if(!value||typeof value!=='object')return out;for(const [k,v] of Object.entries(value)){const name=path?path+' / '+k:k;if(v&&typeof v==='object'&&'value'in v&&typeof v.value==='number'){if(/area|volume|length|comprimento|altura|width|largura|height|perimeter|perímetro|quantity|quantidade/i.test(name))out.push({name,value:v.value,unit:v.unit||v.Unit||'unidade do arquivo'});}else if(typeof v==='number'&&/area|volume|length|comprimento|altura|width|largura|height|perimeter|perímetro|quantity|quantidade/i.test(name))out.push({name,value:v,unit:'unidade do arquivo'});else if(v&&typeof v==='object')quantityRows(v,name,out);}return out;}
