import Link from "next/link";
import { getDashboardData } from "@/lib/dashboard/queries";
import { listAtividades } from "@/lib/atividades";
import { formatBRL } from "@/lib/conversation/format";
import { formatDataHoraBrasil } from "@/lib/format-date";
import { getCategoriaIcon, getEtapaIcon, getMaterialIcon } from "@/lib/dashboard/icons";
import { ObraTopo } from "./obra-topo";
import { Mes } from "./fluxo-mensal";
import { ResumoMensal } from "./resumo-mensal";
import { periodoFinanceiro } from "@/lib/dashboard/painel-financeiro";
import { hojeNoBrasil } from "@/lib/conversation/queries";
import { Suspense } from "react";
import { BreakdownList } from "./breakdown-list";
import { DashboardTabs } from "./dashboard-tabs";
import { GastoPorCategoriaChart } from "./charts/gasto-por-categoria-chart";
import { OrcadoExecutadoChart } from "./charts/orcado-executado-chart";
import { TendenciaMensalChart } from "./charts/tendencia-mensal-chart";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ obra?: string; mes?: string }>;
}) {
  const params = await searchParams;
  const [data, atividadesRecentes] = await Promise.all([
    getDashboardData(params.obra ?? null),
    listAtividades(8),
  ]);

  if (!data.obraAtual) {
    return (
      <div className="rounded-card border border-brand-gray-300/60 bg-white p-10 text-center shadow-card">
        <p className="text-3xl">🏗️</p>
        <p className="mt-2 text-brand-gray-700">
          Nenhuma obra cadastrada ainda.
        </p>
        <Link
          href="/dashboard/obras"
          className="mt-3 inline-block text-sm font-medium text-brand-red hover:underline"
        >
          Cadastrar a primeira obra
        </Link>
      </div>
    );
  }

  const { obraAtual } = data;

  const periodo = periodoFinanceiro(params.mes, hojeNoBrasil());
  const resumo = (
    <div className="flex flex-col gap-6">
      <Suspense key={obraAtual.id+periodo.chave} fallback={<p role="status">Carregando resumo mensal…</p>}>
        <ResumoMensal obra={obraAtual.id} periodo={periodo}/>
      </Suspense>
      <h2 className="text-xl font-bold">Obra completa · todos os períodos</h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card label="Orçamento Total" valor={formatBRL(obraAtual.orcamentoTotal)} />
        <Card label="Gasto Total" valor={formatBRL(obraAtual.gastoTotal)} destaque />
        <Card label="Saldo Restante" valor={formatBRL(obraAtual.saldoRestante)} />
        <Card
          label="Investido"
          valor={`${obraAtual.percentualInvestido.toFixed(1)}%`}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ChartCard titulo="Gasto por Categoria">
          <GastoPorCategoriaChart itens={data.categorias} />
        </ChartCard>
        <ChartCard titulo="Orçado x Executado por Etapa">
          <OrcadoExecutadoChart itens={data.etapas} />
        </ChartCard>
      </div>

      <ChartCard titulo="Gasto ao Longo do Tempo">
        <TendenciaMensalChart pontos={data.tendenciaMensal} />
      </ChartCard>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ChartCard titulo="Gasto por Material">
          <GastoPorCategoriaChart itens={data.materiais} />
        </ChartCard>
        <ChartCard titulo="Top Fornecedores">
          <GastoPorCategoriaChart itens={data.fornecedores} />
        </ChartCard>
      </div>

      {data.comparativoObras.length > 1 && (
        <ChartCard titulo="Comparativo entre Obras">
          <GastoPorCategoriaChart itens={data.comparativoObras} />
        </ChartCard>
      )}
    </div>
  );

  const detalhes = (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <BreakdownList
        titulo="Categorias"
        itens={data.categorias}
        getIcon={getCategoriaIcon}
        filtroParam="categoria"
        obraId={obraAtual.id}
      />
      <BreakdownList
        titulo="Etapas"
        itens={data.etapas}
        getIcon={getEtapaIcon}
        filtroParam="etapa"
        obraId={obraAtual.id}
      />
      <BreakdownList
        titulo="Materiais"
        itens={data.materiais}
        getIcon={getMaterialIcon}
        filtroParam="material"
        obraId={obraAtual.id}
      />
    </div>
  );

  const atividades = (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2">
        {atividadesRecentes.map((a) => (
          <li
            key={a.id}
            className="rounded-card border border-brand-gray-300/60 bg-white p-4 shadow-card flex items-center justify-between gap-3"
          >
            <span className="text-sm text-brand-black">{a.resumo}</span>
            <span className="shrink-0 text-xs text-brand-gray-500">
              {formatDataHoraBrasil(a.created_at)}
            </span>
          </li>
        ))}
        {atividadesRecentes.length === 0 && (
          <li className="rounded-card border border-brand-gray-300/60 bg-white p-8 text-center text-sm text-brand-gray-500">
            Nenhuma atividade registrada ainda.
          </li>
        )}
      </ul>
      <Link
        href="/dashboard/atividades"
        className="text-sm font-medium text-brand-red hover:underline self-start"
      >
        Ver histórico completo →
      </Link>
    </div>
  );

  return <>
    <ObraTopo obras={data.obras} atual={obraAtual.id} mes={periodo.chave}/>
    <header className="oc-heading">
      <h1>Visão geral</h1>
      <Mes obra={obraAtual.id} mes={periodo.chave}/>
      <Link className="oc-button oc-button-primary sm:ml-auto" href={"/dashboard/despesas?obra="+obraAtual.id+"&novo=1"}>+ Novo lançamento</Link>
    </header>
    <DashboardTabs resumo={resumo} detalhes={detalhes} atividades={atividades} />
  </>;
}

function Card({
  label,
  valor,
  destaque,
}: {
  label: string;
  valor: string;
  destaque?: boolean;
}) {
  return (
    <div className="rounded-card border border-brand-gray-300/60 bg-white p-5 shadow-card">
      <p className="text-xs font-medium text-brand-gray-500">{label}</p>
      <p
        className={
          destaque
            ? "mt-1 text-xl break-all font-semibold tracking-tight text-brand-red"
            : "mt-1 text-xl break-all font-semibold tracking-tight text-brand-black"
        }
      >
        {valor}
      </p>
    </div>
  );
}

function ChartCard({
  titulo,
  children,
}: {
  titulo: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-card border border-brand-gray-300/60 bg-white p-5 shadow-card">
      <p className="text-sm font-semibold text-brand-black mb-4">
        {titulo}
      </p>
      {children}
    </div>
  );
}
