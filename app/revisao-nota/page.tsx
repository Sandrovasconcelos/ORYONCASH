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
import {
  ChevronDown,
  Search,
  Undo2,
  Send,
  Zap,
  HardHat,
  CircleCheck,
  X,
  Droplets,
  Wrench,
  Drill,
  TriangleAlert,
} from "lucide-react";
import {
  chaveIconeDe,
  normalizarNome,
  svgDoIcone,
} from "@/lib/icones/resolver";
import css from "./revisao.module.css";

function Icone({ nome, base = "" }: { nome: string; base?: string }) {
  const t = normalizarNome(nome);
  const chave = chaveIconeDe(nome, base);
  const tipo = /maquita|makita|serra marmore/.test(t)
    ? "serra"
    : /esgoto/.test(t)
      ? "esgoto"
      : /eletric/.test(t)
        ? "eletrico"
        : /ferramenta/.test(t)
          ? "ferramenta"
          : chave;
  return (
    <span aria-hidden="true" className={css.icone} data-tipo={tipo}>
      {tipo === "eletrico" ? (
        <Zap fill="#ffca28" stroke="#965100" />
      ) : tipo === "hidraulico" ? (
        <Droplets fill="#60bdfa" stroke="#145fa8" />
      ) : tipo === "ferramenta" ? (
        <Wrench fill="#c4b5fd" stroke="#6144a7" />
      ) : tipo === "serra" ? (
        <Drill stroke="#126569" fill="#89d6cc" />
      ) : tipo === "esgoto" ? (
        <svg
          viewBox="0 0 48 48"
          dangerouslySetInnerHTML={{ __html: svgDoIcone("hidraulico") }}
        />
      ) : (
        // Apenas ilustrações estáticas do catálogo local, nunca SVG vindo da nota.
        <svg
          viewBox="0 0 48 48"
          dangerouslySetInnerHTML={{ __html: svgDoIcone(chave) }}
        />
      )}
    </span>
  );
}
const quantidade = (n: number) => n + (n === 1 ? " item" : " itens");
const legivel = (v: string) =>
  v === v.toUpperCase() ? v.charAt(0) + v.slice(1).toLowerCase() : v;
export default function Revisar() {
  const [r, setR] = useState<Revisao>(),
    [modo, modoAtual] = useState("Expresso"),
    [abertos, abrir] = useState<number[]>([]),
    [falha, avisar] = useState(""),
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
      <main className={css.estado}>
        <strong>OryonCash</strong>
        <p role="status" className="mt-3">
          {aviso}
        </p>
      </main>
    );
  const atual = historico.reduce((a, mudancas) => aplicar(a, { mudancas }), r);
  const lista = grupos(atual);
  const falta = atual.itens.filter((i) => pendente(atual, i)).length;
  const termo = normalizarNome(busca);
  const ids = atual.itens.flatMap((i, p) =>
    (modo !== "Inteligente" || pendente(atual, i) || !falta) &&
    normalizarNome(
      [
        i.descricao,
        atual.categorias[i.categoria - 1]?.nome,
        atual.etapas[i.etapa - 1]?.nome,
      ].join(" "),
    ).includes(termo)
      ? [p + 1]
      : [],
  );
  const limpar = () => {
    selecionar([]);
    categoria(0);
    etapa(0);
  };
  function alternar(a: number[]) {
    // Uma nova seleção parte da classificação atual, nunca de uma edição pendente.
    categoria(0);
    etapa(0);
    selecionar(
      a.every((p) => sel.includes(p))
        ? sel.filter((p) => !a.includes(p))
        : [...new Set([...sel, ...a])],
    );
  }
  async function concluir() {
    enviar(true);
    avisar("");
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
      enviar(false);
      avisar(
        "Não foi possível confirmar o envio. Confira o resumo no WhatsApp antes de tentar novamente. Se o link expirou, digite site.",
      );
      return;
    }
    setR(undefined);
  }
  const expresso = modo === "Expresso";
  const selecionados = new Set(sel),
    visiveis = new Set(ids);
  const soma = (a: number[]) =>
    moeda(
      a.reduce(
        (s, n) => s + Math.round(atual.itens[n - 1].valorTotal * 100),
        0,
      ) / 100,
    );
  const gruposVisiveis = lista
    .map((g, i) => ({
      ...g,
      id: i + 1,
      linhas: g.itens.filter((n) => visiveis.has(n)),
    }))
    .filter((g) => g.linhas.length);
  const comum = (campo: "categoria" | "etapa") => {
    const valores = new Set(sel.map((n) => atual.itens[n - 1][campo]));
    return valores.size > 1 ? null : (valores.values().next().value ?? 0);
  };
  const categoriaAtual = comum("categoria");
  const etapaAtual = comum("etapa");
  const categoriaExibida = cat || categoriaAtual || 0;
  const etapaExibida = et || etapaAtual || 0;
  const semEtapa = categoriaExibida
    ? atual.categorias[categoriaExibida - 1]?.usa_etapa === false
    : sel.every(
        (n) =>
          atual.categorias[atual.itens[n - 1].categoria - 1]?.usa_etapa ===
          false,
      );
  const novaCategoria = cat && cat !== categoriaAtual ? cat : undefined;
  const novaEtapa = !semEtapa && et && et !== etapaAtual ? et : undefined;
  function produto(n: number) {
    const i = atual.itens[n - 1],
      categoria = atual.categorias[i.categoria - 1],
      etapa = atual.etapas[i.etapa - 1];
    return (
      <label key={n} className={css.produto} data-ativo={selecionados.has(n)}>
        <input
          type="checkbox"
          checked={selecionados.has(n)}
          onChange={() => alternar([n])}
        />
        <Icone nome={i.descricao} base={etapa?.nome || categoria?.nome} />
        <span className={css.descricao}>
          {legivel(i.descricao)}
          <small>
            {atual.lote ? "Nota " + i.nota + " · " : ""}Item {n}
            {!expresso &&
              " · " +
                (categoria?.nome ?? "Sem categoria") +
                (etapa ? " / " + etapa.nome : "")}
          </small>
        </span>
        <b>{moeda(i.valorTotal)}</b>
      </label>
    );
  }
  const fornecedor = atual.titulo
    .replace(/\s*[📉📈][\s\S]*?cada item\./u, "")
    .replace(/^🧾\s*/u, "")
    .replaceAll("*", "");
  const ajuste =
    atual.itens.reduce((s, i) => s + Math.round(i.valorTotal * 100), 0) -
    Math.round(atual.total * 100);
  return (
    <main className={css.pagina}>
      <header className={css.topo}>
        <div className={css.marca}>
          <i />
          Oryon<span>Cash</span>
          <small>Revisão da nota</small>
        </div>
        <h1>{fornecedor}</h1>
        <p>
          <HardHat size={17} />
          {atual.obras[atual.obra - 1].nome}
        </p>
        <div className={css.total}>
          <strong>{moeda(atual.total)}</strong>
          <span>{quantidade(atual.itens.length)}</span>
        </div>
        {!!ajuste && (
          <small>
            {ajuste > 0 ? "Desconto" : "Acréscimo"} de{" "}
            {moeda(Math.abs(ajuste) / 100)} já incluído
          </small>
        )}
      </header>
      <fieldset disabled={enviando} className={css.corpo}>
        {atual.itens.length === 1 ? (
          <section className={css.unico}>
            <strong><Icone nome={atual.itens[0].descricao} base={atual.etapas[atual.itens[0].etapa - 1]?.nome} />{atual.itens[0].descricao}</strong>
            <label>Categoria
              <select value={atual.itens[0].categoria} onChange={e => salvar([...historico, [{ itens: [1], categoria: Number(e.target.value) }]])}>
                <option disabled value={0}>Escolha a categoria</option>
                {atual.categorias.map((c, i) => <option key={i} value={i+1}>{legivel(c.nome)}</option>)}
              </select>
            </label>
            {atual.categorias[atual.itens[0].categoria - 1]?.usa_etapa !== false && (
              <label>Etapa
                <select value={atual.itens[0].etapa} onChange={e => salvar([...historico, [{ itens: [1], etapa: Number(e.target.value) }]])}>
                  <option disabled value={0}>Escolha a etapa</option>
                  {atual.etapas.map((e, i) => <option key={i} value={i+1}>{legivel(e.nome)}</option>)}
                </select>
              </label>
            )}
          </section>
        ) : <>
        <nav aria-label="Modo de revisão">
          {["Inteligente", "Expresso", "Detalhado"].map((m) => (
            <button
              key={m}
              aria-pressed={modo === m}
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
        <div className={css.busca}>
          <Search size={19} />
          <input
            type="search"
            aria-label="Buscar produto, categoria ou etapa"
            placeholder="Buscar produto, categoria ou etapa"
            value={busca}
            onChange={(e) => {
              buscar(e.target.value);
              limpar();
            }}
          />
        </div>
        <div className={css.status}>
          <span data-falta={!!falta}>
            {falta ? <TriangleAlert size={16} /> : <CircleCheck size={16} />}
            {falta ? falta + " para revisar" : "Tudo classificado"}
          </span>
          <button disabled={!ids.length} onClick={() => alternar(ids)}>
            {ids.length > 0 && ids.every((n) => selecionados.has(n))
              ? "Desmarcar"
              : "Marcar"}{" "}
            {termo ? "resultados" : "todos"}
          </button>
        </div>
        {expresso ? (
          <p className={css.dica}>
            Toque no grupo para ver os produtos. Marque a caixa para selecionar{" "}
            {termo ? "os resultados" : "o grupo inteiro"}.
          </p>
        ) : (
          <p className={css.dica}>
            {modo === "Inteligente" && falta
              ? "Mostrando apenas os itens pendentes."
              : "Marque os produtos que deseja alterar."}
          </p>
        )}
        {!ids.length && (
          <button className={css.vazio} onClick={() => buscar("")}>
            Nenhum produto encontrado. Limpar busca
          </button>
        )}
        {expresso ? (
          gruposVisiveis.map((g) => {
            const i = atual.itens[g.itens[0] - 1],
              c = atual.categorias[i.categoria - 1],
              e = atual.etapas[i.etapa - 1];
            const incompleto = pendente(atual, i);
            const nome = incompleto
              ? g.nome
              : /^materia(l|is)$/i.test(c?.nome ?? "") && e
                ? e.nome
                : (c?.nome ?? g.nome);
            const sub = incompleto
              ? !c
                ? "Sem categoria"
                : "Sem etapa"
              : nome === e?.nome
                ? c?.nome
                : e?.nome;
            const aberto = !!termo || abertos.includes(g.id),
              q = g.linhas.filter((n) => selecionados.has(n)).length;
            return (
              <section key={g.id} className={css.grupo} data-ativo={q > 0}>
                <div className={css.linha}>
                  <label>
                    <input
                      aria-label={"Selecionar " + nome}
                      type="checkbox"
                      ref={(el) => {
                        if (el) el.indeterminate = q > 0 && q < g.linhas.length;
                      }}
                      checked={q === g.linhas.length}
                      onChange={() => alternar(g.linhas)}
                    />
                  </label>
                  <button
                    type="button"
                    aria-expanded={aberto}
                    disabled={!!termo}
                    onClick={() =>
                      abrir(
                        aberto
                          ? abertos.filter((n) => n !== g.id)
                          : [...abertos, g.id],
                      )
                    }
                  >
                    <Icone nome={nome} base={g.nome} />
                    <span className={css.descricao}>
                      {legivel(nome)}
                      <small data-pendente={incompleto}>
                        G{g.id} · {sub && legivel(sub) + " · "}
                        {q
                          ? q +
                            " de " +
                            g.linhas.length +
                            (q === 1 ? " marcado" : " marcados")
                          : quantidade(g.linhas.length)}
                      </small>
                    </span>
                    <b>{soma(g.linhas)}</b>
                    {!termo && <ChevronDown size={18} />}
                  </button>
                </div>
                {aberto && g.linhas.map(produto)}
              </section>
            );
          })
        ) : (
          <div className={css.grupo}>{ids.map(produto)}</div>
        )}
        </>}
      </fieldset>
      <footer className={css.rodape}>
        {falha && <p role="alert">{falha}</p>}
        {sel.length ? (
          <>
            <div className={css.resumo}>
              <b>
                {quantidade(sel.length)} · {soma(sel)}
              </b>
              <button onClick={limpar}>
                <X size={16} /> Limpar
              </button>
            </div>
            <div className={css.campos}>
              <select
                aria-label="Categoria"
                value={categoriaExibida}
                onChange={(e) => {
                  categoria(+e.target.value);
                  if (
                    atual.categorias[+e.target.value - 1]?.usa_etapa === false
                  )
                    etapa(0);
                }}
              >
                {!categoriaAtual && (
                  <option value="0">
                    {categoriaAtual === null
                      ? "Categorias variadas"
                      : "Categoria"}
                  </option>
                )}
                {atual.categorias.map((c, p) => (
                  <option key={p} value={p + 1}>
                    {legivel(c.nome)}
                  </option>
                ))}
              </select>
              {!semEtapa && (
                <select
                  aria-label="Etapa"
                  value={etapaExibida}
                  onChange={(e) => etapa(+e.target.value)}
                >
                  {!etapaAtual && (
                    <option value="0">
                      {etapaAtual === null ? "Etapas variadas" : "Etapa"}
                    </option>
                  )}
                  {atual.etapas.map((e, p) => (
                    <option key={p} value={p + 1}>
                      {legivel(e.nome)}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <button
              className={css.primario}
              disabled={!novaCategoria && !novaEtapa}
              onClick={() => {
                salvar([
                  ...historico,
                  [
                    {
                      itens: sel,
                      categoria: novaCategoria,
                      etapa: novaEtapa,
                    },
                  ],
                ]);
                limpar();
                abrir([]);
                buscar("");
                avisar("");
              }}
            >
              Aplicar a {quantidade(sel.length)}
            </button>
          </>
        ) : (
          <>
            <div className={css.acoes}>
              <button
                disabled={!historico.length || enviando}
                onClick={() => {
                  salvar(historico.slice(0, -1));
                  abrir([]);
                  avisar("");
                }}
              >
                <Undo2 size={17} /> Desfazer
              </button>
              <button
                className={css.primario}
                disabled={!!falta && (!historico.length || atual.itens.length === 1) || enviando}
                onClick={() => concluir()}
              >
                <Send size={17} />
                {enviando ? "Enviando…" : "Enviar para o WhatsApp"}
              </button>
            </div>
            <small role="status">
              {historico.length
                ? "Alterações no rascunho. Confirme depois no WhatsApp."
                : "A confirmação final é pelo WhatsApp."}
            </small>
          </>
        )}
      </footer>
    </main>
  );
}
