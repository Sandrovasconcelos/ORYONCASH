import {NextRequest,NextResponse} from 'next/server';
import {acessoObra} from '@/lib/portal/cliente';
import {lerOrcamentoPrivado} from '@/lib/portal/catalogos-privados';
export async function GET(req:NextRequest){
 const s=await acessoObra(req.nextUrl.searchParams.get('obra')??'');
 if(!s?.operador)return NextResponse.json({erro:'Acesso restrito à equipe.'},{status:403});
 const tables=[['etapas','id,nome,ordem,valor_orcado,percentual_executado,data_inicio_prevista,data_fim_prevista'],['despesas','id,etapa_id,fornecedor_id,descricao,valor,data'],['contratos_fornecedor','id,etapa_id,fornecedor_id,descricao,valor_contrato'],['contas_a_pagar','id,etapa_id,fornecedor_id,contrato_fornecedor_id,descricao,valor,status,data_vencimento'],['medicoes','id,periodo_inicio,periodo_fim,status,valor_total']] as const;
 const results=await Promise.all(tables.map(([table,fields])=>s.admin.from(table).select(fields).eq('obra_id',s.obra.id).is('deleted_at',null).limit(10001)));
 if(results.some(r=>r.error))return NextResponse.json({erro:'Não foi possível consultar os dados da obra.'},{status:500});
 if(results.some(r=>(r.data?.length??0)>10000))return NextResponse.json({erro:'Esta consulta precisa de paginação para o volume desta obra.'},{status:422});
 const values=Object.fromEntries(tables.map(([table],i)=>[table,results[i].data]));
 return NextResponse.json({obra:s.obra,...values,orcamento:s.obra.id==='e7c70b33-eb9f-456b-9bd1-52427600e98b'?lerOrcamentoPrivado():null},{headers:{'Cache-Control':'private, no-store'}});
}
