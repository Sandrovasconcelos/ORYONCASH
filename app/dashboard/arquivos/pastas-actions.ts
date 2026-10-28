"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { chaveDeNome } from "@/lib/arquivos/obraOuProjeto";
import { PASTA_GERAL, PASTA_SEM_OBRA } from "@/lib/arquivos/pastas";
import { ehArea, normalizarTipo, rotuloDaArea } from "@/lib/arquivos/tipos";
import { driveDisponivel, garantirCaminho } from "@/lib/google/drive";

type Resultado = { ok: true } | { erro: string };

async function usuarioLogado(): Promise<boolean> {
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  return Boolean(user);
}

function limparNome(nome: string): string {
  return nome.replace(/[\\/]+/g, "-").replace(/\s+/g, " ").trim().slice(0, 80);
}

function erroDaTabela(error: { code?: string; message: string }): string {
  if (error.code === "23505") return "Já existe uma pasta com esse nome aqui.";
  if (error.code === "42P01" || /arquivo_pastas/.test(error.message)) {
    return "Falta aplicar no Supabase a migration 20261028120000_arquivo_pastas.sql (veja o aviso no chat).";
  }
  console.error("Erro nas pastas:", error.message);
  return "Não consegui salvar a pasta. Tente de novo.";
}

/**
 * "Nova pasta" (como no Google Drive). Sem `pastaChave` cria uma pasta dentro da area (um projeto,
 * uma licitacao...); com `pastaChave` cria uma subpasta (tipo) dentro da pasta aberta.
 */
export async function criarPastaAction(dados: { area: string; pastaChave: string | null; nome: string }): Promise<Resultado> {
  if (!(await usuarioLogado())) return { erro: "Sessão expirada. Entre de novo." };
  if (!ehArea(dados.area)) return { erro: "Abra uma área (Obras, Licitações...) pra criar a pasta." };
  const nome = limparNome(dados.nome);
  if (!nome) return { erro: "Digite o nome da pasta." };
  const admin = createAdminClient();
  const area = dados.area;

  // ---- pasta dentro da area ----
  if (!dados.pastaChave) {
    if (area === "obra") {
      const { data: obras } = await admin.from("obras").select("nome").is("deleted_at", null);
      if ((obras ?? []).some((o) => chaveDeNome(o.nome) === chaveDeNome(nome))) {
        return { erro: "Essa obra já existe e já tem a pasta dela. Abra a pasta da obra na lista." };
      }
    }
    const { error } = await admin.from("arquivo_pastas").insert({ area, pasta: nome });
    if (error) return { erro: erroDaTabela(error) };
    if (await driveDisponivel()) await garantirCaminho([rotuloDaArea(area), nome]).catch((e) => console.error("Pasta no Drive:", e));
    revalidatePath("/dashboard/arquivos");
    return { ok: true };
  }

  // ---- subpasta (tipo) dentro da pasta aberta ----
  const tipo = normalizarTipo(nome);
  const chave = dados.pastaChave;
  let obraId: string | null = null;
  let pasta: string | null = null;
  let nomeDaPasta: string | null = null;
  if (area === "obra") {
    const { data: obra } = await admin.from("obras").select("id, nome").eq("id", chave).maybeSingle();
    if (obra) {
      obraId = obra.id;
      nomeDaPasta = obra.nome;
    }
  }
  if (!obraId && chave !== PASTA_SEM_OBRA && chave !== PASTA_GERAL) {
    pasta = chave;
    nomeDaPasta = chave;
  }
  const { error } = await admin.from("arquivo_pastas").insert({ area, obra_id: obraId, pasta, tipo });
  if (error) return { erro: erroDaTabela(error) };
  if (await driveDisponivel()) {
    const caminho = [rotuloDaArea(area), nomeDaPasta ?? (area === "obra" ? "Sem obra definida" : ""), tipo].filter(Boolean);
    await garantirCaminho(caminho).catch((e) => console.error("Pasta no Drive:", e));
  }
  revalidatePath("/dashboard/arquivos");
  return { ok: true };
}

/** Renomeia uma pasta que ainda esta vazia. (Pastas com arquivo: mova os arquivos ou edite cada um.) */
export async function renomearPastaVaziaAction(id: string, novoNome: string): Promise<Resultado> {
  if (!(await usuarioLogado())) return { erro: "Sessão expirada. Entre de novo." };
  const nome = limparNome(novoNome);
  if (!id || !nome) return { erro: "Digite o nome da pasta." };
  const admin = createAdminClient();
  const { data: atual } = await admin.from("arquivo_pastas").select("tipo").eq("id", id).maybeSingle();
  if (!atual) return { erro: "Essa pasta não existe mais." };
  const mudanca = atual.tipo ? { tipo: normalizarTipo(nome) } : { pasta: nome };
  const { error } = await admin.from("arquivo_pastas").update(mudanca).eq("id", id);
  if (error) return { erro: erroDaTabela(error) };
  revalidatePath("/dashboard/arquivos");
  return { ok: true };
}

/** Apaga uma pasta que foi criada vazia. Nao mexe em arquivos (a tela so oferece isso quando ela esta vazia). */
export async function excluirPastaVaziaAction(id: string): Promise<Resultado> {
  if (!(await usuarioLogado())) return { erro: "Sessão expirada. Entre de novo." };
  if (!id) return { erro: "Pasta inválida." };
  const { error } = await createAdminClient().from("arquivo_pastas").delete().eq("id", id);
  if (error) return { erro: erroDaTabela(error) };
  revalidatePath("/dashboard/arquivos");
  return { ok: true };
}
