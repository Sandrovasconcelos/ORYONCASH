"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ehArea, normalizarTipo, type AreaArquivo } from "@/lib/arquivos/tipos";
import { extensaoDoArquivo, nomeSeguro } from "@/lib/arquivos/nomes";
import { lerValidade } from "@/lib/arquivos/validade";
import { caminhoNoDrive } from "@/lib/arquivos/pastaNoDrive";
import { apagarNoDrive, BUCKET_DRIVE, driveDisponivel, moverNoDrive, prepararEnvioDoNavegador } from "@/lib/google/drive";

const BUCKET = "comprovantes";
const TAMANHO_MAXIMO_BYTES = 1024 * 1024 * 1024;

async function usuarioLogado(): Promise<string | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if(!user)return null;
  const {data:operador}=await (await createClient()).rpc('portal_eh_operador');
  return operador?user.email??null:null;
}

async function nomeDaObra(obraId: string | null): Promise<string | null> {
  if (!obraId) return null;
  const { data } = await createAdminClient().from("obras").select("nome").eq("id", obraId).maybeSingle();
  return data?.nome ?? null;
}

export type DestinoDoEnvio = { area: string; obraId: string; pasta: string; tipo: string };

/**
 * Passo 1 do envio pelo painel: prepara o upload DIRETO do navegador (o arquivo
 * nao passa pelo servidor - PDFs e projetos grandes nao esbarram no limite da
 * Vercel). Com o Google Drive conectado vai pro Drive (pasta ja organizada);
 * senao, pro Storage do Supabase.
 */
export async function prepararUploadArquivoAction(
  nomeArquivo: string,
  mimeType: string,
  tamanho: number,
  destino: DestinoDoEnvio
): Promise<{ modo: "drive"; url: string } | { modo: "supabase"; path: string; token: string } | { erro: string }> {
  if (!(await usuarioLogado())) return { erro: "Sessão expirada. Entre de novo." };
  if (!Number.isSafeInteger(tamanho)||tamanho<=0||tamanho > TAMANHO_MAXIMO_BYTES) return { erro: "Envie um arquivo válido de até 1 GB." };

  if (await driveDisponivel()) {
    try {
      const area: AreaArquivo = ehArea(destino.area) ? destino.area : "obra";
      const obraId = area === "obra" && destino.obraId && destino.obraId !== "__projeto" ? destino.obraId : null;
      const pastaNome = obraId ? await nomeDaObra(obraId) : destino.pasta.trim() || null;
      const origem = (await headers()).get("origin") ?? process.env.APP_BASE_URL ?? "https://oryoncash.vercel.app";
      const url = await prepararEnvioDoNavegador({
        nome: nomeArquivo,
        mimeType: mimeType || "application/octet-stream",
        tamanho,
        caminho: caminhoNoDrive({ area, pastaNome, tipo: normalizarTipo(destino.tipo) }),
        origem,
      });
      return { modo: "drive", url };
    } catch (error) {
      console.error("Drive indisponivel no painel:", error);
      if(destino.area === "obra")return {erro:"Não foi possível enviar ao Drive. Confira a conexão e tente novamente. O arquivo não foi enviado para outro armazenamento."};
    }
  }

  if(destino.area === "obra")return {erro:"Conecte o Google Drive nas configurações para guardar os documentos da obra."};
  if (tamanho > 50 * 1024 * 1024) return { erro: "Sem o Google Drive conectado, o limite por arquivo é 50 MB." };
  const ano = new Date().getFullYear();
  const path = `arquivos/${ano}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${nomeSeguro(nomeArquivo, 40)}.${extensaoDoArquivo(mimeType, nomeArquivo)}`;
  const { data, error } = await createAdminClient().storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) return { erro: "Não consegui preparar o envio. Tente de novo." };
  return { modo: "supabase", path, token: data.token };
}

type CamposDoArquivo = {
  area: AreaArquivo;
  obra_id: string | null;
  pasta: string | null;
  tipo: string;
  nome: string;
  descricao: string | null;
  validade: string | null;
  avisar_dias_antes: number;
};

function lerCampos(formData: FormData): CamposDoArquivo | null {
  const area = String(formData.get("area") ?? "obra");
  if (!ehArea(area)) return null;
  const nome = String(formData.get("nome") ?? "").trim().slice(0, 120);
  if (!nome) return null;

  const validadeBruta = String(formData.get("validade") ?? "").trim();
  let validade: string | null = null;
  if (validadeBruta) {
    const lida = lerValidade(validadeBruta);
    if (!lida.ok) return null;
    validade = lida.data;
  }
  const avisar = Math.min(Math.max(Math.round(Number(formData.get("avisar_dias_antes") ?? 30)) || 30, 0), 365);
  const obraId = String(formData.get("obra_id") ?? "").trim();
  const pasta = String(formData.get("pasta") ?? "").trim().slice(0, 80);

  return {
    area,
    // Obra cadastrada (id) ou, em "Projeto", so o nome da pasta - sem criar obra no financeiro.
    obra_id: area === "obra" && obraId && obraId !== "__projeto" ? obraId : null,
    pasta: area === "obra" && obraId && obraId !== "__projeto" ? null : pasta || null,
    tipo: normalizarTipo(String(formData.get("tipo") ?? "")),
    nome,
    descricao: String(formData.get("descricao") ?? "").trim().slice(0, 300) || null,
    validade,
    avisar_dias_antes: avisar,
  };
}

/** Passo 2 do envio: o arquivo ja esta no Drive (ou no Storage); registra na biblioteca. */
export async function registrarArquivoAction(formData: FormData): Promise<{ ok: true } | { erro: string }> {
  const autor = await usuarioLogado();
  if (!autor) return { erro: "Sessão expirada. Entre de novo." };

  const campos = lerCampos(formData);
  if (!campos) return { erro: "Confira o nome e a validade (ex: 14/03/2027)." };

  const driveId = String(formData.get("drive_file_id") ?? "").trim();
  const path = String(formData.get("storage_path") ?? "");
  if (!driveId && !path.startsWith("arquivos/")) return { erro: "Arquivo inválido." };

  const supabase = await createClient();
  const { error } = await supabase.from("arquivos").insert({
    ...campos,
    nome_arquivo: String(formData.get("nome_arquivo") ?? "") || null,
    storage_bucket: driveId ? BUCKET_DRIVE : BUCKET,
    storage_path: driveId || path,
    mime_type: String(formData.get("mime_type") ?? "") || null,
    tamanho_bytes: Number(formData.get("tamanho_bytes") ?? 0) || null,
    origem: "dashboard",
    enviado_por: autor,
  });
  if (error) {
    console.error("Erro ao registrar arquivo:", error.message);
    return { erro: "Não consegui salvar o arquivo." };
  }
  revalidatePath("/dashboard/arquivos");
  return { ok: true };
}

export async function atualizarArquivoAction(formData: FormData) {
  if (!(await usuarioLogado())) return;
  const id = String(formData.get("id") ?? "");
  const campos = lerCampos(formData);
  if (!id || !campos) return;

  const supabase = await createClient();
  const { data: antes } = await supabase
    .from("arquivos")
    .select("validade, avisar_dias_antes, storage_bucket, storage_path")
    .eq("id", id)
    .maybeSingle();
  // Prazo novo = os avisos recomecam.
  const prazoMudou = antes && (antes.validade !== campos.validade || antes.avisar_dias_antes !== campos.avisar_dias_antes);

  const { error } = await supabase
    .from("arquivos")
    .update({
      ...campos,
      updated_at: new Date().toISOString(),
      ...(prazoMudou ? { aviso_antecipado_em: null, aviso_vencimento_em: null } : {}),
    })
    .eq("id", id);
  if (error) console.error("Erro ao atualizar arquivo:", error.message);

  // No Drive, a pasta acompanha a edicao (area, obra/licitacao, tipo).
  if (!error && antes?.storage_bucket === BUCKET_DRIVE) {
    const pastaNome = campos.area === "obra" ? ((await nomeDaObra(campos.obra_id)) ?? campos.pasta) : campos.pasta;
    await moverNoDrive(antes.storage_path, caminhoNoDrive({ area: campos.area, pastaNome, tipo: campos.tipo })).catch((e) =>
      console.error("Erro ao mover no Drive:", e)
    );
  }
  revalidatePath("/dashboard/arquivos");
}

export async function excluirArquivoAction(formData: FormData) {
  if (!(await usuarioLogado())) return;
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const supabase = await createClient();
  const { data: arquivo } = await supabase.from("arquivos").select("storage_bucket, storage_path").eq("id", id).maybeSingle();
  const { data: removidos, error: exclusaoErro } = await supabase.from("arquivos").delete().eq("id", id).select("id");
  if (exclusaoErro || !removidos?.some((a) => a.id === id)) redirect("/dashboard/arquivos?exclusao=preservado");
  if (arquivo?.storage_bucket === BUCKET_DRIVE) {
    // Vai pra lixeira do Drive (recuperavel por 30 dias).
    await apagarNoDrive(arquivo.storage_path).catch((e) => console.error("Erro ao apagar no Drive:", e));
  } else if (arquivo?.storage_path.startsWith("arquivos/")) {
    // So apaga do Storage o que a biblioteca criou.
    await createAdminClient().storage.from(arquivo.storage_bucket).remove([arquivo.storage_path]);
  }
  revalidatePath("/dashboard/arquivos");
}
