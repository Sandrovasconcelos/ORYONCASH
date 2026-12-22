import type { InvoiceData } from "./extractInvoice";
import { detectarAjusteDesconto } from "./rateioDesconto";

export function pareceResumo(texto?: string | null) {
  const s = (texto ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return /\b(?:materiais(?: de construcao)?|produtos|itens|mercadorias) diversos\b|\bpaginas? \d+ (?:a|ate) \d+|conforme (?:relacao|lista) (?:detalhada|anexa)/.test(s);
}

const centavos = (v: number) => Math.round(v * 100);

export function conferirNota(n: InvoiceData | null, total: number, esperado?: number) {
  if (!n || n.tipoDocumento !== "documento_cobranca" || !Array.isArray(n.itens) ||
      n.itens.length < 2 || (esperado !== undefined && n.itens.length !== esperado) ||
      !Number.isFinite(total) || total <= 0 || centavos(n.valorTotalNota ?? 0) !== centavos(total))
    return null;
  if (n.itens.some(i => !i?.descricao?.trim() || pareceResumo(i.descricao) ||
      !Number.isFinite(i.valorTotal) || i.valorTotal <= 0 || !Number.isFinite(i.quantidade) || i.quantidade <= 0))
    return null;
  const soma = n.itens.reduce((s, i) => s + centavos(i.valorTotal), 0);
  const dif = soma - centavos(total);
  if (n.valorProdutos != null && soma !== centavos(n.valorProdutos)) return null;
  if ((n.valorDesconto != null || n.valorFrete != null || n.valorProdutos == null) &&
      dif !== centavos(n.valorDesconto ?? 0) - centavos(n.valorFrete ?? 0)) return null;
  const ajuste = detectarAjusteDesconto(n.itens, total);
  if (dif && !ajuste) return null;
  return { itens: n.itens, ajuste };
}
