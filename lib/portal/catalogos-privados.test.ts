import { beforeEach, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { lerOrcamentoPrivado, lerTubosPrivados } from "./catalogos-privados";

vi.mock("node:fs", () => ({ readFileSync: vi.fn() }));
beforeEach(() => vi.resetAllMocks());

it("não simula dados financeiros num checkout sem dados privados", () => {
  vi.mocked(readFileSync).mockImplementation(() => {
    throw Object.assign(new Error(), { code: "ENOENT" });
  });
  expect(lerOrcamentoPrivado()).toBeNull();
  expect(lerTubosPrivados()).toBeNull();
});
it("preserva o catálogo fornecido e rejeita formatos inválidos", () => {
  const ficticio = { items: [{ item: "A", stageName: "Teste" }], origem: "fixture" };
  vi.mocked(readFileSync).mockReturnValue(JSON.stringify(ficticio));
  expect(lerOrcamentoPrivado()).toEqual(ficticio);
  expect(() => lerTubosPrivados()).toThrow("Catálogo BIM indisponível ou inválido.");
});
