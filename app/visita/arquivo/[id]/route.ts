import {NextRequest,NextResponse} from 'next/server';
import {acessoVisita,headersVisita} from '@/lib/portal/visita';
import {baixarDoDrive} from '@/lib/google/drive';
export const maxDuration=60;
export async function GET(req:NextRequest,{params}:{params:Promise<{id:string}>}){const s=await acessoVisita(req),{id}=await params;
 if(!s||!s.documentos.some(d=>d.visual_id===id)||(req.nextUrl.searchParams.get('baixar')==='1'&&!s.link.download))return NextResponse.json({erro:'Arquivo indisponível.'},{status:404,headers:headersVisita});
 const {data:a}=await s.admin.from('arquivos').select('nome_arquivo,nome,storage_bucket,storage_path').eq('id',id).eq('obra_id',s.obra.id).maybeSingle();if(!a||a.storage_bucket!=='drive')return new Response(null,{status:404,headers:headersVisita});
 const name=a.nome_arquivo??a.nome,ext=name.split('.').pop()?.toLowerCase()??'',tipos:Record<string,string>={pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp'};
 if(!['pdf','png','jpg','jpeg','webp','oryon','ifc','glb','gltf','obj','stl','stla','stlb','ply'].includes(ext))return new Response(null,{status:404,headers:headersVisita});
 try{const file=await baixarDoDrive(a.storage_path);return new Response(file.body,{headers:{...headersVisita,'Content-Type':tipos[ext]??'application/octet-stream','Content-Disposition':`${req.nextUrl.searchParams.get('baixar')==='1'?'attachment':'inline'}; filename*=UTF-8\'\'${encodeURIComponent(name)}`,'Content-Security-Policy':"sandbox; default-src 'none'"}});}catch{return new Response(null,{status:502,headers:headersVisita});}}
