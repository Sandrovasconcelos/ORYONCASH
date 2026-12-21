import { randomUUID } from "node:crypto";
import { sendButtons, sendText } from "@/lib/whatsapp/messages";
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
import { interpretar } from "./interpretar";
import { formulario, lerFormulario } from "./flow";
import type { Json } from "@/lib/database.types";

const texto = (to: string, t: string) =>
  sendText(to, t, { listaEmTexto: true });
const botao = (r: Revisao, cmd: string, title: string) => ({
  id: `rev:${r.versao}:${cmd}`,
  title,
});
const opcoes = (a: Opcao[]) => a.map(({ id, nome }) => ({ id, nome }));
const etapas = async (id: string) => opcoes(await listEtapasParaObra(id));
const ajuda =
  "🎙️ Fale ou escreva, por exemplo “Grupo 2 para alvenaria” ou “Itens 1 a 5 em Material, elétrica”. Digite *opções* para ver os códigos, *formulário*, *site*, *manual* ou *cancelar*.";
export async function iniciar(
  from: string,
  dados: Record<string, Json>,
  obraId: string,
  titulo: string,
  total: number,
  itens: { descricao: string; valorTotal: number }[],
  primeira?: number,
  contaId?: string,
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
  try {
    r = aplicar(r, await interpretar(r));
  } catch {
    /* A revisão manual continua disponível. */
  }
  await saveSession(from, ESTADO, { ...dados, revisao: r });
  await resumo(from, r);
  return true;
}
export async function resumo(to: string, r: Revisao, aviso = "") {
  const falta = r.itens.filter((i) => pendente(r, i)).length;
  let corpo = [
    aviso,
    r.titulo.slice(0, 350),
    "🏗️ " +
      r.obras[r.obra - 1].nome +
      (r.conta ? " · 🏦 " + r.contas[r.conta - 1].nome : ""),
    `*${r.itens.length} itens · ${formatBRL(r.total)}*`,
  ]
    .filter(Boolean)
    .join("\n");
  for (const [p, g] of grupos(r).entries()) {
    const linha = `\nG${p + 1} · ${g.nome.slice(0, 120)} · ${g.itens.length} · ${formatBRL(g.centavos / 100)}`;
    if (corpo.length + linha.length > 850) {
      await texto(to, corpo);
      corpo = "*Grupos (continuação)*";
    }
    corpo += linha;
  }
  corpo +=
    "\n\n" +
    (falta ? `⚠️ ${falta} para classificar. Digite *pendentes*. ` : "") +
    "Corrija por áudio ou texto. Digite *formulário* ou *site*.";
  return sendButtons(to, corpo, [
    falta
      ? botao(r, "pendentes", "Pendentes")
      : botao(r, "ok", r.lote ? "Rever pagamento" : "Confirmar tudo"),
    botao(r, "corrigir", "Corrigir"),
    botao(r, "itens", "Ver itens"),
  ]);
}
function porCodigo(r: Revisao, t: string): Plano | undefined {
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
  if (t === "menu" || t === "cancelar") return "cancelar";
  if (t === "manual") return "manual";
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
    await resumo(to, r);
    return;
  }
  if (t === "corrigir") {
    await sendButtons(to, ajuda, [
      botao(r, "formulário", "Formulário"),
      botao(r, "opções", "Opções"),
      botao(r, "site", "Revisão no site"),
    ]);
    return;
  }
  if (/^op[cç][õo]es$/.test(t)) {
    await catalogo(to, r);
    return;
  }
  if (/^formul[aá]rio$/.test(t)) {
    if (process.env.WHATSAPP_REVISAO_FLOW_ID)
      try {
        await formulario(to, r);
        return;
      } catch {}
    await texto(
      to,
      "Formulário indisponível. Você pode corrigir por áudio ou usar os códigos abaixo.",
    );
    await catalogo(to, r);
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
      await resumo(to, r);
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
  const salvar = (novo: Revisao) =>
    substituir(s, ESTADO, { ...s.dados_coletados, revisao: novo });
  if (t === "site") {
    const chave = randomUUID();
    const url =
      process.env.VERCEL_ENV === "preview"
        ? process.env.VERCEL_URL
        : "oryoncash.vercel.app";
    if (
      !url ||
      !(await salvar({ ...r, acesso: hash(chave), ate: Date.now() + 900000 }))
    ) {
      await obsoleto();
      return;
    }
    await texto(
      to,
      `Link pessoal por 15 minutos. Não encaminhe. A confirmação continua aqui.\nhttps://${url}/revisao-nota#${chave}`,
    );
    return;
  }
  if (m.media ? !m.media.mimeType.startsWith("audio/") : !m.flow && !t) {
    await texto(to, ajuda);
    return;
  }
  let novo: Revisao;
  try {
    const plano =
      m.flow != null
        ? lerFormulario(r, m.flow)
        : (porCodigo(r, t) ?? (await interpretar(r, m)));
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
    await texto(to, "Não apliquei alterações. " + ajuda);
    return;
  }
  novo = renovar(novo);
  if (!(await salvar(novo))) {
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
    novo,
    novo.obra !== r.obra
      ? "Obra alterada. Revise as etapas."
      : alterados.length
        ? `✏️ ${alterados.length} item(ns) alterado(s): ${alterados.slice(0, 15).join(", ")}${alterados.length > 15 ? "…" : ""}`
        : "Conta alterada",
  );
}
