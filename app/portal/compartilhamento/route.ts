import {NextRequest,NextResponse} from 'next/server';
import {documentosObra} from '@/lib/portal/cliente';
import {segredo,hash} from '@/lib/portal/segredo-visita';
import {idValido} from '@/lib/portal/validacao';
const fail=(erro:string,status=400)=>NextResponse.json({erro},{status});
export async function GET(req:NextRequest){const s=await documentosObra(req.nextUrl.searchParams.get('obra')??'');if(!s?.operador)return fail('Acesso restrito.',403);
 const {data:links,error}=await s.admin.from('portal_links_visita').select('id,titulo,revisoes,evolucao,download,expira_em,revogado,criado_em').eq('obra_id',s.obra.id).order('criado_em',{ascending:false}).limit(100);if(error)return fail('Consulta indisponível.',500);
 const {data:eventos}=links?.length?await s.admin.from('portal_visita_eventos').select('link_id,evento,criado_em').in('link_id',links.map(l=>l.id)).order('criado_em',{ascending:false}).limit(100):{data:[]};
 return NextResponse.json({links,eventos},{headers:{'Cache-Control':'private, no-store'}});}
export async function POST(req:NextRequest){if(req.headers.get('origin')!==req.nextUrl.origin)return fail('Origem inválida.',403);
 let b;try{const raw=await req.text();if(raw.length>20000)throw Error();b=JSON.parse(raw);}catch{return fail('Dados inválidos.');}
 const s=await documentosObra(String(b?.obra??''));if(!s?.operador)return fail('Acesso restrito.',403);
 if(b.revogar){if(!idValido(b.id))return fail('Link inválido.');const {data,error}=await s.admin.from('portal_links_visita').update({revogado:true}).eq('id',b.id).eq('obra_id',s.obra.id).select('id').single();if(error)return fail('Link indisponível.',404);await s.admin.from('portal_visita_eventos').insert({link_id:data.id,evento:'revogado'});return NextResponse.json({ok:true});}
 const dias=Number(b.dias);if(!Number.isInteger(dias)||dias<1||dias>30||typeof b.titulo!=='string'||!b.titulo.trim()||b.titulo.length>120||typeof b.evolucao!=='boolean'||typeof b.download!=='boolean'||!Array.isArray(b.revisoes)||!b.revisoes.length||b.revisoes.length>100||!b.revisoes.every((id:unknown)=>s.documentos.some(d=>d.id===id&&d.publicada)))return fail('Escolha revisões publicadas, validade de 1 a 30 dias.');
 // Legacy non-null column retained for database compatibility; access uses only the secret link.
 const token=segredo();const {error}=await s.admin.from('portal_links_visita').insert({obra_id:s.obra.id,titulo:b.titulo.trim(),token_hash:hash(token),senha_hash:'',revisoes:[...new Set<string>(b.revisoes)],evolucao:b.evolucao,download:b.download,expira_em:new Date(Date.now()+dias*86400000).toISOString(),criado_por:s.user.id});
 return error?fail('Não foi possível criar o link.',500):NextResponse.json({url:req.nextUrl.origin+'/visita#'+token},{headers:{'Cache-Control':'no-store'}});
}
