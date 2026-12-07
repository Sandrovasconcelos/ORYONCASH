revoke all on table public.portal_clientes, public.portal_cliente_obras, public.portal_documentos, public.portal_revisoes from public, anon, authenticated;
grant select, insert, update, delete on table public.portal_clientes, public.portal_cliente_obras to authenticated;
grant select on table public.portal_documentos, public.portal_revisoes to authenticated;
