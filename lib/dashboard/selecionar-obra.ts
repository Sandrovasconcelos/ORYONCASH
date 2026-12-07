/** Padrão do seletor de contexto; não se aplica a filtros globais nem a cadastros. */
export function selecionarObra<T extends { id: string; nome: string }>(
  obras: readonly T[],
  idSolicitado?: string | null,
): T | null {
  return obras.find((obra) => obra.id === idSolicitado)
    ?? obras.find((obra) => obra.nome.trim().replace(/\s+/g, " ").toLowerCase() === "02 costa amalfitana")
    ?? obras[0]
    ?? null;
}
