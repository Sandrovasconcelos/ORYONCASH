import { createHmac, timingSafeEqual } from "node:crypto";

const VALIDADE_PADRAO_S = 60 * 60 * 24;

function chave(): string {
  return process.env.GOOGLE_CLIENT_SECRET ?? process.env.CRON_SECRET ?? "";
}

function assinar(id: string, exp: number): string {
  return createHmac("sha256", chave()).update(`${id}.${exp}`).digest("base64url");
}

/** Link temporario (so pra quem recebe: WhatsApp/Telegram) que baixa um arquivo do Drive pelo servidor. */
export function linkDeDownload(origem: string, id: string, validadeS = VALIDADE_PADRAO_S): string {
  const exp = Math.floor(Date.now() / 1000) + validadeS;
  return `${origem}/api/arquivos/${id}/baixar?exp=${exp}&sig=${assinar(id, exp)}`;
}

/** Qual pasta (e qual parte do ZIP) o link entrega. `m` = limite de bytes por ZIP, `n` = numero da parte (0, 1, ...). */
export type PedidoDeZip = { a: string; o: string | null; p: string | null; t: string | null; m: number; n: number };

/** Link temporario que baixa uma pasta inteira (ou uma parte dela) num ZIP. */
export function linkDePastaZip(origem: string, pedido: PedidoDeZip, validadeS = VALIDADE_PADRAO_S): string {
  const d = Buffer.from(JSON.stringify(pedido)).toString("base64url");
  const exp = Math.floor(Date.now() / 1000) + validadeS;
  return `${origem}/api/arquivos/pasta/baixar?d=${d}&exp=${exp}&sig=${assinar(`pasta:${d}`, exp)}`;
}

/** Confere a assinatura e devolve o pedido, ou null se o link for invalido/expirado. */
export function lerLinkDePastaZip(d: string | null, exp: string | null, sig: string | null): PedidoDeZip | null {
  if (!d || !linkValido(`pasta:${d}`, exp, sig)) return null;
  try {
    const p = JSON.parse(Buffer.from(d, "base64url").toString("utf8")) as Partial<PedidoDeZip>;
    if (typeof p.a !== "string" || !Number.isSafeInteger(p.m) || !Number.isSafeInteger(p.n)) return null;
    const texto = (v: unknown) => (typeof v === "string" && v ? v : null);
    return { a: p.a, o: texto(p.o), p: texto(p.p), t: texto(p.t), m: p.m as number, n: p.n as number };
  } catch {
    return null;
  }
}

export function linkValido(id: string, exp: string | null, sig: string | null): boolean {
  if (!exp || !sig || !chave()) return false;
  const expNum = Number(exp);
  if (!Number.isFinite(expNum) || expNum < Math.floor(Date.now() / 1000)) return false;
  const esperado = Buffer.from(assinar(id, expNum));
  const recebido = Buffer.from(sig);
  return esperado.length === recebido.length && timingSafeEqual(esperado, recebido);
}
