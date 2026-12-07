'use client';
import {useEffect,useRef,useState} from 'react';
export default function Visita(){
 const started=useRef(false),[ready,setReady]=useState(false),[busy,setBusy]=useState(true),[erro,setErro]=useState('');
 useEffect(()=>{
  if(started.current)return;started.current=true;
  const token=location.hash.slice(1);history.replaceState(null,'','/visita');
  async function abrir(){try{
   if(token){const r=await fetch('/visita/entrar',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token})});const v=await r.json();if(!r.ok)throw Error(v.erro);}
   const r=await fetch('/visita/manifesto',{cache:'no-store'});
   if(!r.ok)throw Error('Acesso indisponível ou expirado. Abra o link compartilhado pela equipe.');
   setReady(true);
  }catch(e){setErro((e as Error).message);}finally{setBusy(false);}}
  void abrir();
 },[]);
 if(ready)return <main className="h-screen bg-white"><header className="flex h-14 items-center justify-between px-5 border-b"><strong>Visita à obra · somente leitura</strong><button onClick={async()=>{const r=await fetch('/visita/entrar',{method:'DELETE'});if(r.ok){setReady(false);setErro('Acesso encerrado. Para retornar, abra novamente o link compartilhado.');}}}>Encerrar acesso</button></header><iframe title="Visita virtual à obra" src="/bim/online.html?visita=1" className="h-[calc(100vh-56px)] w-full border-0"/></main>;
 return <main className="min-h-screen bg-slate-100 grid place-items-center p-6"><section className="bg-white p-8 rounded-2xl shadow-sm max-w-md w-full space-y-5"><h1 className="text-2xl font-semibold">Visita à obra</h1>{busy?<p role="status">Abrindo visualização…</p>:<p role="alert">{erro}</p>}</section></main>;
}
