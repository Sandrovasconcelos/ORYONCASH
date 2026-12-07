import {NextRequest,NextResponse} from 'next/server';
import {documentosObra} from '@/lib/portal/cliente';
import {validarRegistro} from '@/lib/portal/viewer-validacao';
import {idValido} from '@/lib/portal/validacao';
const fail=(erro:string,status=400)=>NextResponse.json({erro},{status});
export async function GET(req:NextRequest){
 const s=await documentosObra(req.nextUrl.searchParams.get('obra')??'');if(!s)return fail('Acesso indisponível.',404);
 let q=s.admin.from('portal_viewer_registros').select('*').eq('obra_id',s.obra.id).eq('arquivado',false).order('atualizado_em',{ascending:false});if(!s.operador)q=q.eq('publicado',true);
 const {data,error}=await q.limit(501);if(error)return fail('Não foi possível consultar os registros.',500);
 const permitidos=new Set(s.documentos.map(d=>d.id));const registros=(data??[]).filter(r=>r.modelos.every(m=>s.documentos.some(d=>m.startsWith(d.visual_id+'::')))&&(!r.dados||typeof r.dados!=='object'||Array.isArray(r.dados)||!r.dados.anexo||permitidos.has(String(r.dados.anexo))));
 return NextResponse.json({registros:registros.slice(0,500),limite:registros.length>500},{headers:{'Cache-Control':'private, no-store'}});
}
export async function POST(req:NextRequest){
 if(req.headers.get('origin')!==req.nextUrl.origin)return fail('Origem inválida.',403);
 let b;try{const raw=await req.text();if(raw.length>500000)throw Error();b=JSON.parse(raw);}catch{return fail('Dados inválidos.');}
 if(!b||typeof b!=='object')return fail('Dados inválidos.');
 const s=await documentosObra(String(b.obra??''));if(!s?.operador)return fail('Acesso restrito à equipe.',403);
 if(b.id&&!idValido(b.id))return fail('Registro inválido.');
 if(b.id){const {data:owned}=await s.admin.from('portal_viewer_registros').select('dados').eq('id',b.id).eq('obra_id',s.obra.id).maybeSingle();if(owned?.dados&&typeof owned.dados==='object'&&!Array.isArray(owned.dados)&&owned.dados.gerado_medicao)return fail('Use Quantitativos e medições para aprovar, estornar ou publicar este registro.');}
 if(b.arquivar===true){if(!b.id)return fail('Registro inválido.');const {error}=await s.admin.from('portal_viewer_registros').update({arquivado:true,atualizado_em:new Date().toISOString()}).eq('id',b.id).eq('obra_id',s.obra.id);return error?fail('Falha ao arquivar.',500):NextResponse.json({ok:true});}
 let row;try{row=validarRegistro(b,id=>s.documentos.some(d=>id.startsWith(d.visual_id+'::')));}catch(e){return fail((e as Error).message);}
 const d=row.dados as Record<string,unknown>;if(d.anexo&&!s.documentos.some(r=>r.id===d.anexo&&(!row.publicado||r.publicada)))return fail('Publique o documento anexo antes de compartilhar o registro.');
 if(row.tipo==='evolucao'&&d.etapa_id){const {data:etapa}=await s.admin.from('etapas').select('id,nome,data_inicio_prevista,data_fim_prevista').eq('id',String(d.etapa_id)).eq('obra_id',s.obra.id).is('deleted_at',null).maybeSingle();if(!etapa)return fail('Etapa fora desta obra.');
 d.etapa_nome=etapa.nome;d.inicio_previsto=etapa.data_inicio_prevista;d.fim_previsto=etapa.data_fim_prevista;
 }
 const values={...row,atualizado_em:new Date().toISOString()};
 const result=b.id?await s.admin.from('portal_viewer_registros').update(values).eq('id',b.id).eq('obra_id',s.obra.id).select('id').single():await s.admin.from('portal_viewer_registros').insert({...values,obra_id:s.obra.id,criado_por:s.user.id}).select('id').single();
 return result.error?fail('Não foi possível salvar.',500):NextResponse.json({ok:true,id:result.data.id});
}
