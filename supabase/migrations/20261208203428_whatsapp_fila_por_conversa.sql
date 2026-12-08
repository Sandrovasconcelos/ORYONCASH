-- Caixa de entrada privada. A sequência representa ordem de admissão; a Meta
-- pode, independentemente, entregar eventos fora da ordem em que foram enviados.
create table public.whatsapp_fila (
  sequencia bigint generated always as identity primary key,
  wamid text not null unique,
  telefone text not null,
  mensagem jsonb not null,
  estado text not null default 'aguardando'
    check (estado in ('aguardando','reservada','executando','incerta')),
  dono uuid,
  vence_em timestamptz,
  atualizado_em timestamptz not null default now()
);
create index whatsapp_fila_cabeca on public.whatsapp_fila(telefone, sequencia)
  where estado <> 'incerta';
alter table public.whatsapp_fila enable row level security;
revoke all on public.whatsapp_fila from public, anon, authenticated;
grant select, insert, update, delete on public.whatsapp_fila to service_role;
grant usage on sequence public.whatsapp_fila_sequencia_seq to service_role;

-- Ordena aquisição de locks para entregas que abrangem vários telefones.
-- O payload todo é persistido antes do primeiro efeito externo.
create function public.whatsapp_fila_enfileirar(p_mensagens jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare chave bigint; m jsonb;
begin
  for chave in select distinct pg_catalog.hashtextextended(j->>'from', 35811)
    from jsonb_array_elements(p_mensagens) j order by 1
  loop perform pg_catalog.pg_advisory_xact_lock(chave); end loop;
  for m in select value from jsonb_array_elements(p_mensagens) with ordinality order by ordinality
  loop
    if nullif(m->>'id','') is null or nullif(m->>'from','') is null then
      raise exception 'Evento sem identidade';
    end if;
    insert into public.whatsapp_fila(wamid,telefone,mensagem)
      select m->>'id',m->>'from',m where not exists
      (select from public.whatsapp_mensagens_processadas h where h.wamid=m->>'id')
      on conflict(wamid) do nothing;
  end loop;
end $$;

create function public.whatsapp_fila_reservar(p_telefone text, p_ids text[], p_dono uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare cabeca public.whatsapp_fila;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_telefone,35811));
  if not exists(select from public.whatsapp_fila where telefone=p_telefone and wamid=any(p_ids) and estado<>'incerta') then
    if exists(select from public.whatsapp_fila where telefone=p_telefone and wamid=any(p_ids) and estado='incerta') then
      return '{"estado":"incerta"}';
    end if;
    return '{"estado":"fim"}';
  end if;
  select * into strict cabeca from public.whatsapp_fila
    where telefone=p_telefone and estado <> 'incerta' order by sequencia limit 1 for update;
  if cabeca.vence_em > clock_timestamp() then return '{"estado":"ocupada"}'; end if;
  if cabeca.estado='executando' then
    -- O processo pode ter morrido logo após gravar uma despesa: jamais repetir
    -- o handler às cegas. Preservar payload para revisão e avisar o operador.
    update public.whatsapp_fila set estado='incerta', dono=null, vence_em=null, atualizado_em=now()
      where sequencia=cabeca.sequencia;
    return jsonb_build_object('estado','incerta','id',cabeca.wamid);
  end if;
  update public.whatsapp_fila set estado='reservada', dono=p_dono,
    vence_em=clock_timestamp()+interval '90 seconds', atualizado_em=now()
    where sequencia=cabeca.sequencia;
  return jsonb_build_object('estado','reservada','mensagem',cabeca.mensagem);
end $$;

-- Vedação por token de posse; o marcador legado também protege rollbacks.
create function public.whatsapp_fila_iniciar(p_id text, p_dono uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  update public.whatsapp_fila set estado='executando', atualizado_em=now()
    where wamid=p_id and dono=p_dono and estado='reservada' and vence_em>clock_timestamp();
  if not found then raise exception 'Reserva perdida'; end if;
  insert into public.whatsapp_mensagens_processadas(wamid) values(p_id) on conflict do nothing;
  if not found then
    delete from public.whatsapp_fila where wamid=p_id and dono=p_dono;
    return false;
  end if;
  return true;
end $$;

create function public.whatsapp_fila_finalizar(p_id text,p_dono uuid,p_resultado text)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if p_resultado='concluida' then
    delete from public.whatsapp_fila where wamid=p_id and dono=p_dono and estado in ('reservada','executando');
    if not found then raise exception 'Reserva perdida'; end if;
    insert into public.whatsapp_mensagens_processadas(wamid) values(p_id) on conflict do nothing;
  elsif p_resultado='incerta' then
    update public.whatsapp_fila set estado='incerta', dono=null, vence_em=null, atualizado_em=now()
      where wamid=p_id and dono=p_dono and estado='executando';
    if not found then raise exception 'Execução não reservada'; end if;
  elsif p_resultado='repetir' then
    update public.whatsapp_fila set estado='aguardando', dono=null, vence_em=null, atualizado_em=now()
      where wamid=p_id and dono=p_dono and estado='reservada';
    if not found then raise exception 'Reserva perdida'; end if;
  else raise exception 'Resultado inválido'; end if;
end $$;

revoke all on function public.whatsapp_fila_enfileirar(jsonb), public.whatsapp_fila_reservar(text,text[],uuid),
  public.whatsapp_fila_iniciar(text,uuid), public.whatsapp_fila_finalizar(text,uuid,text) from public,anon,authenticated;
grant execute on function public.whatsapp_fila_enfileirar(jsonb), public.whatsapp_fila_reservar(text,text[],uuid),
  public.whatsapp_fila_iniciar(text,uuid), public.whatsapp_fila_finalizar(text,uuid,text) to service_role;
