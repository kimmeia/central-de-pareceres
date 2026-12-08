-- Central de Pareceres: tabelas, regras de acesso e cadastro da equipe.
-- Banco: Supabase, plano grátis.
-- O e-mail da primeira administração não fica neste arquivo: entra direto no banco,
-- na tabela cadastro_liberado, e sai de lá quando a conta é criada no painel da Supabase.
-- Depois disso, só a administração cria contas (pela função «equipe»).

create schema if not exists privado;
revoke all on schema privado from public;
grant usage on schema privado to authenticated;

-- Quem usa o sistema ---------------------------------------------------------
create table public.perfis (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  nome text not null default '',
  papel text not null default 'ver' check (papel in ('admin', 'editar', 'ver')),
  todas boolean not null default true,
  instituicoes text[] not null default '{}',
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

-- E-mails que podem ganhar conta criada pelo painel da Supabase.
create table public.cadastro_liberado (
  email text primary key check (email = lower(email)),
  nome text not null default '',
  papel text not null default 'ver' check (papel in ('admin', 'editar', 'ver'))
);

create table public.instituicoes (
  id text primary key check (id ~ '^[a-z0-9-]{1,30}$'),
  sigla text not null check (char_length(sigla) between 1 and 20),
  nome text not null check (char_length(nome) between 1 and 120),
  cor text not null default '#0e7490' check (cor ~ '^#[0-9a-fA-F]{6}$'),
  origem jsonb,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por uuid
);

create table public.itens (
  id text primary key check (char_length(id) between 1 and 80),
  instituicao_id text not null references public.instituicoes (id) on delete cascade,
  dados jsonb not null check (jsonb_typeof(dados) = 'object'),
  versao integer not null default 1,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid
);
create index itens_instituicao_idx on public.itens (instituicao_id);
create index itens_atualizado_idx on public.itens (atualizado_em);

-- Quem pode o quê -----------------------------------------------------------
-- admin: tudo, inclusive a equipe. editar: muda os itens das instituições dele.
-- ver: só olha. «todas» = todas as instituições; senão, só as da lista.
create function privado.sou_admin() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.perfis p
     where p.id = auth.uid() and p.ativo and p.papel = 'admin'
  );
$$;

create function privado.pode_ver(inst text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.perfis p
     where p.id = auth.uid() and p.ativo
       and (p.papel = 'admin' or p.todas or inst = any (p.instituicoes))
  );
$$;

create function privado.pode_editar(inst text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.perfis p
     where p.id = auth.uid() and p.ativo
       and (p.papel = 'admin' or (p.papel = 'editar' and (p.todas or inst = any (p.instituicoes))))
  );
$$;

create function privado.pode_criar_instituicao() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.perfis p
     where p.id = auth.uid() and p.ativo
       and (p.papel = 'admin' or (p.papel = 'editar' and p.todas))
  );
$$;

revoke all on function privado.sou_admin(), privado.pode_ver(text), privado.pode_editar(text),
  privado.pode_criar_instituicao() from public, anon;
grant execute on function privado.sou_admin(), privado.pode_ver(text), privado.pode_editar(text),
  privado.pode_criar_instituicao() to authenticated;

-- Carimbos: versão, quando e quem mudou ---------------------------------------
create function privado.carimbar_item() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    new.versao := old.versao + 1;
    new.criado_em := old.criado_em;
    new.instituicao_id := old.instituicao_id;
  else
    new.versao := 1;
    new.criado_em := now();
  end if;
  new.atualizado_em := now();
  new.atualizado_por := auth.uid();
  return new;
end;
$$;
create trigger itens_carimbo before insert or update on public.itens
  for each row execute function privado.carimbar_item();

create function privado.carimbar_instituicao() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    new.criado_em := old.criado_em;
    new.criado_por := old.criado_por;
  else
    new.criado_em := now();
    new.criado_por := auth.uid();
  end if;
  new.atualizado_em := now();
  return new;
end;
$$;
create trigger instituicoes_carimbo before insert or update on public.instituicoes
  for each row execute function privado.carimbar_instituicao();

-- Cadastro fechado: conta nova só com papel dado pela administração
-- (app_metadata, que só o servidor grava) ou com o e-mail liberado.
create function privado.antes_de_cadastrar() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if coalesce(new.raw_app_meta_data ->> 'papel', '') in ('admin', 'editar', 'ver')
     or exists (select 1 from public.cadastro_liberado c where c.email = lower(new.email)) then
    return new;
  end if;
  raise exception 'Cadastro fechado: só a administração cria usuários.';
end;
$$;

create function privado.depois_de_cadastrar() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  lib public.cadastro_liberado%rowtype;
  meta jsonb := coalesce(new.raw_app_meta_data, '{}'::jsonb);
  nome_meta text := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'nome', '')), '');
begin
  select * into lib from public.cadastro_liberado c where c.email = lower(new.email);
  if found then
    insert into public.perfis (id, email, nome, papel)
    values (new.id, lower(new.email), coalesce(nome_meta, lib.nome), lib.papel);
    delete from public.cadastro_liberado c where c.email = lib.email;
  else
    insert into public.perfis (id, email, nome, papel, todas, instituicoes)
    values (
      new.id,
      lower(new.email),
      coalesce(nome_meta, ''),
      meta ->> 'papel',
      coalesce((meta ->> 'todas')::boolean, true),
      coalesce(array(
        select jsonb_array_elements_text(
          case when jsonb_typeof(meta -> 'instituicoes') = 'array' then meta -> 'instituicoes' else '[]'::jsonb end)
      ), '{}')
    );
  end if;
  return new;
end;
$$;

create trigger cp_antes_de_cadastrar before insert on auth.users
  for each row execute function privado.antes_de_cadastrar();
create trigger cp_depois_de_cadastrar after insert on auth.users
  for each row execute function privado.depois_de_cadastrar();

revoke all on function privado.carimbar_item(), privado.carimbar_instituicao(),
  privado.antes_de_cadastrar(), privado.depois_de_cadastrar() from public, anon, authenticated;

-- Regras por linha (RLS) ----------------------------------------------------
alter table public.perfis enable row level security;
alter table public.cadastro_liberado enable row level security;
alter table public.instituicoes enable row level security;
alter table public.itens enable row level security;

create policy "perfis: a própria linha ou a administração" on public.perfis
  for select to authenticated
  using (id = (select auth.uid()) or (select privado.sou_admin()));

create policy "instituicoes: ver" on public.instituicoes
  for select to authenticated using (privado.pode_ver(id));
create policy "instituicoes: criar" on public.instituicoes
  for insert to authenticated with check ((select privado.pode_criar_instituicao()));
create policy "instituicoes: mudar" on public.instituicoes
  for update to authenticated using (privado.pode_editar(id)) with check (privado.pode_editar(id));

create policy "itens: ver" on public.itens
  for select to authenticated using (privado.pode_ver(instituicao_id));
create policy "itens: criar" on public.itens
  for insert to authenticated with check (privado.pode_editar(instituicao_id));
create policy "itens: mudar" on public.itens
  for update to authenticated
  using (privado.pode_editar(instituicao_id)) with check (privado.pode_editar(instituicao_id));
create policy "itens: apagar" on public.itens
  for delete to authenticated using (privado.pode_editar(instituicao_id));

revoke all on table public.perfis, public.cadastro_liberado, public.instituicoes, public.itens
  from anon, authenticated;
grant select on table public.perfis to authenticated;
grant select on table public.instituicoes to authenticated;
grant insert (id, sigla, nome, cor, origem) on table public.instituicoes to authenticated;
grant update (sigla, nome, cor, origem) on table public.instituicoes to authenticated;
grant select, delete on table public.itens to authenticated;
grant insert (id, instituicao_id, dados) on table public.itens to authenticated;
grant update (dados) on table public.itens to authenticated;

-- Funções chamadas pelo app ---------------------------------------------------
-- Grava vários itens de uma vez. Item sem «versao» é novo; com «versao», só grava
-- se ninguém mudou antes (senão: erro «conflito», com o id do item na dica).
create function public.salvar_itens(lista jsonb) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  el jsonb;
  saida jsonb := '[]'::jsonb;
  v_id text;
  v_inst text;
  v_nova integer;
begin
  if jsonb_typeof(lista) is distinct from 'array' then
    raise exception 'lista_invalida' using errcode = '22023';
  end if;
  for el in select value from jsonb_array_elements(lista) loop
    v_id := el ->> 'id';
    v_inst := el ->> 'instituicao_id';
    if v_id is null or v_inst is null or jsonb_typeof(el -> 'dados') is distinct from 'object' then
      raise exception 'item_invalido' using errcode = '22023', hint = coalesce(v_id, '');
    end if;
    if not privado.pode_editar(v_inst) then
      raise exception 'sem_permissao' using errcode = 'P0001', hint = v_id;
    end if;
    if jsonb_typeof(el -> 'versao') is distinct from 'number' then
      insert into public.itens (id, instituicao_id, dados)
      values (v_id, v_inst, el -> 'dados')
      returning versao into v_nova;
    else
      update public.itens
         set dados = el -> 'dados'
       where id = v_id and instituicao_id = v_inst and versao = (el ->> 'versao')::integer
      returning versao into v_nova;
      if not found then
        raise exception 'conflito' using errcode = 'P0001', hint = v_id;
      end if;
    end if;
    saida := saida || jsonb_build_array(jsonb_build_object('id', v_id, 'versao', v_nova));
  end loop;
  return saida;
end;
$$;

-- Troca todos os itens de uma instituição pelos da planilha.
create function public.importar_planilha(p_inst text, p_lista jsonb, p_origem jsonb) returns integer
language plpgsql security invoker set search_path = ''
as $$
declare
  n integer;
begin
  if not privado.pode_editar(p_inst) then
    raise exception 'sem_permissao' using errcode = 'P0001', hint = p_inst;
  end if;
  if jsonb_typeof(p_lista) is distinct from 'array' then
    raise exception 'lista_invalida' using errcode = '22023';
  end if;
  delete from public.itens where instituicao_id = p_inst;
  insert into public.itens (id, instituicao_id, dados)
  select e ->> 'id', p_inst, e -> 'dados' from jsonb_array_elements(p_lista) as e;
  get diagnostics n = row_count;
  update public.instituicoes set origem = p_origem where id = p_inst;
  return n;
end;
$$;

-- Lista da equipe, com o último acesso (só a administração).
create function public.equipe()
returns table (
  id uuid, email text, nome text, papel text, todas boolean, instituicoes text[],
  ativo boolean, criado_em timestamptz, ultimo_acesso timestamptz
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not privado.sou_admin() then
    raise exception 'sem_permissao' using errcode = 'P0001';
  end if;
  return query
  select p.id, p.email, p.nome, p.papel, p.todas, p.instituicoes, p.ativo, p.criado_em, u.last_sign_in_at
    from public.perfis p
    left join auth.users u on u.id = p.id
   order by p.ativo desc, lower(p.nome), p.email;
end;
$$;

-- Usada pelo robô que mantém o projeto acordado.
create function public.ping() returns text
language sql stable set search_path = ''
as $$ select 'ok'::text $$;

revoke all on function public.salvar_itens(jsonb), public.importar_planilha(text, jsonb, jsonb),
  public.equipe(), public.ping() from public, anon;
grant execute on function public.salvar_itens(jsonb), public.importar_planilha(text, jsonb, jsonb),
  public.equipe() to authenticated;
grant execute on function public.ping() to anon, authenticated;
