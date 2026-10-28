import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pareceZipDePasta } from "./gate";
import { lerLinkDePastaZip, linkDePastaZip } from "./linkAssinado";
import {
  acharPastas,
  arquivoEstaNaPasta,
  nomesUnicos,
  pastasDosArquivos,
  pastasMaisJustas,
  repartirEmZips,
  type ArquivoParaPasta,
} from "./pastaPedido";

const arq = (id: string, over: Partial<ArquivoParaPasta> = {}): ArquivoParaPasta => ({
  id,
  area: "obra",
  obra_id: null,
  pasta: "Projeto de Drenagem",
  obraNome: null,
  tipo: "Projetos",
  tamanho_bytes: 1000,
  ...over,
});

const acervo: ArquivoParaPasta[] = [
  arq("1"),
  arq("2"),
  arq("3", { tipo: "Memoriais" }),
  arq("4", { obra_id: "casa7", pasta: null, obraNome: "Casa 7", tipo: "Registro" }),
  arq("5", { obra_id: "casa7", pasta: null, obraNome: "Casa 7", tipo: "Registro" }),
  arq("6", { obra_id: "casa7", pasta: null, obraNome: "Casa 7", tipo: "Projetos" }),
  arq("7", { area: "empresa", pasta: null, obraNome: null, tipo: "Certidões" }),
];
const pastas = pastasDosArquivos(acervo);
const acha = (pedido: string) => pastasMaisJustas(acharPastas(pastas, pedido));

describe("pedido de pasta inteira", () => {
  it("'projeto de drenagem' e exatamente a pasta de mesmo nome", () => {
    const [p] = acha("quero o projeto de drenagem");
    expect(p.nome).toBe("Projeto de Drenagem");
    expect(p.sobras).toBe(0);
    expect(p.total).toBe(3);
  });
  it("'a pasta casa 7' acha a pasta da obra, nao a subpasta", () => {
    const justas = acha("manda a pasta casa 7");
    expect(justas).toHaveLength(1);
    expect(justas[0].nome).toBe("Casa 7");
    expect(justas[0].total).toBe(3);
  });
  it("'registro da casa 7' acha a subpasta por tipo", () => {
    const [p] = acha("manda registro da casa 7");
    expect(p.nome).toBe("Casa 7 › Registro");
    expect(p.filtro.tipo).toBe("Registro");
    expect(p.total).toBe(2);
    expect(p.sobras).toBe(0);
  });
  it("palavra parcial acha com sobras (nao e nome exato)", () => {
    const [p] = acha("manda a pasta drenagem");
    expect(p.nome).toBe("Projeto de Drenagem");
    expect(p.sobras).toBe(1);
  });
  it("empresa sem pasta: 'certidoes da empresa'", () => {
    const [p] = acha("manda as certidoes da empresa");
    expect(p.filtro.area).toBe("empresa");
    expect(p.filtro.tipo).toBe("Certidões");
  });
  it("nao inventa pasta", () => {
    expect(acha("manda a pasta do Aurora")).toHaveLength(0);
    expect(acha("manda tudo")).toHaveLength(0);
  });
  it("o filtro pega so os arquivos da pasta", () => {
    const [casa7] = acha("pasta casa 7");
    expect(acervo.filter((a) => arquivoEstaNaPasta(a, casa7.filtro)).map((a) => a.id)).toEqual(["4", "5", "6"]);
    const [registro] = acha("registro casa 7");
    expect(acervo.filter((a) => arquivoEstaNaPasta(a, registro.filtro)).map((a) => a.id)).toEqual(["4", "5"]);
  });
});

describe("reparte em ZIPs", () => {
  const f = (id: string, nome: string, mb: number | null, tipo = "Projetos") => ({ id, nome, tipo, tamanho_bytes: mb === null ? null : mb * 1024 * 1024 });
  it("cabe tudo num ZIP", () => {
    const r = repartirEmZips([f("a", "B", 10), f("b", "A", 20)], 70 * 1024 * 1024);
    expect(r.partes).toHaveLength(1);
    expect(r.partes[0].map((x) => x.id)).toEqual(["b", "a"]);
    expect(r.grandes).toEqual([]);
  });
  it("divide quando passa do limite e separa o arquivo gigante", () => {
    const r = repartirEmZips([f("a", "A", 40), f("b", "B", 40), f("c", "C", 30), f("d", "D", 200)], 70 * 1024 * 1024);
    expect(r.partes.map((p) => p.map((x) => x.id))).toEqual([["a"], ["b", "c"]]);
    expect(r.grandes.map((x) => x.id)).toEqual(["d"]);
  });
  it("mantem a mesma ordem sempre", () => {
    const a = repartirEmZips([f("2", "X", 1), f("1", "X", 1)], 10_000_000);
    const b = repartirEmZips([f("1", "X", 1), f("2", "X", 1)], 10_000_000);
    expect(a.partes).toEqual(b.partes);
  });
  it("sem tamanho conhecido conta como zero", () => {
    expect(repartirEmZips([f("a", "A", null)], 10).partes).toHaveLength(1);
  });
});

describe("nomes dentro do ZIP", () => {
  it("nao repete", () => {
    expect(nomesUnicos(["a.pdf", "b.pdf", "A.pdf", "a.pdf"])).toEqual(["a.pdf", "b.pdf", "A (2).pdf", "a (3).pdf"]);
  });
});

describe("quando o texto pede a pasta", () => {
  it("entende pasta, zip e tudo", () => {
    expect(pareceZipDePasta("manda a pasta projeto de drenagem")).toEqual({ pedido: true, explicito: true });
    expect(pareceZipDePasta("zipa a casa 7")).toEqual({ pedido: true, explicito: true });
    expect(pareceZipDePasta("manda tudo da casa 7")).toEqual({ pedido: true, explicito: false });
  });
  it("nao confunde com conta ou pedido simples", () => {
    expect(pareceZipDePasta("manda a matricula do lote 12").pedido).toBe(false);
    expect(pareceZipDePasta("manda todas as notas fiscais").pedido).toBe(false);
    expect(pareceZipDePasta("bom dia").pedido).toBe(false);
  });
});

describe("link do ZIP da pasta", () => {
  beforeEach(() => {
    process.env.GOOGLE_CLIENT_SECRET = "segredo-de-teste";
  });
  afterEach(() => vi.useRealTimers());

  const pedido = { a: "obra", o: "abc", p: null, t: "Registro", m: 1000, n: 1 };
  const partes = (url: string) => {
    const u = new URL(url);
    return { d: u.searchParams.get("d"), exp: u.searchParams.get("exp"), sig: u.searchParams.get("sig") };
  };

  it("volta o mesmo pedido", () => {
    const { d, exp, sig } = partes(linkDePastaZip("https://x.app", pedido));
    expect(lerLinkDePastaZip(d, exp, sig)).toEqual(pedido);
  });
  it("recusa pasta trocada, assinatura ruim e link vencido", () => {
    const { d, exp, sig } = partes(linkDePastaZip("https://x.app", pedido));
    const outra = Buffer.from(JSON.stringify({ ...pedido, a: "empresa" })).toString("base64url");
    expect(lerLinkDePastaZip(outra, exp, sig)).toBeNull();
    expect(lerLinkDePastaZip(d, exp, `${sig}x`)).toBeNull();
    expect(lerLinkDePastaZip(null, exp, sig)).toBeNull();
    vi.useFakeTimers();
    vi.setSystemTime(Date.now() + 25 * 3600 * 1000);
    expect(lerLinkDePastaZip(d, exp, sig)).toBeNull();
  });
  it("link de arquivo nao serve como link de pasta", () => {
    expect(lerLinkDePastaZip("abc", "9999999999", "x")).toBeNull();
  });
});
