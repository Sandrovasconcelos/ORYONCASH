import Link from "next/link";
import { Suspense } from "react";
import { ArrowUpRight, History, HardHat, Pencil, Plus, Trash2 } from "lucide-react";
import { getDashboardData } from "@/lib/dashboard/queries";
import { listAtividades } from "@/lib/atividades";
import { formatDataHoraBrasil } from "@/lib/format-date";
import { periodoFinanceiro } from "@/lib/dashboard/painel-financeiro";
import { hojeNoBrasil } from "@/lib/conversation/queries";
import { ObraTopo } from "./obra-topo";
import { Mes } from "./fluxo-mensal";
import { ResumoMensal } from "./resumo-mensal";
import { BreakdownList } from "./breakdown-list";
import { DashboardTabs } from "./dashboard-tabs";
import { GastoPorCategoriaChart } from "./charts/gasto-por-categoria-chart";
import { OrcadoExecutadoChart, OrcamentoObra } from "./charts/orcado-executado-chart";
import { TendenciaMensalChart } from "./charts/tendencia-mensal-chart";
import s from "./visao.module.css";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ obra?: string; mes?: string }>;
}) {
  const params = await searchParams;
  const [data, atividades] = await Promise.all([
    getDashboardData(params.obra ?? null),
    listAtividades(8),
  ]);
  const obra = data.obraAtual;
  if (!obra) return (
    <section className={s.empty}>
      <HardHat size={32} />
      <h1>Nenhuma obra cadastrada</h1>
      <Link href="/dashboard/obras" className="oc-button oc-button-primary">Cadastrar a primeira obra</Link>
    </section>
  );

  const periodo = periodoFinanceiro(params.mes, hojeNoBrasil());
  const resumo = (
    <div className={s.stack}>
      <div className={s.head}>
        <h2>Resumo do mês</h2>
        <Mes obra={obra.id} mes={periodo.chave}/>
      </div>
      <Suspense key={obra.id+periodo.chave} fallback={<p className={s.empty} role="status">Carregando resumo mensal…</p>}>
        <ResumoMensal obra={obra.id} periodo={periodo}/>
      </Suspense>
      <div className={s.divider}>
        <h2>Obra completa</h2>
        <span>Todos os períodos</span>
      </div>
      <OrcamentoObra obra={obra}/>
      <TendenciaMensalChart pontos={data.tendenciaMensal}/>
      <div className={s.pair}>
        <GastoPorCategoriaChart tipo="categoria" obra={obra.id} itens={data.categorias}/>
        <OrcadoExecutadoChart obra={obra.id} itens={data.etapas}/>
      </div>
      <div className={s.pair}>
        <GastoPorCategoriaChart tipo="material" obra={obra.id} itens={data.materiais}/>
        <GastoPorCategoriaChart tipo="fornecedor" obra={obra.id} itens={data.fornecedores}/>
      </div>
      {data.comparativoObras.length > 1 &&
        <GastoPorCategoriaChart tipo="obra" obra={obra.id} itens={data.comparativoObras}/>}
    </div>
  );

  return <div className={s.home}>
    <ObraTopo obras={data.obras} atual={obra.id} mes={periodo.chave}/>
    <header className="oc-heading">
      <h1>Visão geral</h1>
      <Link className="oc-button oc-button-primary" href={"/dashboard/despesas?obra="+obra.id+"&novo=1"}>
        <Plus size={17}/> Novo lançamento
      </Link>
    </header>
    <DashboardTabs resumo={resumo}
      detalhes={<BreakdownList key={obra.id} obra={obra.id} categorias={data.categorias} etapas={data.etapas} materiais={data.materiais}/>}
      atividades={
        <section className={s.panel}>
          <div className={s.head}>
            <h2><History/>Atividades recentes</h2>
            <Link className={s.link} href="/dashboard/atividades">Histórico completo <ArrowUpRight/></Link>
          </div>
          <p className={s.sub}>Todas as obras</p>
          {!atividades.length && <p className={s.empty}>Nenhuma atividade registrada.</p>}
          {atividades.map(a => {
            const Icon = a.tipo === "exclusao" ? Trash2 : a.tipo === "edicao" ? Pencil : Plus;
            return <div key={a.id} className={s.activity}>
              <span className={s.icon} data-tone={a.tipo}><Icon size={17}/></span>
              <p>{a.resumo}</p>
              <time dateTime={a.created_at}>{formatDataHoraBrasil(a.created_at)}</time>
            </div>;
          })}
        </section>
      }/>
  </div>;
}
