"use client";

import css from "./calendario.module.css";
import Link from "next/link";
import { useMemo, useState } from "react";
import { formatBRL } from "@/lib/conversation/format";
import { AppModal } from "../../app-modal";
import { IconeTile } from "../../icone-tile";
import { chaveIconeDe } from "@/lib/icones/resolver";

export type DespesaDoDia = {
  id: string;
  registro: string | null;
  descricao: string | null;
  valor: number;
  obraNome: string | null;
  categoriaNome: string | null;
};

type Celula = { dia: number; dataISO: string } | null;

const DIAS_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const escala = ["#ffe9dd", "#ffcaad", "#ff9c75", "#ce3327", "#94121d"];
function nivel(t: number) {
  return Math.min(4, Math.floor(5 * Math.max(0, t)));
}

function formatDataBR(dataISO: string): string {
  const [, mes, dia] = dataISO.split("-");
  return `${dia}/${mes}`;
}

function formatCompactoBRL(valor: number) {
  if (valor >= 999500)
    return (
      (valor / 1000000).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) +
      "M"
    );
  if (valor >= 999.5)
    return (
      (valor / 1000).toLocaleString("pt-BR", {
        maximumFractionDigits: valor < 100000 ? 1 : 0,
      }) + "k"
    );
  return valor > 0 && valor < 1 ? "<1" : Math.round(valor).toString();
}

export function CalendarioGrid({
  obra,
  celulas,
  totalPorDia,
  despesasPorDia,
  hoje,
}: {
  obra?: string;
  celulas: Celula[];
  totalPorDia: Record<string, number>;
  despesasPorDia: Record<string, DespesaDoDia[]>;
  hoje: string;
}) {
  const [metrica, setMetrica] = useState<"valor" | "quantidade">("valor");
  const [diaSelecionado, setDiaSelecionado] = useState<string | null>(null);

  const intensidadePorDia = useMemo(() => {
    const valores = new Map<string, number>();
    if (metrica === "valor") {
      for (const [dia, total] of Object.entries(totalPorDia))
        valores.set(dia, total);
    } else {
      for (const [dia, lista] of Object.entries(despesasPorDia))
        valores.set(dia, lista.length);
    }
    const maior = Math.max(0, ...valores.values());
    return { valores, maior };
  }, [metrica, totalPorDia, despesasPorDia]);

  const despesasDoDiaSelecionado = diaSelecionado
    ? (despesasPorDia[diaSelecionado] ?? [])
    : [];
  const totalDoDiaSelecionado = diaSelecionado
    ? (totalPorDia[diaSelecionado] ?? 0)
    : 0;

  return (
    <div className={css.grade}>
      <div className={css.controle}>
        <div className={css.metrica}>
          <button
            aria-pressed={metrica === "valor"}
            onClick={() => setMetrica("valor")}
          >
            Valor (R$)
          </button>
          <button
            aria-pressed={metrica === "quantidade"}
            onClick={() => setMetrica("quantidade")}
          >
            Quantidade
          </button>
        </div>
        <div className={css.legenda}>
          Menos{" "}
          <span>
            {escala.map((c) => (
              <i key={c} style={{ backgroundColor: c }} />
            ))}
          </span>{" "}
          Mais
        </div>
      </div>
      <div className={css.semana}>
        {DIAS_SEMANA.map((d) => (
          <div key={d} className="py-1">
            {d}
          </div>
        ))}
      </div>

      <div className={css.dias}>
        {celulas.map((celula, index) => {
          if (!celula) return <div key={`vazio-${index}`} />;

          const totalDia = totalPorDia[celula.dataISO] ?? 0;
          const lancamentosDia = despesasPorDia[celula.dataISO] ?? [];
          const temGasto = lancamentosDia.length > 0;
          const valorIntensidade =
            intensidadePorDia.valores.get(celula.dataISO) ?? 0;
          const intensidade =
            intensidadePorDia.maior > 0
              ? valorIntensidade / intensidadePorDia.maior
              : 0;
          const isHoje = celula.dataISO === hoje;

          const topLancamentos = [...lancamentosDia]
            .sort((a, b) => b.valor - a.valor)
            .slice(0, 3);

          return (
            <div key={celula.dataISO} className="group relative">
              <button
                type="button"
                onClick={() => temGasto && setDiaSelecionado(celula.dataISO)}
                disabled={!temGasto}
                aria-label={
                  temGasto
                    ? `${celula.dia}: ${formatBRL(totalDia)} em ${lancamentosDia.length} lançamento(s)`
                    : `${celula.dia}: sem gastos`
                }
                aria-current={isHoje ? "date" : undefined}
                className={css.dia}
                style={
                  temGasto
                    ? {
                        backgroundColor: escala[nivel(intensidade)],
                        color: nivel(intensidade) >= 3 ? "white" : "#491910",
                      }
                    : undefined
                }
              >
                <span>{celula.dia}</span>
                {temGasto && (
                  <b title={formatBRL(totalDia)}>
                    {metrica === "quantidade" ? (
                      lancamentosDia.length
                    ) : (
                      <>
                        <span className={css.curto}>
                          {formatCompactoBRL(totalDia)}
                        </span>
                        <span className={css.longo}>{formatBRL(totalDia)}</span>
                      </>
                    )}
                  </b>
                )}
              </button>

              {temGasto && (
                <div
                  style={{
                    left: index % 7 < 2 ? 0 : undefined,
                    right: index % 7 > 4 ? 0 : undefined,
                  }}
                  className="pointer-events-none absolute top-full z-20 mt-1.5 hidden w-56 rounded-brand-sm border border-brand-gray-300/60 bg-white p-3 text-left opacity-0 shadow-brand-md transition-opacity duration-150 group-hover:opacity-100 lg:block"
                >
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.06em] text-brand-gray-500">
                    {formatDataBR(celula.dataISO)} · {formatBRL(totalDia)}
                  </p>
                  <ul className="mt-1.5 flex flex-col gap-1">
                    {topLancamentos.map((d) => (
                      <li
                        key={d.id}
                        className="flex items-center justify-between gap-2 text-[11px] text-brand-gray-700"
                      >
                        <span className="truncate">
                          {d.obraNome ??
                            d.categoriaNome ??
                            d.descricao ??
                            "Sem descrição"}
                        </span>
                        <span className="shrink-0 font-bold text-brand-black">
                          {formatBRL(d.valor)}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {lancamentosDia.length > topLancamentos.length && (
                    <p className="mt-1 text-[10px] text-brand-gray-500">
                      +{lancamentosDia.length - topLancamentos.length}{" "}
                      lançamento(s)
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <p className={css.ajuda}>
        {!Object.keys(despesasPorDia).length
          ? "Nenhum lançamento neste mês."
          : "Toque em um dia colorido para ver os lançamentos."}
        {metrica === "valor" &&
          Object.values(totalPorDia).some((v) => v >= 999.5) && (
            <span className={css.curto}> k = mil · M = milhão</span>
          )}
      </p>
      <AppModal
        open={diaSelecionado !== null}
        onClose={() => setDiaSelecionado(null)}
        eyebrow="Gastos do dia"
        title={
          diaSelecionado
            ? `${formatDataBR(diaSelecionado)} — ${formatBRL(totalDoDiaSelecionado)}`
            : ""
        }
        description={`${despesasDoDiaSelecionado.length} lançamento(s)`}
        footer={
          diaSelecionado && (
            <Link
              href={`/dashboard/despesas?data=${diaSelecionado}${obra ? "&obra=" + encodeURIComponent(obra) : ""}`}
              className="oc-button oc-button-primary w-full text-center sm:w-auto"
            >
              Ver lançamentos do dia
            </Link>
          )
        }
      >
        <ul className="flex flex-col divide-y divide-black/5">
          {despesasDoDiaSelecionado
            .slice()
            .sort((a, b) => b.valor - a.valor)
            .map((d) => (
              <li
                key={d.id}
                className="flex items-center justify-between gap-3 py-2.5 text-sm"
              >
                <IconeTile
                  chave={chaveIconeDe(d.descricao, d.categoriaNome)}
                  tamanho={36}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-brand-black">
                    {d.obraNome ?? "Sem obra"} ·{" "}
                    {d.categoriaNome ?? "Sem categoria"}
                  </p>
                  {d.descricao && (
                    <p className="truncate text-xs text-brand-gray-500">
                      {d.descricao}
                    </p>
                  )}
                  {d.registro && (
                    <p className="text-xs text-gray-600">
                      Lançado em {d.registro}
                    </p>
                  )}
                </div>
                <span className="shrink-0 font-extrabold text-brand-black">
                  {formatBRL(d.valor)}
                </span>
              </li>
            ))}
        </ul>
      </AppModal>
    </div>
  );
}
