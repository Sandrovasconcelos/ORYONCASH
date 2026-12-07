"use client";

import { useState } from "react";

export function PeriodoLancamentos({ inicio, fim }: { inicio?: string; fim?: string }) {
  const [de, setDe] = useState(inicio ?? "");
  const [ate, setAte] = useState(fim === inicio ? "" : fim ?? "");
  return (
    <fieldset className="flex flex-wrap items-end gap-3">
      <legend className="mb-1 text-xs font-semibold">Data do lançamento</legend>
      <label className="flex flex-col text-xs">De
        <input className="oc-input" type="date" name="dataInicio" value={de}
          required={Boolean(ate)} onChange={e => setDe(e.target.value)} />
      </label>
      <label className="flex flex-col text-xs">Até (opcional)
        <input className="oc-input" type="date" min={de || undefined} value={ate}
          onChange={e => setAte(e.target.value)} />
      </label>
      <input type="hidden" name="dataFim" value={ate || de} />
    </fieldset>
  );
}
