-- Um pagamento real, várias notas, um lançamento por item. O arquivo no
-- Storage não é copiado; despesa_comprovantes continua sendo o vínculo que
-- os visualizadores e relatórios existentes entendem.
create table public.whatsapp_lotes_pagamento (
  id uuid primary key default gen_random_uuid(),
  obra_id uuid not null references public.obras(id),
  conta_bancaria_id uuid not null references public.contas_bancarias(id),
  valor_pago numeric(14,2) not null check (valor_pago > 0),
  valor_notas numeric(14,2) not null check (valor_notas > 0),
  data_pagamento date not null,
  motivo_diferenca text,
  assinatura text not null,
  criado_em timestamptz not null default now(),
  check (valor_pago = valor_notas or nullif(btrim(motivo_diferenca), '') is not null)
);
create table public.whatsapp_lote_documentos (
  hash text primary key check(hash ~ '^[0-9a-f]{64}$'),
  lote_id uuid not null references public.whatsapp_lotes_pagamento(id),
  tipo text not null check (tipo in ('documento_cobranca', 'comprovante_pagamento')),
  storage_bucket text not null,
  storage_path text not null,
  numero_documento text,
  valor numeric(14,2) not null check(valor > 0),
  data date not null,
  unique(storage_bucket, storage_path)
);
create index whatsapp_lote_documentos_lote on public.whatsapp_lote_documentos(lote_id);
create unique index whatsapp_lote_um_pagamento on public.whatsapp_lote_documentos(lote_id)
  where tipo='comprovante_pagamento';
alter table public.despesas add column lote_pagamento_id uuid references public.whatsapp_lotes_pagamento(id);
create index despesas_lote_pagamento on public.despesas(lote_pagamento_id) where lote_pagamento_id is not null;
create index whatsapp_lote_conta_data on public.whatsapp_lotes_pagamento(conta_bancaria_id,data_pagamento);

-- A unicidade vale para o pagamento, não apenas para o item escolhido.
-- O índice é arbitrado pelo PostgreSQL inclusive entre transações concorrentes.
alter table public.extrato_transacoes add column lote_pagamento_id uuid references public.whatsapp_lotes_pagamento(id);
create unique index extrato_debito_unico_por_lote on public.extrato_transacoes(lote_pagamento_id)
  where lote_pagamento_id is not null and tipo='debito' and status='conciliado';
create function public.derivar_lote_do_debito() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  new.lote_pagamento_id := null;
  if new.tipo='debito' and new.status='conciliado' and new.despesa_id is not null then
    select d.lote_pagamento_id into strict new.lote_pagamento_id from public.despesas d where d.id=new.despesa_id;
  end if;
  return new;
end $$;
revoke all on function public.derivar_lote_do_debito() from public, anon, authenticated;
create trigger derivar_lote_do_debito before insert or update of tipo,status,despesa_id,lote_pagamento_id
  on public.extrato_transacoes for each row execute function public.derivar_lote_do_debito();

-- Uma edição de despesa não cria, remove nem redireciona a origem de um item
-- já contabilizado. Editar campos financeiros ou enviar à lixeira segue possível.
create function public.manter_lote_da_despesa() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if tg_op='INSERT' then
    if new.lote_pagamento_id is not null and current_user in ('anon','authenticated') then
      raise exception 'O vínculo com o lote só pode ser criado pelo registro conjunto.';
    end if;
  elsif old.lote_pagamento_id is distinct from new.lote_pagamento_id then
    raise exception 'Não é possível trocar o pagamento conjunto de um item já lançado.';
  end if;
  return new;
end $$;
revoke all on function public.manter_lote_da_despesa() from public, anon, authenticated;
create trigger manter_lote_da_despesa before insert or update of lote_pagamento_id on public.despesas
  for each row execute function public.manter_lote_da_despesa();

alter table public.whatsapp_lotes_pagamento enable row level security;
alter table public.whatsapp_lote_documentos enable row level security;
revoke all on public.whatsapp_lotes_pagamento,public.whatsapp_lote_documentos from public,anon,authenticated;
grant select,insert on public.whatsapp_lotes_pagamento,public.whatsapp_lote_documentos to service_role;

create function public.registrar_lote_notas_whatsapp(p jsonb) returns uuid[]
language plpgsql security invoker set search_path = '' as $$
declare
  notas jsonb := p->'notas'; pagamento jsonb := p->'pagamento'; arq_pag jsonb := pagamento->'arquivo';
  nota jsonb; arq jsonb; item jsonb; doc jsonb; tipo text;
  obra uuid := (p->>'obraId')::uuid; conta uuid := (p->>'contaBancariaId')::uuid;
  telefone text := p->>'criadoPorTelefone'; autor text := p->>'criadoPorNome';
  pago numeric := (pagamento->>'valor')::numeric; total numeric; soma_itens numeric;
  motivo text := nullif(btrim(p->>'motivoDiferenca'),''); assinatura_in text;
  assinatura_existente text; num_docs integer; lote uuid; desp uuid; ids uuid[] := '{}'; h text;
  material uuid; material_nome text; eh_material boolean;
begin
  if jsonb_typeof(notas) is distinct from 'array' or jsonb_array_length(notas) not between 2 and 20
     or telefone is null or telefone !~ '^[0-9]{7,16}$' then
    raise exception 'Confira o telefone e as notas do lote.';
  end if;
  -- O webhook já autenticou o remetente, inclusive os formatos equivalentes
  -- de número autorizados. A RPC nunca é oferecida a clientes ou ao navegador.
  if jsonb_typeof(pagamento->'valor') is distinct from 'number' or pago<=0 or round(pago,2)<>pago or (pagamento->>'data')::date is null then
    raise exception 'Confira o valor e a data do pagamento.';
  end if;
  -- Ordem determinística evita deadlock para lotes parcialmente sobrepostos.
  -- Uma repetição com os mesmos bytes, mesmo com nova URI/mediaId, não cria despesas.
  for arq in select value->'arquivo' from jsonb_array_elements(notas || jsonb_build_array(pagamento))
      order by value->'arquivo'->>'hash' loop
    h := arq->>'hash';
    if h is null or h !~ '^[0-9a-f]{64}$' or (arq->>'bucket') is distinct from 'comprovantes'
       or nullif(arq->>'path','') is null or nullif(arq->>'mimeType','') is null then
      raise exception 'Referência de documento inválida.';
    end if;
    perform pg_advisory_xact_lock(hashtextextended(h, 0));
  end loop;
  select count(distinct value->'arquivo'->>'hash') into num_docs from jsonb_array_elements(notas || jsonb_build_array(pagamento));
  if num_docs<>jsonb_array_length(notas)+1 then raise exception using errcode='P4201',message='Documento repetido no lote.'; end if;
  select sum((value->>'valor')::numeric) into total from jsonb_array_elements(notas);
  if total is null or (pago<>total and motivo is null) then raise exception 'Explique a diferença entre pagamento e notas antes de confirmar.'; end if;

  select encode(sha256(convert_to(jsonb_build_array(obra, conta, telefone, pago, (pagamento->>'data')::date,
      arq_pag->>'hash', motivo, jsonb_agg((value-'arquivo') || jsonb_build_object('hash', value->'arquivo'->>'hash')
      order by value->'arquivo'->>'hash'))::text, 'UTF8')),'hex') into assinatura_in from jsonb_array_elements(notas);
  select l.id,l.assinatura into lote,assinatura_existente from public.whatsapp_lote_documentos d
    join public.whatsapp_lotes_pagamento l on l.id=d.lote_id where d.hash=arq_pag->>'hash';
  if found and assinatura_existente=assinatura_in then
    return array(select id from public.despesas where lote_pagamento_id=lote order by id);
  end if;
  perform 1 from public.obras where id=obra and deleted_at is null and status='ativa' for share;
  if not found then raise exception 'Selecione uma obra ativa.'; end if;
  perform 1 from public.contas_bancarias where id=conta and deleted_at is null for share;
  if not found then raise exception 'Selecione uma conta bancária ativa.'; end if;
  for arq in select value->'arquivo' from jsonb_array_elements(notas || jsonb_build_array(pagamento)) loop
    if exists(select 1 from public.whatsapp_lote_documentos d where d.hash=arq->>'hash')
       or exists(select 1 from public.despesa_comprovantes c where
          (c.storage_bucket=arq->>'bucket' and c.storage_path=arq->>'path') or c.whatsapp_media_id=arq->>'mediaId') then
      raise exception using errcode='P4201', message='Documento já registrado. Revise o lançamento anterior.';
    end if;
  end loop;

  insert into public.whatsapp_lotes_pagamento(obra_id, conta_bancaria_id, valor_pago, valor_notas, data_pagamento, motivo_diferenca, assinatura)
    values(obra, conta, pago,total,(pagamento->>'data')::date,motivo,assinatura_in) returning id into lote;
  for doc in select value from jsonb_array_elements(notas || jsonb_build_array(pagamento)) loop
    arq:=doc->'arquivo';
    tipo:=case when arq->>'hash'=arq_pag->>'hash' then 'comprovante_pagamento' else 'documento_cobranca' end;
    insert into public.whatsapp_lote_documentos(hash,lote_id,tipo,storage_bucket,storage_path,numero_documento,valor,data)
      values(arq->>'hash',lote,tipo,arq->>'bucket',arq->>'path',arq->>'numeroDocumento',(doc->>'valor')::numeric,(doc->>'data')::date);
  end loop;
  -- Um lote pode trazer os mesmos insumos em ordens diferentes. Reservar
  -- os nomes em ordem fixa evita duplicata por caixa e deadlock entre lotes.
  for material_nome in select distinct lower(btrim(i->>'descricao')) as nome
    from jsonb_array_elements(notas) n cross join lateral jsonb_array_elements(n->'itens') i
    join public.categorias c on c.id=(i->>'categoriaId')::uuid
    where lower(btrim(c.nome))='material' and i->>'materialId' is null order by nome loop
    perform pg_advisory_xact_lock(hashtextextended('material:'||material_nome,0));
  end loop;
  for nota in select value from jsonb_array_elements(notas) loop
    perform 1 from public.fornecedores where id=(nota->>'fornecedorId')::uuid and deleted_at is null for share;
    if not found then raise exception 'Selecione o fornecedor ativo da nota.'; end if;
    if jsonb_typeof(nota->'valor') is distinct from 'number' or (nota->>'valor')::numeric<>round((nota->>'valor')::numeric,2) then
      raise exception 'Total da nota inválido.';
    end if;
    if jsonb_typeof(nota->'itens') is distinct from 'array' or jsonb_array_length(nota->'itens') not between 1 and 300 then
      raise exception 'A nota precisa de itens.';
    end if;
    select sum((value->>'valorTotal')::numeric) into soma_itens from jsonb_array_elements(nota->'itens');
    -- Respeita descontos/acréscimos explícitos da nota, sem criar item sintético.
    if soma_itens-coalesce((nota->'arquivo'->>'valorDesconto')::numeric,0)<>(nota->>'valor')::numeric then
      raise exception 'Os itens e o ajuste da nota não conferem com seu total.';
    end if;
    for item in select value from jsonb_array_elements(nota->'itens') loop
      if nullif(btrim(item->>'descricao'),'') is null or jsonb_typeof(item->'valorTotal') is distinct from 'number'
        or (item->>'valorTotal')::numeric<=0 or (item->>'valorTotal')::numeric<>round((item->>'valorTotal')::numeric,2)
        or ((item->>'materialId') is not null and not exists(select 1 from public.materiais where id=(item->>'materialId')::uuid and deleted_at is null))
        or not exists(select 1 from public.categorias where id=(item->>'categoriaId')::uuid and deleted_at is null)
        or (item->>'etapaId' is not null and not exists(select 1 from public.etapas where id=(item->>'etapaId')::uuid
          and deleted_at is null and (obra_id=obra or obra_id is null))) then
        raise exception 'Item ou classificação inválida para esta obra.';
      end if;
      material:=(item->>'materialId')::uuid;
      select lower(btrim(c.nome))='material' into eh_material from public.categorias c where c.id=(item->>'categoriaId')::uuid;
      if not eh_material then material:=null;
      elsif material is null then
        material_nome:=btrim(item->>'descricao');
        select m.id into material from public.materiais m where lower(btrim(m.nome))=lower(material_nome)
          and m.deleted_at is null order by m.id limit 1;
        if material is null then
          insert into public.materiais(nome,categoria_id) values(material_nome,(item->>'categoriaId')::uuid)
            on conflict(nome) do nothing returning id into material;
          if material is null then
            select m.id into material from public.materiais m where m.nome=material_nome and m.deleted_at is null;
            if material is null then raise exception 'Material arquivado com este nome. Revise o cadastro.'; end if;
          end if;
        end if;
      end if;
      insert into public.despesas(obra_id,categoria_id,etapa_id,material_id,fornecedor_id,conta_bancaria_id,descricao,
        valor,quantidade,valor_unitario,data,origem,criado_por_telefone,criado_por_nome,lote_pagamento_id)
      values(obra,(item->>'categoriaId')::uuid,(item->>'etapaId')::uuid,material,
        (nota->>'fornecedorId')::uuid,conta,item->>'descricao',(item->>'valorTotal')::numeric,(item->>'quantidade')::numeric,
        (item->>'valorUnitario')::numeric,(nota->>'data')::date,'whatsapp',telefone,autor,lote) returning id into desp;
      insert into public.despesa_comprovantes(despesa_id,tipo_documento,whatsapp_media_id,storage_bucket,storage_path,mime_type,nome_arquivo,
        numero_documento,conta_origem_banco,conta_origem_titular,conta_origem_documento,conta_origem_agencia,conta_origem_numero,
        metodo_pagamento,valor_desconto,valor_itens_original,origem)
      select desp, case when a->>'hash'=arq_pag->>'hash' then 'comprovante_pagamento' else 'documento_cobranca' end,
        a->>'mediaId',a->>'bucket',a->>'path',a->>'mimeType',a->>'nomeArquivo',a->>'numeroDocumento',a->>'contaOrigemBanco',
        a->>'contaOrigemTitular',a->>'contaOrigemDocumento',a->>'contaOrigemAgencia',a->>'contaOrigemNumero',a->>'metodoPagamento',
        (a->>'valorDesconto')::numeric,case when a->>'valorDesconto' is not null then soma_itens end,'whatsapp'
      from jsonb_array_elements(jsonb_build_array(nota->'arquivo',arq_pag)) a;
      insert into public.atividades(tipo,entidade,entidade_id,origem,autor_telefone,autor_nome,resumo,dados_depois)
        values('criacao','despesa',desp,'whatsapp',telefone,autor,'Item de nota registrado em pagamento conjunto: '||(item->>'descricao'),
          jsonb_build_object('lote_id',lote,'valor',item->'valorTotal'));
      ids:=array_append(ids,desp);
    end loop;
  end loop;
  return array(select unnest(ids) order by 1);
end $$;
revoke all on function public.registrar_lote_notas_whatsapp(jsonb) from public,anon,authenticated;
grant execute on function public.registrar_lote_notas_whatsapp(jsonb) to service_role;
