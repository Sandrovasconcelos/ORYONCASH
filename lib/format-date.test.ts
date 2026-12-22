import { describe, expect, it } from "vitest";
import { formatDataBrasil, formatRegistroBrasil } from "./format-date";

describe("formatDataBrasil", () => {
  it("data sem hora nao volta um dia por causa do fuso", () => {
    expect(formatDataBrasil("2026-08-21")).toBe("21/08/2026");
    expect(formatDataBrasil("2026-08-01")).toBe("01/08/2026");
  });

  it("timestamp completo continua convertido pro horario do Brasil", () => {
    // 01:00 UTC do dia 22 = 22h do dia 21 em Fortaleza (UTC-3)
    expect(formatDataBrasil("2026-08-22T01:00:00Z")).toBe("21/08/2026");
  });
});

describe("horário de cadastro dos lançamentos", () => {
  it("exibe o dia local mesmo quando UTC já virou o dia", () => {
    expect(formatRegistroBrasil("2026-12-22T01:44:51.123456+00:00")).toBe("21/12/2026 às 22:44");
  });
  it("mantém os minutos e a meia-noite em formato de 24 horas", () => {
    expect(formatRegistroBrasil("2026-12-22T03:05:00Z")).toBe("22/12/2026 às 00:05");
    expect(formatRegistroBrasil("2026-12-22T02:44:00-03:00")).toBe("22/12/2026 às 02:44");
  });
  it("não inventa uma hora quando só existe a data ou o cadastro é inválido", () => {
    for (const valor of [null, "", "2026-12-21", "inválido"]) {
      expect(formatRegistroBrasil(valor)).toBeNull();
    }
  });
});
