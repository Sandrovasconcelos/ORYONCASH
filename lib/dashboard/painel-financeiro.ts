import { carregarGruposBanco } from "@/lib/conciliacao/pagamentos";
import { todasPaginas } from "@/lib/despesas/todas-paginas";
import { carregarNotas, valoresLiquidos } from "@/lib/despesas/notas";
import { createClient } from "@/lib/supabase/server";
import { consultarEmLotes } from "@/lib/supabase/emLotes";

export type Situacao = "Conciliado" | "Revisar" | "Indisponível";
type Vinculo = {despesa_id:string|null; extratos_bancarios: {conta_bancaria_id:string|null} | null};
type Registro = {id:string; conta_bancaria_id?:string|null};
export function situacoes(itens:Registro[], grupos:Map<string,{todosIds:string[]}>, linhas:Vinculo[]) {
  const contas = new Map<string, Set<string|null>>();
  for (const linha of linhas) {
    const id = linha.despesa_id;
    if (!id) continue;
    const chaves = contas.get(id) ?? new Set();
    chaves.add(linha.extratos_bancarios?.conta_bancaria_id ?? null);
    contas.set(id, chaves);
  }
  const resultado = new Map<string,Situacao>();
  for (const item of itens) {
    const ids = grupos.get(item.id)?.todosIds ?? [item.id];
    const vinculado = ids.some(id => {
      const vinculadas = contas.get(id);
      return vinculadas && (!item.conta_bancaria_id || vinculadas.has(item.conta_bancaria_id));
    });
    resultado.set(item.id, vinculado ? "Conciliado" : "Revisar");
  }
  return resultado;
}

// Somente leitura. Um comprovante anexado, sozinho, nunca indica conciliação.
export async function consultarSituacoes(itens: Registro[]) {
  try {
    const ids = itens.map(i=>i.id);
    const [grupos, banco] = await Promise.all([carregarGruposBanco(ids), createClient()]);
    const todos = [...new Set(ids.flatMap(id => grupos.get(id)?.todosIds ?? [id]))];
    const {data, error} = await consultarEmLotes<string,Vinculo>(todos, lote =>
      banco.from("extrato_transacoes").select("despesa_id,extratos_bancarios!inner(conta_bancaria_id)")
        .eq("status","conciliado").eq("tipo","debito").in("despesa_id",lote));
    return error ? null : situacoes(itens, grupos, data);
  } catch {
    return null;
  }
}

export function periodoFinanceiro(mes:string | undefined, hoje:string) {
  const chave = mes && /^(19|20)\d{2}-(0[1-9]|1[0-2])$/.test(mes) ? mes : hoje.slice(0,7);
  const [ano, numero] = chave.split("-").map(Number);
  const dias = new Date(Date.UTC(ano, numero, 0)).getUTCDate();
  return { chave, dias, inicio: chave+"-01", fim: chave+"-"+dias };
}

export function serieMensal(dias:number, despesas:{data:string; valor:number}[], parcelas:{recebido_em:string|null; valor_recebido:number|null; valor:number}[]) {
  const pontos = Array.from({length:dias}, (_,i)=>({dia:i+1, entradas:0, saidas:0}));
  for(const d of despesas) pontos[Number(d.data.slice(8,10))-1].saidas += Math.round(d.valor*100);
  for(const p of parcelas) if(p.recebido_em) pontos[Number(p.recebido_em.slice(8,10))-1].entradas += Math.round((p.valor_recebido ?? p.valor)*100);
  let entradas = 0, saidas = 0;
  return pontos.map(p=>{
    entradas += p.entradas;
    saidas += p.saidas;
    return {dia:p.dia, entradas:entradas/100, saidas:saidas/100, saldo:(entradas-saidas)/100};
  });
}

export async function lerMes(obra:string, periodo:ReturnType<typeof periodoFinanceiro>) {
  const banco = await createClient();
  const {inicio,fim,dias} = periodo;
  const [despesas, parcelas] = await Promise.all([
    todasPaginas((de,ate)=>banco.from("despesas").select("id,data,valor,descricao,conta_bancaria_id,fornecedores(nome)")
      .eq("obra_id",obra).is("deleted_at",null).gte("data",inicio).lte("data",fim)
      .order("data",{ascending:false}).order("created_at",{ascending:false}).order("id").range(de,ate)),
    todasPaginas((de,ate)=>banco.from("parcelas_venda").select("valor,valor_recebido,recebido_em,vendas!inner(obra_id)")
      .eq("vendas.obra_id",obra).eq("status","recebida").gte("recebido_em",inicio).lte("recebido_em",fim)
      .order("id").range(de,ate)),
  ]);
  if(!despesas || !parcelas) return null;
  const [estados, notas] = await Promise.all([
    consultarSituacoes(despesas), carregarNotas(despesas.map(d=>d.id), true),
  ]);
  const liquidos = valoresLiquidos(notas);
  const saidas = despesas.map(d=>({...d, valor:liquidos.get(d.id) ?? d.valor}));
  return { despesas:saidas, estados, pontos:serieMensal(dias,saidas,parcelas) };
}
