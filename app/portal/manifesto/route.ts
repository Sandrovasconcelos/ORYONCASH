import {NextRequest,NextResponse} from 'next/server';
import {documentosObra} from '@/lib/portal/cliente';
export async function GET(req:NextRequest){
 const s=await documentosObra(req.nextUrl.searchParams.get('obra')??'');if(!s)return NextResponse.json({erro:'Acesso indisponível.'},{status:404});
 const [a,v,arquivos]=await Promise.all([s.admin.from('portal_modelos_alinhamento').select('*').eq('obra_id',s.obra.id),s.admin.from('portal_elemento_documentos').select('*').eq('obra_id',s.obra.id),s.operador?s.admin.from('arquivos').select('id,nome,nome_arquivo').eq('obra_id',s.obra.id).eq('area','obra').eq('storage_bucket','drive'):Promise.resolve({data:[],error:null})]);
 if(a.error||v.error||arquivos.error)return NextResponse.json({erro:'Não foi possível consultar os vínculos.'},{status:500});
 const extensaoModelo=/\.(ifc|oryon|glb|gltf|obj|stl|stla|stlb|ply|fbx|dwg|nwf|nwd|nwc|rvt|skp)$/i;
 const idsDocumentos=new Set(s.documentos.flatMap(d=>[d.arquivo_id,d.visual_id]));
 const modelosDisponiveis=(arquivos.data??[]).filter(f=>extensaoModelo.test(f.nome_arquivo??f.nome??'')&&!idsDocumentos.has(f.id)).map(f=>({id:f.id,nome:f.nome_arquivo??f.nome??''}));
 const idsModeloPermitidos=new Set([...s.documentos.map(d=>d.visual_id),...modelosDisponiveis.map(f=>f.id)]);
 const permitido=(key:string)=>[...idsModeloPermitidos].some(id=>key.startsWith(id+'::'));
 return NextResponse.json({obra:s.obra,operador:s.operador,documentos:s.documentos,modelosDisponiveis,alinhamentos:(a.data??[]).filter(a=>permitido(a.modelo_id)),vinculos:(v.data??[]).filter(v=>permitido(v.elemento)&&s.documentos.some(d=>d.id===v.revisao_id))},{headers:{'Cache-Control':'private, no-store'}});
}
