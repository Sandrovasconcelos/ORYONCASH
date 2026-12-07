import {NextRequest,NextResponse} from 'next/server';
import {acessoObra} from '@/lib/portal/cliente';
import {baixarDoDrive} from '@/lib/google/drive';
export const maxDuration=60;
const extensaoModelo=/\.(ifc|oryon|glb|gltf|obj|stl|stla|stlb|ply|fbx|dwg|nwf|nwd|nwc|rvt|skp)$/i;
export async function GET(req:NextRequest,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;const s=await acessoObra(req.nextUrl.searchParams.get('obra')??'');
 if(!s?.operador)return NextResponse.json({erro:'Arquivo indisponível.'},{status:404});
 const {data:a}=await s.admin.from('arquivos').select('nome_arquivo,nome,storage_bucket,storage_path').eq('id',id).eq('obra_id',s.obra.id).eq('area','obra').maybeSingle();
 if(!a||a.storage_bucket!=='drive'||!extensaoModelo.test(a.nome_arquivo??a.nome??''))return NextResponse.json({erro:'Arquivo indisponível.'},{status:404});
 const name=a.nome_arquivo??a.nome??'modelo.ifc';
 try{const origem=await baixarDoDrive(a.storage_path);return new Response(origem.body,{headers:{'Content-Type':'application/octet-stream','Content-Disposition':`attachment; filename*=UTF-8''${encodeURIComponent(name)}`,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"sandbox; default-src 'none'"}});}catch{return NextResponse.json({erro:'Não foi possível ler o Drive. Tente novamente.'},{status:502});}
}
