alter table public.usuarios_whatsapp
  add column if not exists limitar_obras boolean not null default false;

create table if not exists public.usuarios_whatsapp_obras (
  telefone text not null references public.usuarios_whatsapp(telefone) on delete cascade,
  obra_id uuid not null references public.obras(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (telefone, obra_id)
);

create index if not exists usuarios_whatsapp_obras_obra_id_idx
  on public.usuarios_whatsapp_obras(obra_id);

alter table public.usuarios_whatsapp_obras enable row level security;

create policy "authenticated full access" on public.usuarios_whatsapp_obras
  for all to authenticated using (true) with check (true);

grant select, insert, update, delete on public.usuarios_whatsapp_obras to authenticated;
