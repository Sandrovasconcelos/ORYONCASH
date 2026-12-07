create table public.portal_links_visita (
 id uuid primary key default gen_random_uuid(), obra_id uuid not null references public.obras(id), titulo text not null check(length(titulo) between 1 and 120), token_hash text not null unique, senha_hash text not null,
 revisoes uuid[] not null check(cardinality(revisoes) between 1 and 100), evolucao boolean not null default false, download boolean not null default false,
 expira_em timestamptz not null, revogado boolean not null default false, criado_por uuid not null references auth.users(id), criado_em timestamptz not null default now(),
 janela timestamptz not null default now(), tentativas integer not null default 0
);
create index on public.portal_links_visita(obra_id);
create table public.portal_visita_sessoes(token_hash text primary key, link_id uuid not null references public.portal_links_visita(id) on delete cascade, expira_em timestamptz not null);
create index on public.portal_visita_sessoes(link_id);
create table public.portal_visita_eventos(id bigint generated always as identity primary key, link_id uuid not null references public.portal_links_visita(id) on delete cascade, evento text not null check(evento in ('entrada','senha_invalida','revogado')), criado_em timestamptz not null default now());
create index on public.portal_visita_eventos(link_id,criado_em desc);
alter table public.portal_links_visita enable row level security;
alter table public.portal_visita_sessoes enable row level security;
alter table public.portal_visita_eventos enable row level security;
revoke all on public.portal_links_visita,public.portal_visita_sessoes,public.portal_visita_eventos from public,anon,authenticated;
grant select,insert,update,delete on public.portal_links_visita,public.portal_visita_sessoes,public.portal_visita_eventos to service_role;
grant usage,select on sequence public.portal_visita_eventos_id_seq to service_role;
create function public.portal_visita_tentar(p_hash text) returns boolean language plpgsql security invoker set search_path=public,pg_temp as $$
declare aceito boolean;
begin
 update public.portal_links_visita set tentativas=case when janela<now()-interval '1 minute' then 1 else tentativas+1 end,janela=case when janela<now()-interval '1 minute' then now() else janela end
 where token_hash=p_hash and not revogado and expira_em>now() and (janela<now()-interval '1 minute' or tentativas<5) returning true into aceito;
 return coalesce(aceito,false);
end;$$;
revoke all on function public.portal_visita_tentar(text) from public,anon,authenticated;
grant execute on function public.portal_visita_tentar(text) to service_role;
