-- Somente em banco de testes migrado. Nada deste cenário deve ser persistido.
begin;
create temporary table exclusao_fixture(op uuid, cliente uuid, itens uuid[]);
do $$
declare
  operador uuid:=gen_random_uuid(); cliente uuid:=gen_random_uuid(); obra uuid; cat uuid; itens uuid[];
begin
  insert into auth.users(id) values(operador),(cliente);
  insert into public.portal_operadores(usuario_id) values(operador);
  insert into public.obras(nome) values('Obra de teste de lixeira') returning id into obra;
  insert into public.categorias(nome) values('Teste exclusão '||gen_random_uuid()) returning id into cat;
  with ins as (insert into public.despesas(obra_id,categoria_id,descricao,valor)
    select obra,cat,'Item fictício '||i,i from generate_series(1,5) i returning id,valor)
    select array_agg(id order by valor) into itens from ins;
  insert into exclusao_fixture values(operador,cliente,itens);
end $$;
grant select on exclusao_fixture to authenticated;
create function pg_temp.falha_ficticia_auditoria() returns trigger language plpgsql as $$
begin
  if new.entidade_id=(select itens[4] from pg_temp.exclusao_fixture) then
    raise exception 'Indisponibilidade fictícia de auditoria' using errcode='P4401';
  end if;
  return new;
end $$;
create trigger falha_teste_exclusao before insert on public.atividades
  for each row execute function pg_temp.falha_ficticia_auditoria();
set local role authenticated;
do $$
declare
  f record; removidos uuid[];
begin
  select * into strict f from pg_temp.exclusao_fixture;
  if has_function_privilege('anon','public.enviar_despesas_para_lixeira(uuid[])','execute')
     or not has_function_privilege('authenticated','public.enviar_despesas_para_lixeira(uuid[])','execute')
    then raise exception 'Privilégios da RPC incorretos.'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',f.cliente,'role','authenticated')::text,true);
  begin
    perform public.enviar_despesas_para_lixeira(array[f.itens[1]]); raise exception 'Cliente conseguiu excluir.';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',f.op,'role','authenticated','email','operator@example.test')::text,true);
  begin
    perform public.enviar_despesas_para_lixeira(array[]::uuid[]); raise exception 'Lista vazia aceita.';
  exception when invalid_parameter_value then null; end;
  removidos:=public.enviar_despesas_para_lixeira(array[f.itens[1],f.itens[1],f.itens[3],gen_random_uuid()]);
  if cardinality(removidos)<>2 or not (removidos @> array[f.itens[1],f.itens[3]]) then raise exception 'IDs incorretos.'; end if;
  if cardinality(public.enviar_despesas_para_lixeira(array[f.itens[1],f.itens[3]]))<>0 then raise exception 'Repetição não idempotente.'; end if;
  begin
    perform public.enviar_despesas_para_lixeira(array[f.itens[2],f.itens[4]]);
    raise exception 'Falha fictícia não ocorreu.';
  exception when sqlstate 'P4401' then null; end;
end $$;
reset role;
do $$
declare f record;
begin
  select * into strict f from pg_temp.exclusao_fixture;
  if (select count(*) from public.despesas where id=any(f.itens) and deleted_at is not null)<>2
     or (select count(*) from public.despesas where id=any(array[f.itens[1],f.itens[3]]) and deleted_by='operator@example.test')<>2
     or (select count(*) from public.atividades where entidade_id=any(f.itens) and tipo='exclusao')<>2
  then raise exception 'A exclusão, autoria e auditoria não foram atômicas.'; end if;
end $$;
rollback;
