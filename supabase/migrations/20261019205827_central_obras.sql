-- Central interna. Nao cria contas de clientes nem concede acesso externo.
begin;
create schema portal_privado;
revoke all on schema portal_privado from public, anon;
grant usage on schema portal_privado to authenticated;
create table public.portal_operadores (
  usuario_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.portal_operadores enable row level security;
-- Administracao explicita via SQL/service role; nenhuma inscricao pelo navegador.
create function portal_privado.portal_eh_operador() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.portal_operadores where usuario_id = auth.uid());
$$;
revoke all on function portal_privado.portal_eh_operador() from public, anon;
grant execute on function portal_privado.portal_eh_operador() to authenticated;
create function public.portal_eh_operador() returns boolean
language sql stable security invoker set search_path = '' as $$
  select portal_privado.portal_eh_operador();
$$;
revoke all on function public.portal_eh_operador() from public, anon;
grant execute on function public.portal_eh_operador() to authenticated;

create table public.portal_clientes (
  id uuid primary key default gen_random_uuid(),
  nome text not null check(length(trim(nome)) between 2 and 120),
  email text, telefone text, ativo boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.portal_cliente_obras (
  cliente_id uuid not null references public.portal_clientes(id) on delete restrict,
  obra_id uuid not null references public.obras(id) on delete restrict,
  created_at timestamptz not null default now(), primary key(cliente_id, obra_id)
);
create table public.portal_documentos (
  id uuid primary key default gen_random_uuid(),
  obra_id uuid not null references public.obras(id) on delete restrict,
  titulo text not null check(length(trim(titulo)) between 2 and 120),
  disciplina text not null default 'Geral',
  created_at timestamptz not null default now()
);
create table public.portal_revisoes (
  id uuid primary key default gen_random_uuid(),
  documento_id uuid not null references public.portal_documentos(id) on delete restrict,
  arquivo_id uuid not null unique references public.arquivos(id) on delete restrict,
  numero integer not null check(numero > 0),
  observacao text not null default '' check(length(observacao) <= 1000),
  criado_por uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  unique(documento_id, numero)
);
create index portal_revisoes_autor on public.portal_revisoes(criado_por);
create index portal_documentos_obra on public.portal_documentos(obra_id);
create index portal_cliente_obras_obra on public.portal_cliente_obras(obra_id);
alter table public.portal_clientes enable row level security;
alter table public.portal_cliente_obras enable row level security;
alter table public.portal_documentos enable row level security;
alter table public.portal_revisoes enable row level security;
create policy operadores on public.portal_clientes for all to authenticated
  using ((select public.portal_eh_operador())) with check ((select public.portal_eh_operador()));
create policy operadores on public.portal_cliente_obras for all to authenticated
  using ((select public.portal_eh_operador())) with check ((select public.portal_eh_operador()));
create policy operadores on public.portal_documentos for select to authenticated using ((select public.portal_eh_operador()));
create policy operadores on public.portal_revisoes for select to authenticated using ((select public.portal_eh_operador()));
grant select, insert, update, delete on public.portal_clientes, public.portal_cliente_obras to authenticated;
grant select on public.portal_documentos, public.portal_revisoes to authenticated;
revoke all on public.portal_operadores from anon, authenticated;
revoke insert, update, delete on public.portal_documentos, public.portal_revisoes from anon, authenticated;

-- Uma transacao e um lock por documento impedem revisoes concorrentes repetidas.
create function portal_privado.portal_registrar_revisao(p_arquivo uuid, p_titulo text,
  p_disciplina text, p_observacao text, p_documento uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare a public.arquivos; d public.portal_documentos; novo uuid; n integer;
begin
  if not public.portal_eh_operador() then raise exception 'Acesso negado'; end if;
  select * into a from public.arquivos where id = p_arquivo for update;
  if not found or a.area <> 'obra' or a.obra_id is null or a.storage_bucket <> 'drive' then
    raise exception 'Escolha um arquivo do Drive vinculado a uma obra';
  end if;
  if not exists(select 1 from public.obras where id = a.obra_id and deleted_at is null) then
    raise exception 'Obra indisponivel';
  end if;
  if p_documento is null then
    insert into public.portal_documentos(obra_id,titulo,disciplina)
      values(a.obra_id,trim(p_titulo),left(coalesce(nullif(trim(p_disciplina),''),'Geral'),80)) returning * into d;
  else
    select * into d from public.portal_documentos where id=p_documento for update;
    if not found or d.obra_id <> a.obra_id then raise exception 'O arquivo pertence a outra obra'; end if;
  end if;
  select coalesce(max(numero),0)+1 into n from public.portal_revisoes where documento_id=d.id;
  insert into public.portal_revisoes(documento_id,arquivo_id,numero,observacao,criado_por)
    values(d.id,a.id,n,coalesce(p_observacao,''),auth.uid()) returning id into novo;
  return novo;
end;
$$;
revoke all on function portal_privado.portal_registrar_revisao(uuid,text,text,text,uuid) from public, anon;
grant execute on function portal_privado.portal_registrar_revisao(uuid,text,text,text,uuid) to authenticated;
create function public.portal_registrar_revisao(p_arquivo uuid, p_titulo text,
  p_disciplina text, p_observacao text, p_documento uuid default null)
returns uuid language sql security invoker set search_path = '' as $$
  select portal_privado.portal_registrar_revisao(p_arquivo,p_titulo,p_disciplina,p_observacao,p_documento);
$$;
revoke all on function public.portal_registrar_revisao(uuid,text,text,text,uuid) from public, anon;
grant execute on function public.portal_registrar_revisao(uuid,text,text,text,uuid) to authenticated;

-- Congela a origem de uma revisao. Renomear ou mover a pasta no Drive continua possivel.
create function portal_privado.portal_proteger_origem() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists(select 1 from public.portal_revisoes where arquivo_id=old.id) and
    (new.storage_path is distinct from old.storage_path or new.storage_bucket is distinct from old.storage_bucket
     or new.obra_id is distinct from old.obra_id or new.area is distinct from old.area) then
    raise exception 'Arquivo vinculado ao historico de revisoes: preserve sua origem e obra';
  end if;
  return new;
end;
$$;
create trigger portal_proteger_origem before update on public.arquivos
for each row execute function portal_privado.portal_proteger_origem();
revoke all on function portal_privado.portal_proteger_origem() from public, anon, authenticated;
commit;
