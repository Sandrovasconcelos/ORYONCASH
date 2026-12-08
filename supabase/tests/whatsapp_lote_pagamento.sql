-- Rodar com psql -v ON_ERROR_STOP=1 somente em PostgreSQL de teste migrado.
begin;
do $$
declare
  o uuid; c uuid; c_material uuid; mat_existente uuid; nome_a text:='Material de teste '||gen_random_uuid(); nome_b text:='Material novo '||gen_random_uuid();
  conta uuid; fornecedor uuid; fornecedor_b uuid; inativo uuid; outra_obra uuid; etapa uuid; p jsonb; n jsonb; a jsonb;
  ids uuid[]; repeticao uuid[]; l uuid; q jsonb; extrato uuid; debito uuid;
begin
  insert into public.obras(nome) values ('Teste lote '||gen_random_uuid()) returning id into o;
  insert into public.categorias(nome) values ('Teste lote '||gen_random_uuid()) returning id into c;
  insert into public.categorias(nome) values('Material') on conflict(nome) do update set nome=excluded.nome returning id into c_material;
  insert into public.materiais(nome,categoria_id) values(nome_a,c_material) returning id into mat_existente;
  insert into public.contas_bancarias(nome) values ('Conta fictícia') returning id into conta;
  insert into public.fornecedores(nome) values ('Fornecedor de teste') returning id into fornecedor;
  insert into public.fornecedores(nome) values ('Segundo fornecedor') returning id into fornecedor_b;
  insert into public.fornecedores(nome,deleted_at) values ('Inativo de teste',now()) returning id into inativo;
  insert into public.obras(nome) values ('Outra obra de teste') returning id into outra_obra;
  insert into public.etapas(nome,obra_id) values ('Etapa de outra obra',outra_obra) returning id into etapa;
  a:=jsonb_build_object('hash',repeat('a',64),'bucket','comprovantes','path','teste/nota-a','mimeType','application/pdf');
  n:=jsonb_build_object('fornecedorId',fornecedor,'data','2026-12-01','valor',10,'arquivo',a,
    'itens',jsonb_build_array(jsonb_build_object('descricao','Item fictício','valorTotal',10,'categoriaId',c)));
  p:=jsonb_build_object('obraId',o,'contaBancariaId',conta,'criadoPorTelefone','5500000000000','notas',
    jsonb_build_array(n, n||jsonb_build_object('fornecedorId',fornecedor_b,'itens',jsonb_build_array(
      jsonb_build_object('descricao',upper(nome_a),'valorTotal',4,'categoriaId',c_material),
      jsonb_build_object('descricao',nome_b,'valorTotal',6,'categoriaId',c_material)),
      'arquivo',a||jsonb_build_object('hash',repeat('b',64),'path','teste/nota-b'))),
    'pagamento',jsonb_build_object('valor',20,'data','2026-12-02','arquivo',a||jsonb_build_object('hash',repeat('c',64),'path','teste/pix')));
  if has_function_privilege('authenticated','public.registrar_lote_notas_whatsapp(jsonb)','execute') then raise exception 'RPC não pode ser chamada pelo navegador'; end if;
  for q in select * from (values
    (p-'contaBancariaId'),(jsonb_set(p,'{contaBancariaId}',to_jsonb(gen_random_uuid()))),
    (p#-'{notas,1,fornecedorId}'),(jsonb_set(p,'{notas,1,fornecedorId}',to_jsonb(inativo))),
    (p#-'{notas,1,itens,0,valorTotal}'),(jsonb_set(p,'{notas,1,itens,0,etapaId}',to_jsonb(etapa)))) t(doc) loop
    begin
      perform public.registrar_lote_notas_whatsapp(q); raise exception 'Teste: lote inválido aceito' using errcode='XX000';
    exception when raise_exception then null; end;
  end loop;
  q:=jsonb_set(p,'{notas,1,itens,0,categoriaId}',to_jsonb(gen_random_uuid()));
  begin
    perform public.registrar_lote_notas_whatsapp(q); raise exception 'Teste: item inválido aceito' using errcode='XX000';
  exception when raise_exception then null; end;
  if exists(select 1 from public.despesas where obra_id=o)
     or exists(select 1 from public.whatsapp_lotes_pagamento where obra_id=o) then raise exception 'Escrita parcial após falha'; end if;
  q:=jsonb_set(p,'{pagamento,valor}','19');
  begin
    perform public.registrar_lote_notas_whatsapp(q); raise exception 'Teste: divergência sem justificativa aceita' using errcode='XX000';
  exception when raise_exception then null; end;
  p:=q||jsonb_build_object('motivoDiferenca','Desconto no Pix confirmado');
  ids:=public.registrar_lote_notas_whatsapp(p);
  repeticao:=public.registrar_lote_notas_whatsapp(jsonb_set(p,'{notas}',jsonb_build_array(p->'notas'->1,p->'notas'->0)));
  if cardinality(ids)<>3 or repeticao<>ids then raise exception 'Retry não idempotente'; end if;
  select lote_pagamento_id into strict l from public.despesas where id=ids[1];
  if (select count(*) from public.despesas where lote_pagamento_id=l)<>3 or
    not exists(select 1 from public.despesas where lote_pagamento_id=l and valor=4 and material_id=mat_existente) or
    not exists(select 1 from public.despesas d join public.materiais m on d.material_id=m.id
        where lote_pagamento_id=l and valor=6 and m.nome=nome_b and m.categoria_id=c_material) or
    (select count(*) from public.materiais where lower(nome)=lower(nome_a) or nome=nome_b)<>2 or
    exists(select 1 from public.despesas where lote_pagamento_id=l and categoria_id=c and material_id is not null) or
    (select count(*) from public.whatsapp_lote_documentos where lote_id=l)<>3 or
    (select count(*) from public.despesa_comprovantes where despesa_id=any(ids))<>6 or
    (select count(distinct storage_path) from public.despesa_comprovantes where despesa_id=any(ids) and tipo_documento='comprovante_pagamento')<>1 or
    (select count(*) from public.despesas d join public.despesa_comprovantes c on c.despesa_id=d.id
      where d.lote_pagamento_id=l and d.fornecedor_id=fornecedor_b and c.storage_path='teste/nota-b')<>2 or
    (select count(*) from public.atividades where entidade_id=any(ids))<>3 or
    not exists(select from public.whatsapp_lotes_pagamento where id=l and valor_pago=19 and valor_notas=20 and motivo_diferenca is not null)
  then raise exception 'Quantidade de documentos, despesas, vínculos, auditoria ou valores incorreta'; end if;
  q:=jsonb_set(jsonb_set(p,'{pagamento,arquivo,hash}',to_jsonb(repeat('d',64))),'{pagamento,arquivo,path}','"teste/segundo-pix"');
  begin
    perform public.registrar_lote_notas_whatsapp(q); raise exception 'Teste: reaproveitou nota em outro lote' using errcode='XX000';
  exception when sqlstate 'P4201' then null; end;
  insert into public.extratos_bancarios(conta_bancaria_id,storage_path) values(conta,'teste/extrato') returning id into extrato;
  insert into public.extrato_transacoes(extrato_id,data,valor,tipo,status,despesa_id)
    values(extrato,'2026-12-02',19,'debito','conciliado',ids[1]) returning id into debito;
  begin
    insert into public.extrato_transacoes(extrato_id,data,valor,tipo,status,despesa_id)
      values(extrato,'2026-12-03',19,'debito','conciliado',ids[2]);
    raise exception 'Dois débitos foram conciliados com o mesmo pagamento.';
  exception when unique_violation then null; end;
  update public.extrato_transacoes set status='pendente',despesa_id=null where id=debito;
  insert into public.extrato_transacoes(extrato_id,data,valor,tipo,status,despesa_id)
    values(extrato,'2026-12-03',19,'debito','conciliado',ids[2]);
  if (select count(*) from public.extrato_transacoes where lote_pagamento_id=l)<>1 then
    raise exception 'O desfazer não liberou o vínculo de conciliação.'; end if;
end $$;
rollback;
