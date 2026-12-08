"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { alternarItens } from "@/lib/despesas/selecao";

type SelecaoContextValue = {
  selecionados: Set<string>;
  toggle: (id: string) => void;
  toggleTodos: (ids: string[]) => void;
  limpar: () => void;
  remover: (ids: string[]) => void;
};

const SelecaoContext = createContext<SelecaoContextValue | null>(null);

export function SelecaoLancamentosProvider({ children }: { children: React.ReactNode }) {
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());

  const toggle = useCallback((id: string) => {
    setSelecionados((atual) => {
      const novo = new Set(atual);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });
  }, []);

  const toggleTodos = useCallback((ids: string[]) => {
    setSelecionados(atual => alternarItens(atual, ids));
  }, []);

  const limpar = useCallback(() => setSelecionados(new Set()), []);
  const remover = useCallback((ids: string[]) => setSelecionados(atual => {
    const novo = new Set(atual);
    ids.forEach(id => novo.delete(id));
    return novo;
  }), []);

  const value = useMemo(
    () => ({ selecionados, toggle, toggleTodos, limpar, remover }),
    [selecionados, toggle, toggleTodos, limpar, remover]
  );

  return <SelecaoContext.Provider value={value}>{children}</SelecaoContext.Provider>;
}

export function useSelecaoLancamentos() {
  const ctx = useContext(SelecaoContext);
  if (!ctx) {
    throw new Error("useSelecaoLancamentos precisa estar dentro de SelecaoLancamentosProvider");
  }
  return ctx;
}
