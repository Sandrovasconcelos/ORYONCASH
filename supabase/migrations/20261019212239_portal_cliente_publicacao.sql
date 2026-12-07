begin;
-- Only explicitly appointed operators retain access to the internal system.
-- The sole existing account already has this role; no new role is granted here.
do $$ declare t record; begin
  for t in select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relkind='r' and c.relname not like 'portal_%'
  loop
    execute format('alter table public.%I enable row level security',t.relname);
    execute format('create policy portal_somente_equipe on public.%I as restrictive for all to authenticated using ((select public.portal_eh_operador())) with check ((select public.portal_eh_operador()))',t.relname);
  end loop;
end $$;
create policy portal_somente_equipe on storage.objects as restrictive for all to authenticated
  using ((select public.portal_eh_operador())) with check ((select public.portal_eh_operador()));
create table public.portal_contas (
  usuario_id uuid primary key references auth.users on delete cascade,
  cliente_id uuid not null unique references public.portal_clientes on delete restrict,
  created_at timestamptz not null default now()
);
create table public.portal_publicacoes (
  obra_id uuid primary key references public.obras on delete restrict,
  resumo text not null default '' check(length(resumo)<=4000),
  progresso numeric check(progresso between 0 and 100),
  orcamento numeric check(orcamento>=0),
  gastos numeric check(gastos>=0),
  atualizado_em timestamptz not null default now()
);
create table public.portal_versoes_publicadas (
  revisao_id uuid primary key references public.portal_revisoes on delete restrict,
  publicado_em timestamptz not null default now()
);
create table public.portal_visualizacoes (
  revisao_id uuid primary key references public.portal_revisoes on delete restrict,
  arquivo_id uuid not null references public.arquivos on delete restrict
);
create index portal_visualizacoes_arquivo on public.portal_visualizacoes(arquivo_id);
alter table public.portal_contas enable row level security;
alter table public.portal_publicacoes enable row level security;
alter table public.portal_versoes_publicadas enable row level security;
alter table public.portal_visualizacoes enable row level security;
revoke all on public.portal_contas,public.portal_publicacoes,public.portal_versoes_publicadas,public.portal_visualizacoes from public,anon,authenticated;
-- Read/write through server-only routes after work membership checks.
grant all on public.portal_contas,public.portal_publicacoes,public.portal_versoes_publicadas,public.portal_visualizacoes to service_role;
create function portal_privado.validar_visualizacao() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.portal_revisoes r join public.portal_documentos d on d.id=r.documento_id
 join public.arquivos a on a.id=new.arquivo_id where r.id=new.revisao_id and a.obra_id=d.obra_id and a.area='obra' and a.storage_bucket='drive') then
   raise exception 'A visualização deve pertencer à mesma obra e estar no Drive';
 end if;
 return new;
end $$;
revoke all on function portal_privado.validar_visualizacao() from public,anon,authenticated;
create trigger validar_visualizacao before insert or update on public.portal_visualizacoes for each row execute function portal_privado.validar_visualizacao();
-- Converted files receive the same immutable-origin protection as originals.
create function portal_privado.proteger_visualizacao() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.portal_visualizacoes where arquivo_id=old.id) and
 (new.obra_id is distinct from old.obra_id or new.area is distinct from old.area or new.storage_bucket is distinct from old.storage_bucket or new.storage_path is distinct from old.storage_path) then
 raise exception 'Arquivo vinculado a uma visualização'; end if;
 return new;
end $$;
revoke all on function portal_privado.proteger_visualizacao() from public,anon,authenticated;
create trigger proteger_visualizacao before update on public.arquivos for each row execute function portal_privado.proteger_visualizacao();
commit;
