import { expect, it } from "vitest";
import { tipoAnexo } from "./tipo-anexo";

it.each(["", "application/octet-stream", "application/pdf; charset=binary"])(
  "reconhece um PDF sem depender do MIME %s", async type => {
    expect(await tipoAnexo(new Blob(["%PDF-1.7\n"], { type }))).toBe("application/pdf");
  },
);
it("reconhece nota JPEG e rejeita página de erro mesmo com MIME de PDF", async () => {
  expect(await tipoAnexo(new Blob([new Uint8Array([255, 216, 255, 224])]))).toBe("image/jpeg");
  expect(await tipoAnexo(new Blob(["<html>Erro</html>"], { type: "application/pdf" }))).toBeNull();
});
