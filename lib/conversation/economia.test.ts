import { beforeEach, expect, it, vi } from "vitest";
import { sendMenuPrincipal } from "./menu";
import { sendListCategorias, sendListEtapas, sendListObras } from "./lists";
import { sendWhatsAppMessage } from "@/lib/whatsapp/graph";
import { sendTelegramList, sendTelegramText } from "@/lib/telegram/messages";

vi.mock("@/lib/whatsapp/graph", () => ({ sendWhatsAppMessage: vi.fn() }));
vi.mock("@/lib/telegram/messages", () => ({ sendTelegramText: vi.fn(), sendTelegramList: vi.fn() }));
vi.mock("./queries", () => ({
  listCategorias: async () => [{ nome: "Material" }, { nome: "Mão de obra" }],
  listObrasAtivas: async () => [{ nome: "Obra A" }, { nome: "Obra B" }],
  listEtapasParaObra: async () => Array.from({length:24}, (_, i) => ({nome: "Etapa " + (i+1)})),
}));
const envios = vi.mocked(sendWhatsAppMessage);
beforeEach(() => { vi.clearAllMocks(); });

it("junta os dois avisos do Pix sem alterar as dez ações do menu", async () => {
  await sendMenuPrincipal("teste");
  const original = envios.mock.calls[0][0];
  envios.mockClear();
  await sendMenuPrincipal("teste", "Despesa registrada", "Pix comprovado");
  expect(envios).toHaveBeenCalledTimes(1);
  const envio = envios.mock.calls[0][0];
  expect(envio).toMatchObject({ interactive: {body: {text: "Despesa registrada\n\nPix comprovado\n\nO que você quer fazer agora?"}}});
  expect(Reflect.get(envio.interactive as object,"action")).toEqual(Reflect.get(original.interactive as object,"action"));
});

it("preserva os envios do Telegram", async () => {
  await sendMenuPrincipal("tg_1", "Sucesso", "Anexado");
  expect(sendTelegramText).toHaveBeenCalledTimes(2);
  expect(sendTelegramList).toHaveBeenCalledOnce();
  expect(envios).not.toHaveBeenCalled();
});

it("não corta texto longo ao agrupar com o menu", async () => {
  const longo = "a".repeat(1024);
  await sendMenuPrincipal("teste", longo);
  expect(envios).toHaveBeenCalledTimes(2);
  expect(envios.mock.calls[0][0]).toMatchObject({text:{body:longo}});
});

it("mantém a identificação de cada item, a numeração e as 24 etapas", async () => {
  for (let i=1; i<=7; i++) {
    await sendListCategorias("teste", "Item "+i+"/7");
    await sendListEtapas("teste","obra");
    expect(envios.mock.calls[2*i-2][0]).toMatchObject({text:{body:expect.stringContaining("Item "+i+"/7\n\n📁 *Selecione a categoria*\n\n1. Material\n2. Mão de obra")}});
    expect(envios.mock.calls[2*i-1][0]).toMatchObject({text:{body:expect.stringContaining("24. Etapa 24")}});
  }
  expect(envios).toHaveBeenCalledTimes(14);
});

it("separa contexto longo da lista sem truncar",async()=>{
  await sendListCategorias("teste","x".repeat(4090));
  expect(envios).toHaveBeenCalledTimes(2);
});
it("preserva botões de obra e isola números do documento",async()=>{
  await sendListObras("teste","Resumo");
  expect(envios).toHaveBeenCalledOnce();
  expect(envios.mock.calls[0][0]).toMatchObject({interactive:{type:"button",body:{text:expect.stringContaining("Resumo")}}});
  await sendListObras("teste","1. Cimento\n2. Areia");
  expect(envios).toHaveBeenCalledTimes(3);
  expect(envios.mock.calls[1][0]).toMatchObject({type:"text"});
});
