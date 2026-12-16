import { describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { assinarArquivos } from "./links";

function arquivo(storage_path: string, storage_bucket = "notas") {
  return { storage_bucket, storage_path, url: null as string | null };
}

function simular(falha = false) {
  const chamadas: { paths?: string[]; expiresIn: number }[] = [];
  const storage = createClient("https://teste.invalid", "teste", {
    global: {
      fetch: async (url, init) => {
        const body = JSON.parse(String(init?.body));
        chamadas.push(body);
        const caminho = String(url).split("/object/sign/")[1];
        if (!body.paths) {
          if (caminho.endsWith("ausente")) return Response.json({ message: "ausente" }, { status: 404 });
          return Response.json({ signedURL: "/individual/" + caminho });
        }
        if (falha) return Response.json({ message: "erro" }, { status: 503 });
        return Response.json(body.paths.toReversed().filter((path: string) => path !== "omitido")
          .map((path: string) => path === "ausente" ? { path, error: "ausente" } :
            { path, signedURL: "/lote/" + caminho + "/" + path }));
      },
    },
  }).storage;
  return { storage, chamadas };
}

describe("links de documentos", () => {
  it("assina uma vez a nota e o Pix dos sete itens, mantendo os 14 vínculos", async () => {
    const { storage, chamadas } = simular();
    const itens = Array.from({ length: 7 }, () => [arquivo("nota"), arquivo("pix")]).flat();
    await assinarArquivos(storage, itens, 3600);
    expect(chamadas).toEqual([{ paths: ["nota", "pix"], expiresIn: 3600 }]);
    for (const item of itens) expect(item.url).toContain("/lote/notas/" + item.storage_path);
  });

  it("isola buckets, chamadas e prazos e não consulta uma lista vazia", async () => {
    const { storage, chamadas } = simular();
    await assinarArquivos(storage, [], 3600);
    const itens = [arquivo("x"), arquivo("x", "outro")];
    await assinarArquivos(storage, itens, 3600);
    expect(itens[0].url).not.toBe(itens[1].url);
    await assinarArquivos(storage, itens, 604800);
    expect(chamadas.map(c => c.expiresIn)).toEqual([3600, 3600, 604800, 604800]);
  });

  it("repete somente os caminhos sem resposta válida", async () => {
    const { storage, chamadas } = simular();
    const itens = ["ok","omitido","ausente","ausente"].map(p => arquivo(p));
    await assinarArquivos(storage, itens, 3600);
    expect(chamadas).toHaveLength(3);
    expect(itens[0].url).toContain("/lote/notas/ok");
    expect(itens[1].url).toContain("/individual/notas/omitido");
    expect(itens.slice(2).map(i => i.url)).toEqual([null, null]);
  });

  it("recupera o lote com falha pela assinatura individual", async () => {
    const { storage, chamadas } = simular(true);
    const itens = [arquivo("1"), arquivo("2"), arquivo("1")];
    await assinarArquivos(storage, itens, 604800);
    expect(chamadas).toHaveLength(3);
    expect(itens.every(i => i.url?.includes("/individual/"))).toBe(true);
  });

  it("limita o tamanho dos pedidos sem cortar o último documento", async () => {
    const { storage, chamadas } = simular();
    const itens = Array.from({ length: 200 }, (_, i) => arquivo(String(i)));
    await assinarArquivos(storage, itens, 604800);
    expect(chamadas.map(c => c.paths?.length)).toEqual([80,80,40]);
    expect(itens.every(i => i.url?.endsWith("/" + i.storage_path))).toBe(true);
  });
});
