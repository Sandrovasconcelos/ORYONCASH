import {NextRequest,NextResponse} from 'next/server';
import {createAdminClient} from '@/lib/supabase/admin';
import {segredo,hash} from '@/lib/portal/segredo-visita';
import {cookieVisita,headersVisita} from '@/lib/portal/visita';
export async function POST(req:NextRequest){
 const fail=()=>NextResponse.json({erro:'Link inválido, expirados ou temporariamente bloqueados. Tente novamente em um minuto.'},{status:403,headers:headersVisita});
 if(req.headers.get('origin')!==req.nextUrl.origin)return fail();
 let b;try{const raw=await req.text();if(raw.length>1000)throw Error();b=JSON.parse(raw);}catch{return fail();}
 if(typeof b?.token!=='string'||!/^[-_A-Za-z0-9]{43}$/.test(b.token))return fail();
 const admin=createAdminClient(),h=hash(b.token);const {data:allowed,error}=await admin.rpc('portal_visita_tentar',{p_hash:h});if(error||!allowed)return fail();
 const {data:link}=await admin.from('portal_links_visita').select('id,expira_em,revogado').eq('token_hash',h).maybeSingle();if(!link||link.revogado||Date.parse(link.expira_em)<=Date.now())return fail();
 const token=segredo(),expires=new Date(Math.min(Date.parse(link.expira_em),Date.now()+3600000));
 const {error:err}=await admin.from('portal_visita_sessoes').insert({token_hash:hash(token),link_id:link.id,expira_em:expires.toISOString()});if(err)return fail();
 await admin.from('portal_visita_eventos').insert({link_id:link.id,evento:'entrada'});
 const response=NextResponse.json({ok:true},{headers:headersVisita});response.cookies.set(cookieVisita,token,{httpOnly:true,secure:req.nextUrl.protocol==='https:',sameSite:'strict',path:'/visita',expires});return response;
}
export async function DELETE(req:NextRequest){if(req.headers.get('origin')!==req.nextUrl.origin)return new Response(null,{status:403});const token=req.cookies.get(cookieVisita)?.value;if(token)await createAdminClient().from('portal_visita_sessoes').delete().eq('token_hash',hash(token));const r=NextResponse.json({ok:true},{headers:headersVisita});r.cookies.set(cookieVisita,'',{path:'/visita',maxAge:0,httpOnly:true,secure:req.nextUrl.protocol==='https:',sameSite:'strict'});return r;}
