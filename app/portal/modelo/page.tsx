import Link from 'next/link';
import {notFound} from 'next/navigation';
import {acessoObra} from '@/lib/portal/cliente';
import ViewerFrame from './viewer-frame';
export const dynamic='force-dynamic';
export default async function Modelo({searchParams}:{searchParams:Promise<{obra?:string;revisao?:string}>}){const p=await searchParams;const s=await acessoObra(p.obra??'');if(!s)notFound();const query=new URLSearchParams({obra:s.obra.id});if(p.revisao)query.set('revisao',p.revisao);return <main className="h-screen bg-white"><header className="flex h-14 items-center justify-between border-b px-5"><strong>{s.obra.nome} · Projetos</strong><Link className="underline" href={s.operador?`/dashboard/obras/${s.obra.id}`:`/portal?obra=${s.obra.id}`}>Voltar à obra</Link></header><ViewerFrame src={`/bim/online.html?${query}`} obraId={s.obra.id} podeEnviar={s.operador}/></main>;}
