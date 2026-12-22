import { sendWhatsAppMessage } from "@/lib/whatsapp/graph";
import { randomUUID } from "node:crypto";
import { sendButtons, sendText } from "@/lib/whatsapp/messages";
import { createAdminClient } from "@/lib/supabase/admin";
import { saveSession, type Session } from "@/lib/whatsapp/session";
import type { IncomingMessage } from "@/lib/whatsapp/parse";
import { listarContasBancarias } from "@/lib/conciliacao/enviarExtrato";
import { formatBRL } from "@/lib/conversation/format";
import {
  listCategorias,
  listEtapasParaObra,
  listObrasAtivas,
} from "@/lib/conversation/queries";
import {
  aplicar,
  grupos,
  pendente,
  indice,
  type Plano,
  type Revisao,
  type Opcao,
} from "./modelo";
import { ESTADO, hash, renovar, substituir } from "./sessao";
import { botao, duvidas, escolhaAntiga } from "./guiada";
import { sugerirLocal, combinar } from "./sugestoes";
import { interpretar } from "./interpretar";
import {
  formularioLote,
  TAMANHO_LOTE,
  formulario,
  lerFormulario,
} from "./flow";
import type { Json } from "@/lib/database.types";

const texto = (to: string, t: string) =>
  sendText(to, t, { listaEmTexto: true });
const opcoes = (a: Opcao[]) => a.map(({ id, nome }) => ({ id, nome }));
const etapas = async (id: string) => opcoes(await listEtapasParaObra(id));
const ajuda =
  "Envie um áudio ou escreva o que quer mudar. Por exemplo, “Coloque os itens 2 e 3 na elétrica”.";
export async function iniciar(
  from: string,
  dados: Record<string, Json>,
  obraId: string,
  titulo: string,
  total: number,
  itens: { descricao: string; valorTotal: number }[],
  primeira?: number,
  contaId?: string,
  origem?: Session,
) {
  if (process.env.WHATSAPP_REVISAO === "0" || !itens.length) return false;
  const [obras, contas, categorias, lista] = await Promise.all([
    listObrasAtivas(from),
    listarContasBancarias(),
    listCategorias(),
    etapas(obraId),
  ]);
  const obra = obras.findIndex((o) => o.id === obraId) + 1,
    conta = contas.findIndex((c) => c.id === contaId) + 1;
  if (!obra || !categorias.length || (contaId && !conta)) return false;
  let r: Revisao = {
    versao: randomUUID(),
    obra,
    conta,
    obras: opcoes(obras),
    contas: opcoes(contas),
    categorias,
    etapas: lista,
    titulo,
    total,
    lote: !!primeira,
    itens: itens.map(({ descricao, valorTotal }, p) => ({
      descricao,
      valorTotal,
      nota: primeira && p >= primeira ? 2 : 1,
      categoria: 0,
      etapa: 0,
    })),
  };
  const unica = dados.revisaoUnica && r.itens.length === 1;
  const categoria = unica ? categorias.findIndex(c => c.id === dados.categoriaId) + 1 : 0;
  const etapa = unica ? lista.findIndex(e => e.id === dados.etapaId) + 1 : 0;
  if (!unica || (dados.descricao && (!categoria || (!etapa && categorias[categoria - 1].usa_etapa !== false)))) {
    r = await classificar(r);
  }
  if (unica) {
    r.triagem = true;
    const item = r.itens[0];
    if (categoria) item.categoria = categoria;
    if (etapa) item.etapa = etapa;
    if (categorias[item.categoria - 1]?.usa_etapa === false) item.etapa = 0;
  }
  const previa = prepararRevisao(r, true);
  const novos = { ...dados, revisao: previa.revisao };
  if (origem) {
    // Uma leitura lenta não pode sobrescrever um cancelamento ou outra nota.
    const { data } = await createAdminClient().from("whatsapp_sessions")
      .update({ estado_atual: ESTADO, dados_coletados: novos, updated_at: new Date().toISOString() })
      .eq("telefone", from).eq("estado_atual", origem.estado_atual)
      .eq("updated_at", origem.updated_at!).select("telefone").maybeSingle().throwOnError();
    if (!data) return false;
  } else await saveSession(from, ESTADO, novos);
  if (previa.url) {
    try {
      await tela(from, previa.url, cabecalho(r));
      return true;
    } catch {
      console.warn("Acesso temporário indisponível, usando revisão pela conversa.");
    }
  }
  await resumoWhatsApp(from, r);
  return true;
}

async function classificar(base: Revisao) {
  let r = sugerirLocal({ ...base, triagem: true, parcial: false });
  if (r.itens.some((i) => pendente(r, i))) {
    try {
      r = combinar(r, await interpretar(r));
    } catch {
      r.parcial = true;
      console.warn("Revisão de nota sem IA. Sugestões locais preservadas.");
    }
  }
  return r;
}

function cabecalho(r: Revisao) {
  const soma = r.itens.reduce((v, i) => v + Math.round(i.valorTotal * 100), 0);
  const ajuste = soma - Math.round(r.total * 100);
  const titulo = r.lote
    ? r.titulo.slice(0, 260)
    : r.titulo
        .replace(/\s*📉[\s\S]*?cada item\.|\s*📈[\s\S]*?cada item\./, "")
        .trim()
        .slice(0, 105);
  return [
    titulo,
    "🏗️ " + r.obras[r.obra - 1].nome.slice(0, 65),
    r.conta ? "🏦 " + r.contas[r.conta - 1].nome.slice(0, 65) : "",
    `*${r.itens.length} ${r.itens.length === 1 ? "item" : "itens"} · Total ${formatBRL(r.total)}*`,
    ajuste
      ? `${ajuste > 0 ? "Desconto" : "Acréscimo"} de ${formatBRL(Math.abs(ajuste) / 100)} já incluído.`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}
async function mostrarGrupos(to: string, r: Revisao) {
  let bloco = "*Sugestões por categoria e etapa*";
  for (const [p, g] of grupos(r).entries()) {
    const i = r.itens[g.itens[0] - 1];
    const linha = `\n${p + 1}. ${g.nome.slice(0, 85)} · ${g.itens.length} ${g.itens.length === 1 ? "item" : "itens"}${pendente(r, i) ? " · revisar" : ""}`;
    if (bloco.length + linha.length > 3400) {
      await texto(to, bloco);
      bloco = "*Demais grupos*";
    }
    bloco += linha;
  }
  await texto(to, bloco);
  await sendButtons(
    to,
    "Confira os grupos acima. Você pode mandar um áudio para corrigir.",
    [
      botao(r, "resumo", "Voltar ao resumo"),
      botao(r, "formulário", "Abrir formulário"),
      botao(r, "itens", "Ver produtos"),
    ],
  );
}
// Guarda só o hash na mesma gravação do rascunho. O link só sai após o sucesso.
export function prepararRevisao(r: Revisao, solicitarLink = false) {
  const host =
    process.env.VERCEL_ENV === "preview"
      ? process.env.VERCEL_URL
      : "oryoncash.vercel.app";
  if (!host || (!solicitarLink && !duvidas(r).length))
    return { revisao: r, url: undefined };
  const chave = randomUUID();
  return {
    revisao: { ...r, acesso: hash(chave), ate: Date.now() + 900000 },
    url: `https://${host}/revisao-nota#${chave}`,
  };
}

async function tela(to: string, url: string, titulo = "") {
  const text = (titulo ? titulo + "\n\n" : "") +
    "Confira a categoria e a etapa na *tela temporária*. Link pessoal válido por 15 minutos. Para continuar no WhatsApp, digite *resumo* ou envie um áudio.";
  try {
    await sendWhatsAppMessage({
      to,
      type: "interactive",
      interactive: {
        type: "cta_url",
        body: { text },
        action: {
          name: "cta_url",
          parameters: { display_text: "Tela temporária", url },
        },
      },
    });
  } catch {
    await texto(to, text + "\n" + url);
  }
}

export async function resumo(
  to: string,
  previa: ReturnType<typeof prepararRevisao>,
  aviso = "",
) {
  await resumoWhatsApp(to, previa.revisao, aviso);
  if (previa.url)
    await tela(to, previa.url).catch(() =>
      console.warn("Falha ao enviar acesso à revisão temporária."),
    );
}
async function resumoWhatsApp(to: string, r: Revisao, aviso = "") {
  const fila = duvidas(r),
    falta = fila.reduce((a, g) => a + g.itens.length, 0);
  const corpo = [cabecalho(r), aviso].filter(Boolean);
  if (falta) {
    corpo.push(
      `*Revise ${fila.length} ${fila.length === 1 ? "grupo" : "grupos"} · ${falta} ${falta === 1 ? "item" : "itens"}.*`,
    );
    const base = corpo.join("\n\n");
    const dica = "Também vale enviar áudio ou digitar *lista*.";
    if (process.env.WHATSAPP_LOTE_FLOW_ID && r.etapas.length) {
      try {
        await formularioLote(
          to,
          r,
          base +
            "\n\n" +
            (fila.length > TAMANHO_LOTE
              ? "Revise até " + TAMANHO_LOTE + " grupos por vez. "
              : "Revise os grupos aqui no WhatsApp. ") +
            dica,
        );
        return;
      } catch {
        /* Tenta o formulário individual já publicado. */
      }
    }
    if (process.env.WHATSAPP_REVISAO_FLOW_ID) {
      try {
        await formulario(
          to,
          r,
          base +
            "\n\nEscolha um grupo e a classificação. Para aplicar a mesma etapa a vários grupos, digite *lista*. Você também pode enviar um áudio.",
        );
        return;
      } catch {
        /* Mantém todas as opções disponíveis por texto. */
      }
    }
    return lista(to, r, base);
  }
  corpo.push("*Confira antes de confirmar*");
  let bloco = corpo.join("\n\n");
  for (const [p, g] of grupos(r).entries()) {
    const linha = `\n${p + 1}. ${g.nome.slice(0, 80)} · ${g.itens.length} ${g.itens.length === 1 ? "item" : "itens"}`;
    if (bloco.length + linha.length > 865) {
      await texto(to, bloco);
      bloco = "*Continuação da nota*";
    }
    bloco += linha;
  }
  await sendButtons(
    to,
    bloco +
      "\n\nPara ver os produtos, digite *itens*. Para mudar algo, envie um áudio ou toque em *Corrigir*.",
    [
      botao(r, "ok", r.lote ? "Rever pagamento" : r.itens.length === 1 ? "Confirmar" : "Confirmar tudo"),
      botao(r, "corrigir", "Corrigir"),
      botao(r, "site", "Tela temporária"),
    ],
  );
}
async function lista(to: string, r: Revisao, base: string) {
  const linhas = [base, "*Grupos para revisar*"];
  let precisaCategoria = false;
  for (const [p, g] of grupos(r).entries()) {
    const item = r.itens[g.itens[0] - 1];
    if (!pendente(r, item)) continue;
    const categoria = r.categorias[item.categoria - 1];
    if (!categoria) precisaCategoria = true;
    linhas.push(
      `G${p + 1} · ${g.nome.slice(0, 70)} · ${g.itens.length} ${g.itens.length === 1 ? "item" : "itens"}${r.lote ? " · Nota " + item.nota : ""}${categoria ? "" : " · falta categoria"}`,
    );
  }
  if (precisaCategoria)
    linhas.push(
      "*Categorias*",
      ...r.categorias.map((c, i) => "C" + (i + 1) + " · " + c.nome),
    );
  linhas.push(
    "*Etapas*",
    ...r.etapas.map((e, i) => "E" + (i + 1) + " · " + e.nome),
  );
  linhas.push(
    "Responda com os códigos dos grupos e etapas na mesma mensagem. Exemplo fictício: G2 E3, G4 E5." +
      (precisaCategoria
        ? " Se faltar categoria, inclua o código dela, como G2 C1 E3."
        : "") +
      " Para voltar, digite *resumo*.",
  );
  let bloco = "";
  for (const linha of linhas) {
    if (bloco.length + linha.length > 3600) {
      await texto(to, bloco);
      bloco = "";
    }
    bloco += (bloco ? "\n" : "") + linha;
  }
  await texto(to, bloco);
}
function porCodigo(r: Revisao, t: string): Plano | undefined {
  if (/^g\d+\s+[ce]/.test(t)) {
    const gs = grupos(r);
    return {
      mudancas: t.split(/\s*[,;\n]\s*/).map((par) => {
        const m = par.match(/^g(\d+)\s+(?:c(\d+)\s*)?(?:e(\d+))?$/);
        if (!m || !gs[+m[1] - 1]) throw Error();
        const itens = gs[+m[1] - 1].itens;
        if (!m[2] && !r.categorias[r.itens[itens[0] - 1].categoria - 1])
          throw Error();
        return {
          itens,
          categoria: m[2] ? +m[2] : undefined,
          etapa: m[3] ? +m[3] : undefined,
        };
      }),
    };
  }
  const a = t.match(/^(todos|pendentes|g\d+|i[\d,]+) +c(\d+)(?: +e(\d+))?$/);
  if (!a) return;
  const itens = a[1].startsWith("g")
    ? grupos(r)[+a[1].slice(1) - 1]?.itens
    : a[1].startsWith("i")
      ? a[1].slice(1).split(",").map(Number)
      : r.itens.flatMap((i, p) =>
          a[1] === "todos" || pendente(r, i) ? [p + 1] : [],
        );
  return {
    mudancas: [{ itens, categoria: +a[2], etapa: a[3] ? +a[3] : undefined }],
  };
}
async function catalogo(to: string, r: Revisao) {
  let bloco =
    "Use *G1 C2 E3* para o grupo 1, categoria 2 e etapa 3. Também vale *todos*, *pendentes* ou *I1,3* no lugar de G1.";
  for (const [k, a] of [
    ["C", r.categorias],
    ["E", r.etapas],
  ] as const)
    for (const [p, c] of a.entries()) {
      if (bloco.length > 3200) {
        await texto(to, bloco);
        bloco = "";
      }
      bloco += "\n" + k + (p + 1) + " · " + c.nome;
    }
  await texto(to, bloco);
}
async function valido(to: string, r: Revisao) {
  const [o, c, e, b] = await Promise.all([
    listObrasAtivas(to),
    listCategorias(),
    etapas(r.obras[r.obra - 1].id),
    listarContasBancarias(),
  ]);
  return (
    o.some((x) => x.id === r.obras[r.obra - 1].id) &&
    (!r.conta || b.some((x) => x.id === r.contas[r.conta - 1].id)) &&
    r.itens.every(
      (i) =>
        !pendente(r, i) &&
        c.some(
          (x) =>
            x.id === r.categorias[i.categoria - 1].id &&
            x.usa_etapa === r.categorias[i.categoria - 1].usa_etapa,
        ) &&
        (!i.etapa || e.some((x) => x.id === r.etapas[i.etapa - 1].id)),
    )
  );
}
export async function responder(
  s: Session,
  m: IncomingMessage,
): Promise<Revisao | "manual" | "cancelar" | undefined> {
  const to = s.telefone,
    r = s.dados_coletados.revisao as unknown as Revisao;
  const prefixo = "rev:" + r.versao + ":";
  const t = m.replyId
    ? m.replyId.slice(prefixo.length)
    : (m.text?.trim().toLowerCase() ?? "");
  const obsoleto = () =>
    texto(to, "Essa revisão mudou. Digite *resumo* para atualizar.");
  if (m.replyId && !m.replyId.startsWith(prefixo) && m.replyId !== "rev:flow") {
    await obsoleto();
    return;
  }
  if (m.flow && !r.triagem && r.itens.some((i) => pendente(r, i))) {
    await texto(
      to,
      "O formulário foi atualizado. Digite *resumo* e abra a nova revisão.",
    );
    return;
  }
  if (t === "menu" || t === "cancelar") return "cancelar";
  if (t === "manual") return "manual";
  const salvar = (novo: Revisao) =>
    substituir(s, ESTADO, { ...s.dados_coletados, revisao: novo });
  const reapresentar = async () => {
    const previa = prepararRevisao(r);
    if (previa.url && !(await salvar(previa.revisao))) return obsoleto();
    await resumo(to, previa);
  };
  if (
    !r.triagem &&
    !m.flow &&
    !m.media &&
    ["resumo", "listar", "pendentes", "corrigir", "revisar"].includes(t) &&
    r.itens.every((i) => !i.categoria && !i.etapa)
  ) {
    const previa = prepararRevisao(renovar(await classificar(r)));
    if (await salvar(previa.revisao)) await resumo(to, previa);
    else await obsoleto();
    return;
  }
  if (t === "lista" && duvidas(r).length) {
    await lista(to, r, cabecalho(r));
    return;
  }
  if ((/^formul[aá]rio$/.test(t) || t === "revisar") && duvidas(r).length) {
    await reapresentar();
    return;
  }
  if (t === "grupos") {
    await mostrarGrupos(to, r);
    return;
  }
  let guiado: Plano | undefined;
  if (m.replyId?.startsWith(prefixo) && /^guia-\d+-\d+(-\d+)?$/.test(t)) {
    guiado = escolhaAntiga(r, t);
    if (!guiado) {
      await reapresentar();
      return;
    }
  }
  if (m.replyId === prefixo + "ok") {
    if (!(await valido(to, r))) {
      await texto(
        to,
        "Há pendências ou o cadastro mudou. Digite *manual* para rever os itens ou *cancelar*.",
      );
      return;
    }
    if (!(await substituir(s, "menu", {}))) {
      await obsoleto();
      return;
    }
    return r;
  }
  if (["resumo", "listar", "confirmar", "confirmar tudo", "ok"].includes(t)) {
    await reapresentar();
    return;
  }
  if (t === "corrigir") {
    await sendButtons(to, ajuda, [
      botao(r, "editar", "Editar dados"),
      botao(r, "itens", "Ver produtos"),
      botao(r, "site", "Revisão no site"),
    ]);
    return;
  }
  if (/^op[cç][õo]es$/.test(t)) {
    await catalogo(to, r);
    return;
  }
  if (t === "editar" || /^formul[aá]rio$/.test(t)) {
    if (process.env.WHATSAPP_REVISAO_FLOW_ID)
      try {
        await formulario(to, r);
        return;
      } catch {}
    await sendButtons(
      to,
      "O formulário ficou indisponível. Continue por aqui ou envie um áudio.",
      [
        duvidas(r).length
          ? botao(r, "guia-0-0", "Revisar agora")
          : botao(r, "resumo", "Ver resumo"),
        botao(r, "itens", "Ver produtos"),
        botao(r, "site", "Revisar no site"),
      ],
    );
    return;
  }
  const pagina = t.match(/^(itens|pendentes)(?: (\d+))?$/);
  if (pagina) {
    const n = Number(pagina[2] ?? 1),
      lista = r.itens.flatMap((i, p) =>
        pagina[1] === "itens" || pendente(r, i)
          ? [
              `${p + 1}. ${r.lote ? "N" + i.nota + " · " : ""}${i.descricao.slice(0, 100)} · ${formatBRL(i.valorTotal)} · ${r.categorias[i.categoria - 1]?.nome ?? "?"} / ${r.etapas[i.etapa - 1]?.nome ?? "–"}`,
            ]
          : [],
      );
    if (n < 1 || n > Math.ceil(lista.length / 10)) {
      await reapresentar();
      return;
    }
    await texto(
      to,
      lista.slice((n - 1) * 10, n * 10).join("\n") +
        (lista.length > n * 10 ? `\nMais: *${pagina[1]} ${n + 1}*` : "") +
        "\nDigite *resumo* para voltar.",
    );
    return;
  }

  if (t === "site") {
    const previa = prepararRevisao(r, true);
    if (!previa.url || !(await salvar(previa.revisao))) {
      await obsoleto();
      return;
    }
    await tela(to, previa.url);
    return;
  }
  if (m.media ? !m.media.mimeType.startsWith("audio/") : !m.flow && !t) {
    await texto(to, ajuda);
    return;
  }
  let novo: Revisao;
  try {
    const plano =
      guiado ??
      (m.flow != null
        ? lerFormulario(r, m.flow)
        : (porCodigo(r, t) ?? (await interpretar(r, m))));
    if (plano.obra != null && plano.obra !== r.obra) {
      if (!indice(plano.obra, r.obras) || plano.mudancas.length || plano.conta)
        throw Error();
      novo = {
        ...r,
        obra: plano.obra,
        etapas: await etapas(r.obras[plano.obra - 1].id),
        itens: r.itens.map((i) => ({ ...i, etapa: 0 })),
      };
    } else novo = aplicar(r, plano);
    if (JSON.stringify(novo) === JSON.stringify(r)) throw Error();
  } catch {
    await sendButtons(
      to,
      "Não consegui aplicar essa alteração. Mantive os itens como estavam.",
      [
        duvidas(r).length
          ? botao(r, "guia-0-0", "Revisar agora")
          : botao(r, "resumo", "Ver resumo"),
        botao(r, "formulário", "Abrir formulário"),
        botao(r, "site", "Revisar no site"),
      ],
    );
    return;
  }
  novo = renovar(novo);
  const previa = prepararRevisao(novo);
  if (!(await salvar(previa.revisao))) {
    await obsoleto();
    return;
  }
  const alterados = r.itens.flatMap((i, p) =>
    i.categoria !== novo.itens[p].categoria || i.etapa !== novo.itens[p].etapa
      ? [p + 1]
      : [],
  );
  await resumo(
    to,
    previa,
    novo.obra !== r.obra
      ? "Obra alterada. Revise as etapas."
      : alterados.length
        ? `✏️ ${alterados.length} item(ns) alterado(s): ${alterados.slice(0, 15).join(", ")}${alterados.length > 15 ? "…" : ""}`
        : "Conta alterada",
  );
}
