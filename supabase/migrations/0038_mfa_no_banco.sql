-- Verificação em duas etapas (MFA) exigida também pelo banco.
--
-- Quem já cadastrou um app autenticador (fator TOTP confirmado) só lê e grava com uma sessão que passou
-- pelo código (aal2). Sem isso, quem descobrisse só a senha conseguiria ler os dados direto pela API,
-- pulando a tela do código. Quem não tem autenticador continua como antes (o app obriga o admin a cadastrar).
--
-- As policies abaixo são RESTRICTIVE: somam-se (com AND) às policies de cada aba (migration 0037).
-- Tabela nova em public precisa da mesma policy "exige_mfa" (ver CLAUDE.md, seção Segurança).

create or replace function public.mfa_ok()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
      or not exists (
        select 1 from auth.mfa_factors f
        where f.user_id = auth.uid() and f.status = 'verified'
      );
$$;

revoke execute on function public.mfa_ok() from public, anon;
grant execute on function public.mfa_ok() to authenticated;

do $$
declare
  tabela record;
begin
  for tabela in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
  loop
    execute format('drop policy if exists exige_mfa on public.%I', tabela.relname);
    execute format(
      'create policy exige_mfa on public.%I as restrictive for all to authenticated using ((select public.mfa_ok())) with check ((select public.mfa_ok()))',
      tabela.relname
    );
  end loop;
end $$;

drop policy if exists exige_mfa on storage.objects;
create policy exige_mfa on storage.objects as restrictive for all to authenticated
  using ((select public.mfa_ok())) with check ((select public.mfa_ok()));
