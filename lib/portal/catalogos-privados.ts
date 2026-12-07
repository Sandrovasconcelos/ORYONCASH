import { readFileSync } from "node:fs";
import { join } from "node:path";

// Dados fornecidos fora do Git; não use amostras financeiras como fallback.
type Orcamento = { items: Array<{ item: string; stageName: string }> };
type Tubos = { modelId: string; rows: unknown[] };
function opcional<T>(ler: () => string, valido: (dados: T) => boolean): T | null {
  try {
    const dados: T = JSON.parse(ler());
    if (!dados || !valido(dados)) throw new Error();
    return dados;
  } catch (erro) {
    if ((erro as NodeJS.ErrnoException)?.code === "ENOENT") return null;
    throw new Error("Catálogo BIM indisponível ou inválido.");
  }
}

export function lerOrcamentoPrivado() {
  return opcional<Orcamento>(
    () => readFileSync(join(process.cwd(), "lib/portal/iluminar-budget.json"), "utf8"),
    (dados) => Array.isArray(dados.items),
  );
}
export function lerTubosPrivados() {
  return opcional<Tubos>(
    () => readFileSync(join(process.cwd(), "lib/portal/iluminar-pipes.json"), "utf8"),
    (dados) => typeof dados.modelId === "string" && Array.isArray(dados.rows),
  );
}
