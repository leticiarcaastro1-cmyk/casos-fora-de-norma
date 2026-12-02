-- =====================================================================
-- Fidelização Médica · Casos Fora de Norma
-- Rode este arquivo inteiro UMA vez no Supabase: SQL Editor → New query → Run.
-- Pode rodar de novo sem perder dados (é idempotente).
-- =====================================================================


-- ---------------------------------------------------------------------
-- Quem pode entrar: só e-mails desta lista enxergam e alteram os casos.
-- Mesmo que alguém crie uma conta, sem estar aqui não vê nada.
-- ---------------------------------------------------------------------
create table if not exists public.emails_autorizados (
  email      text primary key,
  criado_em  timestamptz not null default now()
);

create table if not exists public.perfis (
  id         uuid primary key references auth.users on delete cascade,
  email      text,
  nome       text,
  criado_em  timestamptz not null default now()
);

create or replace function public.tem_acesso() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.emails_autorizados e
    where lower(e.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke all on function public.tem_acesso() from public;
grant execute on function public.tem_acesso() to authenticated;

create or replace function public.nome_atual() returns text
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select nullif(trim(p.nome), '') from public.perfis p where p.id = auth.uid()),
    auth.jwt() ->> 'email',
    'Sistema'
  );
$$;

create or replace function public.novo_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfis (id, email, nome)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'nome', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.novo_perfil();

insert into public.perfis (id, email, nome)
select u.id, u.email, split_part(u.email, '@', 1) from auth.users u
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- Casos
-- ---------------------------------------------------------------------
create table if not exists public.casos (
  id              uuid primary key default gen_random_uuid(),
  pauta           date,
  etapa           text not null default 'nova'
                  check (etapa in ('nova','tratativa','aguardando','pauta','deliberado')),
  nome            text not null,
  carteira        text,
  idade           int,
  filial          text,
  plano           text,
  contrato        text,
  origem          text,
  solicitacao     text,
  contexto        text,
  custo_sol       numeric(14,2),
  base_custo      text,
  alternativa     text,
  custo_alt       numeric(14,2),
  tratativa       text,
  desfecho        text,
  sugestao        text,
  deliberacao     text,
  data_resolucao  date,
  created_at      timestamptz not null default now(),
  created_by      uuid default auth.uid(),
  updated_at      timestamptz not null default now(),
  updated_by      uuid,
  updated_by_nome text
);
create index if not exists casos_pauta_idx on public.casos (pauta);
create index if not exists casos_etapa_idx on public.casos (etapa);

-- ---------------------------------------------------------------------
-- Histórico (linha do tempo de cada caso)
-- ---------------------------------------------------------------------
create table if not exists public.eventos (
  id          uuid primary key default gen_random_uuid(),
  caso_id     uuid not null references public.casos on delete cascade,
  tipo        text not null check (tipo in ('criacao','nota','etapa','deliberacao','edicao','pauta')),
  texto       text,
  de          text,
  para        text,
  autor_id    uuid,
  autor_nome  text,
  created_at  timestamptz not null default now()
);
create index if not exists eventos_caso_idx on public.eventos (caso_id, created_at desc);

-- ---------------------------------------------------------------------
-- Reunião de pauta ao vivo (uma linha só: quem conduz e em qual caso está)
-- ---------------------------------------------------------------------
create table if not exists public.pauta_sessao (
  id             int primary key default 1 check (id = 1),
  ativa          boolean not null default false,
  pauta          date,
  caso_id        uuid references public.casos on delete set null,
  condutor_id    uuid,
  condutor_nome  text,
  updated_at     timestamptz not null default now()
);
insert into public.pauta_sessao (id) values (1) on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- Regras automáticas
-- ---------------------------------------------------------------------
create or replace function public.casos_antes() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  new.updated_by_nome := public.nome_atual();
  if tg_op = 'INSERT' then
    if new.etapa = 'deliberado' and new.data_resolucao is null then
      new.data_resolucao := current_date;
    end if;
  else
    if new.etapa = 'deliberado' and old.etapa <> 'deliberado' then
      new.data_resolucao := current_date;
    elsif new.etapa <> 'deliberado' and old.etapa = 'deliberado' then
      new.data_resolucao := null;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists casos_antes on public.casos;
create trigger casos_antes before insert or update on public.casos
  for each row execute function public.casos_antes();

create or replace function public.casos_historico() returns trigger
language plpgsql security definer set search_path = public as $$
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

  if new.nome        is distinct from old.nome        then campos := array_append(campos, 'Beneficiário'::text); end if;
  if new.carteira    is distinct from old.carteira    then campos := array_append(campos, 'Carteira'::text); end if;
  if new.idade       is distinct from old.idade       then campos := array_append(campos, 'Idade'::text); end if;
  if new.filial      is distinct from old.filial      then campos := array_append(campos, 'Filial'::text); end if;
  if new.plano       is distinct from old.plano       then campos := array_append(campos, 'Plano'::text); end if;
  if new.contrato    is distinct from old.contrato    then campos := array_append(campos, 'Contrato'::text); end if;
  if new.origem      is distinct from old.origem      then campos := array_append(campos, 'Origem'::text); end if;
  if new.solicitacao is distinct from old.solicitacao then campos := array_append(campos, 'Solicitação'::text); end if;
  if new.contexto    is distinct from old.contexto    then campos := array_append(campos, 'Contexto clínico'::text); end if;
  if new.custo_sol   is distinct from old.custo_sol   then campos := array_append(campos, 'Custo solicitado'::text); end if;
  if new.base_custo  is distinct from old.base_custo  then campos := array_append(campos, 'Base do custo'::text); end if;
  if new.alternativa is distinct from old.alternativa then campos := array_append(campos, 'Alternativa'::text); end if;
  if new.custo_alt   is distinct from old.custo_alt   then campos := array_append(campos, 'Custo alternativa'::text); end if;
  if new.tratativa   is distinct from old.tratativa   then campos := array_append(campos, 'Resumo da tratativa'::text); end if;
  if new.desfecho    is distinct from old.desfecho    then campos := array_append(campos, 'Desfecho'::text); end if;
  if new.sugestao    is distinct from old.sugestao    then campos := array_append(campos, 'Sugestão Fid'::text); end if;

  if array_length(campos, 1) > 0 then
    insert into public.eventos (caso_id, tipo, texto, autor_id, autor_nome)
    values (new.id, 'edicao', 'Alterou: ' || array_to_string(campos, ', '), auth.uid(), quem);
  end if;
  return new;
end $$;

drop trigger if exists casos_historico on public.casos;
create trigger casos_historico after insert or update on public.casos
  for each row execute function public.casos_historico();

-- Autor das anotações é sempre quem está logado (não dá para assinar por outro)
create or replace function public.eventos_antes() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    new.autor_id := auth.uid();
    new.autor_nome := public.nome_atual();
  end if;
  return new;
end $$;

drop trigger if exists eventos_antes on public.eventos;
create trigger eventos_antes before insert on public.eventos
  for each row execute function public.eventos_antes();

create or replace function public.sessao_antes() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists sessao_antes on public.pauta_sessao;
create trigger sessao_antes before update on public.pauta_sessao
  for each row execute function public.sessao_antes();

-- ---------------------------------------------------------------------
-- Segurança (Row Level Security)
-- ---------------------------------------------------------------------
alter table public.emails_autorizados enable row level security;
alter table public.perfis             enable row level security;
alter table public.casos              enable row level security;
alter table public.eventos            enable row level security;
alter table public.pauta_sessao       enable row level security;

drop policy if exists perfis_ler on public.perfis;
create policy perfis_ler on public.perfis for select to authenticated using (public.tem_acesso());
drop policy if exists perfis_editar_proprio on public.perfis;
create policy perfis_editar_proprio on public.perfis for update to authenticated
  using (id = auth.uid() and public.tem_acesso()) with check (id = auth.uid());

drop policy if exists casos_tudo on public.casos;
create policy casos_tudo on public.casos for all to authenticated
  using (public.tem_acesso()) with check (public.tem_acesso());

drop policy if exists eventos_ler on public.eventos;
create policy eventos_ler on public.eventos for select to authenticated using (public.tem_acesso());
drop policy if exists eventos_incluir_nota on public.eventos;
create policy eventos_incluir_nota on public.eventos for insert to authenticated
  with check (public.tem_acesso() and tipo = 'nota');
drop policy if exists eventos_apagar_propria_nota on public.eventos;
create policy eventos_apagar_propria_nota on public.eventos for delete to authenticated
  using (public.tem_acesso() and tipo = 'nota' and autor_id = auth.uid());

drop policy if exists sessao_ler on public.pauta_sessao;
create policy sessao_ler on public.pauta_sessao for select to authenticated using (public.tem_acesso());
drop policy if exists sessao_editar on public.pauta_sessao;
create policy sessao_editar on public.pauta_sessao for update to authenticated
  using (public.tem_acesso()) with check (public.tem_acesso());

-- emails_autorizados não tem política: só se altera pelo painel do Supabase.

revoke all on public.casos, public.eventos, public.pauta_sessao, public.perfis, public.emails_autorizados from anon;

-- ---------------------------------------------------------------------
-- Tempo real
-- ---------------------------------------------------------------------
alter table public.casos        replica identity full;
alter table public.eventos      replica identity full;
alter table public.pauta_sessao replica identity full;

do $$
declare t text;
begin
  foreach t in array array['casos','eventos','pauta_sessao'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- =====================================================================
-- DEPOIS DE RODAR: autorize os e-mails da equipe (um por linha), ex.:
--   insert into public.emails_autorizados (email) values
--     ('voce@empresa.com.br'),
--     ('colega@empresa.com.br');
-- =====================================================================
