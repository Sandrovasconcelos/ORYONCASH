import { createAdminClient } from "@/lib/supabase/admin";

// Consulta interna. Nunca persistir nem enviar a lista de documentos e contas no chat.
export async function listarIdentidadesLote() {
  const db = createAdminClient();
  async function todas<T>(ler:(inicio:number)=>PromiseLike<{data:T[]}>) {
    const linhas:T[]=[];
    for (let de=0;;de+=250) {
      const {data}=await ler(de);
      linhas.push(...data);
      if(data.length<250) return linhas;
    }
  }
  const [fornecedores,contas]=await Promise.all([
    todas(de=>db.from("fornecedores").select("id,nome,cnpj,cpf").is("deleted_at",null).order("id").range(de,de+249).throwOnError()),
    todas(de=>db.from("contas_bancarias").select("id,nome,banco,titular,documento,agencia,numero").is("deleted_at",null).order("id").range(de,de+249).throwOnError())
  ]);
  return {fornecedores,contas};
}
