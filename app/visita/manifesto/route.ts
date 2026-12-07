import {NextRequest,NextResponse} from 'next/server';
import {acessoVisita,headersVisita} from '@/lib/portal/visita';
export async function GET(req:NextRequest){const s=await acessoVisita(req);if(!s)return NextResponse.json({erro:'Acesso encerrado. Abra novamente o link e informe a senha.'},{status:401,headers:headersVisita});
 const allowed=(key:string)=>s.documentos.some(d=>key.startsWith(d.visual_id+'::'));
 const [a,v]=await Promise.all([s.admin.from('portal_modelos_alinhamento').select('*').eq('obra_id',s.obra.id),s.admin.from('portal_elemento_documentos').select('*').eq('obra_id',s.obra.id)]);
 if(a.error||v.error)return NextResponse.json({erro:'Consulta indisponível.'},{status:500,headers:headersVisita});
 return NextResponse.json({obra:s.obra,operador:false,visita:true,evolucao:s.link.evolucao,download:s.link.download,documentos:s.documentos.map(d=>({...d,arquivo_id:d.visual_id})),alinhamentos:(a.data??[]).filter(r=>allowed(r.modelo_id)),vinculos:(v.data??[]).filter(r=>allowed(r.elemento)&&s.documentos.some(d=>d.id===r.revisao_id))},{headers:headersVisita});}
