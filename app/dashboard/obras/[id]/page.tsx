import ConteudoObra from '../../central-obras/conteudo-obra';
export const dynamic='force-dynamic';
export default async function ObraPage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{aba?:string}>}){const {id}=await params;const {aba}=await searchParams;return <ConteudoObra obraId={id} aba={aba==='clientes'||aba==='atualizacoes'?aba:'projetos'}/>;}
