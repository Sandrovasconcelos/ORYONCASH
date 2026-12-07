import 'server-only';
import {NextRequest} from 'next/server';
import {createAdminClient} from '@/lib/supabase/admin';
import {listarDocumentos} from './cliente';
import {hash} from './segredo-visita';
export const cookieVisita='oryon_visita';
export const headersVisita={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff'};
export async function acessoVisita(req:NextRequest){
 const token=req.cookies.get(cookieVisita)?.value;if(!token||!/^[-_A-Za-z0-9]{43}$/.test(token))return null;
 const admin=createAdminClient(),now=new Date().toISOString();
 const {data:session}=await admin.from('portal_visita_sessoes').select('link_id').eq('token_hash',hash(token)).gt('expira_em',now).maybeSingle();if(!session)return null;
 const {data:link}=await admin.from('portal_links_visita').select('*').eq('id',session.link_id).eq('revogado',false).gt('expira_em',now).maybeSingle();if(!link)return null;
 const {data:obra}=await admin.from('obras').select('id,nome,status').eq('id',link.obra_id).is('deleted_at',null).maybeSingle();if(!obra)return null;
 const documentos=(await listarDocumentos(admin,obra.id,false)).filter(d=>link.revisoes.includes(d.id));
 return {admin,link,obra,documentos,operador:false};
}
