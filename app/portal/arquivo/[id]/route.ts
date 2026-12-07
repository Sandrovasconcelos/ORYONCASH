import {NextRequest,NextResponse} from 'next/server';
import {documentosObra} from '@/lib/portal/cliente';
import {baixarDoDrive} from '@/lib/google/drive';
export const maxDuration=60;
export async function GET(req:NextRequest,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;const s=await documentosObra(req.nextUrl.searchParams.get('obra')??'');
 if(!s||!s.documentos.some(d=>d.arquivo_id===id||d.visual_id===id))return NextResponse.json({erro:'Arquivo indisponível.'},{status:404});
 const {data:a}=await s.admin.from('arquivos').select('nome_arquivo,nome,storage_bucket,storage_path').eq('id',id).eq('obra_id',s.obra.id).maybeSingle();
 if(!a||a.storage_bucket!=='drive')return NextResponse.json({erro:'Arquivo indisponível.'},{status:404});
 const name=a.nome_arquivo??a.nome,ext=name.split('.').pop()?.toLowerCase()??'';
 const tipos:Record<string,string>={pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp'};
 try {const origem=await baixarDoDrive(a.storage_path);return new Response(origem.body,{headers:{'Content-Type':tipos[ext]??'application/octet-stream','Content-Disposition':`${req.nextUrl.searchParams.get('baixar')==='1'||!tipos[ext]?'attachment':'inline'}; filename*=UTF-8\'\'${encodeURIComponent(name)}`,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"sandbox; default-src 'none'"}});}catch{return NextResponse.json({erro:'Não foi possível ler o Drive. Tente novamente.'},{status:502});}
}
