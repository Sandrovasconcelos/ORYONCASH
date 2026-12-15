import { CircleCheck, Clock, CircleHelp } from "lucide-react";
import type { Situacao } from "@/lib/dashboard/painel-financeiro";

export function SituacaoBanco({valor="Indisponível"}:{valor?:Situacao}) {
  const ok = valor==="Conciliado";
  const revisar = valor==="Revisar";
  const Icone = ok ? CircleCheck : revisar ? Clock : CircleHelp;
  return <span className={"inline-flex w-fit items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1 text-xs font-semibold " +
    (ok?"bg-emerald-50 text-emerald-800":revisar?"bg-amber-100 text-amber-900":"bg-gray-100 text-gray-600")}
    title={ok ? "Débito vinculado ao lançamento ou ao pagamento do grupo" : revisar ? "Sem débito conciliado na conta do lançamento" : "Não foi possível consultar a conciliação"}>
    <Icone size={16}/>{valor}
  </span>;
}
