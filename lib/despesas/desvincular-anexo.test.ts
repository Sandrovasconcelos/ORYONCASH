import { describe, expect, it, vi } from "vitest";
import { desvincularAnexo } from "./desvincular-anexo";

function simular(origem: string, count: number | null, error: unknown = null) {
  const documento = { origem, storage_bucket: "comprovantes", storage_path: "dashboard/item/foto.pdf" };
  const removerArquivo = vi.fn();
  const despesa = vi.fn(() => ({ select: () => ({ maybeSingle: () => ({ throwOnError: async () => ({ data: documento }) }) }) }));
  const id = vi.fn(() => ({ eq: despesa }));
  const contar = vi.fn(() => ({ eq: () => ({ eq: async () => ({ count, error }) }) }));
  const db = { from: () => ({ select: contar, delete: () => ({ eq: id }) }), storage: { from: () => ({ remove: removerArquivo }) } };
  return { executar: () => desvincularAnexo(db as unknown as Parameters<typeof desvincularAnexo>[0], "item", "anexo"), removerArquivo, id, despesa, contar };
}
describe("arquivo anexado em vários lançamentos", () => {
  it("não destrói o original compartilhado pelo WhatsApp, mesmo quando o último vínculo é removido", async () => {
    const s = simular("whatsapp", 0);
    await s.executar();
    expect(s.id).toHaveBeenCalledWith("id", "anexo");
    expect(s.despesa).toHaveBeenCalledWith("despesa_id", "item");
    expect(s.contar).not.toHaveBeenCalled();
    expect(s.removerArquivo).not.toHaveBeenCalled();
  });
  it.each([1, 5, null])("preserva o upload se existem vínculos ou contagem incerta: %s", async count => {
    const s = simular("dashboard", count);
    await s.executar();
    expect(s.removerArquivo).not.toHaveBeenCalled();
  });
  it("preserva em caso de erro e remove só arquivos próprios sem referências", async () => {
    const erro = simular("dashboard", 0, new Error("falhou"));
    await erro.executar();
    expect(erro.removerArquivo).not.toHaveBeenCalled();
    const semRefs = simular("dashboard", 0);
    await semRefs.executar();
    expect(semRefs.removerArquivo).toHaveBeenCalledWith(["dashboard/item/foto.pdf"]);
  });
});
