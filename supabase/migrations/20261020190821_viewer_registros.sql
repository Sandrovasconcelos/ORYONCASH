create table public.portal_viewer_registros (
 id uuid primary key default gen_random_uuid(), obra_id uuid not null references public.obras(id),
 tipo text not null check(tipo in ('vista','medidas','ocorrencia','evolucao')),
 titulo text not null check(length(titulo) between 1 and 160),
 modelos text[] not null check(cardinality(modelos) between 1 and 100),
 dados jsonb not null check(jsonb_typeof(dados)='object' and octet_length(dados::text)<=500000),
 publicado boolean not null default false, arquivado boolean not null default false,
 criado_por uuid not null references auth.users(id), atualizado_em timestamptz not null default now()
);
create index portal_viewer_registros_obra_idx on public.portal_viewer_registros(obra_id,atualizado_em desc);
alter table public.portal_viewer_registros enable row level security;
revoke all on public.portal_viewer_registros from public,anon,authenticated;
grant select,insert,update on public.portal_viewer_registros to service_role;
