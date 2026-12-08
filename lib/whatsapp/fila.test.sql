-- Teste isolado de contrato: executar depois da migração num PG de testes.
-- Os eventos sintéticos nunca chegam à Meta; a transação sempre reverte.
begin;
do $$
declare
  tel text := 'teste-' || gen_random_uuid();
  um text := gen_random_uuid()::text; dois text := gen_random_uuid()::text;
  tres text := gen_random_uuid()::text; a uuid := gen_random_uuid(); b uuid := gen_random_uuid();
  r jsonb; msgs jsonb;
begin
  msgs := jsonb_build_array(jsonb_build_object('id',um,'from',tel),jsonb_build_object('id',dois,'from',tel));
  perform public.whatsapp_fila_enfileirar(msgs);
  perform public.whatsapp_fila_enfileirar(msgs);
  r := public.whatsapp_fila_reservar(tel,array[dois],a);
  assert r->'mensagem'->>'id'=um, 'FIFO';
  assert public.whatsapp_fila_reservar(tel,array[dois],b)->>'estado'='ocupada', 'lease ativo';
  update public.whatsapp_fila set vence_em=clock_timestamp()-interval '1 minute' where wamid=um;
  r:=public.whatsapp_fila_reservar(tel,array[dois],b);
  assert r->'mensagem'->>'id'=um, 'lease sem efeito externo retomado';
  begin
    perform public.whatsapp_fila_iniciar(um,a);
    raise exception 'fence ausente' using errcode='P0400';
  exception when raise_exception then null;
  end;
  assert public.whatsapp_fila_iniciar(um,b);
  perform public.whatsapp_fila_finalizar(um,b,'concluida');
  r:=public.whatsapp_fila_reservar(tel,array[dois],a);
  assert r->'mensagem'->>'id'=dois;
  assert public.whatsapp_fila_iniciar(dois,a);
  update public.whatsapp_fila set vence_em=clock_timestamp()-interval '1 minute' where wamid=dois;
  assert public.whatsapp_fila_reservar(tel,array[dois],b)->>'estado'='incerta', 'sem replay de efeito ambíguo';
  perform public.whatsapp_fila_enfileirar(msgs);
  assert public.whatsapp_fila_reservar(tel,array[um],a)->>'estado'='fim';
  assert public.whatsapp_fila_reservar(tel,array[dois],a)->>'estado'='incerta';
  perform public.whatsapp_fila_enfileirar(jsonb_build_array(jsonb_build_object('id',tres,'from',tel)));
  r:=public.whatsapp_fila_reservar(tel,array[tres],b);
  assert r->'mensagem'->>'id'=tres, 'mensagem posterior desbloqueada';
  perform public.whatsapp_fila_finalizar(tres,b,'concluida');
  assert (select count(*)=1 from public.whatsapp_fila where telefone=tel);
  assert (select count(*)=3 from public.whatsapp_mensagens_processadas where wamid in(um,dois,tres));
  assert not has_function_privilege('authenticated','public.whatsapp_fila_enfileirar(jsonb)','EXECUTE');
  assert not has_function_privilege('anon','public.whatsapp_fila_iniciar(text,uuid)','EXECUTE');
end $$;
rollback;
