import { assinarArquivos } from "@/lib/despesas/links";
import { DocumentoPopup } from "./documento-popup";
import Link from "next/link";
import { Fragment } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatBRL } from "@/lib/conversation/format";
import { rotuloOrigem } from "@/lib/origem";
import { deleteDespesaAction } from "../actions";
import { ObraTopo } from "../obra-topo";
import { SituacaoBanco } from "../situacao";
import { consultarSituacoes } from "@/lib/dashboard/painel-financeiro";
import { formatRegistroBrasil } from "@/lib/format-date";
import { Clock, CalendarDays, CreditCard, FileText, Download, Search, SlidersHorizontal, ReceiptText } from "lucide-react";

import { FormularioEdicao } from "./formulario-edicao";
import { FormularioNovo } from "./formulario-novo";
import { hojeNoBrasil } from "@/lib/conversation/queries";
import { DeleteButton } from "./delete-button";
import { PainelLancamento } from "./open-despesa-modal-button";
import { PorPaginaSelect } from "./por-pagina-select";
import { SelecaoLancamentosProvider } from "./selecao-context";
import { DespesaCheckbox, SelecionarTodosCheckbox } from "./despesa-checkbox";
import { SelecaoActionBar } from "./selecao-action-bar";
import { carregarNotas, valoresLiquidos } from "@/lib/despesas/notas";
import { consultarEmLotes } from "@/lib/supabase/emLotes";

export const dynamic = "force-dynamic";

function valorInputBR(valor: number) {
  return Number(valor ?? 0).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatDataBR(data: string): string {
  const [ano, mes, dia] = data.split("-");
  return `${dia}/${mes}/${ano}`;
}

function numerosPaginacao(atual: number, total: number): (number | "...")[] {
  const paginas = new Set<number>([1, total, atual, atual - 1, atual + 1]);
  const ordenadas = [...paginas].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const resultado: (number | "...")[] = [];
  let anterior = 0;
  for (const p of ordenadas) {
    if (anterior && p - anterior > 1) resultado.push("...");
    resultado.push(p);
    anterior = p;
  }
  return resultado;
}

type ComprovanteQueryRow = {
  valor_desconto?: number | null;
  id: string;
  despesa_id: string | null;
  tipo_documento: string;
  storage_bucket: string;
  storage_path: string;
  mime_type: string;
  nome_arquivo: string | null;
  conta_origem_banco?: string | null;
  conta_origem_titular?: string | null;
  conta_origem_documento?: string | null;
  conta_origem_agencia?: string | null;
  conta_origem_numero?: string | null;
  metodo_pagamento?: string | null;
  numero_documento?: string | null;
};

type FornecedorDados = {
  nome: string;
  cnpj: string | null;
  cpf: string | null;
  chave_pix: string | null;
  conta_banco: string | null;
  conta_agencia: string | null;
  conta_numero: string | null;
} | null;

export default async function DespesasPage({
  searchParams,
}: {
  searchParams: Promise<{
    obra?: string;
    categoria?: string;
    etapa?: string;
    material?: string;
    fornecedor?: string;
    data?: string;
    dataInicio?: string;
    dataFim?: string;
    busca?: string;
    pagina?: string;
    porPagina?: string;
    novo?: string;
    detalhe?: string;
  }>;
}) {
  const {novo, detalhe, ...params} = await searchParams;
  const inicio = params.dataInicio || params.data;
  const fim = params.dataFim || inicio;
  const supabase = createAdminClient();

  const [
    { data: obras },
    { data: categorias },
    { data: materiais },
    { data: fornecedores },
    { data: etapas },
    { data: contasBancarias },
    despesasQuery,
  ] = await Promise.all([
    supabase.from("obras").select("id, nome").is("deleted_at", null).order("nome"),
    supabase.from("categorias").select("id, nome").is("deleted_at", null).order("nome"),
    supabase.from("materiais").select("id, nome").is("deleted_at", null).order("nome"),
    supabase.from("fornecedores").select("id, nome").is("deleted_at", null).order("nome"),
    supabase.from("etapas").select("id, nome, obra_id").is("deleted_at", null).order("ordem"),
    supabase
      .from("contas_bancarias")
      .select("id, nome")
      .is("deleted_at", null)
      .order("nome")
      .then((res) => (res.error ? { data: [] } : res)),
    (async () => {
      let queryCompleta = supabase
        .from("despesas")
        .select(
          "id, obra_id, categoria_id, etapa_id, material_id, fornecedor_id, conta_bancaria_id, valor, quantidade, valor_unitario, descricao, data, origem, created_at, criado_por_nome, criado_por_telefone, obras(nome), categorias(nome), etapas(nome), materiais(nome), fornecedores(nome, cnpj, cpf, chave_pix, conta_banco, conta_agencia, conta_numero), contas_bancarias(nome)"
        )
        .is("deleted_at", null)
        .order("data", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(1000);
      if (params.obra) queryCompleta = queryCompleta.eq("obra_id", params.obra);
      if (params.categoria) queryCompleta = queryCompleta.eq("categoria_id", params.categoria);
      if (params.etapa) queryCompleta = queryCompleta.eq("etapa_id", params.etapa);
      if (params.material) queryCompleta = queryCompleta.eq("material_id", params.material);
      if (params.fornecedor) queryCompleta = queryCompleta.eq("fornecedor_id", params.fornecedor);
      if (inicio) queryCompleta = queryCompleta.gte("data", inicio);
      if (fim) queryCompleta = queryCompleta.lte("data", fim);

      const resultadoCompleto = await queryCompleta;
      if (!resultadoCompleto.error) return resultadoCompleto;

      // Migration de quantidade/valor_unitario pode nao ter rodado ainda -
      // tenta sem esses dois primeiro (preserva conta bancaria e fornecedor).
      let querySemQuantidade = supabase
        .from("despesas")
        .select(
          "id, obra_id, categoria_id, etapa_id, material_id, fornecedor_id, conta_bancaria_id, valor, descricao, data, origem, created_at, criado_por_nome, criado_por_telefone, obras(nome), categorias(nome), etapas(nome), materiais(nome), fornecedores(nome, cnpj, cpf, chave_pix, conta_banco, conta_agencia, conta_numero), contas_bancarias(nome)"
        )
        .is("deleted_at", null)
        .order("data", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(1000);
      if (params.obra) querySemQuantidade = querySemQuantidade.eq("obra_id", params.obra);
      if (params.categoria) querySemQuantidade = querySemQuantidade.eq("categoria_id", params.categoria);
      if (params.etapa) querySemQuantidade = querySemQuantidade.eq("etapa_id", params.etapa);
      if (params.material) querySemQuantidade = querySemQuantidade.eq("material_id", params.material);
      if (params.fornecedor) querySemQuantidade = querySemQuantidade.eq("fornecedor_id", params.fornecedor);
      if (inicio) querySemQuantidade = querySemQuantidade.gte("data", inicio);
      if (fim) querySemQuantidade = querySemQuantidade.lte("data", fim);

      const resultadoSemQuantidade = await querySemQuantidade;
      if (!resultadoSemQuantidade.error) {
        return {
          ...resultadoSemQuantidade,
          data: (resultadoSemQuantidade.data ?? []).map((d) => ({
            ...d,
            quantidade: null,
            valor_unitario: null,
          })),
        };
      }

      // Ou as colunas novas do fornecedor (cpf/chave_pix/conta_*) ou a
      // migration de contas bancarias podem nao existir ainda - tenta sem
      // conta bancaria primeiro (preserva os dados do fornecedor).
      let querySemContaBancaria = supabase
        .from("despesas")
        .select(
          "id, obra_id, categoria_id, etapa_id, material_id, fornecedor_id, valor, descricao, data, origem, created_at, criado_por_nome, criado_por_telefone, obras(nome), categorias(nome), etapas(nome), materiais(nome), fornecedores(nome, cnpj, cpf, chave_pix, conta_banco, conta_agencia, conta_numero)"
        )
        .is("deleted_at", null)
        .order("data", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(1000);
      if (params.obra) querySemContaBancaria = querySemContaBancaria.eq("obra_id", params.obra);
      if (params.categoria) querySemContaBancaria = querySemContaBancaria.eq("categoria_id", params.categoria);
      if (params.etapa) querySemContaBancaria = querySemContaBancaria.eq("etapa_id", params.etapa);
      if (params.material) querySemContaBancaria = querySemContaBancaria.eq("material_id", params.material);
      if (params.fornecedor) querySemContaBancaria = querySemContaBancaria.eq("fornecedor_id", params.fornecedor);
      if (inicio) querySemContaBancaria = querySemContaBancaria.gte("data", inicio);
      if (fim) querySemContaBancaria = querySemContaBancaria.lte("data", fim);

      const resultadoSemContaBancaria = await querySemContaBancaria;
      if (!resultadoSemContaBancaria.error) {
        return {
          ...resultadoSemContaBancaria,
          data: (resultadoSemContaBancaria.data ?? []).map((d) => ({
            ...d,
            quantidade: null,
            valor_unitario: null,
          })),
        };
      }

      // Colunas novas do fornecedor (cpf/chave_pix/conta_*) tambem podem nao
      // existir ainda - refaz so com os campos ja garantidos.
      let queryReduzida = supabase
        .from("despesas")
        .select(
          "id, obra_id, categoria_id, etapa_id, material_id, fornecedor_id, valor, descricao, data, origem, created_at, criado_por_nome, criado_por_telefone, obras(nome), categorias(nome), etapas(nome), materiais(nome), fornecedores(nome)"
        )
        .is("deleted_at", null)
        .order("data", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(1000);
      if (params.obra) queryReduzida = queryReduzida.eq("obra_id", params.obra);
      if (params.categoria) queryReduzida = queryReduzida.eq("categoria_id", params.categoria);
      if (params.etapa) queryReduzida = queryReduzida.eq("etapa_id", params.etapa);
      if (params.material) queryReduzida = queryReduzida.eq("material_id", params.material);
      if (params.fornecedor) queryReduzida = queryReduzida.eq("fornecedor_id", params.fornecedor);
      if (inicio) queryReduzida = queryReduzida.gte("data", inicio);
      if (fim) queryReduzida = queryReduzida.lte("data", fim);
      const resultadoReduzido = await queryReduzida;
      return {
        ...resultadoReduzido,
        data: (resultadoReduzido.data ?? []).map((d) => ({
          ...d,
          conta_bancaria_id: null,
          contas_bancarias: null,
          quantidade: null,
          valor_unitario: null,
        })),
      };
    })(),
  ]);

  const despesasBrutas = despesasQuery.data ?? [];

  // Busca os comprovantes de TODAS as despesas candidatas (antes do filtro de
  // busca) para poder buscar tambem por numero do documento/CNPJ do emissor -
  // nao so pelos campos ja carregados na despesa.
  const idsDespesasBrutas = despesasBrutas.map((d) => d.id);
  // Em lotes, rodando juntos: um .in() com centenas de ids vira uma URL
  // gigante (lento e, passando do limite, falha) - e isso rodava a cada
  // abertura/salvamento da pagina.
  const COLUNAS_COMPROVANTE_COMPLETAS =
    "id, despesa_id, tipo_documento, storage_bucket, storage_path, mime_type, nome_arquivo, conta_origem_banco, conta_origem_titular, conta_origem_documento, conta_origem_agencia, conta_origem_numero, metodo_pagamento, numero_documento, valor_desconto";
  const COLUNAS_COMPROVANTE_BASICAS =
    "id, despesa_id, tipo_documento, storage_bucket, storage_path, mime_type, nome_arquivo";
  const buscarComprovantes = (colunas: string) =>
    consultarEmLotes(idsDespesasBrutas, (lote) =>
      supabase
        .from("despesa_comprovantes")
        .select(colunas)
        .in("despesa_id", lote)
        .order("created_at", { ascending: false })
    );
  let comprovantesQuery = await buscarComprovantes(COLUNAS_COMPROVANTE_COMPLETAS);
  if (comprovantesQuery.error) comprovantesQuery = await buscarComprovantes(COLUNAS_COMPROVANTE_BASICAS);
  const comprovantes = comprovantesQuery.data as unknown as ComprovanteQueryRow[];
  const comprovantesIndisponiveis =
    comprovantesQuery.error?.code === "PGRST205" ||
    comprovantesQuery.error?.message?.toLowerCase().includes("despesa_comprovantes");
  const comprovantesPorDespesa = new Map<
    string,
    Array<{
      id: string;
      tipo_documento: string;
      storage_bucket: string;
      storage_path: string;
      mime_type: string;
      nome_arquivo: string | null;
      conta_origem_banco: string | null;
      conta_origem_titular: string | null;
      conta_origem_documento: string | null;
      conta_origem_agencia: string | null;
      conta_origem_numero: string | null;
      metodo_pagamento: string | null;
      numero_documento: string | null;
      url: string | null;
    }>
  >();

  // Monta o mapa sem gerar signed URL ainda - isso so precisa acontecer pros
  // comprovantes da pagina atual (depois do filtro de busca + paginacao),
  // que e feito mais abaixo. Antes disso, o mapa so serve pra buscar por
  // numero_documento/conta_origem_documento e agrupar por nota, nenhum dos
  // dois depende de URL assinada.
  for (const comprovanteBase of comprovantes ?? []) {
    const comprovante = comprovanteBase as ComprovanteQueryRow;
    if (!comprovante.despesa_id) {
      continue;
    }
    const listaAtual = comprovantesPorDespesa.get(comprovante.despesa_id) ?? [];
    listaAtual.push({
      id: comprovante.id,
      tipo_documento: comprovante.tipo_documento,
      storage_bucket: comprovante.storage_bucket,
      storage_path: comprovante.storage_path,
      mime_type: comprovante.mime_type,
      nome_arquivo: comprovante.nome_arquivo,
      conta_origem_banco: comprovante.conta_origem_banco ?? null,
      conta_origem_titular: comprovante.conta_origem_titular ?? null,
      conta_origem_documento: comprovante.conta_origem_documento ?? null,
      conta_origem_agencia: comprovante.conta_origem_agencia ?? null,
      conta_origem_numero: comprovante.conta_origem_numero ?? null,
      metodo_pagamento: comprovante.metodo_pagamento ?? null,
      numero_documento: comprovante.numero_documento ?? null,
      url: null,
    });
    comprovantesPorDespesa.set(comprovante.despesa_id, listaAtual);
  }

  const normalizar = (texto: string) =>
    texto
      .normalize("NFD")
      .replace(/\p{Mn}/gu, "")
      .toLowerCase();
  const termoBusca = normalizar((params.busca ?? "").trim());

  const despesas = termoBusca
    ? despesasBrutas.filter((d) => {
        const fornecedorDados = d.fornecedores as unknown as FornecedorDados;
        const comprovantesDaDespesa = comprovantesPorDespesa.get(d.id) ?? [];
        const campos = [
          d.descricao,
          (d.obras as unknown as { nome: string } | null)?.nome,
          (d.categorias as unknown as { nome: string } | null)?.nome,
          (d.etapas as unknown as { nome: string } | null)?.nome,
          (d.materiais as unknown as { nome: string } | null)?.nome,
          fornecedorDados?.nome,
          fornecedorDados?.cnpj,
          fornecedorDados?.cpf,
          ...comprovantesDaDespesa.map((c) => c.numero_documento),
          ...comprovantesDaDespesa.map((c) => c.conta_origem_documento),
        ];
        return campos.some(
          (campo) => campo && normalizar(campo).includes(termoBusca)
        );
      })
    : despesasBrutas;

  // Varios itens de uma mesma nota/comprovante viram varias despesas
  // (uma por item). Elas compartilham o mesmo arquivo (storage_path) em
  // despesa_comprovantes - usa isso pra agrupar visualmente sem precisar
  // de uma coluna nova no banco.
  const PALETA_GRUPOS_NOTA = ["#296dd1", "#7c3aed", "#bd7600", "#0f766e", "#c2185b", "#4d7c0f"];
  const grupoNotaPorDespesa = new Map<string, { indice: number; total: number; cor: string }>();
  {
    const idsPorChave = new Map<string, string[]>();
    for (const d of despesas) {
      const comprovantesDaDespesa = comprovantesPorDespesa.get(d.id) ?? [];
      const arquivoCompartilhado =
        comprovantesDaDespesa.find((c) => c.tipo_documento === "documento_cobranca") ??
        comprovantesDaDespesa.find((c) => c.tipo_documento === "comprovante_pagamento");
      if (!arquivoCompartilhado) continue;
      const chave = `${arquivoCompartilhado.storage_bucket}/${arquivoCompartilhado.storage_path}`;
      const lista = idsPorChave.get(chave) ?? [];
      lista.push(d.id);
      idsPorChave.set(chave, lista);
    }
    let corIndex = 0;
    for (const ids of idsPorChave.values()) {
      if (ids.length < 2) continue;
      const cor = PALETA_GRUPOS_NOTA[corIndex % PALETA_GRUPOS_NOTA.length];
      ids.forEach((despesaId, i) => {
        grupoNotaPorDespesa.set(despesaId, { indice: i + 1, total: ids.length, cor });
      });
      corIndex += 1;
    }
  }

  const TAMANHOS_PAGINA = [10, 20, 50, 100];
  const porPagina = TAMANHOS_PAGINA.includes(Number(params.porPagina))
    ? Number(params.porPagina)
    : 20;
  const totalPaginas = Math.max(1, Math.ceil(despesas.length / porPagina));
  const paginaSolicitada = Number(params.pagina);
  const paginaAtual =
    Number.isInteger(paginaSolicitada) && paginaSolicitada >= 1
      ? Math.min(paginaSolicitada, totalPaginas)
      : 1;
  const inicioPagina = (paginaAtual - 1) * porPagina;
  const despesasPagina = despesas.slice(inicioPagina, inicioPagina + porPagina);
  // Nota completa (todos os itens e o total), mesmo quando o filtro/pagina mostra so parte dela.
  const idsNotas = new Set(despesasPagina.map(d => d.id));
  for (const c of comprovantes ?? []) {
    if (c.valor_desconto && c.despesa_id) idsNotas.add(c.despesa_id);
  }
  const promessaNotas = carregarNotas([...idsNotas]);

  // So gera signed URL pros comprovantes que vao realmente aparecer na tela
  // (a pagina atual), em paralelo - antes disso rodava sequencialmente pra
  // TODOS os comprovantes de ate 1000 despesas em toda visita a pagina,
  // que era o principal motivo da demora nas buscas e filtros.
  const comprovantesDaPaginaAtual = despesasPagina.flatMap(
    (d) => comprovantesPorDespesa.get(d.id) ?? []
  );
  // Notas e links dos arquivos sao independentes: carrega juntos.
  const [notasCompletas, situacoes, atividades] = await Promise.all([
    promessaNotas,
    consultarSituacoes(despesasPagina),
    consultarEmLotes<string,{entidade_id:string|null;created_at:string;resumo:string}>(despesasPagina.map(d=>d.id), ids=>
      supabase.from("atividades").select("entidade_id,created_at,resumo")
        .eq("entidade","despesa").in("entidade_id",ids).order("created_at",{ascending:false})),
    assinarArquivos(supabase.storage, comprovantesDaPaginaAtual, 60 * 60),
  ]);

  const liquidos = valoresLiquidos(notasCompletas);
  const totalFiltrado = despesas.reduce((s, d) => s + Math.round((liquidos.get(d.id) ?? d.valor) * 100), 0) / 100;
  const hrefComOverrides = (overrides: Record<string, string | undefined>) => {
    const sp = new URLSearchParams();
    for (const [chave, valor] of Object.entries(params)) {
      if (valor) sp.set(chave, valor);
    }
    for (const [chave, valor] of Object.entries(overrides)) {
      if (valor) sp.set(chave, valor);
      else sp.delete(chave);
    }
    const qs = sp.toString();
    return `/dashboard/despesas${qs ? `?${qs}` : ""}`;
  };

  const queryString = new URLSearchParams(
    Object.entries(params).filter(([, value]) => Boolean(value)) as [string, string][]
  ).toString();

  return (
    <SelecaoLancamentosProvider key={queryString}>
    <div className="oc-list flex min-w-0 flex-col gap-3">
      <ObraTopo obras={obras ?? []} atual={params.obra ?? ""} filtros={queryString}/>
      <header className="oc-heading">
        <h1>Lançamentos</h1>
        <PainelLancamento inicial={novo==="1"} formulario={
              <FormularioNovo
                hoje={hojeNoBrasil()}
                obraInicial={params.obra}
                obras={obras ?? []}
                categorias={categorias ?? []}
                etapas={etapas ?? []}
                materiais={materiais ?? []}
                fornecedores={fornecedores ?? []}
              />
        }>
          <span className="sm:hidden">+ Novo</span><span className="hidden sm:inline">+ Novo lançamento</span>
        </PainelLancamento>
      </header>
      <div className="oc-panel p-3 sm:p-5">
        <form id="filtros-lancamentos" className="oc-filtros flex flex-wrap items-center gap-2">
          {params.obra && <input type="hidden" name="obra" value={params.obra}/>}
          <label className="flex min-h-11 min-w-0 flex-[1_1_215px] items-center gap-2 rounded-lg border border-gray-200 px-3">
            <Search size={18} className="shrink-0"/>
            <input name="busca" aria-label="Buscar lançamento" defaultValue={params.busca ?? ""} placeholder="Buscar lançamento" className="min-w-0 flex-1 py-2"/>
          </label>
          <button type="submit" className="oc-button oc-button-dark">Buscar</button>
          <PeriodoLancamentos key={String(inicio)+params.dataFim} inicio={inicio} fim={params.dataFim}/>
          <Link href="/dashboard/despesas/calendario" aria-label="Calendário" title="Calendário" className="oc-button oc-button-soft"><CalendarDays size={18}/></Link>
          <button type="submit" formAction="/dashboard/despesas/relatorio" className="oc-button oc-button-soft">
            <Download size={17}/> Relatório
          </button>
          {queryString && <Link href="/dashboard/despesas" className="p-2 text-sm font-semibold text-gray-600">Limpar</Link>}
          <details className="basis-full" open={Boolean(params.material||params.categoria||params.fornecedor||params.etapa)}>
            <summary className="flex min-h-10 w-fit cursor-pointer items-center gap-2 text-sm font-semibold"><SlidersHorizontal size={17}/>Filtros e exibição</summary>
            <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
          <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-brand-gray-500">
            Categoria
            <select
              name="categoria"
              defaultValue={params.categoria ?? ""}
              className="rounded-brand-sm border border-brand-gray-300 bg-transparent px-3 py-2 text-sm font-normal text-brand-black outline-none focus:border-brand-red"
            >
              <option value="">Todas as categorias</option>
              {(categorias ?? []).map((categoria) => (
                <option key={categoria.id} value={categoria.id}>
                  {categoria.nome}
                </option>
              ))}
            </select>
          </label>

          <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-brand-gray-500">
            Material
            <select
              name="material"
              defaultValue={params.material ?? ""}
              className="rounded-brand-sm border border-brand-gray-300 bg-transparent px-3 py-2 text-sm font-normal text-brand-black outline-none focus:border-brand-red"
            >
              <option value="">Todos os materiais</option>
              {(materiais ?? []).map((material) => (
                <option key={material.id} value={material.id}>
                  {material.nome}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-xs font-semibold text-brand-gray-500">
            Exibir
            <PorPaginaSelect valor={porPagina} />
          </label>


              <label className="grid min-w-0 gap-1 text-xs font-semibold">Etapa
                <select name="etapa" className="oc-input" defaultValue={params.etapa ?? ""}>
                  <option value="">Todas as etapas</option>
                  {etapas?.filter(e=>!params.obra||!e.obra_id||e.obra_id===params.obra).map(e=><option key={e.id} value={e.id}>{e.nome}</option>)}
                </select>
              </label>
              <label className="grid min-w-0 gap-1 text-xs font-semibold">Fornecedor
                <select name="fornecedor" className="oc-input" defaultValue={params.fornecedor ?? ""}>
                  <option value="">Todos os fornecedores</option>
                  {fornecedores?.map(f=><option key={f.id} value={f.id}>{f.nome}</option>)}
                </select>
              </label>
              <button type="submit" className="oc-button oc-button-dark self-end">Filtrar</button>
            </div>
          </details>
        </form>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-gray-200 pt-4">
          <strong>{despesas.length} {despesas.length===1?"lançamento":"lançamentos"}</strong>
          <span><span className="mr-2 hidden text-gray-600 sm:inline">Total filtrado</span><strong className="text-xl">{formatBRL(totalFiltrado)}</strong></span>
        </div>
        {despesasBrutas.length===1000 && <p className="text-sm text-amber-800">Limite de 1.000 registros atingido. Refine o período antes de conferir o total.</p>}
      </div>

      {comprovantesIndisponiveis && (
        <div className="rounded-card border border-status-warning/30 bg-status-warning/10 p-5 text-sm leading-6 text-brand-gray-700 shadow-card">
          <p className="font-semibold text-brand-black">Comprovantes ainda não ativados no Supabase.</p>
          <p className="mt-1">
            A tabela <code className="rounded bg-white/70 px-1">despesa_comprovantes</code> não existe no banco.
            Aplique a migration <code className="rounded bg-white/70 px-1">supabase/migrations/20260727020000_etapas_e_comprovantes.sql</code> para o WhatsApp salvar contas, notas e comprovantes de pagamento.
          </p>
        </div>
      )}

      {despesasPagina.length > 0 && <label className="oc-pagecheck flex items-center gap-2 text-sm font-semibold">
        <SelecionarTodosCheckbox ids={despesasPagina.map(d => d.id)} /> Selecionar esta página
      </label>}
      <div className="oc-panel overflow-hidden">
        <table className="oc-ledger w-full text-left text-sm">
          <thead><tr>
            <th><SelecionarTodosCheckbox ids={despesasPagina.map(d=>d.id)}/></th>
            <th>Data</th><th>Fornecedor / descrição</th><th>Categoria</th>
            <th className="text-right">Valor</th><th>Documentos</th><th>Conciliação</th><th aria-label="Ações"/>
          </tr></thead>
          <tbody>
            {despesasPagina.map((d, indicePagina) => {
              const obraNome = (d.obras as unknown as { nome: string } | null)?.nome ?? "-";
              const categoriaNome =
                (d.categorias as unknown as { nome: string } | null)?.nome ?? "-";
              const etapaNome = (d.etapas as unknown as { nome: string } | null)?.nome ?? "-";
              const materialNome =
                (d.materiais as unknown as { nome: string } | null)?.nome ?? "-";
              const fornecedorDados = d.fornecedores as unknown as FornecedorDados;
              const fornecedorNome = fornecedorDados?.nome ?? "-";
              const contaBancariaInfo = d as unknown as {
                conta_bancaria_id: string | null;
                contas_bancarias: { nome: string } | null;
              };
              const comprovantesDaDespesa = comprovantesPorDespesa.get(d.id) ?? [];
              const documentosCobranca = comprovantesDaDespesa.filter(
                (item) => item.tipo_documento === "documento_cobranca"
              );
              const comprovantesPagamento = comprovantesDaDespesa.filter(
                (item) => item.tipo_documento === "comprovante_pagamento"
              );
              const etapasDaDespesa = (etapas ?? []).filter(
                (etapa) => etapa.obra_id === d.obra_id || etapa.obra_id === null
              );
              const registro = formatRegistroBrasil(d.created_at);
              const grupoNota = grupoNotaPorDespesa.get(d.id);
              const notaCompleta = notasCompletas.get(d.id);
              const liquido = liquidos.get(d.id) ?? d.valor;
              const ajuste = liquido === d.valor ? undefined :
                `${d.valor > liquido ? "Desconto" : "Acréscimo"} ${formatBRL(Math.abs(d.valor - liquido))}`;

              return (
                <Fragment key={d.id}>
                {notaCompleta && notaCompleta.membros.length > 1 && !despesasPagina.slice(0, indicePagina).some(outro => notasCompletas.get(outro.id)?.chave === notaCompleta.chave) && (
                  <tr
                    className="block md:table-row"
                    style={{ background: `${grupoNota?.cor ?? "#296dd1"}0f` }}
                  >
                    <td
                      colSpan={8}
                      className="block border-b-2 px-4 py-3 md:table-cell md:px-5"
                      style={{ borderColor: grupoNota?.cor ?? "#296dd1" }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
                        <p className="flex items-center gap-1.5 text-xs font-extrabold text-brand-black">
                          <ReceiptText size={18}/>
                          Nota com {notaCompleta.membros.length} itens
                          {fornecedorNome !== "-" ? ` · ${fornecedorNome}` : ""}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-brand-sm border border-brand-gray-300 bg-white px-3 font-bold">
                            <SelecionarTodosCheckbox ids={notaCompleta.membros} label="Selecionar todos os itens desta nota, inclusive fora desta página" />
                            Selecionar nota inteira ({notaCompleta.membros.length})
                          </label>
                          {notaCompleta.valorDesconto != null && (
                            <span className="text-brand-gray-400 line-through">
                              {formatBRL(notaCompleta.valorItensOriginal ?? 0)}
                            </span>
                          )}
                          {notaCompleta.valorDesconto != null && notaCompleta.valorDesconto > 0 && (
                            <span
                              className="inline-flex w-fit items-center gap-1 rounded-full bg-status-success/10 px-2 py-0.5 font-extrabold text-status-success"
                              title={`Os itens continuam com o preço de tabela. Este total já é o que foi de fato pago, descontando ${formatBRL(notaCompleta.valorDesconto)}.`}
                            >
                              -{formatBRL(notaCompleta.valorDesconto)}
                            </span>
                          )}
                          {notaCompleta.valorDesconto != null && notaCompleta.valorDesconto < 0 && (
                            <span
                              className="inline-flex w-fit items-center gap-1 rounded-full bg-status-warning/10 px-2 py-0.5 font-extrabold text-status-warning"
                              title={`Os itens continuam com o preço de tabela. Este total já inclui ${formatBRL(Math.abs(notaCompleta.valorDesconto))} de frete/acréscimo não itemizado.`}
                            >
                              +{formatBRL(Math.abs(notaCompleta.valorDesconto))}
                            </span>
                          )}
                          <span className="font-extrabold text-brand-black">
                            {formatBRL(notaCompleta.total)} líquido
                          </span>
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
                <tr className="oc-entry" style={{borderLeft:grupoNota ? "4px solid "+grupoNota.cor : undefined}}>
                  <td className="oc-check"><DespesaCheckbox id={d.id}/></td>
                  <td className="oc-date">{formatDataBR(d.data)}</td>
                  <td className="oc-name">
                    <PainelLancamento inicial={detalhe===d.id} dados={{
                      valor:formatBRL(liquido), fornecedor:fornecedorNome==="-"?"Sem fornecedor":fornecedorNome,
                      ajuste: ajuste && `Bruto ${formatBRL(d.valor)} · ${ajuste}`,
                      descricao:d.descricao ?? "Sem descrição", data:formatDataBR(d.data), registro, obra:obraNome,
                      conta:contaBancariaInfo.contas_bancarias?.nome ?? "Sem conta", categoria:categoriaNome, etapa:etapaNome, material:materialNome,
                      autor:(d.criado_por_nome || d.criado_por_telefone || "Dashboard")+" · "+rotuloOrigem(d.origem,d.criado_por_telefone),
                      situacao:situacoes?.get(d.id),
                      arquivos:comprovantesDaDespesa.map(c=>({id:c.id,nome:c.nome_arquivo ?? "",pagamento:c.tipo_documento==="comprovante_pagamento",url:c.url})),
                      historico:atividades.error ? null : atividades.data.filter(a=>a.entidade_id===d.id),
                    }} formulario={
                  <FormularioEdicao
                    despesa={{
                      id: d.id,
                      obra_id: d.obra_id,
                      categoria_id: d.categoria_id,
                      etapa_id: d.etapa_id,
                      material_id: d.material_id,
                      fornecedor_id: d.fornecedor_id,
                      conta_bancaria_id: contaBancariaInfo.conta_bancaria_id,
                      valor: d.valor,
                      quantidade: d.quantidade,
                      valor_unitario: d.valor_unitario,
                      data: d.data,
                      descricao: d.descricao,
                      origem: d.origem,
                      criado_por_nome: d.criado_por_nome,
                      criado_por_telefone: d.criado_por_telefone,
                      created_at: d.created_at,
                    }}
                    nomes={{
                      obra: obraNome,
                      categoria: categoriaNome,
                      etapa: etapaNome,
                      material: materialNome,
                      fornecedor: fornecedorNome,
                      conta: contaBancariaInfo.contas_bancarias?.nome ?? "Sem conta",
                    }}
                    obras={obras ?? []}
                    categorias={categorias ?? []}
                    etapas={etapasDaDespesa}
                    materiais={materiais ?? []}
                    fornecedores={fornecedores ?? []}
                    contas={contasBancarias ?? []}
                    comprovantes={comprovantesDaDespesa}
                    fornecedorDados={fornecedorDados}
                  retorno={`/dashboard/despesas${queryString ? `?${queryString}` : ""}`}
                    nota={
                      notaCompleta && (grupoNota || notaCompleta.valorDesconto)
                        ? {
                            posicao: grupoNota?.indice ?? notaCompleta.membros.indexOf(d.id) + 1,
                            totalItens: notaCompleta.membros.length,
                            cor: grupoNota?.cor ?? "#2563eb",
                            totalPago: notaCompleta.total,
                            valorDesconto: notaCompleta.valorDesconto,
                          }
                        : null
                    }
                  />
                    }>
                      <strong className="block text-base">{fornecedorNome!=="-"?fornecedorNome:materialNome!=="-"?materialNome:categoriaNome}</strong>
                      <span className="line-clamp-2 text-gray-600">{d.descricao || "Sem descrição"}</span>
                      <span className="block text-xs text-gray-600">{[!params.obra && obraNome,contaBancariaInfo.contas_bancarias?.nome].filter(Boolean).join(" · ")}</span>
                      {d.quantidade!=null && <span className="text-xs">{valorInputBR(d.quantidade)} {d.valor_unitario!=null && "× "+formatBRL(d.valor_unitario)}</span>}
                      {grupoNota && <span className="ml-1 text-xs font-semibold" style={{color:grupoNota.cor}}>Item {grupoNota.indice}/{notaCompleta?.membros.length ?? grupoNota.total}</span>}
                      {registro && (
                        <span className="mt-1 flex items-center gap-1 text-xs text-gray-600">
                          <Clock aria-hidden="true" size={14} className="shrink-0" />
                          <span>Lançado em <time dateTime={d.created_at} className="tabular-nums">{registro}</time></span>
                        </span>
                      )}
                    </PainelLancamento>
                  </td>
                  <td className="oc-cat">{categoriaNome}<span className="block text-xs text-gray-600">{etapaNome!=="-" && etapaNome}</span></td>
                  <td className="oc-amount">
                    {formatBRL(liquido)}
                    {ajuste && <small className="block text-xs font-normal text-gray-600">
                      Bruto {formatBRL(d.valor)}<br/>{ajuste}
                    </small>}
                  </td>
                  <td className="oc-docs">
                    <div className="flex items-center">
                      {([["Conta / nota",documentosCobranca[0],FileText,"text-blue-600"],["Comprovante de pagamento",comprovantesPagamento[0],CreditCard,"text-emerald-700"]] as const).map(([nome,doc,Icon,cor])=>
                        doc?.url ? <DocumentoPopup key={nome} href={doc.url} titulo={nome} title={nome} aria-label={nome}
                          className={"grid size-10 place-items-center rounded-lg hover:bg-gray-100 "+cor}><Icon size={21}/></DocumentoPopup>
                        : <span key={nome} aria-label={nome+" indisponível"} title={nome+" indisponível"} className="grid size-10 place-items-center text-gray-300"><Icon size={21}/></span>)}
                    </div>
                  </td>
                  <td className="oc-bank"><SituacaoBanco valor={situacoes?.get(d.id)}/></td>
                  <td className="oc-delete"><DeleteButton despesaId={d.id} action={deleteDespesaAction}/></td>
                </tr>
                </Fragment>
              );
            })}

            {despesas.length === 0 && (
              <tr className="block md:table-row">
                <td colSpan={8} className="block px-5 py-10 text-center text-sm text-brand-gray-500 md:table-cell">
                  Nenhum lançamento encontrado para os filtros atuais.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {totalPaginas > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-brand-gray-300/60 bg-white px-5 py-4 shadow-card">
          <p className="text-xs font-medium text-brand-gray-500">
            Página {paginaAtual} de {totalPaginas}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <Link
              href={hrefComOverrides({ pagina: String(Math.max(1, paginaAtual - 1)) })}
              className={`rounded-brand-sm border px-3 py-1.5 text-xs font-bold ${
                paginaAtual === 1
                  ? "pointer-events-none border-brand-gray-300 text-brand-gray-300"
                  : "border-brand-gray-300 text-brand-gray-700 hover:border-brand-red/40 hover:text-brand-red"
              }`}
            >
              Anterior
            </Link>
            {numerosPaginacao(paginaAtual, totalPaginas).map((item, index) =>
              item === "..." ? (
                <span key={`ellipsis-${index}`} className="px-2 text-xs text-brand-gray-400">
                  …
                </span>
              ) : (
                <Link
                  key={item}
                  href={hrefComOverrides({ pagina: String(item) })}
                  className={`rounded-brand-sm border px-3 py-1.5 text-xs font-bold ${
                    item === paginaAtual
                      ? "border-brand-red bg-brand-red text-white"
                      : "border-brand-gray-300 text-brand-gray-700 hover:border-brand-red/40 hover:text-brand-red"
                  }`}
                >
                  {item}
                </Link>
              )
            )}
            <Link
              href={hrefComOverrides({ pagina: String(Math.min(totalPaginas, paginaAtual + 1)) })}
              className={`rounded-brand-sm border px-3 py-1.5 text-xs font-bold ${
                paginaAtual === totalPaginas
                  ? "pointer-events-none border-brand-gray-300 text-brand-gray-300"
                  : "border-brand-gray-300 text-brand-gray-700 hover:border-brand-red/40 hover:text-brand-red"
              }`}
            >
              Próxima
            </Link>
          </div>
        </div>
      )}
      <SelecaoActionBar valores={Object.assign(Object.fromEntries(despesasPagina.map(d => [d.id, d.valor])),
        ...[...new Set(notasCompletas.values())].map(nota => nota.valoresPorId), Object.fromEntries(liquidos))} />
    </div>
    </SelecaoLancamentosProvider>
  );
}
import { PeriodoLancamentos } from "./periodo-lancamentos";
