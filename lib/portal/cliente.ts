import 'server-only';
import {createClient} from '@/lib/supabase/server';
import {createAdminClient} from '@/lib/supabase/admin';
import {idValido} from './validacao';
export async function sessaoPortal() {
 const db=await createClient(); const {data:{user}}=await db.auth.getUser();
 if(!user)return null;
 const {data:operador,error}=await db.rpc('portal_eh_operador');
 if(error)return null;
 const admin=createAdminClient();
 if(operador)return {user,admin,operador:true,cliente:null};
 const {data:conta}=await admin.from('portal_contas').select('cliente_id').eq('usuario_id',user.id).maybeSingle();
 if(!conta)return null;
 const {data:cliente}=await admin.from('portal_clientes').select('id,nome,ativo').eq('id',conta.cliente_id).eq('ativo',true).maybeSingle();
 return cliente?{user,admin,operador:false,cliente}:null;
}
export async function acessoObra(id:string){
 if(!idValido(id))return null;
 const s=await sessaoPortal();if(!s)return null;
 if(!s.operador){const {data:v}=await s.admin.from('portal_cliente_obras').select('obra_id').eq('cliente_id',s.cliente!.id).eq('obra_id',id).maybeSingle();if(!v)return null;}
 const {data:obra}=await s.admin.from('obras').select('id,nome,status').eq('id',id).is('deleted_at',null).maybeSingle();
 return obra?{...s,obra}:null;
}
export async function documentosObra(id:string){
 const s=await acessoObra(id);if(!s)return null;
 return {...s,documentos:await listarDocumentos(s.admin,id,s.operador)};
}
export async function listarDocumentos(admin:ReturnType<typeof createAdminClient>,id:string,operador=false){
 const s={admin,operador};
 const {data:docs,error}=await s.admin.from('portal_documentos').select('*').eq('obra_id',id).order('titulo');
 if(error)throw Error('Não foi possível consultar os documentos.');
 if(!docs?.length)return [];
 const {data:revs,error:er}=await s.admin.from('portal_revisoes').select('*').in('documento_id',docs.map(d=>d.id)).order('numero',{ascending:false});
 if(er)throw Error('Não foi possível consultar as revisões.');
 if(!revs?.length)return [];
 const [pub,conv]=await Promise.all([s.admin.from('portal_versoes_publicadas').select('*').in('revisao_id',revs.map(r=>r.id)),s.admin.from('portal_visualizacoes').select('*').in('revisao_id',revs.map(r=>r.id))]);
 if(pub.error||conv.error)throw Error('Não foi possível consultar as publicações.');
 const visiveis=revs.filter(r=>s.operador||pub.data?.some(p=>p.revisao_id===r.id));
 const ids=[...new Set(visiveis.flatMap(r=>[r.arquivo_id,...(conv.data??[]).filter(c=>c.revisao_id===r.id).map(c=>c.arquivo_id)]))];
 const {data:files,error:ef}=ids.length?await s.admin.from('arquivos').select('id,nome_arquivo,nome').in('id',ids).eq('obra_id',id):{data:[],error:null};
 if(ef)throw Error('Não foi possível consultar os arquivos.');
 const documentos=visiveis.map(r=>{const d=docs.find(d=>d.id===r.documento_id)!;const a=files?.find(a=>a.id===r.arquivo_id);const convertido=conv.data?.find(c=>c.revisao_id===r.id);const visual=files?.find(a=>a.id===(convertido?.arquivo_id??r.arquivo_id));return {id:r.id,documento_id:d.id,titulo:d.titulo,disciplina:d.disciplina,numero:r.numero,created_at:r.created_at,arquivo_id:r.arquivo_id,nome:a?.nome_arquivo??a?.nome??'',visual_id:visual?.id??r.arquivo_id,visual_nome:visual?.nome_arquivo??visual?.nome??'',publicada:!!pub.data?.some(p=>p.revisao_id===r.id)};});
 return documentos;
}
