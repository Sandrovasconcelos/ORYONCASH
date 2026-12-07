begin;
create table public.portal_modelos_alinhamento (
 obra_id uuid not null references public.obras on delete restrict,
 modelo_id text not null check(length(modelo_id) between 1 and 1000),
 transformacao jsonb not null,
 primary key(obra_id,modelo_id)
);
create table public.portal_elemento_documentos (
 obra_id uuid not null references public.obras on delete restrict,
 elemento text not null check(length(elemento) between 1 and 1500),
 revisao_id uuid not null references public.portal_revisoes on delete restrict,
 primary key(obra_id,elemento,revisao_id)
);
create index portal_elemento_documentos_revisao on public.portal_elemento_documentos(revisao_id);
alter table public.portal_modelos_alinhamento enable row level security;
alter table public.portal_elemento_documentos enable row level security;
revoke all on public.portal_modelos_alinhamento,public.portal_elemento_documentos from public,anon,authenticated;
grant all on public.portal_modelos_alinhamento,public.portal_elemento_documentos to service_role;
create function portal_privado.validar_documento_elemento() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.portal_revisoes r join public.portal_documentos d on d.id=r.documento_id where r.id=new.revisao_id and d.obra_id=new.obra_id) then raise exception 'Documento de outra obra'; end if;
 return new;
end $$;
revoke all on function portal_privado.validar_documento_elemento() from public,anon,authenticated;
create trigger validar_documento_elemento before insert or update on public.portal_elemento_documentos for each row execute function portal_privado.validar_documento_elemento();
commit;
