-- Estado (UF) e Especialidade
alter table public.casos add column if not exists uf text;
alter table public.casos add column if not exists especialidade text;
alter table public.casos add constraint casos_uf_check check (uf is null or uf ~ '^[A-Z]{2}$');

-- Preenche o estado dos casos existentes a partir do texto da filial (sem gerar histórico)
alter table public.casos disable trigger user;
update public.casos set uf = upper(substring(filial from '-\s*([A-Za-z]{2})\M'))
  where uf is null and filial ~ '-\s*[A-Za-z]{2}\M';
update public.casos set uf = 'AM' where uf is null and filial ilike 'Manaus%';
update public.casos set uf = 'PE' where uf is null and filial ilike 'Recife%';
update public.casos set uf = 'BA' where uf is null and filial ilike 'Salvador%';
update public.casos set uf = 'RS' where uf is null and filial ilike '%Porto Alegre%';
alter table public.casos enable trigger user;

create or replace function public.casos_historico()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  campos text[] := '{}';
  quem   text := public.nome_atual();
begin
  if tg_op = 'INSERT' then
    insert into public.eventos (caso_id, tipo, texto, autor_id, autor_nome)
    values (new.id, 'criacao', 'Caso incluído', auth.uid(), quem);
    return new;
  end if;
  if new.etapa is distinct from old.etapa then
    insert into public.eventos (caso_id, tipo, de, para, autor_id, autor_nome)
    values (new.id, 'etapa', old.etapa, new.etapa, auth.uid(), quem);
  end if;
  if new.pauta is distinct from old.pauta then
    insert into public.eventos (caso_id, tipo, de, para, autor_id, autor_nome)
    values (new.id, 'pauta', old.pauta::text, new.pauta::text, auth.uid(), quem);
  end if;
  if new.deliberacao is distinct from old.deliberacao and coalesce(trim(new.deliberacao), '') <> '' then
    insert into public.eventos (caso_id, tipo, texto, autor_id, autor_nome)
    values (new.id, 'deliberacao', new.deliberacao, auth.uid(), quem);
  end if;
  if new.resolucao is distinct from old.resolucao and coalesce(trim(new.resolucao), '') <> '' then
    insert into public.eventos (caso_id, tipo, texto, autor_id, autor_nome)
    values (new.id, 'resolucao', new.resolucao, auth.uid(), quem);
  end if;
  if new.nome           is distinct from old.nome           then campos := array_append(campos, 'Beneficiário'::text); end if;
  if new.carteira       is distinct from old.carteira       then campos := array_append(campos, 'Carteira'::text); end if;
  if new.idade          is distinct from old.idade          then campos := array_append(campos, 'Idade'::text); end if;
  if new.filial         is distinct from old.filial         then campos := array_append(campos, 'Filial'::text); end if;
  if new.uf             is distinct from old.uf             then campos := array_append(campos, 'Estado'::text); end if;
  if new.plano          is distinct from old.plano          then campos := array_append(campos, 'Plano'::text); end if;
  if new.contrato       is distinct from old.contrato       then campos := array_append(campos, 'Contrato'::text); end if;
  if new.qtd_vidas      is distinct from old.qtd_vidas      then campos := array_append(campos, 'Qtd. vidas'::text); end if;
  if new.sinistralidade is distinct from old.sinistralidade then campos := array_append(campos, 'Sinistralidade'::text); end if;
  if new.origem         is distinct from old.origem         then campos := array_append(campos, 'Origem'::text); end if;
  if new.solicitacao    is distinct from old.solicitacao    then campos := array_append(campos, 'Solicitação'::text); end if;
  if new.especialidade  is distinct from old.especialidade  then campos := array_append(campos, 'Especialidade'::text); end if;
  if new.contexto       is distinct from old.contexto       then campos := array_append(campos, 'Contexto clínico'::text); end if;
  if new.custo_sol      is distinct from old.custo_sol      then campos := array_append(campos, 'Custo solicitado'::text); end if;
  if new.base_custo     is distinct from old.base_custo     then campos := array_append(campos, 'Base do custo'::text); end if;
  if new.alternativa    is distinct from old.alternativa    then campos := array_append(campos, 'Alternativa'::text); end if;
  if new.custo_alt      is distinct from old.custo_alt      then campos := array_append(campos, 'Custo alternativa'::text); end if;
  if new.tratativa      is distinct from old.tratativa      then campos := array_append(campos, 'Resumo da tratativa'::text); end if;
  if new.desfecho       is distinct from old.desfecho       then campos := array_append(campos, 'Desfecho'::text); end if;
  if new.sugestao       is distinct from old.sugestao       then campos := array_append(campos, 'Sugestão Fid'::text); end if;
  if array_length(campos, 1) > 0 then
    insert into public.eventos (caso_id, tipo, texto, autor_id, autor_nome)
    values (new.id, 'edicao', 'Alterou: ' || array_to_string(campos, ', '), auth.uid(), quem);
  end if;
  return new;
end $$;
