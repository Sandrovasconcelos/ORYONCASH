import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  List,
  TrendingUp,
} from "lucide-react";
import { ObraTopo } from "../../obra-topo";
import { formatRegistroBrasil } from "@/lib/format-date";
import css from "./calendario.module.css";
import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatBRL } from "@/lib/conversation/format";
import { hojeNoBrasil } from "@/lib/conversation/queries";
import { CalendarioGrid, type DespesaDoDia } from "./calendario-grid";

export const dynamic = "force-dynamic";

const NOMES_MES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

function ultimoDiaDoMes(ano: number, mesIndex0: number): number {
  return new Date(Date.UTC(ano, mesIndex0 + 1, 0)).getUTCDate();
}

export default async function CalendarioGastosPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string; obra?: string }>;
}) {
  const params = await searchParams;
  const supabase = createAdminClient();

  const hoje = hojeNoBrasil();
  const mesParam =
    params.mes && /^\d{4}-(0[1-9]|1[0-2])$/.test(params.mes)
      ? params.mes
      : hoje.slice(0, 7);
  const [anoStr, mesStr] = mesParam.split("-");
  const ano = Number(anoStr);
  const mesIndex0 = Number(mesStr) - 1;

  const primeiroDia = `${mesParam}-01`;
  const ultimoDia = `${mesParam}-${String(ultimoDiaDoMes(ano, mesIndex0)).padStart(2, "0")}`;

  const mesAnterior = new Date(Date.UTC(ano, mesIndex0 - 1, 1));
  const mesSeguinte = new Date(Date.UTC(ano, mesIndex0 + 1, 1));
  const chaveMesAnterior = `${mesAnterior.getUTCFullYear()}-${String(mesAnterior.getUTCMonth() + 1).padStart(2, "0")}`;
  const chaveMesSeguinte = `${mesSeguinte.getUTCFullYear()}-${String(mesSeguinte.getUTCMonth() + 1).padStart(2, "0")}`;

  const [{ data: obras }, despesasQuery] = await Promise.all([
    supabase
      .from("obras")
      .select("id, nome")
      .is("deleted_at", null)
      .order("nome"),
    (async () => {
      let query = supabase
        .from("despesas")
        .select(
          "id, data, created_at, valor, descricao, obras(nome), categorias(nome)",
        )
        .is("deleted_at", null)
        .gte("data", primeiroDia)
        .lte("data", ultimoDia);
      if (params.obra) query = query.eq("obra_id", params.obra);
      return query;
    })(),
  ]);

  const despesas = despesasQuery.data ?? [];

  const totalPorDia: Record<string, number> = {};
  const despesasPorDia: Record<string, DespesaDoDia[]> = {};
  for (const d of despesas) {
    totalPorDia[d.data] = (totalPorDia[d.data] ?? 0) + Number(d.valor);
    const lista = despesasPorDia[d.data] ?? [];
    lista.push({
      id: d.id,
      registro: formatRegistroBrasil(d.created_at),
      descricao: d.descricao,
      valor: Number(d.valor),
      obraNome: (d as { obras?: { nome: string } | null }).obras?.nome ?? null,
      categoriaNome:
        (d as { categorias?: { nome: string } | null }).categorias?.nome ??
        null,
    });
    despesasPorDia[d.data] = lista;
  }

  const totalMes = Object.values(totalPorDia).reduce((soma, v) => soma + v, 0);
  const diaComMaisGasto = Object.entries(totalPorDia).sort(
    (a, b) => b[1] - a[1],
  )[0];

  const totalDias = ultimoDiaDoMes(ano, mesIndex0);
  const primeiroDiaSemana = new Date(Date.UTC(ano, mesIndex0, 1)).getUTCDay();

  const celulas: ({ dia: number; dataISO: string } | null)[] = [];
  for (let i = 0; i < primeiroDiaSemana; i++) celulas.push(null);
  for (let dia = 1; dia <= totalDias; dia++) {
    const dataISO = `${mesParam}-${String(dia).padStart(2, "0")}`;
    celulas.push({ dia, dataISO });
  }
  while (celulas.length % 7 !== 0) celulas.push(null);

  const linkComMes = (mes: string) => {
    const sp = new URLSearchParams();
    sp.set("mes", mes);
    if (params.obra) sp.set("obra", params.obra);
    return `/dashboard/despesas/calendario?${sp.toString()}`;
  };

  const filtros = new URLSearchParams({
    dataInicio: primeiroDia,
    dataFim: ultimoDia,
  });
  if (params.obra) filtros.set("obra", params.obra);
  const parcial = despesas.length >= 1000;
  return (
    <div className={css.pagina}>
      <ObraTopo
        obras={obras ?? []}
        atual={params.obra ?? ""}
        mes={mesParam}
        calendario
      />
      <div className={css.topo}>
        <h1>Calendário de gastos</h1>
        <div className={css.acoes}>
          <Link href={`/dashboard/despesas?${filtros}`}>
            <List size={17} />
            Lançamentos
          </Link>
          <Link href={`/dashboard/despesas/relatorio?${filtros}`}>
            <Download size={16} />
            Relatório
          </Link>
        </div>
      </div>
      <div className={css.painel}>
        <nav className={css.mes} aria-label="Navegar pelos meses">
          <Link aria-label="Mês anterior" href={linkComMes(chaveMesAnterior)}>
            <ChevronLeft />
          </Link>
          <h2>
            {NOMES_MES[mesIndex0]} de {ano}
          </h2>
          <Link aria-label="Próximo mês" href={linkComMes(chaveMesSeguinte)}>
            <ChevronRight />
          </Link>
        </nav>
        {despesasQuery.error ? (
          <p role="alert">
            Não foi possível carregar os gastos. Atualize a página para tentar
            novamente.
          </p>
        ) : (
          <>
            {parcial && (
              <p role="alert">
                A consulta retornou 1.000 lançamentos. Os valores podem estar
                incompletos.
              </p>
            )}
            <div className={css.resumo}>
              <div>
                <span>{parcial ? "Subtotal" : "Total do mês"} · bruto</span>
                <strong>{formatBRL(totalMes)}</strong>
              </div>
              <div>
                <span>
                  <TrendingUp size={15} />
                  Maior gasto
                  {diaComMaisGasto
                    ? " · " + diaComMaisGasto[0].slice(-2) + "/" + mesStr
                    : ""}
                </span>
                <b>{diaComMaisGasto ? formatBRL(diaComMaisGasto[1]) : "—"}</b>
              </div>
              <div>
                <span>
                  <CalendarDays size={15} />
                  Dias com gastos
                </span>
                <b>
                  {Object.keys(totalPorDia).length} de {totalDias}
                </b>
              </div>
            </div>
            <CalendarioGrid
              key={mesParam + (params.obra ?? "")}
              obra={params.obra}
              celulas={celulas}
              totalPorDia={totalPorDia}
              despesasPorDia={despesasPorDia}
              hoje={hoje}
            />
          </>
        )}
      </div>
    </div>
  );
}
