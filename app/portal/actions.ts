 'use server';
import {redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';
import type {Resultado} from '@/app/dashboard/central-obras/actions';
export async function sair(){await (await createClient()).auth.signOut();redirect('/login');}
export async function alterarSenha(_:Resultado,f:FormData):Promise<Resultado>{
 const db=await createClient();const {data:{user}}=await db.auth.getUser();if(!user)return {erro:'Entre novamente.'};
 const password=String(f.get('senha')??'');if(password.length<12||password.length>72)return {erro:'Use entre 12 e 72 caracteres.'};
 const {error}=await db.auth.updateUser({password});return error?{erro:'Não foi possível alterar. Entre novamente e confira os requisitos da senha.'}:{sucesso:'Senha alterada.'};
}
