import {NextRequest,NextResponse} from 'next/server';
import {documentosObra} from '@/lib/portal/cliente';
import {idValido} from '@/lib/portal/validacao';
export async function POST(req:NextRequest){
 if(req.headers.get('origin')!==req.nextUrl.origin)return NextResponse.json({erro:'Origem inválida.'},{status:403});
 let body;try{const text=await req.text();if(text.length>10000)throw Error();body=JSON.parse(text);}catch{return NextResponse.json({erro:'Dados inválidos.'},{status:400});}
 const s=await documentosObra(String(body.obra??''));if(!s?.operador)return NextResponse.json({erro:'Acesso restrito.'},{status:403});
 const key=String(body.chave??''),sourceId=key.split('::',1)[0];let modeloPermitido=s.documentos.some(d=>key.startsWith(d.visual_id+'::'));
 if(!modeloPermitido&&idValido(sourceId)){const {data:a}=await s.admin.from('arquivos').select('nome_arquivo,nome,storage_bucket').eq('id',sourceId).eq('obra_id',s.obra.id).eq('area','obra').maybeSingle();modeloPermitido=!!a&&a.storage_bucket==='drive'&&/\.(ifc|oryon|glb|gltf|obj|stl|stla|stlb|ply|fbx|dwg|nwf|nwd|nwc|rvt|skp)$/i.test(a.nome_arquivo??a.nome??'');}
 if(key.length>1500||!modeloPermitido)return NextResponse.json({erro:'Modelo inválido.'},{status:400});
 if(body.tipo==='alinhamento'){
   const t=body.transformacao;if(key.length>1000||!t||!['x','y','z','rotation','scale'].every(k=>typeof t[k]==='number'&&Number.isFinite(t[k])&&Math.abs(t[k])<=1e7)||t.scale<=0)return NextResponse.json({erro:'Alinhamento inválido.'},{status:400});
   const transformacao={x:t.x,y:t.y,z:t.z,rotation:t.rotation,scale:t.scale};
   const {error}=await s.admin.from('portal_modelos_alinhamento').upsert({obra_id:s.obra.id,modelo_id:key,transformacao});
   return NextResponse.json(error?{erro:'Não foi possível salvar.'}:{ok:true},{status:error?500:200});
 }
 if(body.tipo==='documento'&&s.documentos.some(d=>d.id===body.revisao)){
   const row={obra_id:s.obra.id,elemento:key,revisao_id:String(body.revisao)};
   const {error}=body.remover?await s.admin.from('portal_elemento_documentos').delete().match(row):await s.admin.from('portal_elemento_documentos').upsert(row);
   return NextResponse.json(error?{erro:'Não foi possível salvar.'}:{ok:true},{status:error?500:200});
 }
 return NextResponse.json({erro:'Operação inválida.'},{status:400});
}
