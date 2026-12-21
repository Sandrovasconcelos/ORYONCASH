"use client";
import { useEffect, useState } from "react";
import {
  aplicar,
  grupos,
  pendente,
  type Revisao,
  type Mudanca,
} from "@/lib/revisao/modelo";
const moeda = (n: number) =>
  n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
async function consultar(mudancas?: Mudanca[]) {
  const resposta = await fetch("/api/revisao-nota", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chave: location.hash.slice(1), mudancas }),
  });
  if (!resposta.ok) throw Error();
  return resposta.json();
}
const campo = "rounded-xl border border-zinc-300 bg-white p-3 text-sm w-full";
const botao =
  "rounded-xl p-3 bg-zinc-900 text-white font-semibold text-sm disabled:opacity-40";
export default function Revisar() {
  const [r, setR] = useState<Revisao>(),
    [modo, modoAtual] = useState("Inteligente"),
    [busca, buscar] = useState(""),
    [sel, selecionar] = useState<number[]>([]),
    [cat, categoria] = useState(0),
    [et, etapa] = useState(0),
    [historico, salvar] = useState<Mudanca[][]>([]),
    [aviso, mensagem] = useState("Carregando nota…"),
    [enviando, enviar] = useState(false);
  const erro =
    "Revisão indisponível. Volte ao WhatsApp, digite resumo e peça um novo link com site.";
  useEffect(() => {
    consultar()
      .then(setR)
      .catch(() => mensagem(erro));
  }, []);
  if (!r)
    return (
      <main className="p-8 m-auto max-w-md rounded-2xl bg-white">
        <strong>OryonCash</strong>
        <p role="status" className="mt-3">
          {aviso}
        </p>
      </main>
    );
  const atual = historico.reduce((a, mudancas) => aplicar(a, { mudancas }), r);
  const lista = grupos(atual);
  const falta = atual.itens.filter((i) => pendente(atual, i)).length;
  const ids = atual.itens.flatMap((i, p) =>
    (modo !== "Inteligente" || pendente(atual, i) || !falta) &&
    i.descricao.toLowerCase().includes(busca.toLowerCase())
      ? [p + 1]
      : [],
  );
  const limpar = () => {
    selecionar([]);
    categoria(0);
    etapa(0);
  };
  function alternar(a: number[]) {
    selecionar(
      a.every((p) => sel.includes(p))
        ? sel.filter((p) => !a.includes(p))
        : [...new Set([...sel, ...a])],
    );
  }
  async function concluir() {
    enviar(true);
    const mudancas = atual.itens.flatMap((i, p) =>
      i.categoria || i.etapa
        ? [
            {
              itens: [p + 1],
              categoria: i.categoria || undefined,
              etapa: i.etapa || undefined,
            },
          ]
        : [],
    );
    try {
      await consultar(mudancas);
      mensagem(
        "Rascunho atualizado. Volte ao WhatsApp e confira o resumo. Se não aparecer, digite resumo. A nota ainda não foi lançada.",
      );
    } catch {
      mensagem(erro);
    }
    setR(undefined);
  }
  return (
    <main className="mx-auto max-w-2xl w-full p-4 text-zinc-900">
      <header className="bg-zinc-900 text-white rounded-2xl p-5">
        <b>
          Oryon<span className="text-red-400">Cash</span> · Revisão
        </b>
        <h1 className="mt-4 font-bold text-xl">{r.obras[0].nome}</h1>
        <p className="text-sm whitespace-pre-line my-2">{r.titulo}</p>
        <b>
          {moeda(r.total)} · {r.itens.length} itens
        </b>
        <p className="text-sm mt-2">
          {falta ? falta + " para classificar" : "Tudo classificado"}
        </p>
      </header>
      <nav className="flex gap-1 my-3">
        {["Inteligente", "Expresso", "Detalhado"].map((m) => (
          <button
            key={m}
            aria-pressed={modo === m}
            className={
              "flex-1 text-xs py-3 rounded-xl font-semibold " +
              (modo === m ? "bg-red-700 text-white" : "bg-white")
            }
            onClick={() => {
              modoAtual(m);
              buscar("");
              limpar();
            }}
          >
            {m}
          </button>
        ))}
      </nav>
      {modo !== "Expresso" && (
        <input
          className={campo}
          placeholder="Buscar produto"
          value={busca}
          onChange={(e) => {
            buscar(e.target.value);
            selecionar([]);
          }}
        />
      )}
      <p className="text-sm py-3">
        {modo === "Expresso"
          ? "Selecione grupos inteiros."
          : modo === "Inteligente" && falta
            ? "Mostrando apenas pendências."
            : "Selecione os itens que deseja alterar."}
      </p>
      <button className="text-sm underline mb-3" onClick={() => alternar(ids)}>
        Marcar ou desmarcar visíveis ({ids.length})
      </button>
      {(modo === "Expresso"
        ? lista.map((g, p) => ({
            nome: "G" + (p + 1) + " · " + g.nome,
            indices: g.itens,
            sub: g.itens.length + " itens",
            valor: g.centavos / 100,
          }))
        : ids.map((p) => {
            const i = atual.itens[p - 1];
            return {
              nome:
                (r.lote ? "N" + i.nota + " · " : "") + p + ". " + i.descricao,
              indices: [p],
              sub:
                (atual.categorias[i.categoria - 1]?.nome ?? "Sem categoria") +
                " · " +
                (atual.etapas[i.etapa - 1]?.nome ?? "—"),
              valor: i.valorTotal,
            };
          })
      ).map((l) => (
        <label
          key={l.indices[0]}
          className="flex items-center gap-3 p-3 mb-2 bg-white rounded-xl text-sm"
        >
          <input
            type="checkbox"
            className="size-5 shrink-0 accent-red-700"
            checked={l.indices.every((p) => sel.includes(p))}
            onChange={() => alternar(l.indices)}
          />
          <span className="flex-1 break-words min-w-0">
            {l.nome}
            <small className="block mt-1 text-zinc-600">{l.sub}</small>
          </span>
          <b>{moeda(l.valor)}</b>
        </label>
      ))}
      <footer className="sticky bottom-0 rounded-t-xl bg-white border-t p-3 shadow-xl">
        {sel.length > 0 ? (
          <>
            <div className="flex gap-2 mb-2">
              {[atual.categorias, atual.etapas].map((a, k) => (
                <select
                  key={k}
                  className={campo + " min-w-0"}
                  aria-label={k ? "Etapa" : "Categoria"}
                  value={k ? et : cat}
                  onChange={(e) => (k ? etapa : categoria)(+e.target.value)}
                >
                  <option value="0">{k ? "Etapa" : "Categoria"}</option>
                  {a.map((o, p) => (
                    <option key={p} value={p + 1}>
                      {o.nome}
                    </option>
                  ))}
                </select>
              ))}
            </div>
            <button
              className={botao}
              disabled={!cat && !et}
              onClick={() => {
                salvar([
                  ...historico,
                  [
                    {
                      itens: sel,
                      categoria: cat || undefined,
                      etapa: et || undefined,
                    },
                  ],
                ]);
                limpar();
              }}
            >
              Aplicar a {sel.length}
            </button>{" "}
            <button onClick={limpar}>Limpar</button>
          </>
        ) : (
          <div className="flex justify-between gap-2">
            <button
              disabled={!historico.length || enviando}
              className="disabled:opacity-40 text-sm"
              onClick={() => salvar(historico.slice(0, -1))}
            >
              Desfazer
            </button>
            <button
              disabled={!historico.length || enviando}
              className={botao}
              onClick={concluir}
            >
              {enviando ? "Salvando…" : "Enviar para o WhatsApp"}
            </button>
          </div>
        )}
      </footer>
    </main>
  );
}
