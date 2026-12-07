'use client';
import {useActionState} from 'react';
import type {Resultado} from './actions';
export function Formulario({action,children,botao}:{action:(state:Resultado,data:FormData)=>Promise<Resultado>;children:React.ReactNode;botao:string}) {
  const [state,submit,pending]=useActionState(action,{});
  return <form action={submit} className="flex flex-col gap-3">
    <fieldset disabled={pending} className="flex min-w-0 flex-col gap-3">{children}
      <button className="oc-button oc-button-primary self-start" type="submit">{pending?'Salvando…':botao}</button>
    </fieldset>
    {state.erro&&<p role="alert" className="text-sm text-red-700">{state.erro}</p>}
    {state.sucesso&&<p role="status" className="text-sm text-green-800">{state.sucesso}</p>}
  </form>;
}
