"use client";

import { useState } from "react";
import { formatBRL } from "@/lib/conversation/format";
import { AppModal } from "../../app-modal";
import { SubmitButton } from "../../submit-button";
import { vincularTransacaoAction, ignorarTransacaoAction, criarDespesaDaTransacaoAction } from "../actions";

type DespesaCandidata = {
  pagamentoConjunto?: boolean;
  id: string;
  descricao: string | null;
  valor: number;
  data: string;
  obras?: { nome: string } | null;
  categorias?: { nome: string } | null;
  fornecedores?: { nome: string } | null;
};

function valorInputBR(valor: number) {
  return Number(valor ?? 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function RevisaoTransacaoModal({
  transacaoId,
  extratoId,
  contaBancariaId,
  transacaoValor,
  transacaoData,
  transacaoDescricao,
  despesasCandidatas,
  obras,
  categorias,
  sugestao,
}: {
  transacaoId: string;
  extratoId: string;
  contaBancariaId: string | null;
  transacaoValor: number;
  transacaoData: string;
  transacaoDescricao: string | null;
  despesasCandidatas: DespesaCandidata[];
  obras: { id: string; nome: string }[];
  categorias: { id: string; nome: string }[];
  sugestao?: {
    fornecedorId: string | null;
    fornecedorNome: string;
    origem: "regra" | "historico";
    obraId: string | null;
    categoriaId: string | null;
    baseadaEm: number;
  } | null;
}) {
  const [open, setOpen] = useState(false);
  const [busca, buscar] = useState("");
  const [selecionado, selecionar] = useState("");
  const normalizar = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const termos = normalizar(busca).trim().split(/\s+/).filter(Boolean);
  const resultados = open ? despesasCandidatas.map(d => {
    const texto = normalizar([d.descricao, d.fornecedores?.nome, d.obras?.nome, d.categorias?.nome, valorInputBR(d.valor), d.valor.toFixed(2).replace(".", ","), d.data.split("-").reverse().join("/")].join(" "));
    const diferenca = Math.abs(d.valor - transacaoValor);
    const dias = Math.abs(Date.parse(d.data) - Date.parse(transacaoData)) / 86400000;
    const palavras = normalizar(d.fornecedores?.nome ?? "").split(/\W+/).filter(p => p.length >= 3);
    const fornecedor = palavras.some(p => normalizar(transacaoDescricao ?? "").includes(p));
    return { d, texto, pontos: (diferenca <= 0.10 ? 100 : diferenca <= transacaoValor * 0.02 ? 45 : 0) + (fornecedor ? 30 : 0) + 20 / (1 + dias) };
  }).filter(r => termos.every(t => r.texto.includes(t))).sort((a,b) => b.pontos-a.pontos).slice(0,12) : [];
  const [aba, setAba] = useState<"vincular" | "criar">(despesasCandidatas.length > 0 ? "vincular" : "criar");

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-brand-sm bg-brand-black px-3 py-1.5 text-xs font-bold text-white hover:brightness-110"
      >
        Revisar
      </button>

      <AppModal
        open={open}
        onClose={() => setOpen(false)}
        eyebrow="Transação sem lançamento"
        title={`${formatBRL(transacaoValor)} em ${transacaoData.split("-").reverse().join("/")}`}
        description={transacaoDescricao || "Sem descrição no extrato"}
        footer={
          <form action={ignorarTransacaoAction}>
            <input type="hidden" name="transacao_id" value={transacaoId} />
            <input type="hidden" name="extrato_id" value={extratoId} />
            <label className="mb-3 flex items-center gap-2 text-xs font-semibold text-brand-gray-600">
              <input type="checkbox" name="lembrar" defaultChecked />
              Sempre ignorar pagamentos como este nos próximos extratos
            </label>
            <SubmitButton className="oc-button oc-button-soft w-full sm:w-auto" pendingText="Ignorando...">
              Ignorar (não é despesa de obra)
            </SubmitButton>
          </form>
        }
      >
        <div className="mb-4 flex gap-2">
          <button
            type="button"
            onClick={() => setAba("vincular")}
            className={`rounded-brand-sm px-3 py-1.5 text-xs font-bold ${
              aba === "vincular" ? "bg-brand-black text-white" : "bg-brand-gray-100 text-brand-gray-600"
            }`}
          >
            Vincular a lançamento existente
          </button>
          <button
            type="button"
            onClick={() => setAba("criar")}
            className={`rounded-brand-sm px-3 py-1.5 text-xs font-bold ${
              aba === "criar" ? "bg-brand-black text-white" : "bg-brand-gray-100 text-brand-gray-600"
            }`}
          >
            Criar novo lançamento
          </button>
        </div>

        {aba === "vincular" ? (
          despesasCandidatas.length === 0 ? (
            <p className="text-sm text-brand-gray-500">
              Nenhum lançamento dessa conta está livre pra vincular. Crie um novo lançamento na
              outra aba.
            </p>
          ) : (
            <form action={vincularTransacaoAction} className="flex flex-col gap-3">
              <input type="hidden" name="transacao_id" value={transacaoId} />
              <input type="hidden" name="extrato_id" value={extratoId} />
              <label className="flex flex-col gap-1 text-xs font-bold text-brand-gray-600">
                Buscar por fornecedor, descrição, valor ou data
                <input type="search" className="oc-input" placeholder="Ex.: MD Gran ou 15.000" value={busca} onChange={e => { buscar(e.target.value); selecionar(""); }} />
              </label>
              <label className="flex flex-col gap-1 text-xs font-bold text-brand-gray-600">
                Lançamentos mais próximos
                <select
                  name="despesa_id"
                  value={selecionado} onChange={e => selecionar(e.target.value)}
                  required
                  className="rounded-brand-sm border border-black/10 px-3 py-2 text-sm font-medium text-brand-black"
                >
                  <option value="">Selecione…</option>
                  {resultados.map(({d}) => (
                    <option key={d.id} value={d.id}>
                      {d.data.split("-").reverse().join("/")} · {formatBRL(d.valor)} ·{" "}
                      {d.fornecedores?.nome ?? d.obras?.nome ?? "—"} · {d.categorias?.nome ?? "—"}
                      {d.descricao ? ` · ${d.descricao}` : ""}
                    </option>
                  ))}
                </select>
              </label>
              {resultados.length === 0 && <p>Nenhum lançamento encontrado para essa busca.</p>}
                {selecionado && resultados.some(({d}) => d.id === selecionado && !d.pagamentoConjunto && d.data !== transacaoData) && <label>
                <input type="checkbox" name="usar_data_extrato" /> Ajustar a data do lançamento à do extrato ({transacaoData.split("-").reverse().join("/")})
              </label>}
              <SubmitButton
                className="self-start rounded-brand-sm bg-brand-red px-4 py-2 text-sm font-extrabold text-white"
                pendingText="Vinculando..."
              >
                Vincular
              </SubmitButton>
            </form>
          )
        ) : (
          <form action={criarDespesaDaTransacaoAction} className="flex flex-col gap-3">
            <input type="hidden" name="transacao_id" value={transacaoId} />
            <input type="hidden" name="extrato_id" value={extratoId} />
            <input type="hidden" name="conta_bancaria_id" value={contaBancariaId ?? ""} />
            <input type="hidden" name="fornecedor_id" value={sugestao?.fornecedorId ?? ""} />
            {sugestao && (
              <p className="rounded-brand-sm bg-brand-gray-100 px-3 py-2 text-xs text-brand-gray-600">
                Fornecedor reconhecido: <strong>{sugestao.fornecedorNome}</strong>
                {sugestao.origem === "regra"
                  ? " — obra e categoria vieram do que você lançou da última vez pra ele. Confira antes de criar."
                  : sugestao.baseadaEm > 0
                  ? ` — obra e categoria sugeridas pelos ${sugestao.baseadaEm} lançamento(s) anteriores dele. Confira antes de criar.`
                  : " — ainda sem lançamentos anteriores, escolha obra e categoria."}
              </p>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs font-bold text-brand-gray-600">
                Obra
                <select
                  name="obra_id"
                  required
                  defaultValue={sugestao?.obraId ?? ""}
                  className="rounded-brand-sm border border-black/10 px-3 py-2 text-sm font-medium text-brand-black"
                >
                  <option value="">Selecione…</option>
                  {obras.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.nome}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs font-bold text-brand-gray-600">
                Categoria
                <select
                  name="categoria_id"
                  required
                  defaultValue={sugestao?.categoriaId ?? ""}
                  className="rounded-brand-sm border border-black/10 px-3 py-2 text-sm font-medium text-brand-black"
                >
                  <option value="">Selecione…</option>
                  {categorias.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs font-bold text-brand-gray-600">
                Valor
                <input
                  name="valor"
                  defaultValue={valorInputBR(transacaoValor)}
                  required
                  className="rounded-brand-sm border border-black/10 px-3 py-2 text-sm font-medium text-brand-black"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-bold text-brand-gray-600">
                Data
                <input
                  type="date"
                  name="data"
                  defaultValue={transacaoData}
                  required
                  className="rounded-brand-sm border border-black/10 px-3 py-2 text-sm font-medium text-brand-black"
                />
              </label>
            </div>
            <label className="flex flex-col gap-1 text-xs font-bold text-brand-gray-600">
              Descrição
              <input
                name="descricao"
                defaultValue={sugestao?.fornecedorNome ?? transacaoDescricao ?? ""}
                className="rounded-brand-sm border border-black/10 px-3 py-2 text-sm font-medium text-brand-black"
              />
            </label>
            <SubmitButton
              className="self-start rounded-brand-sm bg-brand-red px-4 py-2 text-sm font-extrabold text-white"
              pendingText="Criando..."
            >
              Criar lançamento e vincular
            </SubmitButton>
          </form>
        )}
      </AppModal>
    </>
  );
}
