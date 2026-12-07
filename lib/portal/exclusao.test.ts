import {beforeEach,describe,expect,it,vi} from 'vitest';
const mock=vi.hoisted(()=>({remover:vi.fn(),resultado:{data:[] as {id:string}[],error:null as null|{code:string}},user:{email:'operador@example.com'} as null|{email:string}}));
vi.mock('next/cache',()=>({revalidatePath:vi.fn()}));
vi.mock('next/navigation',()=>({redirect:(url:string)=>{throw new Error(`redirect:${url}`);}}));
vi.mock('next/headers',()=>({headers:vi.fn()}));
vi.mock('@/lib/google/drive',()=>({BUCKET_DRIVE:'drive',apagarNoDrive:mock.remover}));
vi.mock('@/lib/supabase/server',()=>({createClient:async()=>({
  auth:{getUser:async()=>({data:{user:mock.user}})},
  rpc:async()=>({data:!!mock.user}),
  from:()=>({
    select:()=>({eq:()=>({maybeSingle:async()=>({data:{storage_bucket:'drive',storage_path:'original'}})})}),
    delete:()=>({eq:()=>({select:async()=>mock.resultado}),in:()=>({select:async()=>mock.resultado})})
  })
})}));
vi.mock('@/lib/supabase/admin',()=>({createAdminClient:()=>({from:()=>({select:()=>({in:async()=>({data:[
  {id:'a',storage_bucket:'drive',storage_path:'original-a'},
  {id:'b',storage_bucket:'drive',storage_path:'original-b'}
]})})})})}));
import {excluirArquivoAction} from '@/app/dashboard/arquivos/actions';
import {excluirVariosAction} from '@/app/dashboard/arquivos/gerenciador-actions';
beforeEach(()=>{mock.remover.mockReset().mockResolvedValue(undefined);mock.resultado={data:[],error:null};mock.user={email:'operador@example.com'};});
const form=()=>{const f=new FormData();f.set('id','a');f.set('ids','a,b');return f;};
describe('originais preservados quando a exclusão não é confirmada',()=>{
  it('não apaga do Drive quando FK de revisão bloqueia a exclusão',async()=>{
    mock.resultado.error={code:'23503'};
    await expect(excluirArquivoAction(form())).rejects.toThrow('exclusao=preservado');
    await expect(excluirVariosAction(form())).rejects.toThrow('exclusao=preservado');
    expect(mock.remover).not.toHaveBeenCalled();
  });
  it('não apaga quando a política retorna zero linhas sem erro',async()=>{
    await expect(excluirArquivoAction(form())).rejects.toThrow('exclusao=preservado');
    await excluirVariosAction(form());
    expect(mock.remover).not.toHaveBeenCalled();
  });
  it('em lote, remove somente originais de registros efetivamente excluídos',async()=>{
    mock.resultado.data=[{id:'a'}];
    await excluirVariosAction(form());
    expect(mock.remover).toHaveBeenCalledExactlyOnceWith('original-a');
  });
  it('sem sessão, nenhuma exclusão externa acontece',async()=>{
    mock.user=null;
    await excluirArquivoAction(form()); await excluirVariosAction(form());
    expect(mock.remover).not.toHaveBeenCalled();
  });
});
