'use server';
import { revalidatePath } from 'next/cache';
import { contextoPortal } from '@/lib/portal/acesso';
import { dadosCliente, idValido, mensagemRegistro } from '@/lib/portal/validacao';
export type Resultado = {erro?:string; sucesso?:string};
export async function salvarCliente(_:Resultado, form:FormData):Promise<Resultado> {
  const {db,autorizado}=await contextoPortal();
  if (!autorizado) return {erro:'Acesso restrito à equipe autorizada.'};
  let dados;
  try {dados=dadosCliente(form);} catch(e) {return {erro:(e as Error).message};}
  const id=form.get('id');
  if (id && !idValido(id)) return {erro:'Cliente inválido.'};
  const r=id ? await db.from('portal_clientes').update(dados).eq('id',String(id)).select('id').single()
    :await db.from('portal_clientes').insert(dados).select('id').single();
  if (r.error) return {erro:mensagemRegistro(r.error.code)};
  revalidatePath('/dashboard/central-obras');revalidatePath('/dashboard/obras','layout');
  return {sucesso:'Cliente salvo. Este cadastro ainda não cria um login.'};
}
export async function vincularCliente(_:Resultado,form:FormData):Promise<Resultado> {
  const {db,autorizado}=await contextoPortal();
  if (!autorizado) return {erro:'Acesso restrito à equipe autorizada.'};
  const cliente_id=form.get('cliente_id'), obra_id=form.get('obra_id');
  if (!idValido(cliente_id)||!idValido(obra_id)) return {erro:'Selecione cliente e obra.'};
  const {data:obra}=await db.from('obras').select('id').eq('id',obra_id).is('deleted_at',null).maybeSingle();
  if (!obra) return {erro:'Obra indisponível.'};
  const remover=form.get('remover')==='1';
  const r=remover ? await db.from('portal_cliente_obras').delete().eq('cliente_id',cliente_id).eq('obra_id',obra_id)
    :await db.from('portal_cliente_obras').upsert({cliente_id,obra_id},{onConflict:'cliente_id,obra_id'});
  if(r.error) return {erro:mensagemRegistro(r.error.code)};
  revalidatePath('/dashboard/central-obras');revalidatePath('/dashboard/obras','layout');
  return {sucesso:remover?'Vínculo removido.':'Cliente vinculado à obra.'};
}
export async function registrarRevisao(_:Resultado,form:FormData):Promise<Resultado> {
  const {db,autorizado}=await contextoPortal();
  if(!autorizado) return {erro:'Acesso restrito à equipe autorizada.'};
  const arquivo=form.get('arquivo_id'), documento=form.get('documento_id');
  const titulo=String(form.get('titulo')??'').trim(), observacao=String(form.get('observacao')??'').trim();
  if(!idValido(arquivo)|| (documento && !idValido(documento))) return {erro:'Selecione o arquivo e o documento.'};
  if(!documento && (titulo.length<2||titulo.length>120)) return {erro:'Informe o título do documento.'};
  if(observacao.length>1000) return {erro:'Use até 1.000 caracteres na descrição da revisão.'};
  const r=await db.rpc('portal_registrar_revisao',{p_arquivo:arquivo,p_titulo:titulo,
    p_disciplina:String(form.get('disciplina')??'Geral'),p_observacao:observacao,p_documento:documento?String(documento):null});
  if(r.error) return {erro:mensagemRegistro(r.error.code)};
  revalidatePath('/dashboard/central-obras');revalidatePath('/dashboard/obras','layout');
  return {sucesso:'Revisão registrada. As versões anteriores foram preservadas.'};
}
