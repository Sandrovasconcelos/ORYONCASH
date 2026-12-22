"use client";

import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Building2 } from "lucide-react";
import { useRouter } from "next/navigation";

const subscribe = () => () => {};
export function ObraTopo({obras, atual, filtros, mes, calendario}: {
  obras: {id:string; nome:string}[]; atual:string; filtros?: string; mes?: string; calendario?: boolean;
}) {
  const router = useRouter();
  const alvo = useSyncExternalStore(subscribe, () => document.getElementById("obra-topo"), () => null);
  const lista = filtros !== undefined;
  const seletor = <label className="flex min-w-0 items-center gap-2">
    <Building2 size={20} className="shrink-0"/>
    <select aria-label="Obra" value={atual} className="min-h-11 min-w-0 max-w-full truncate bg-transparent pr-1 font-semibold"
      onChange={e => {
        const p = new URLSearchParams(filtros);
        if (mes) p.set("mes", mes);
        p.delete("pagina");
        p.delete("etapa");
        if (e.target.value) p.set("obra", e.target.value); else p.delete("obra");
        router.push((calendario ? "/dashboard/despesas/calendario?" : lista ? "/dashboard/despesas?" : "/dashboard?") + p);
      }}>
      {(lista || calendario) && <option value="">Todas as obras</option>}
      {obras.map(o => <option key={o.id} value={o.id}>{o.nome}</option>)}
    </select>
  </label>;
  return alvo ? createPortal(seletor, alvo) : seletor;
}
