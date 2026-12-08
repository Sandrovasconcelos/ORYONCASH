import { randomUUID } from "node:crypto";
import type { IncomingMessage } from "./parse";
import { createAdminClient } from "@/lib/supabase/admin";

type Mensagem = IncomingMessage & { id: string };
type Reserva = { estado: "reservada"; mensagem: Mensagem } |
  { estado: "fim" | "ocupada" | "incerta" };
type Resultado = "concluida" | "repetir" | "incerta";
export interface FilaWhatsapp {
  enfileirar(mensagens: Mensagem[]): Promise<void>;
  reservar(telefone: string, ids: string[], dono: string): Promise<Reserva>;
  iniciar(id: string, dono: string): Promise<boolean>;
  finalizar(id: string, dono: string, resultado: Resultado): Promise<void>;
}

export function filaWhatsapp(): FilaWhatsapp {
  const db = createAdminClient();
  return {
    async enfileirar(mensagens) {
      await db.rpc("whatsapp_fila_enfileirar", { p_mensagens: mensagens }).throwOnError();
    },
    async reservar(telefone, ids, dono) {
      const { data } = await db.rpc("whatsapp_fila_reservar", {
        p_telefone: telefone, p_ids: ids, p_dono: dono,
      }).throwOnError();
      const r = data as Reserva | null;
      if (r?.estado === "fim" || r?.estado === "ocupada" || r?.estado === "incerta" ||
        (r?.estado === "reservada" && r.mensagem?.from === telefone && r.mensagem.id)) return r;
      throw new Error("Resposta inválida da fila do WhatsApp");
    },
    async iniciar(id, dono) {
      const { data } = await db.rpc("whatsapp_fila_iniciar", { p_id: id, p_dono: dono }).throwOnError();
      if (typeof data !== "boolean") throw new Error("Falha ao iniciar mensagem do WhatsApp");
      return data;
    },
    async finalizar(id, dono, resultado) {
      await db.rpc("whatsapp_fila_finalizar", {
        p_id: id, p_dono: dono, p_resultado: resultado,
      }).throwOnError();
    },
  };
}

/** Não confirma a entrega para a Meta enquanto houver itens pendentes. Um
 * processamento iniciado nunca é repetido sem saber se gerou efeitos. */
export async function processarEntrega(
  mensagens: IncomingMessage[], fila: FilaWhatsapp,
  permitido: (m: Mensagem) => Promise<boolean | "adiar">,
  processar: (m: Mensagem) => Promise<void>,
  podeIniciar: () => boolean = () => true,
): Promise<"ok" | "repetir"> {
  if (mensagens.length === 0) return "ok";
  const validas = mensagens.map(m => {
    if (typeof m.id !== "string" || !m.id.trim()) throw new Error("Mensagem do WhatsApp sem wamid");
    return { ...m, id: m.id };
  });
  await fila.enfileirar(validas);
  const telefones = new Map<string, string[]>();
  for (const m of validas) {
    const ids = telefones.get(m.from) ?? [];
    ids.push(m.id);
    telefones.set(m.from, ids);
  }
  let pendente = false;
  let erroPendente: Error | undefined;
  for (const [telefone, ids] of telefones) {
    while (true) {
      const dono = randomUUID();
      const reserva = await fila.reservar(telefone, ids, dono);
      if (reserva.estado === "fim") break;
      if (reserva.estado === "incerta") {
        erroPendente = new Error("Fila do WhatsApp com mensagem incerta — revisar antes de reprocessar");
        break;
      }
      if (reserva.estado !== "reservada") { pendente = true; break; }
      const m = reserva.mensagem;
      // Até um único PDF demorado pode terminar com sucesso. Se a fila já
      // acabou, retornar 200; o orçamento só impede iniciar o próximo item.
      if (!podeIniciar()) {
        await fila.finalizar(m.id, dono, "repetir");
        return "repetir";
      }
      let autorizado: boolean | "adiar";
      try { autorizado = await permitido(m); }
      catch (erro) { await fila.finalizar(m.id, dono, "repetir"); throw erro; }
      if (autorizado === "adiar") {
        await fila.finalizar(m.id, dono, "repetir");
        pendente = true;
        break;
      }
      if (autorizado) {
        if (!(await fila.iniciar(m.id, dono))) continue;
        try { await processar(m); }
        catch (erro) { await fila.finalizar(m.id, dono, "incerta"); throw erro; }
      }
      await fila.finalizar(m.id, dono, "concluida");
    }
  }
  if (erroPendente) throw erroPendente;
  return pendente ? "repetir" : "ok";
}
