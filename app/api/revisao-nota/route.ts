import { createAdminClient } from "@/lib/supabase/admin";
import { aplicar, type Revisao, type Opcao } from "@/lib/revisao/modelo";
import { ESTADO, hash, renovar, substituir } from "@/lib/revisao/sessao";
import { prepararRevisao, resumo } from "@/lib/revisao/conversa";
import type { Session } from "@/lib/whatsapp/session";
const falha = () => new Response(null, { status: 410 });
export async function POST(req: Request) {
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return falha();
  const body = await req.json().catch(() => null);
  if (typeof body?.chave !== "string" || !/^[-a-f0-9]{36}$/.test(body.chave))
    return falha();
  const { data } = await createAdminClient()
    .from("whatsapp_sessions")
    .select("telefone,estado_atual,dados_coletados,updated_at")
    .eq("estado_atual", ESTADO)
    .eq("dados_coletados->revisao->>acesso", hash(body.chave))
    .maybeSingle();
  if (!data) return falha();
  const sessao = data as Session;
  const r = sessao.dados_coletados.revisao as unknown as Revisao;
  if (!r.ate || r.ate <= Date.now()) return falha();
  const publico = (lista: Opcao[]) =>
    lista.map(({ nome, usa_etapa }) => ({ nome, usa_etapa, id: "" }));
  if (body.mudancas === undefined)
    return Response.json(
      {
        itens: r.itens,
        titulo: r.titulo,
        total: r.total,
        lote: r.lote,
        obra: 1,
        obras: publico([r.obras[r.obra - 1]]),
        categorias: publico(r.categorias),
        etapas: publico(r.etapas),
        contas: [],
        conta: 0,
        versao: "",
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  let novo: Revisao;
  try {
    novo = renovar(aplicar(r, { mudancas: body.mudancas }));
  } catch {
    return new Response(null, { status: 400 });
  }
  const previa = prepararRevisao(novo);
  if (
    !(await substituir(sessao, ESTADO, {
      ...sessao.dados_coletados,
      revisao: previa.revisao,
    }))
  )
    return falha();
  await resumo(
    sessao.telefone,
    previa,
    "Alterações do site. Confira antes de confirmar.",
  ).catch(() => {});
  return Response.json({ ok: true });
}
