-- Uma transação por solicitação: se a auditoria falhar, nenhum item vai para a lixeira.
create function public.enviar_despesas_para_lixeira(p_ids uuid[])
returns uuid[]
language plpgsql security invoker set search_path = ''
as $$
declare
  v_autor text;
  v_removidos uuid[];
begin
  if auth.uid() is null or public.portal_eh_operador() is not true then
    raise exception 'Acesso restrito à equipe.' using errcode = '42501';
  end if;
  if coalesce(cardinality(p_ids), 0) not between 1 and 1000 or array_position(p_ids, null::uuid) is not null then
    raise exception 'Selecione de 1 a 1000 despesas.' using errcode = '22023';
  end if;
  v_autor := coalesce(nullif(auth.jwt() ->> 'email', ''), auth.uid()::text);
  with alteradas as (
    update public.despesas as d
      set deleted_at = now(), deleted_by = v_autor, deleted_reason = 'Exclusão pela seleção de lançamentos'
      where d.id = any(p_ids) and d.deleted_at is null
      returning d.id, d.valor, d.deleted_at
  ), eventos as (
    insert into public.atividades (tipo, entidade, entidade_id, origem, autor_nome, resumo, dados_antes, dados_depois)
      select 'exclusao', 'despesa', a.id, 'dashboard', v_autor,
             'Despesa enviada para a lixeira por ' || v_autor,
             jsonb_build_object('deleted_at', null, 'valor', a.valor),
             jsonb_build_object('deleted_at', a.deleted_at, 'deleted_by', v_autor)
      from alteradas a
      returning entidade_id
  )
  select coalesce(array_agg(entidade_id), '{}'::uuid[]) into v_removidos from eventos;
  return v_removidos;
end;
$$;

revoke all on function public.enviar_despesas_para_lixeira(uuid[]) from public, anon, service_role;
grant execute on function public.enviar_despesas_para_lixeira(uuid[]) to authenticated;
