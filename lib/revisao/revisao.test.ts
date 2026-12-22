import { beforeEach, describe, it, expect, vi } from "vitest";
import { iniciar, responder } from "./conversa";
import { aplicar, grupos, pendente, type Revisao } from "./modelo";
import { ESTADO, substituir } from "./sessao";
import {
  parseIncomingMessage,
  type IncomingMessage,
} from "@/lib/whatsapp/parse";
import { saveSession, type Session } from "@/lib/whatsapp/session";
import { sendButtons } from "@/lib/whatsapp/messages";
import { chamarGemini } from "@/lib/gemini/chamarGemini";
import { POST } from "@/app/api/revisao-nota/route";
import { sendWhatsAppMessage } from "@/lib/whatsapp/graph";
const db = vi.hoisted(() => ({ maybeSingle: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => {
    const q = { from: () => q, select: () => q, eq: () => q, ...db };
    return q;
  },
}));
vi.mock("./sessao", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./sessao")>()),
  substituir: vi.fn(async () => true),
}));
vi.mock("@/lib/whatsapp/session", () => ({ saveSession: vi.fn() }));
vi.mock("@/lib/whatsapp/messages", () => ({
  sendText: vi.fn(),
  sendButtons: vi.fn(),
}));
vi.mock("@/lib/whatsapp/graph", () => ({ sendWhatsAppMessage: vi.fn() }));
vi.mock("@/lib/gemini/chamarGemini", () => ({ chamarGemini: vi.fn() }));
vi.mock("@/lib/whatsapp/media", () => ({
  downloadWhatsAppMedia: async () => ({
    buffer: Buffer.from("teste"),
    mimeType: "audio/ogg; codecs=opus",
  }),
}));
vi.mock("@/lib/conciliacao/enviarExtrato", () => ({
  listarContasBancarias: async () => [{ id: "b", nome: "Banco" }],
}));
vi.mock("@/lib/conversation/queries", () => ({
  listCategorias: async () => [
    { id: "c", nome: "Material", usa_etapa: true },
    { id: "d", nome: "Outra", usa_etapa: false },
  ],
  listEtapasParaObra: async () => [
    { id: "e", nome: "Elétrica" },
    { id: "f", nome: "Hidráulica" },
  ],
  listObrasAtivas: async () => [{ id: "o", nome: "Obra" }],
}));
const msg: IncomingMessage = {
  from: "teste",
  id: "id",
  text: null,
  replyId: null,
  media: null,
};
const itens = Array.from({ length: 108 }, (_, p) => ({
  descricao: "Produto " + (p + 1),
  valorTotal: 1.01,
}));
function ia(mudancas: unknown[]) {
  vi.mocked(chamarGemini).mockResolvedValueOnce(
    Response.json({
      candidates: [
        { content: { parts: [{ text: JSON.stringify({ mudancas }) }] } },
      ],
    }),
  );
}
let r: Revisao, s: Session;
const confirmar = () =>
  responder(s, { ...msg, replyId: "rev:" + r.versao + ":ok" });
beforeEach(async () => {
  vi.clearAllMocks();
  ia([{ itens: itens.map((_, p) => p + 1), categoria: 1, etapa: 1 }]);
  await iniciar("teste", {}, "o", "Nota", 109.08, itens);
  s = {
    telefone: "teste",
    estado_atual: ESTADO,
    dados_coletados: vi.mocked(saveSession).mock.calls[0][2]!,
  };
  r = s.dados_coletados.revisao as Revisao;
});
describe("revisão em grupo", () => {
  it("classifica 108 itens em uma chamada e mantém os centavos", () => {
    expect(chamarGemini).toHaveBeenCalledTimes(1);
    expect(grupos(r)[0]).toMatchObject({ centavos: 10908 });
    expect(sendButtons).toHaveBeenCalledTimes(1);
    expect(vi.mocked(sendButtons).mock.calls[0][2][0].title).toBe(
      "Confirmar tudo",
    );
  });
  it("corrige os últimos três pelo áudio sem confirmar", async () => {
    ia([{ itens: [106, 107, 108], etapa: 2 }]);
    await responder(s, {
      ...msg,
      media: { id: "audio", mimeType: "audio/ogg" },
    });
    expect(JSON.stringify(vi.mocked(chamarGemini).mock.calls[1])).toContain(
      '"mime_type":"audio/ogg"',
    );
    const [_, estado, dados] = vi.mocked(substituir).mock.calls[0];
    expect(_.telefone).toBe("teste");
    expect(estado).toBe(ESTADO);
    const novo = dados.revisao as Revisao;
    expect(novo.versao).not.toBe(r.versao);
    expect(grupos(novo).map((g) => g.itens.length)).toEqual([105, 3]);
    expect(novo.total).toBe(r.total);
  });
  it("rejeita índice duplicado, ausente ou categoria estranha", () => {
    for (const indices of [[1, 1], [0], [109], []])
      expect(() =>
        aplicar(r, { mudancas: [{ itens: indices, etapa: 2 }] }),
      ).toThrow();
    expect(() =>
      aplicar(r, { mudancas: [{ itens: [2], categoria: 77 }] }),
    ).toThrow();
  });
  it("nega a confirmação de pendência", async () => {
    r.itens[0].etapa = 0;
    expect(await confirmar()).toBeUndefined();
    expect(substituir).not.toHaveBeenCalled();
  });
  it("só aceita o botão da versão atual e exige troca atômica", async () => {
    await responder(s, { ...msg, replyId: "rev:antiga:ok" });
    await responder(s, { ...msg, text: "confirmar tudo" });
    expect(substituir).not.toHaveBeenCalled();
    vi.mocked(substituir).mockResolvedValueOnce(false);
    expect(await confirmar()).toBeUndefined();
    expect(await confirmar()).toBe(r);
  });
  it("aceita códigos sem nova chamada e remove etapa quando inaplicável", async () => {
    await responder(s, { ...msg, text: "G1 C2" });
    const novo = vi.mocked(substituir).mock.calls[0][2].revisao as Revisao;
    expect(novo.itens.every((i) => !i.etapa && !pendente(novo, i))).toBe(true);
    expect(chamarGemini).toHaveBeenCalledTimes(1);
  });
  it("abre Flow e valida resposta nativa vinculada à versão", async () => {
    vi.stubEnv("WHATSAPP_REVISAO_FLOW_ID", "123");
    await responder(s, { ...msg, text: "formulário" });
    expect(sendWhatsAppMessage).toHaveBeenCalledOnce();
    const flow = (flow_token: string) =>
      parseIncomingMessage({
        entry: [
          {
            changes: [
              {
                value: {
                  messages: [
                    {
                      from: "teste",
                      type: "interactive",
                      interactive: {
                        type: "nfm_reply",
                        nfm_reply: {
                          response_json: JSON.stringify({
                            flow_token,
                            alvo: "1",
                            etapa: "2",
                          }),
                        },
                      },
                    },
                  ],
                },
              },
            ],
          },
        ],
      })!;
    await responder(s, flow("antigo"));
    expect(substituir).not.toHaveBeenCalled();
    await responder(s, flow(r.versao));
    expect(substituir).toHaveBeenCalledOnce();
    vi.unstubAllEnvs();
  });
  it("protege o link pessoal e limita a edição ao rascunho", async () => {
    const req = (mudancas?: unknown) =>
      new Request("https://example.org", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chave: "a".repeat(36), mudancas }),
      });
    db.maybeSingle.mockResolvedValue({ data: s });
    r.ate = Date.now() - 1;
    expect((await POST(req())).status).toBe(410);
    r.ate = Date.now() + 5000;
    const json = await (await POST(req())).json();
    expect(json.versao).toBe("");
    expect(json.contas).toEqual([]);
    expect(json.telefone).toBeUndefined();
    expect(
      (await POST(req([{ itens: [1], etapa: 2, valorTotal: 0 }]))).ok,
    ).toBe(true);
    const novo = vi.mocked(substituir).mock.calls[0][2].revisao as Revisao;
    expect(novo.itens[0].valorTotal).toBe(1.01);
    expect(novo.ate).toBeUndefined();
  });
  it("mantém rascunho se Gemini falhar", async () => {
    vi.mocked(chamarGemini).mockRejectedValueOnce(Error());
    await responder(s, { ...msg, text: "troque os três últimos" });
    expect(substituir).not.toHaveBeenCalled();
    expect(vi.mocked(sendButtons).mock.calls.at(-1)?.[1]).toContain(
      "Mantive os itens",
    );
  });
});

it("retoma uma nota antiga sem reenviar o PDF e agrupa quando a IA está indisponível", async () => {
  delete r.triagem;
  r.itens = Array.from({ length: 114 }, (_, p) => ({
    ...r.itens[0],
    descricao: p < 100 ? "FITA ISOLANTE 10M" : "ARAME RECOZIDO " + p,
    categoria: 0,
    etapa: 0,
  }));
  r.titulo =
    "Loja\n\n📉 *Desconto identificado:* valor de tabela de cada item.";
  r.total = 110;
  vi.mocked(chamarGemini).mockRejectedValueOnce(new Error("429"));
  await responder(s, { ...msg, text: "resumo" });
  const [, estado, dados] = vi.mocked(substituir).mock.calls[0];
  const novo = dados.revisao as Revisao;
  expect(estado).toBe(ESTADO);
  expect(grupos(novo).map((x) => x.itens.length)).toEqual([100, 14]);
  const [, body, botoes] = vi.mocked(sendButtons).mock.calls.at(-1)!;
  expect(body).toContain("100 de 114");
  expect(body).toContain("ARAME RECOZIDO");
  expect(body).not.toMatch(/tabela|Sem categoria|G1/);
  expect(botoes[0].title).toBe("Revisar agora");
  expect(body.length).toBeLessThan(1024);
  expect(botoes.some((b) => b.title === "Confirmar tudo")).toBe(false);
  await responder(
    { ...s, dados_coletados: dados },
    { ...msg, replyId: botoes[0].id },
  );
  expect(sendWhatsAppMessage).toHaveBeenCalledWith(
    expect.objectContaining({
      interactive: expect.objectContaining({ type: "list" }),
    }),
  );
  await responder(
    { ...s, dados_coletados: dados },
    { ...msg, replyId: botoes[0].id + "-2" },
  );
  const fim = vi.mocked(substituir).mock.calls.at(-1)![2].revisao as Revisao;
  expect(fim.itens[113].etapa).toBe(2);
  expect(fim.itens[0].etapa).toBe(1);
  expect(vi.mocked(sendButtons).mock.calls.at(-1)![2][0].title).toBe(
    "Confirmar tudo",
  );
});
it("preserva as sugestões válidas quando há um índice inválido ou duplicado", async () => {
  ia([
    { itens: [1, 2, 999], categoria: 1, etapa: 1 },
    { itens: [2, 3], categoria: 1, etapa: 2 },
  ]);
  await iniciar("teste", {}, "o", "Nota", 3.03, itens.slice(0, 3));
  const novo = vi.mocked(saveSession).mock.calls.at(-1)![2]!.revisao as Revisao;
  expect(novo.itens.map((i) => i.etapa)).toEqual([1, 0, 2]);
});
it("lista no máximo dez opções mesmo com navegação e pulo", async () => {
  r.itens.forEach((i) => (i.etapa = 0));
  r.etapas = Array.from({ length: 34 }, (_, p) => ({
    id: String(p),
    nome: "Etapa " + p,
  }));
  await responder(s, { ...msg, replyId: "rev:" + r.versao + ":guia-0-1" });
  const payload = vi.mocked(sendWhatsAppMessage).mock.calls.at(-1)![0] as {
    interactive: { action: { sections: { rows: unknown[] }[] } };
  };
  expect(payload.interactive.action.sections[0].rows.length).toBe(10);
});
