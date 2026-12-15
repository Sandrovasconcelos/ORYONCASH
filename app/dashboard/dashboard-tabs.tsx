"use client";

import { useState } from "react";

const ABAS = [
  { id: "resumo", label: "Resumo", descricao: "Indicadores e gráficos" },
  { id: "detalhes", label: "Detalhes", descricao: "Categorias, etapas e materiais" },
  { id: "atividades", label: "Atividades", descricao: "Últimas alterações" },
] as const;

type AbaId = (typeof ABAS)[number]["id"];

export function DashboardTabs({
  resumo,
  detalhes,
  atividades,
}: {
  resumo: React.ReactNode;
  detalhes: React.ReactNode;
  atividades: React.ReactNode;
}) {
  const [aba, setAba] = useState<AbaId>("resumo");
  const paineis: Record<AbaId, React.ReactNode> = { resumo, detalhes, atividades };

  return (
    <div className="flex flex-col gap-6">
      <div
        role="tablist"
        aria-label="Seções do dashboard"
        className="flex gap-4 border-b border-gray-200"
      >
        {ABAS.map((item) => {
          const ativo = aba === item.id;

          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={ativo}
              onClick={() => setAba(item.id)}
              className={"border-b-2 px-1 py-2 text-sm font-semibold " + (ativo ? "border-brand-red text-black" : "border-transparent text-gray-600")}
              title={item.descricao}
            >{item.label}</button>
          );
        })}
      </div>

      {paineis[aba]}
    </div>
  );
}
