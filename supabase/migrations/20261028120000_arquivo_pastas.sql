-- Pastas vazias da biblioteca de arquivos ("Nova pasta", como no Google Drive).
-- As pastas continuam nascendo dos arquivos (area / obra / pasta / tipo); esta tabela guarda so as
-- que a pessoa criou antes de ter arquivo dentro, pra elas aparecerem e receberem arquivos depois.
--   tipo is null     -> a propria pasta (projeto, licitacao...), identificada por obra_id ou pasta
--   tipo not null    -> subpasta (tipo) dentro da pasta identificada por obra_id ou pasta
create table if not exists arquivo_pastas (
  id uuid primary key default gen_random_uuid(),
  area text not null check (area in ('obra', 'licitacao', 'empresa', 'pessoal')),
  obra_id uuid references obras(id) on delete cascade,
  pasta text,
  tipo text,
  created_at timestamptz not null default now()
);

create unique index if not exists arquivo_pastas_unica_idx
  on arquivo_pastas (area, coalesce(obra_id::text, ''), lower(coalesce(pasta, '')), lower(coalesce(tipo, '')));

alter table arquivo_pastas enable row level security;

create policy "authenticated full access" on arquivo_pastas
  for all to authenticated using (true) with check (true);
