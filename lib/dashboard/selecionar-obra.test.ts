import { describe, expect, it } from "vitest";
import { selecionarObra } from "./selecionar-obra";

const obras = [
  { id: "1", nome: "teste" },
  { id: "2", nome: "01 Costa Amalfitana" },
  { id: "3", nome: " 02  COSTA AMALFITANA " },
];

describe("seletor de contexto de obra", () => {
  it("prefere a 02 mesmo que não seja a primeira", () => {
    expect(selecionarObra(obras)).toEqual(obras[2]);
  });
  it("preserva a escolha explícita", () => {
    expect(selecionarObra(obras, "2")).toEqual(obras[1]);
  });
  it("usa a preferência se o link traz um id indisponível", () => {
    expect(selecionarObra(obras, "ausente")).toEqual(obras[2]);
  });
  it("preserva o padrão anterior quando a 02 não está disponível", () => {
    expect(selecionarObra(obras.slice(0, 2))).toEqual(obras[0]);
    expect(selecionarObra([])).toBeNull();
  });
});
