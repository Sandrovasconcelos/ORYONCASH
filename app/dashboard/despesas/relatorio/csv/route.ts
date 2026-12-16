import {exigirEquipe} from '@/lib/portal/equipe';
import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rotuloOrigem } from "@/lib/origem";
import { documentosRelatorio } from "@/lib/relatorio/documentos";
import { valoresLiquidos } from "@/lib/despesas/notas";

export const dynamic = "force-dynamic";

function csvCell(value: unknown) {
  const text = value === null || value === undefined ? "" : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

export async function GET(request: NextRequest) {
  await exigirEquipe();
  const params = request.nextUrl.searchParams;
  const supabase = createAdminClient();

  let query = supabase
    .from("despesas")
    .select(
      "id, valor, quantidade, valor_unitario, descricao, data, origem, criado_por_telefone, created_at, obras(nome), categorias(nome), etapas(nome), materiais(nome), fornecedores(nome)"
    )
    .is("deleted_at", null)
    .order("data", { ascending: false })
    .order("created_at", { ascending: false });

  const ids = (params.get("ids") ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);

  if (ids.length > 0) {
    query = query.in("id", ids);
  } else {
    const obra = params.get("obra");
    const categoria = params.get("categoria");
    const etapa = params.get("etapa");
    const material = params.get("material");
    const fornecedor = params.get("fornecedor");
    const dataInicio = params.get("dataInicio");
    const dataFim = params.get("dataFim");

    if (obra) query = query.eq("obra_id", obra);
    if (categoria) query = query.eq("categoria_id", categoria);
    if (etapa) query = query.eq("etapa_id", etapa);
    if (material) query = query.eq("material_id", material);
    if (fornecedor) query = query.eq("fornecedor_id", fornecedor);
    if (dataInicio) query = query.gte("data", dataInicio);
    if (dataFim) query = query.lte("data", dataFim);
  }

  const { data, error } = await query;
  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  const despesas = data ?? [];
  const idsDespesas = despesas.map((d) => d.id);
  const [documentosPorDespesa, notasCompletas] = await documentosRelatorio(supabase, idsDespesas, true);
  const liquidos = valoresLiquidos(notasCompletas);

  const header = [
    "Data",
    "Obra",
    "Categoria",
    "Etapa",
    "Material",
    "Descricao",
    "Fornecedor",
    "Quantidade",
    "Valor unitario",
    "Valor",
    "Origem",
    "Registrado em",
    "Link da nota",
    "Link do comprovante",
    "Valor bruto",
    "Desconto (- se acrescimo)",
  ];

  const rows = despesas.map((d) => {
    const documentos = documentosPorDespesa.get(d.id);
    return [
      d.data,
      (d.obras as unknown as { nome: string } | null)?.nome,
      (d.categorias as unknown as { nome: string } | null)?.nome,
      (d.etapas as unknown as { nome: string } | null)?.nome,
      (d.materiais as unknown as { nome: string } | null)?.nome,
      d.descricao,
      (d.fornecedores as unknown as { nome: string } | null)?.nome,
      d.quantidade ?? "",
      d.valor_unitario ?? "",
      liquidos.get(d.id) ?? d.valor,
      rotuloOrigem(d.origem, d.criado_por_telefone),
      d.created_at,
      documentos?.nota ?? "",
      documentos?.comprovante ?? "",
      d.valor,
      Math.round((d.valor - (liquidos.get(d.id) ?? d.valor)) * 100) / 100,
    ];
  });

  const csv = [header, ...rows]
    .map((row) => row.map(csvCell).join(";"))
    .join("\r\n");

  return new Response(`﻿${csv}`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="lancamentos-oryoncash.csv"',
    },
  });
}
