import {contextoPortal} from './acesso';
export async function exigirEquipe(){const s=await contextoPortal();if(!s.autorizado)throw Error('Acesso restrito à equipe.');return s;}
