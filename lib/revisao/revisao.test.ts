import { beforeEach, describe, it, expect, vi } from "vitest";
import { iniciar, responder } from "./conversa";
import { aplicar, grupos, pendente, type Revisao } from "./modelo";
import { ESTADO, hash, substituir } from "./sessao";
import {
  parseIncomingMessage,
  type IncomingMessage,
} from "@/lib/whatsapp/parse";
import { saveSession, type Session } from "@/lib/whatsapp/session";
import { sendButtons, sendText } from "@/lib/whatsapp/messages";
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
  it("classifica 108 itens em uma chamada e mantém os centavos", async () => {
    expect(chamarGemini).toHaveBeenCalledTimes(1);
    expect(grupos(r)[0]).toMatchObject({ centavos: 10908 });
    expect(sendButtons).not.toHaveBeenCalled();
    expect(vi.mocked(sendWhatsAppMessage).mock.calls[0][0]).toMatchObject({ interactive: { type: "cta_url" } });
    await responder(s, { ...msg, text: "resumo" });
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
    vi.mocked(sendWhatsAppMessage).mockClear();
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
  const body = vi.mocked(sendText).mock.calls.at(-1)![1];
  expect(body).toContain("ARAME RECOZIDO");
  expect(body).not.toMatch(/tabela|Sem categoria|Mais opções/);
  await responder(
    { ...s, dados_coletados: dados },
    { ...msg, replyId: "rev:" + novo.versao + ":guia-0-0-2" },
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
describe("114 itens, 9 grupos pendentes", () => {
  beforeEach(() => {
    r.itens = Array.from({ length: 114 }, (_, p) => ({
      ...r.itens[0],
      descricao: "Produto " + Math.floor(p / 2),
      etapa: p < 18 ? 0 : 1,
    }));
    r.etapas = Array.from({ length: 34 }, (_, i) => ({
      id: String(i + 1),
      nome: "Etapa " + (i + 1),
    }));
    vi.clearAllMocks();
  });
  function conferirAlternativas() {
    const chamadas = vi.mocked(sendWhatsAppMessage).mock.calls;
    expect(chamadas).toHaveLength(2);
    const [form, link] = chamadas.map(
      ([payload]) => JSON.parse(JSON.stringify(payload)).interactive,
    );
    expect(form.type).toBe("flow");
    expect(form.action.parameters.flow_cta).toBe("Revisar no WhatsApp");
    expect(link.type).toBe("cta_url");
    expect(link.action.parameters.display_text).toBe("Tela temporária");
    const url = new URL(link.action.parameters.url);
    expect(url.pathname).toBe("/revisao-nota");
    const novo = vi.mocked(substituir).mock.calls[0][2].revisao as Revisao;
    expect(novo.acesso).toBe(hash(url.hash.slice(1)));
    expect(novo.ate).toBeGreaterThan(Date.now());
    expect(novo.ate).toBeLessThanOrEqual(Date.now() + 900000);
    expect(novo.versao).toBe(r.versao);
    expect(novo.itens).toEqual(r.itens);
    expect(novo.total).toBe(r.total);
    expect(JSON.stringify(novo)).not.toContain(url.hash.slice(1));
  }
  it("não envia link obsoleto quando a nota mudou em outra janela", async () => {
    vi.mocked(substituir).mockResolvedValueOnce(false);
    await responder(s, { ...msg, text: "resumo" });
    expect(sendWhatsAppMessage).not.toHaveBeenCalled();
    expect(vi.mocked(sendText).mock.calls[0][1]).toContain("revisão mudou");
  });
  it("oferece os dois caminhos já na escolha da obra e envia link em texto se o botão falhar", async () => {
    vi.stubEnv("WHATSAPP_LOTE_FLOW_ID", "456");
    try {
      ia([]);
      vi.mocked(sendWhatsAppMessage)
        .mockRejectedValueOnce(Error("CTA indisponível"));
      await iniciar("teste", {}, "o", "Loja", 109.08, itens);
      const salvo = vi.mocked(saveSession).mock.calls[0][2]!.revisao as Revisao;
      const link = vi.mocked(sendText).mock.calls.at(-1)![1].split("#").at(-1)!;
      expect(vi.mocked(sendWhatsAppMessage).mock.calls[0][0]).toMatchObject({
        interactive: { type: "cta_url" },
      });
      expect(hash(link)).toBe(salvo.acesso);
      expect(salvo.itens).toHaveLength(108);
    } finally {
      vi.unstubAllEnvs();
    }
  });
  it("falha de envio deixa todas as etapas em texto sem alterar o rascunho", async () => {
    vi.stubEnv("WHATSAPP_LOTE_FLOW_ID", "456");
    try {
      vi.mocked(sendWhatsAppMessage).mockRejectedValueOnce(Error("offline"));
      await responder(s, { ...msg, text: "resumo" });
      expect(vi.mocked(sendText).mock.calls[0][1]).toContain("E34 · Etapa 34");
      expect(
        (vi.mocked(substituir).mock.calls[0][2].revisao as Revisao).itens,
      ).toEqual(r.itens);
    } finally {
      vi.unstubAllEnvs();
    }
  });
  it("revisa nove grupos de uma vez no formulário sem gravar despesa", async () => {
    const respostas = Object.fromEntries(
      Array.from({ length: 9 }, (_, i) => ["e" + i, "34"]),
    );
    await responder(s, {
      ...msg,
      replyId: "rev:flow",
      flow: JSON.stringify({ flow_token: "lote:" + r.versao, ...respostas }),
    });
    const [, estado, dados] = vi.mocked(substituir).mock.calls[0];
    expect(estado).toBe(ESTADO);
    expect((dados.revisao as Revisao).itens).toEqual(
      r.itens.map((i, p) => (p < 18 ? { ...i, etapa: 34 } : i)),
    );
    expect(vi.mocked(sendButtons).mock.calls.at(-1)![2][0].title).toBe(
      "Confirmar tudo",
    );
  });
  it("não sobrescreve os grupos prontos pelo formulário de pendências", async () => {
    for (const alvo of ["todos", "10"])
      await responder(s, {
        ...msg,
        replyId: "rev:flow",
        flow: JSON.stringify({
          flow_token: "grupo:" + r.versao,
          alvo,
          etapa: "34",
        }),
      });
    expect(substituir).not.toHaveBeenCalled();
  });
  it("abre o Flow publicado pelo botão antigo, sem limitar as etapas", async () => {
    vi.stubEnv("WHATSAPP_REVISAO_FLOW_ID", "123");
    try {
      await responder(s, { ...msg, replyId: "rev:" + r.versao + ":guia-0-1" });
      conferirAlternativas();
      expect(
        JSON.stringify(vi.mocked(sendWhatsAppMessage).mock.calls[0]),
      ).toContain("Etapa 34");
      expect(substituir).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllEnvs();
    }
  });
  it("mostra nove grupos e todas as etapas e aplica apenas as respostas à versão correta", async () => {
    vi.stubEnv("WHATSAPP_LOTE_FLOW_ID", "456");
    try {
      await responder(s, { ...msg, text: "resumo" });
      const request = JSON.parse(
        JSON.stringify(vi.mocked(sendWhatsAppMessage).mock.calls[0][0]),
      ).interactive;
      expect(request.type).toBe("flow");
      const {
        flow_token,
        flow_action_payload: { data },
      } = request.action.parameters;
      expect(data.etapas).toHaveLength(34);
      expect(data.mostrar8).toBe(true);
      expect(data.mostrar9).toBe(false);
      conferirAlternativas();
      vi.mocked(substituir).mockClear();
      const enviar = (x: object) =>
        responder(s, {
          ...msg,
          replyId: "rev:flow",
          flow: JSON.stringify({ flow_token, ...x }),
        });
      for (const erro of [
        { flow_token: "lote:antigo", e1: "1" },
        { e9: "2" },
        { e1: "35" },
        { c0: "2" },
        { e1: "" },
      ])
        await enviar(erro);
      expect(substituir).not.toHaveBeenCalled();
      expect(await enviar({ e0: "34", e8: "3", e1: "" })).toBeUndefined();
      expect(substituir).toHaveBeenCalledOnce();
      const [, estado, dados] = vi.mocked(substituir).mock.calls[0];
      expect(estado).toBe(ESTADO);
      const novo = dados.revisao as Revisao;
      expect(novo.itens).toEqual(
        r.itens.map((i, p) => ({
          ...i,
          etapa: p < 2 ? 34 : p === 16 || p === 17 ? 3 : i.etapa,
        })),
      );
      expect(novo.total).toBe(r.total);
      expect(chamarGemini).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
    }
  });
  it("aceita os nove grupos por texto e para antes de gravar a despesa", async () => {
    await responder(s, { ...msg, text: "lista" });
    expect(vi.mocked(sendText).mock.calls[0][1]).toContain("E34 · Etapa 34");
    expect(substituir).not.toHaveBeenCalled();
    await responder(s, { ...msg, text: "G1 E34, G1 E2" });
    expect(substituir).not.toHaveBeenCalled();
    expect(
      await responder(s, {
        ...msg,
        text: Array.from({ length: 9 }, (_, i) => "G" + (i + 1) + " E34").join(
          ", ",
        ),
      }),
    ).toBeUndefined();
    const [, estado, dados] = vi.mocked(substituir).mock.calls[0];
    expect(estado).toBe(ESTADO);
    expect(
      (dados.revisao as Revisao).itens
        .slice(0, 18)
        .every((i) => i.etapa === 34),
    ).toBe(true);
    expect(vi.mocked(sendButtons).mock.calls.at(-1)![2][0].title).toBe(
      "Confirmar tudo",
    );
    expect(chamarGemini).not.toHaveBeenCalled();
  });
});

it("mantém categoria e etapa do rascunho único, mesmo completo, com link e confirmação separada", async () => {
  vi.clearAllMocks();
  const dados = { revisaoUnica:true, descricao:"Joelho PVC", categoriaId:"c", etapaId:"f", valor:42 };
  await iniciar("teste",dados,"o","Fornecedor",42,[{descricao:dados.descricao,valorTotal:42}]);
  const salvo = vi.mocked(saveSession).mock.calls[0][2]!;
  expect(salvo).toMatchObject(dados);
  expect(chamarGemini).not.toHaveBeenCalled();
  expect(sendButtons).not.toHaveBeenCalled();
  const rev = salvo.revisao as Revisao;
  expect(rev.itens[0]).toMatchObject({ categoria:1, etapa:2, valorTotal:42 });
  const payload = JSON.parse(JSON.stringify(vi.mocked(sendWhatsAppMessage).mock.calls[0][0]));
  expect(hash(new URL(payload.interactive.action.parameters.url).hash.slice(1))).toBe(rev.acesso);
  const unica = { ...s, dados_coletados:salvo };
  db.maybeSingle.mockResolvedValue({data:unica});
  const req = (mudancas?: unknown) => new Request("https://localhost/api/revisao-nota", {
    method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({chave:new URL(payload.interactive.action.parameters.url).hash.slice(1),mudancas}),
  });
  const tela = await (await POST(req())).json();
  expect(tela.itens[0].descricao).toBe(dados.descricao);
  expect((await POST(req([{itens:[1],categoria:1,etapa:1}]))).ok).toBe(true);
  expect(vi.mocked(substituir).mock.calls[0][1]).toBe(ESTADO);
  expect(vi.mocked(sendButtons).mock.calls.at(-1)![2][0].title).toBe("Confirmar");
});
