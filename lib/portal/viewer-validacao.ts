import type {Json} from '@/lib/database.types';
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const text=(v:unknown,n:number)=>typeof v==='string'&&v.length<=n;
const vector=(v:unknown):v is number[]=>Array.isArray(v)&&v.length===3&&v.every(n=>typeof n==='number'&&Number.isFinite(n)&&Math.abs(n)<1e12);
export function validarRegistro(b:Record<string,unknown>,permitido:(id:string)=>boolean){
 if(!['vista','medidas','ocorrencia','evolucao'].includes(String(b.tipo))||!text(b.titulo,160)||!String(b.titulo).trim()||typeof b.publicado!=='boolean')throw Error('Preencha título e tipo válidos.');
 if(!Array.isArray(b.modelos)||!b.modelos.length||b.modelos.length>100||!b.modelos.every(m=>typeof m==='string'&&m.length<1000&&permitido(m)))throw Error('Modelos fora desta obra.');
 const modelos=b.modelos as string[];const member=(s:unknown)=>typeof s==='string'&&modelos.some(m=>s===m||s.startsWith(m+':'));
 const d=b.dados;if(!obj(d)||JSON.stringify(d).length>400000)throw Error('Dados inválidos ou muito grandes.');
 if(b.tipo==='vista'){
  if(d.version!==1||!obj(d.camera)||!vector(d.camera.position)||!vector(d.camera.target)||!['near','far','zoom'].every(k=>typeof d.camera![k as never]==='number')||!Array.isArray(d.modelIds)||JSON.stringify(d.modelIds)!==JSON.stringify(modelos)||!Array.isArray(d.groups)||d.groups.length!==modelos.length||!d.groups.every(g=>obj(g)&&modelos.includes(String(g.id))&&vector(g.position)&&typeof g.scale==='number'&&Number.isFinite(g.scale)&&g.scale>0&&typeof g.rotation==='number'&&Number.isFinite(g.rotation)&&typeof g.visible==='boolean')||!Array.isArray(d.hidden)||d.hidden.length>50000||!d.hidden.every(member)||!(d.selected===null||member(d.selected))||!Array.isArray(d.planes)||d.planes.length>6||!d.planes.every(p=>Array.isArray(p)&&p.length===4&&p.every(n=>typeof n==='number'&&Number.isFinite(n))))throw Error('Vista inválida.');
  const c=d.camera as Record<string,number>;if(!(c.near>0&&c.far>c.near&&c.zoom>0))throw Error('Câmera inválida.');
  const s=d.sectionState;if(!obj(s)||!['plane','box'].includes(String(s.kind))||!['x','y','z'].includes(String(s.axis))||typeof s.position!=='number'||s.position<0||s.position>1||!obj(s.box)||!['x','y','z'].every(k=>{const v=(s.box as Record<string,unknown>)[k];return Array.isArray(v)&&v.length===2&&v.every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=1)&&v[0]<v[1];}))throw Error('Corte inválido.');
 }
 if(b.tipo==='evolucao'&&d.etapa_id!==undefined){
 if(typeof d.etapa_id!=='string'||!/^[a-f0-9-]{36}$/i.test(d.etapa_id)||typeof d.data_evolucao!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d.data_evolucao)||new Date(d.data_evolucao).toISOString().slice(0,10)!==d.data_evolucao||typeof d.percentual!=='number'||!Number.isFinite(d.percentual)||d.percentual<0||d.percentual>100||typeof d.peso!=='number'||!Number.isFinite(d.peso)||d.peso<=0||d.peso>10000)throw Error('Informe etapa, data, percentual e peso válidos.');
 }
 if(b.tipo==='medidas'){
  if(!Array.isArray(d.records)||d.records.length>500||!d.records.every(v=>obj(v)&&['distance','angle','coordinates','mark','area','perimeter','level','calibrate'].includes(String(v.type))&&Array.isArray(v.points)&&v.points.length>=1&&v.points.length<=200&&v.points.every(vector)&&(!v.text||text(v.text,250)))||typeof d.factor!=='number'||!Number.isFinite(d.factor)||d.factor<=0||!['m','cm','mm'].includes(String(d.unit))||!Number.isInteger(d.digits)||Number(d.digits)<0||Number(d.digits)>4)throw Error('Medições inválidas.');
 }
 if(['ocorrencia','evolucao'].includes(String(b.tipo))){
  if(!Array.isArray(d.elementos)||!d.elementos.length||d.elementos.length>(b.tipo==='evolucao'?5000:1000)||!d.elementos.every(member)||!text(d.descricao,4000)||!text(d.responsavel,120)||!text(d.prazo,10)||!['','nao-iniciado','em-execucao','concluido','pendente','aberta','em-analise','resolvida'].includes(String(d.status))||!text(d.anexo,36))throw Error('Acompanhamento inválido.');
  if(d.prazo&&!/^\d{4}-\d{2}-\d{2}$/.test(String(d.prazo)))throw Error('Prazo inválido.');
 }
 return {tipo:String(b.tipo),titulo:String(b.titulo).trim(),modelos,dados:d as Json,publicado:b.publicado};
}
