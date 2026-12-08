import { describe, expect, it, vi } from "vitest";
import { parseIncomingMessages, type IncomingMessage } from "./parse";
import { processarEntrega, type FilaWhatsapp } from "./fila";

const m = (id: string, from = "100") => ({ id, from, text: id, media: null, replyId: null });
// Double local do contrato das RPCs. O teste da migração confere as transições no PG.
function banco() {
  const itens = new Map<string, { m: ReturnType<typeof m>; dono?: string; incerta?: boolean }>();
  const concluidas = new Set<string>();
  const db: FilaWhatsapp = {
    enfileirar: async ms => { for (const x of ms) if (!concluidas.has(x.id) && !itens.has(x.id)) itens.set(x.id, { m: x as ReturnType<typeof m> }); },
    reservar: async (tel, ids, dono) => {
      if (!ids.some(id=>itens.has(id) && !itens.get(id)?.incerta)) return { estado: ids.some(id=>itens.get(id)?.incerta) ? "incerta" : "fim" };
      const i = [...itens.values()].find(x => x.m.from === tel && !x.incerta)!;
      if (i.dono) return { estado: "ocupada" };
      i.dono = dono; return { estado: "reservada", mensagem: i.m };
    },
    iniciar: async (id, dono) => itens.get(id)?.dono === dono,
    finalizar: async (id, dono, r) => {
      const i = itens.get(id)!;
      if (i.dono !== dono) throw new Error("reserva perdida");
      if (r === "concluida") { concluidas.add(id); itens.delete(id); }
      else { i.dono = undefined; i.incerta = r === "incerta"; }
    },
  };
  return db;
}
const sim = async () => true;

describe("fila do webhook WhatsApp", () => {
  it("varre todos os entries, changes e messages, sem confundir status com mensagem", () => {
    const valor = (...ids: string[]) => ({ value: { messages: ids.map(id => ({ id, from:"100", type:"text", text:{body:id} })) } });
    const p = { entry: [{changes:[{value:{statuses:[{}]}},valor("1","2")]},{changes:[valor("3"),valor("4")]}] };
    expect(parseIncomingMessages(p).map(x=>x.id)).toEqual(["1","2","3","4"]);
  });

  it("duas invocações concorrentes: só uma processa o telefone; retry drena na ordem e não duplica", async () => {
    const db=banco(), vistos:string[]=[];
    let liberar!:()=>void, iniciou!:()=>void;
    const abriu=new Promise<void>(r=>iniciou=r), pausa=new Promise<void>(r=>liberar=r);
    const engine = async (x: IncomingMessage) => { vistos.push(x.id!); if(x.id==="um"){ iniciou(); await pausa; } };
    const a = processarEntrega([m("um"),m("dois")],db,sim,engine);
    await abriu;
    expect(await processarEntrega([m("um"),m("tres")],db,sim,engine)).toBe("repetir");
    expect(await processarEntrega([m("outro","200")],db,sim,engine)).toBe("ok");
    liberar(); expect(await a).toBe("ok");
    expect(await processarEntrega([m("um"),m("tres")],db,sim,engine)).toBe("ok");
    expect(vistos).toEqual(["um","outro","dois","tres"]);
  });

  it("falha de autorização transitória é retomável; falta de migração não libera engine", async () => {
    const db=banco(), engine=vi.fn(async()=>{});
    await expect(processarEntrega([m("id")],db,async()=>{throw Error("offline")},engine)).rejects.toThrow("offline");
    expect(await processarEntrega([m("id")],db,sim,engine)).toBe("ok");
    await expect(processarEntrega([m("id2")],{...db,enfileirar:async()=>{throw Error("sem função")}},sim,engine)).rejects.toThrow("sem função");
    expect(engine).toHaveBeenCalledTimes(1);
  });

  it("execução incerta não repete efeito nem impede outros eventos no retry", async()=>{
    const db=banco(), engine=vi.fn(async(x:IncomingMessage)=>{if(x.id==="falha")throw Error("incerto")});
    const lote=[m("falha"),m("seguinte"),m("outro","200")];
    await expect(processarEntrega(lote,db,sim,engine)).rejects.toThrow("incerto");
    await expect(processarEntrega(lote,db,sim,engine)).rejects.toThrow("incerta");
    expect(engine.mock.calls.map(([x])=>x.id)).toEqual(["falha","seguinte","outro"]);
  });

  it("limite de taxa adia sem consumir a nota nem deixar a confirmação ultrapassá-la",async()=>{
    const db=banco(), engine=vi.fn(async()=>{}), lote=[m("nota"),m("confirmar")];
    expect(await processarEntrega(lote,db,async()=>"adiar",engine)).toBe("repetir");
    expect(engine).not.toHaveBeenCalled();
    expect(await processarEntrega(lote,db,sim,engine)).toBe("ok");
    expect(engine).toHaveBeenCalledTimes(2);
  });
  it("número não autorizado não executa o fluxo; nem uma reentrega pode reutilizar a mensagem", async () => {
    const db = banco(), engine = vi.fn(async()=>{}), lote = [m("bloqueado")];
    expect(await processarEntrega(lote, db, async()=>false, engine)).toBe("ok");
    expect(await processarEntrega(lote, db, sim, engine)).toBe("ok");
    expect(engine).not.toHaveBeenCalled();
  });
});
