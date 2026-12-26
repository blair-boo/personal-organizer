-- Aparelhos em que cada login está aberto (Settings > App) e validade de 90 dias do login.
--
-- * `aparelhos`: um registro por aparelho e por login, com nome editável. O id nasce no aparelho.
-- * mfa_ok() passa a exigir também que a sessão do token ainda exista e tenha menos de 90 dias. Sem isso,
--   um aparelho deslogado à distância continuaria lendo os dados até o token vencer (cerca de 1 h).
--   Todas as policies "exige_mfa" já chamam essa função: nenhuma precisa mudar.
-- * Deslogar apaga a sessão em auth.sessions (tabela interna do Supabase: se eles mudarem o formato dela,
--   é aqui que se ajusta). O aparelho percebe na próxima vez que abrir com internet, apaga os dados
--   guardados nele e confirma em `dados_apagados_em`.

create table public.aparelhos (
    id uuid not null,
    usuario_id uuid not null references auth.users (id) on delete cascade,
    nome text not null check (char_length(btrim(nome)) between 1 and 60),
    -- Onde o app foi aberto, ex.: "iPhone, app na tela de início".
    tipo text not null check (char_length(tipo) <= 80),
    -- Sessão atual do aparelho. Sem chave estrangeira: a linha continua na lista depois de deslogar.
    sessao_id uuid,
    -- false = "Lembrar deste aparelho" desmarcado: nada fica guardado nele.
    lembrado boolean not null default true,
    -- Guarda arquivos confidenciais para abrir sem internet.
    confiavel boolean not null default false,
    entrou_em timestamptz not null default now(),
    ultimo_uso timestamptz not null default now(),
    -- Quando o próprio aparelho avisou que apagou o que tinha guardado. Volta a ser nulo ao entrar de novo.
    dados_apagados_em timestamptz,
    primary key (usuario_id, id)
);

alter table public.aparelhos enable row level security;

-- Cada login vê e renomeia só os próprios. O resto (registrar, deslogar, esquecer) é pelas funções abaixo.
create policy aparelhos_ver on public.aparelhos for select to authenticated using (usuario_id = (select auth.uid()));
create policy aparelhos_renomear on public.aparelhos for update to authenticated
    using (usuario_id = (select auth.uid())) with check (usuario_id = (select auth.uid()));
create policy exige_mfa on public.aparelhos as restrictive for all to authenticated
    using ((select public.mfa_ok())) with check ((select public.mfa_ok()));

revoke all on public.aparelhos from anon, authenticated;
grant select on public.aparelhos to authenticated;
grant update (nome) on public.aparelhos to authenticated;

-- Quanto dura um login, contado de quando a senha foi digitada. Espelhado em src/lib/aparelhos.ts.
create function public.validade_do_login() returns interval
language sql immutable set search_path = public as $$
    select interval '90 days';
$$;
revoke execute on function public.validade_do_login() from public, anon, authenticated;

create or replace function public.mfa_ok()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
        select 1 from auth.sessions s
        where s.id = (auth.jwt() ->> 'session_id')::uuid
          and s.user_id = auth.uid()
          and s.created_at > now() - public.validade_do_login()
      )
      and (
        coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
        or not exists (
          select 1 from auth.mfa_factors f
          where f.user_id = auth.uid() and f.status = 'verified'
        )
      );
$$;

-- O aparelho avisa que está em uso e descobre se o login ainda vale: 'ok', 'falta_codigo' (só senha até aqui),
-- 'encerrada' (deslogado à distância) ou 'vencida' (mais de 90 dias).
create function public.registrar_aparelho(p_id uuid, p_nome text, p_tipo text, p_lembrado boolean, p_confiavel boolean)
returns text
language plpgsql security definer set search_path = public as $$
declare
    v_usuario uuid := auth.uid();
    v_sessao uuid := (auth.jwt() ->> 'session_id')::uuid;
    v_criada timestamptz;
begin
    select s.created_at into v_criada from auth.sessions s where s.id = v_sessao and s.user_id = v_usuario;
    if v_criada is null then
        return 'encerrada';
    end if;
    if v_criada <= now() - validade_do_login() then
        return 'vencida';
    end if;
    if not mfa_ok() then
        return 'falta_codigo';
    end if;

    delete from auth.sessions s where s.user_id = v_usuario and s.created_at <= now() - validade_do_login();
    -- Um login por aparelho: ao entrar de novo, o anterior deste aparelho deixa de valer.
    delete from auth.sessions s
        using aparelhos a
        where a.usuario_id = v_usuario and a.id = p_id and s.id = a.sessao_id and s.user_id = v_usuario and s.id <> v_sessao;

    insert into aparelhos as a (id, usuario_id, nome, tipo, sessao_id, lembrado, confiavel, entrou_em)
    values (p_id, v_usuario, left(btrim(p_nome), 60), left(p_tipo, 80), v_sessao, p_lembrado, p_confiavel, v_criada)
    on conflict (usuario_id, id) do update
        set tipo = excluded.tipo, sessao_id = excluded.sessao_id, lembrado = excluded.lembrado, confiavel = excluded.confiavel,
            entrou_em = excluded.entrou_em, ultimo_uso = now(), dados_apagados_em = null;
    return 'ok';
end;
$$;

-- Aparelhos do login atual, mais as sessões abertas que nenhum aparelho registrou (versão antiga do app).
create function public.listar_aparelhos()
returns table (
    id uuid, nome text, tipo text, navegador text, lembrado boolean, confiavel boolean, entrou_em timestamptz,
    ultimo_uso timestamptz, dados_apagados_em timestamptz, logado boolean, atual boolean, registrado boolean
)
language sql stable security definer set search_path = public as $$
    select a.id, a.nome, a.tipo, null::text, a.lembrado, a.confiavel, a.entrou_em, a.ultimo_uso, a.dados_apagados_em,
           s.id is not null, coalesce(s.id = (auth.jwt() ->> 'session_id')::uuid, false), true
    from aparelhos a
    left join auth.sessions s
        on s.id = a.sessao_id and s.user_id = a.usuario_id and s.created_at > now() - validade_do_login()
    where a.usuario_id = auth.uid() and mfa_ok()
    union all
    select s.id, null, null, s.user_agent, true, false, s.created_at,
           greatest(s.created_at, s.updated_at, s.refreshed_at at time zone 'utc'), null, true,
           s.id = (auth.jwt() ->> 'session_id')::uuid, false
    from auth.sessions s
    where s.user_id = auth.uid() and mfa_ok() and s.created_at > now() - validade_do_login()
      and not exists (select 1 from aparelhos a where a.usuario_id = s.user_id and a.sessao_id = s.id);
$$;

-- Desloga um aparelho do próprio login; com p_esquecer, também o tira da lista.
-- p_id é o id do aparelho ou, para login sem aparelho registrado, o da sessão.
create function public.encerrar_aparelho(p_id uuid, p_esquecer boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
    if not mfa_ok() then
        raise exception 'Entre de novo para gerenciar os aparelhos.' using errcode = '42501';
    end if;
    delete from auth.sessions s
        where s.user_id = auth.uid()
          and s.id = coalesce((select a.sessao_id from aparelhos a where a.usuario_id = auth.uid() and a.id = p_id), p_id);
    if p_esquecer then
        delete from aparelhos a where a.usuario_id = auth.uid() and a.id = p_id;
    end if;
end;
$$;

create function public.encerrar_outros_aparelhos() returns void
language plpgsql security definer set search_path = public as $$
begin
    if not mfa_ok() then
        raise exception 'Entre de novo para gerenciar os aparelhos.' using errcode = '42501';
    end if;
    delete from auth.sessions s where s.user_id = auth.uid() and s.id <> (auth.jwt() ->> 'session_id')::uuid;
end;
$$;

-- O aparelho deslogado avisa que apagou o que tinha guardado. Ele já não tem login, por isso anon também chama:
-- só quem conhece o id sorteado no próprio aparelho acerta a linha, e a função não devolve nada nem altera
-- aparelho que ainda está logado.
create function public.confirmar_dados_apagados(p_id uuid) returns void
language sql security definer set search_path = public as $$
    update aparelhos a set dados_apagados_em = now(), confiavel = false
    where a.id = p_id and a.dados_apagados_em is null
      and not exists (
        select 1 from auth.sessions s
        where s.id = a.sessao_id and s.user_id = a.usuario_id and s.created_at > now() - validade_do_login()
      );
$$;

revoke execute on function public.registrar_aparelho(uuid, text, text, boolean, boolean) from public, anon;
revoke execute on function public.listar_aparelhos() from public, anon;
revoke execute on function public.encerrar_aparelho(uuid, boolean) from public, anon;
revoke execute on function public.encerrar_outros_aparelhos() from public, anon;
revoke execute on function public.confirmar_dados_apagados(uuid) from public;
grant execute on function public.registrar_aparelho(uuid, text, text, boolean, boolean) to authenticated;
grant execute on function public.listar_aparelhos() to authenticated;
grant execute on function public.encerrar_aparelho(uuid, boolean) to authenticated;
grant execute on function public.encerrar_outros_aparelhos() to authenticated;
grant execute on function public.confirmar_dados_apagados(uuid) to anon, authenticated;
