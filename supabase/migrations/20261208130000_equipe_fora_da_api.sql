-- A lista da equipe lê auth.users: o trabalho com privilégio fica no esquema privado
-- (fora da API) e a função pública só repassa, com os direitos de quem chama.
create function privado.equipe_lista()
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
revoke all on function privado.equipe_lista() from public, anon;
grant execute on function privado.equipe_lista() to authenticated;

drop function public.equipe();
create function public.equipe()
returns table (
  id uuid, email text, nome text, papel text, todas boolean, instituicoes text[],
  ativo boolean, criado_em timestamptz, ultimo_acesso timestamptz
)
language sql stable security invoker set search_path = ''
as $$ select * from privado.equipe_lista() $$;
revoke all on function public.equipe() from public, anon;
grant execute on function public.equipe() to authenticated;

comment on table public.cadastro_liberado is
  'E-mails liberados para conta criada pelo painel da Supabase. Sem regra de leitura de propósito: ninguém lê pelo site.';
