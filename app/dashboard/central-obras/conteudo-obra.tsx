import {BibliotecaObra} from './biblioteca-obra';
import {createAdminClient} from '@/lib/supabase/admin';
import {publicarResumo,publicarVersao,vincularVisualizacao,criarAcesso,suspenderAcesso} from './publicar-actions';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {ZonaDeUpload} from '../arquivos/zona-de-upload';
import {contextoPortal} from '@/lib/portal/acesso';
import {Formulario} from './form';
import {salvarCliente,vincularCliente,registrarRevisao} from './actions';
export const dynamic='force-dynamic';
const campo='w-full rounded-brand-sm border border-brand-gray-300 bg-white px-3 py-2 text-sm';
const cartao='rounded-card border border-brand-gray-300/60 bg-white p-5 shadow-card';
export default async function ConteudoObra({obraId,aba}:{obraId:string;aba:string}) {
  const {db,autorizado}=await contextoPortal();
  if(!autorizado) return <section className={cartao}><h1 className="text-xl font-bold">Central de obras</h1>
    <p className="mt-3">A central ainda não está habilitada para esta conta. Solicite a liberação ao administrador.</p>
    <p className="mt-2 text-sm text-brand-gray-500">As obras e a biblioteca existentes continuam disponíveis.</p>
    <Link className="oc-button oc-button-soft mt-4" href="/dashboard/arquivos">Ir para arquivos</Link></section>;

  const [oq,cq,vq]=await Promise.all([
    db.from('obras').select('id,nome').is('deleted_at',null).order('nome'),
    db.from('portal_clientes').select('*').order('nome'),
    db.from('portal_cliente_obras').select('*')]);
  if(oq.error||cq.error||vq.error) return <p role="alert">Não foi possível carregar a central. Tente novamente.</p>;
  const obras=oq.data??[], clientes=cq.data??[], vinculos=vq.data??[];
  const obra=obras.find(o=>o.id===obraId);
  if(!obra) notFound();
  const [dq,rq,aq]=obra?await Promise.all([
    db.from('portal_documentos').select('*').eq('obra_id',obra.id).order('titulo'),
    db.from('portal_revisoes').select('*').order('numero',{ascending:false}),
    db.from('arquivos').select('id,nome,nome_arquivo,storage_bucket').eq('obra_id',obra.id).eq('area','obra').order('nome')
  ]):[{data:[],error:null},{data:[],error:null},{data:[],error:null}];
  if(dq.error||rq.error||aq.error) return <p role="alert">Não foi possível carregar os documentos. Tente novamente.</p>;
  const docs=dq.data??[], revisoes=rq.data??[], arquivos=aq.data??[];
  const admin=createAdminClient();
  const [publicacao,publicadas,contas,copias]=await Promise.all([
    obra?admin.from('portal_publicacoes').select('*').eq('obra_id',obra.id).maybeSingle():Promise.resolve({data:null}),
    admin.from('portal_versoes_publicadas').select('revisao_id'),admin.from('portal_contas').select('cliente_id'),admin.from('portal_visualizacoes').select('revisao_id,arquivo_id')]);
  const pub=publicacao.data;
  const usados=new Set(revisoes.map(r=>r.arquivo_id));
  const disponiveis=arquivos.filter(a=>a.storage_bucket==='drive'&&!usados.has(a.id)&&!copias.data?.some(c=>c.arquivo_id===a.id));
  return <div className="flex flex-col gap-5">
    <section className={cartao}>
      <Link href="/dashboard/obras" className="text-sm underline">← Todas as obras</Link>
      <h1 className="mt-3 text-2xl font-bold">{obra.nome}</h1>
      <p className="mt-2 text-sm text-brand-gray-500">Projetos, documentos e acompanhamento desta obra.</p>
      <nav aria-label="Seções da obra" className="mt-5 flex flex-wrap gap-2">
        {[['projetos','Documentos'],['clientes','Cliente e acesso'],['atualizacoes','Atualizações']].map(([id,label])=><Link key={id} aria-current={aba===id?'page':undefined} className={`border-b-2 px-3 py-2 text-sm font-semibold ${aba===id?'border-brand-black text-brand-black':'border-transparent text-brand-gray-500 hover:text-brand-black'}`} href={`/dashboard/obras/${obra.id}?aba=${id}`}>{label}</Link>)}
        <Link className="oc-button oc-button-soft" href={`/dashboard/despesas?obra=${obra.id}`}>Financeiro</Link>
      </nav>
    </section>
    {aba==='projetos'&&<BibliotecaObra obraId={obra.id} nome={obra.nome}
      items={docs.map(d=>{const rs=revisoes.filter(r=>r.documento_id===d.id),r=rs[0],a=arquivos.find(a=>a.id===r?.arquivo_id),copy=copias.data?.find(c=>c.revisao_id===r?.id);return {id:d.id,titulo:d.titulo,disciplina:d.disciplina,numero:r?.numero??0,total:rs.length,data:r?.created_at??'',formato:(a?.nome_arquivo??'').split('.').pop()?.toUpperCase()??'',publicado:!!r&&!!publicadas.data?.some(p=>p.revisao_id===r.id),pronto:!!copy||/\.(ifc|oryon|glb|gltf|obj|stl|ply|pdf|png|jpe?g|webp)$/i.test(a?.nome_arquivo??''),url:r?`/portal/modelo?obra=${obra.id}&revisao=${r.id}`:''};})}
      pendentes={arquivos.filter(a=>!usados.has(a.id)&&!copias.data?.some(c=>c.arquivo_id===a.id)).map(a=>({id:a.id,nome:a.nome_arquivo??a.nome}))}
      detalhes={docs.map(d=>({id:d.id,content:<div><h3 className="font-bold">{d.titulo}</h3><p className="mt-1 text-xs text-brand-gray-500">Histórico de revisões · {d.disciplina}</p>
            <ul className="mt-3 flex flex-col gap-3">{revisoes.filter(r=>r.documento_id===d.id).map(r=><li key={r.id} className="border-t pt-3 text-sm"><div className="flex flex-wrap justify-between gap-2"><strong>R{String(r.numero).padStart(2,'0')}</strong>
              <Link className="underline" href={`/dashboard/arquivos/${r.arquivo_id}`}>Baixar original</Link></div>
              <p>{arquivos.find(a=>a.id===r.arquivo_id)?.nome_arquivo??'Arquivo original'}</p><p className="text-brand-gray-500">{new Date(r.created_at).toLocaleString('pt-BR',{timeZone:'America/Fortaleza'})}</p><p>{r.observacao}</p><div className="mt-3 flex flex-wrap items-start gap-4"><Link className="underline" href={`/portal/modelo?obra=${obra.id}&revisao=${r.id}`}>Visualizar revisão</Link><Formulario action={publicarVersao} botao={publicadas.data?.some(p=>p.revisao_id===r.id)?'Retirar do portal':'Publicar para cliente'}><input type="hidden" name="revisao_id" value={r.id}/><input type="hidden" name="retirar" value={publicadas.data?.some(p=>p.revisao_id===r.id)?'1':'0'}/></Formulario></div>
              <details className="mt-3"><summary className="cursor-pointer">Vincular cópia visualizável</summary><p className="my-3">Para NWD, NWC ou DWG, adicione uma conversão IFC, ORYON, GLB ou PDF à biblioteca desta obra. O original é preservado.</p><Formulario action={vincularVisualizacao} botao="Vincular cópia"><input type="hidden" name="revisao_id" value={r.id}/><label>Arquivo convertido<select required className={campo} name="arquivo_id" defaultValue=""><option value="" disabled>Selecionar arquivo da obra</option>{arquivos.filter(a=>a.storage_bucket==='drive'&&/\.(ifc|oryon|glb|gltf|obj|stl|ply|pdf|png|jpe?g|webp)$/i.test(a.nome_arquivo??'')).map(a=><option key={a.id} value={a.id}>{a.nome_arquivo}</option>)}</select></label></Formulario></details></li>)}</ul></div>}))
}
      envio={<ZonaDeUpload ativo destino={{area:'obra',obraId:obra.id,pasta:'',tipo:'Projetos'}} rotuloDoDestino={obra.nome} mostrarSeletor><p className="text-sm">1. Envie os arquivos para o Drive desta obra.</p></ZonaDeUpload>}
      registro={<div><h3 className="mb-3 font-semibold">2. Organize como documento ou nova revisão</h3>          {disponiveis.length?<div className="mt-4"><Formulario key={obra.id} action={registrarRevisao} botao="Registrar revisão">
            <label>Documento<select className={campo} name="documento_id" defaultValue=""><option value="">Criar novo documento</option>{docs.map(d=><option key={d.id} value={d.id}>{d.titulo}</option>)}</select></label>
            <label>Título para novo documento<input className={campo} name="titulo" maxLength={120} placeholder="Ex.: Projeto estrutural"/></label>
            <label>Disciplina para novo documento<select className={campo} name="disciplina">{['Geral','Arquitetura','Estrutura','Elétrica','Hidráulica','Documentação'].map(d=><option key={d}>{d}</option>)}</select></label>
            <label>Arquivo do Drive<select className={campo} name="arquivo_id" required defaultValue=""><option value="" disabled>Selecionar arquivo ainda não registrado</option>{disponiveis.map(a=><option key={a.id} value={a.id}>{a.nome_arquivo??a.nome}</option>)}</select></label>
            <label>O que mudou<textarea className={campo} name="observacao" rows={3} maxLength={1000}/></label>
          </Formulario></div>:<p className="mt-4 text-sm">Adicione um novo arquivo à biblioteca desta obra, no Drive, para registrar uma revisão.</p>}</div>}
    />}
    {aba==='clientes'&&<><section className={cartao}>          <h3 className="mb-3 mt-6 font-semibold">Clientes da obra</h3>
          <div className="mb-4 flex flex-wrap gap-3">{vinculos.filter(v=>v.obra_id===obra.id).map(v=><div key={v.cliente_id} className="rounded-brand-sm border p-3">
            <p className="mb-2 font-semibold">{clientes.find(c=>c.id===v.cliente_id)?.nome??'Cliente'}</p>
            <Formulario action={vincularCliente} botao="Remover vínculo"><input type="hidden" name="cliente_id" value={v.cliente_id}/><input type="hidden" name="obra_id" value={obra.id}/><input type="hidden" name="remover" value="1"/></Formulario>
          </div>)}</div>
          {clientes.length>0?<Formulario action={vincularCliente} botao="Vincular cliente"><input type="hidden" name="obra_id" value={obra.id}/>
            <label>Cliente<select name="cliente_id" className={campo} required defaultValue=""><option value="" disabled>Selecionar cliente</option>{clientes.map(c=><option key={c.id} value={c.id}>{c.nome}</option>)}</select></label>
          </Formulario>:<p className="text-sm text-brand-gray-500">Cadastre o primeiro cliente para vinculá-lo a esta obra.</p>}</section>      <section className={cartao}><h2 className="mb-3 font-bold">Cadastrar cliente</h2>
        <Formulario action={salvarCliente} botao="Salvar cliente">
          <label>Nome<input className={campo} name="nome" required minLength={2} maxLength={120}/></label>
          <label>E-mail<input className={campo} name="email" type="email" maxLength={254}/></label>
          <label>Telefone<input className={campo} name="telefone" type="tel" maxLength={30}/></label>
        </Formulario></section>        <section className={cartao}><h2 className="mb-3 font-bold">Gerenciar clientes vinculados</h2>{clientes.filter(c=>vinculos.some(v=>v.obra_id===obra.id&&v.cliente_id===c.id)).map(c=><details key={c.id} className="mb-2 rounded-brand-sm border p-3"><summary className="cursor-pointer">{c.nome} {c.email?`· ${c.email}`:''}</summary>
          <div className="mt-3"><Formulario action={salvarCliente} botao="Salvar alterações"><input type="hidden" name="id" value={c.id}/>
            <label>Nome<input className={campo} name="nome" required defaultValue={c.nome} maxLength={120}/></label>
            <label>E-mail<input className={campo} name="email" type="email" defaultValue={c.email??''}/></label>
            <label>Telefone<input className={campo} name="telefone" defaultValue={c.telefone??''} maxLength={30}/></label>
          </Formulario><div className="mt-5 border-t pt-4"><h3 className="mb-3 font-bold">Login do cliente · {c.ativo?'Ativo':'Suspenso'}</h3>{contas.data?.some(a=>a.cliente_id===c.id)?<p className="mb-3 text-sm">Conta criada. Entrada pelo endereço /login.</p>:<Formulario action={criarAcesso} botao="Criar acesso do cliente"><input type="hidden" name="cliente_id" value={c.id}/><label>Senha inicial<input className={campo} type="password" name="senha" autoComplete="new-password" required minLength={12} maxLength={72}/></label><p className="text-xs">Confira o e-mail antes de criar. A senha não é exibida novamente nem enviada automaticamente.</p></Formulario>}<div className="mt-3"><Formulario action={suspenderAcesso} botao={c.ativo?'Suspender acesso':'Reativar acesso'}><input type="hidden" name="cliente_id" value={c.id}/><input type="hidden" name="ativar" value={c.ativo?'0':'1'}/></Formulario></div></div></div></details>)}</section>
</>}
    {aba==='atualizacoes'&&<><Link className="oc-button oc-button-soft self-start" href={`/portal?obra=${obra.id}`}>Conferir portal do cliente</Link>        <section className={cartao}><h2 className="mb-2 text-lg font-bold">Atualização para o cliente</h2><p className="mb-4 text-sm text-brand-gray-500">Publique um resumo conferido. Deixe valores vazios para ocultá-los. Os números abaixo são uma atualização publicada; não são sincronizados automaticamente com o financeiro.</p>
        <Formulario key={`publicacao-${obra.id}`} action={publicarResumo} botao="Publicar atualização"><input type="hidden" name="obra_id" value={obra.id}/>
          <label>Resumo da obra<textarea name="resumo" className={campo} rows={3} maxLength={4000} defaultValue={pub?.resumo??''}/></label>
          <div className="grid gap-3 md:grid-cols-3"><label>Evolução (%)<input name="progresso" type="number" min="0" max="100" step="0.1" className={campo} defaultValue={pub?.progresso??''}/></label><label>Orçamento (R$)<input name="orcamento" type="number" min="0" step="0.01" className={campo} defaultValue={pub?.orcamento??''}/></label><label>Gastos (R$)<input name="gastos" type="number" min="0" step="0.01" className={campo} defaultValue={pub?.gastos??''}/></label></div>
        </Formulario></section>
</>}
  </div>;
}
