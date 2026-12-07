 'use server';
import {revalidatePath} from 'next/cache';
import {contextoPortal} from '@/lib/portal/acesso';
import {createAdminClient} from '@/lib/supabase/admin';
import {idValido} from '@/lib/portal/validacao';
import type {Resultado} from './actions';
export async function publicarResumo(_:Resultado,f:FormData):Promise<Resultado>{
 const {autorizado}=await contextoPortal();if(!autorizado)return {erro:'Acesso restrito.'};
 const obra_id=String(f.get('obra_id'));if(!idValido(obra_id))return {erro:'Obra inválida.'};
 const valor=(k:string)=>String(f.get(k)??'').trim()===''?null:Number(f.get(k));
 const resumo=String(f.get('resumo')??'').trim(),progresso=valor('progresso'),orcamento=valor('orcamento'),gastos=valor('gastos');
 if(resumo.length>4000||[progresso,orcamento,gastos].some(n=>n!==null&&(!Number.isFinite(n)||n<0))||(progresso??0)>100)return {erro:'Confira os valores informados.'};
 const admin=createAdminClient();const {data:obra}=await admin.from('obras').select('id').eq('id',obra_id).is('deleted_at',null).maybeSingle();if(!obra)return {erro:'Obra indisponível.'};
 const {error}=await admin.from('portal_publicacoes').upsert({obra_id,resumo,progresso,orcamento,gastos,atualizado_em:new Date().toISOString()});
 if(error)return {erro:'Não foi possível publicar.'};revalidatePath('/portal');revalidatePath('/dashboard/central-obras');revalidatePath('/dashboard/obras','layout');return {sucesso:'Informações publicadas. Campos vazios não aparecem para o cliente.'};
}
export async function publicarVersao(_:Resultado,f:FormData):Promise<Resultado>{
 const {autorizado}=await contextoPortal();if(!autorizado)return {erro:'Acesso restrito.'};
 const revisao_id=String(f.get('revisao_id'));if(!idValido(revisao_id))return {erro:'Revisão inválida.'};
 const db=createAdminClient();const retirar=f.get('retirar')==='1';
 const {error}=retirar?await db.from('portal_versoes_publicadas').delete().eq('revisao_id',revisao_id):await db.from('portal_versoes_publicadas').upsert({revisao_id});
 if(error)return {erro:'Não foi possível alterar a publicação.'};revalidatePath('/portal');revalidatePath('/dashboard/central-obras');revalidatePath('/dashboard/obras','layout');return {sucesso:retirar?'Publicação retirada.':'Revisão disponível para os clientes vinculados à obra.'};
}
export async function vincularVisualizacao(_:Resultado,f:FormData):Promise<Resultado>{
 const {autorizado}=await contextoPortal();if(!autorizado)return {erro:'Acesso restrito.'};
 const revisao_id=String(f.get('revisao_id')),arquivo_id=String(f.get('arquivo_id'));if(!idValido(revisao_id)||!idValido(arquivo_id))return {erro:'Selecione revisão e cópia visualizável.'};
 const db=createAdminClient();const {data:a}=await db.from('arquivos').select('nome_arquivo').eq('id',arquivo_id).maybeSingle();
 if(!a||! /\.(ifc|oryon|glb|gltf|obj|stl|ply|pdf|png|jpg|jpeg|webp)$/i.test(a.nome_arquivo??''))return {erro:'Use IFC, ORYON, GLB, GLTF incorporado, OBJ, STL, PLY, PDF ou imagem.'};
 const {error}=await db.from('portal_visualizacoes').upsert({revisao_id,arquivo_id});
 if(error)return {erro:'A cópia precisa estar no Drive e pertencer à mesma obra.'};revalidatePath('/dashboard/central-obras');revalidatePath('/dashboard/obras','layout');return {sucesso:'Cópia visualizável vinculada; original preservado.'};
}
export async function criarAcesso(_:Resultado,f:FormData):Promise<Resultado>{
 const {autorizado}=await contextoPortal();if(!autorizado)return {erro:'Acesso restrito.'};
 const cliente_id=String(f.get('cliente_id')),password=String(f.get('senha')??'');
 if(!idValido(cliente_id)||password.length<12||password.length>72)return {erro:'Use uma senha entre 12 e 72 caracteres.'};
 const db=createAdminClient();const {data:c}=await db.from('portal_clientes').select('id,email,ativo').eq('id',cliente_id).maybeSingle();
 if(!c?.email||!c.ativo)return {erro:'Cadastre o e-mail do cliente e mantenha o cadastro ativo.'};
 const {data:existe}=await db.from('portal_contas').select('usuario_id').eq('cliente_id',cliente_id).maybeSingle();if(existe)return {erro:'Este cliente já possui acesso.'};
 const {data,error}=await db.auth.admin.createUser({email:c.email,password,email_confirm:true});
 if(error||!data.user)return {erro:'Não foi possível criar a conta. Confira se o e-mail já está cadastrado e se a senha atende aos requisitos.'};
 const r=await db.from('portal_contas').insert({cliente_id,usuario_id:data.user.id});
 if(r.error){await db.auth.admin.deleteUser(data.user.id);return {erro:'Não foi possível vincular o acesso. Tente novamente.'};}
 revalidatePath('/dashboard/central-obras');revalidatePath('/dashboard/obras','layout');return {sucesso:'Acesso criado. Entregue o e-mail e a senha ao cliente por um canal privado. Ele pode alterar a senha no portal.'};
}
export async function suspenderAcesso(_:Resultado,f:FormData):Promise<Resultado>{
 const {db,autorizado}=await contextoPortal();if(!autorizado)return {erro:'Acesso restrito.'};const id=String(f.get('cliente_id'));if(!idValido(id))return {erro:'Cliente inválido.'};
 const {error}=await db.from('portal_clientes').update({ativo:f.get('ativar')==='1'}).eq('id',id);if(error)return {erro:'Não foi possível atualizar o acesso.'};revalidatePath('/dashboard/central-obras');revalidatePath('/dashboard/obras','layout');return {sucesso:'Permissão atualizada.'};
}
