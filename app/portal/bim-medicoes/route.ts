import {NextRequest,NextResponse} from 'next/server';
import type {SupabaseClient} from '@supabase/supabase-js';
import {documentosObra} from '@/lib/portal/cliente';
import {lerOrcamentoPrivado,lerTubosPrivados} from '@/lib/portal/catalogos-privados';
import {pipeLinkAction} from '@/lib/portal/pipe-link.mjs';
import {emptyState,applyAction,executionProjection} from '@/lib/portal/bim-execution.mjs';
const fail=(erro:string,status=400)=>NextResponse.json({erro},{status});
async function context(obra:string){
 const s=await documentosObra(obra);if(!s?.operador)return null;
 if(obra!=='e7c70b33-eb9f-456b-9bd1-52427600e98b')throw Error('Importe as composições do orçamento desta obra antes de usar medições BIM.');
 const budget=lerOrcamentoPrivado(),pipeCatalog=lerTubosPrivados();
 if(!budget||!pipeCatalog)throw Error('Os catálogos privados de orçamento e medições BIM não foram fornecidos neste ambiente.');
 const db=s.admin as unknown as SupabaseClient;
 const [{data:stored,error},{data:stages,error:stageError}]=await Promise.all([db.from('portal_bim_execucao').select('*').eq('obra_id',obra).maybeSingle(),db.from('etapas').select('id,nome,data_inicio_prevista,data_fim_prevista').eq('obra_id',obra).is('deleted_at',null)]);
 if(error||stageError)throw Error('Falha ao consultar orçamento e medições.');
 const state=stored?.estado||emptyState();
 // Preserve the structural package already linked by the team, without fabricating measurements.
 if(!stored){const {data:rows}=await db.from('portal_viewer_registros').select('dados,modelos').eq('obra_id',obra).eq('arquivado',false).eq('tipo','evolucao').order('atualizado_em',{ascending:false}).limit(500);
 const phase=stages?.find(e=>e.nome===budget.items.find(i=>i.item==='4.1')?.stageName);
 const old=rows?.find(r=>r.dados.etapa_id===phase?.id&&!r.dados.orcamento_item_id);
 if(old)state.links['4.1']={method:'Pacote estrutural existente · medição percentual',rows:old.dados.elementos.map((id:string)=>({id,modelId:old.modelos.find((m:string)=>id.startsWith(m+':')),name:id,quantity:null,unit:'',property:'Pacote único',raw:''}))};}
 return {...s,db,state,budget,pipeCatalog,version:stored?.versao||0,stages:stages||[]};
}
export async function GET(req:NextRequest){try{const s=await context(req.nextUrl.searchParams.get('obra')||'');if(!s)return fail('Acesso restrito à equipe.',403);const {budget,pipeCatalog}=s;return NextResponse.json({state:s.state,version:s.version,budget,stages:s.stages,pipeCatalog:s.documentos.some(d=>pipeCatalog.modelId.startsWith(d.visual_id+'::'))?pipeCatalog:null},{headers:{'Cache-Control':'private, no-store'}});}catch(e){return fail((e as Error).message,422);}}
export async function POST(req:NextRequest){
 if(req.headers.get('origin')!==req.nextUrl.origin)return fail('Origem inválida.',403);
 try{
  const raw=await req.text();if(raw.length>3000000)return fail('Seleção muito grande. Divida o grupo.');const b=JSON.parse(raw);
  const s=await context(String(b.obra||''));if(!s)return fail('Acesso restrito à equipe.',403);
  const {budget,pipeCatalog}=s;
  if(!Number.isInteger(b.version)||b.version!==s.version)return fail('Dados atualizados por outra sessão. Clique em Atualizar.',409);
  if(b.action?.type==='publish'&&b.action.published===true){const links=s.state.links[b.action.code]?.rows||[];if(links.some((r:{modelId:string})=>!s.documentos.some(d=>d.publicada&&r.modelId.startsWith(d.visual_id+'::'))))return fail('Publique as revisões dos modelos antes de compartilhar esta medição.');}
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Fortaleza'}).format(new Date());
  const action=b.action?.type==='link-pipes'?pipeLinkAction(b.action,s.state,pipeCatalog):b.action;
  const state=applyAction(s.state,action,budget,s.user.id,today,(model:string)=>s.documentos.some(d=>model.startsWith(d.visual_id+'::')));
  const projection=executionProjection(state,budget,s.stages,s.user.id,today);
  const {data,error}=await s.db.rpc('portal_bim_salvar',{p_obra:s.obra.id,p_versao:s.version,p_estado:state,p_avancos:projection.advances,p_registros:projection.records});
  if(error)return fail(error.message,409);
  return NextResponse.json({state,version:data,budget,stages:s.stages,pipeCatalog:s.documentos.some(d=>pipeCatalog.modelId.startsWith(d.visual_id+'::'))?pipeCatalog:null},{headers:{'Cache-Control':'private, no-store'}});
 }catch(e){return fail((e as Error).message||'Não foi possível salvar.');}
}
