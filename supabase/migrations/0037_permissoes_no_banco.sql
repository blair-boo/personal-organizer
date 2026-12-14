-- Permissões aplicadas no banco (antes valiam só na interface do app).
--  * Permissões por aba (usuarios_abas_permissoes, migration 0033) passam a valer nas policies de
--    Apartamento, Storage, Documentos e Gatos, e nos buckets itens-docs, projetos-anexos e confidencial.
--    Admin continua vendo e editando todas as abas.
--  * Documentos pessoais: cada login vê só os da própria pessoa e dos casais de que faz parte. Nem o
--    admin vê os dos outros. Pessoa sem login (e casal sem nenhum membro com outro login) fica com o admin.
--  * Pessoas e casais: todos leem (tarefas e Hoje usam os nomes); só admin cria, apaga e monta casais;
--    cada um pode alterar a própria pessoa.
--  * Links de calendário (.ics) passam a ter dono (criado_por): cada um vê só os próprios, e o feed só
--    mostra o que o dono do link pode ver (a edge function usa calendario_escopo).
--  * Correções dos avisos de segurança do Supabase (search_path e execução por anon).
-- Ficam como estavam, de propósito: Finanças (já é por dono desde 0034), categorias, ícones, cores,
-- abas_config, backup_status e perfis (o e-mail dos logins é usado para compartilhar Finanças).

-- 1) Funções de permissão ---------------------------------------------------------------------
-- As versões "_de" recebem o usuário e servem à edge function (chave de serviço). As sem "_de" usam
-- o login de quem chama e são as usadas nas policies.

create function eh_admin_de(p_usuario uuid) returns boolean
language sql stable security definer set search_path = public as $$
    select exists (select 1 from perfis where usuario_id = p_usuario and papel = 'admin');
$$;

create function pode_aba_de(p_usuario uuid, p_chave text, p_editar boolean) returns boolean
language sql stable security definer set search_path = public as $$
    select eh_admin_de(p_usuario)
        or exists (
            select 1 from usuarios_abas_permissoes a
            where a.usuario_id = p_usuario
              and a.aba_chave = p_chave
              and a.ver
              and (not p_editar or a.editar)
        );
$$;

create function pode_aba(p_chave text, p_editar boolean) returns boolean
language sql stable security definer set search_path = public as $$
    select pode_aba_de(auth.uid(), p_chave, p_editar);
$$;

-- A pessoa (ou casal) de Documentos > Pessoais é visível para este login?
create function ve_pessoa_de(p_usuario uuid, p_pessoa uuid) returns boolean
language sql stable security definer set search_path = public as $$
    select exists (
        select 1 from documentos_pessoas p
        where p.id = p_pessoa
          and (
              p.usuario_id = p_usuario
              or exists (
                  select 1 from documentos_casal_membros m
                  join documentos_pessoas mp on mp.id = m.pessoa_id
                  where m.casal_id = p.id and mp.usuario_id = p_usuario
              )
              or (
                  eh_admin_de(p_usuario)
                  and p.usuario_id is null
                  and not exists (
                      select 1 from documentos_casal_membros m
                      join documentos_pessoas mp on mp.id = m.pessoa_id
                      where m.casal_id = p.id and mp.usuario_id is not null and mp.usuario_id <> p_usuario
                  )
              )
          )
    );
$$;

create function ve_pessoa(p_pessoa uuid) returns boolean
language sql stable security definer set search_path = public as $$
    select ve_pessoa_de(auth.uid(), p_pessoa);
$$;

-- Regra de um documento a partir da área e da pessoa (usada na própria tabela documentos).
create function pode_documento_linha(p_area text, p_pessoa uuid, p_editar boolean) returns boolean
language sql stable security definer set search_path = public as $$
    select pode_aba('documentos:' || p_area, p_editar)
        and (p_area <> 'pessoais' or ve_pessoa(p_pessoa));
$$;

-- Regra de um documento pelo id (usada nas tabelas filhas e no bucket confidencial).
create function pode_documento(p_documento uuid, p_editar boolean) returns boolean
language sql stable security definer set search_path = public as $$
    select exists (
        select 1 from documentos d
        where d.id = p_documento and pode_documento_linha(d.area, d.pessoa_id, p_editar)
    );
$$;

-- Tarefas também são marcadas como feitas e adiadas pela aba Hoje.
create function pode_tarefas(p_editar boolean) returns boolean
language sql stable security definer set search_path = public as $$
    select pode_aba('apartamento:tarefas', false)
        and (not p_editar or pode_aba('apartamento:tarefas', true) or pode_aba('principal:hoje', true));
$$;

create function uuid_ou_nulo(p_texto text) returns uuid
language plpgsql immutable set search_path = public as $$
begin
    return p_texto::uuid;
exception when others then
    return null;
end;
$$;

-- Arquivo de bucket privado: a regra vem da pasta (ver src/lib/storage.ts).
create function pode_objeto(p_bucket text, p_nome text, p_editar boolean) returns boolean
language sql stable security definer set search_path = public as $$
    select case
        when p_bucket = 'itens-docs' then pode_aba('apartamento:itens', p_editar)
        when p_bucket = 'projetos-anexos' then pode_aba('apartamento:projetos', p_editar)
        when p_bucket = 'confidencial' then case split_part(p_nome, '/', 1)
            when 'documentos-pessoais' then pode_documento(uuid_ou_nulo(split_part(p_nome, '/', 2)), p_editar)
            when 'gatos' then pode_aba('documentos:gatos', p_editar)
            when 'storage' then pode_aba('principal:storage', p_editar)
            else eh_admin()
        end
        else false
    end;
$$;

-- O que um link de calendário pode mostrar, a partir do dono do link (só a edge function chama).
create function calendario_escopo(p_usuario uuid) returns jsonb
language sql stable security definer set search_path = public as $$
    select jsonb_build_object(
        'pessoas', case when pode_aba_de(p_usuario, 'documentos:pessoais', false)
            then coalesce((select jsonb_agg(p.id) from documentos_pessoas p where ve_pessoa_de(p_usuario, p.id)), '[]'::jsonb)
            else '[]'::jsonb end,
        'gatos', pode_aba_de(p_usuario, 'documentos:gatos', false),
        'tarefas', pode_aba_de(p_usuario, 'apartamento:tarefas', false)
    );
$$;

revoke all on function eh_admin_de(uuid) from public, anon, authenticated;
revoke all on function pode_aba_de(uuid, text, boolean) from public, anon, authenticated;
revoke all on function ve_pessoa_de(uuid, uuid) from public, anon, authenticated;
revoke all on function calendario_escopo(uuid) from public, anon, authenticated;
grant execute on function calendario_escopo(uuid) to service_role;

revoke all on function pode_aba(text, boolean) from public, anon;
revoke all on function ve_pessoa(uuid) from public, anon;
revoke all on function pode_documento_linha(text, uuid, boolean) from public, anon;
revoke all on function pode_documento(uuid, boolean) from public, anon;
revoke all on function pode_tarefas(boolean) from public, anon;
revoke all on function uuid_ou_nulo(text) from public, anon;
revoke all on function pode_objeto(text, text, boolean) from public, anon;
grant execute on function pode_aba(text, boolean) to authenticated;
grant execute on function ve_pessoa(uuid) to authenticated;
grant execute on function pode_documento_linha(text, uuid, boolean) to authenticated;
grant execute on function pode_documento(uuid, boolean) to authenticated;
grant execute on function pode_tarefas(boolean) to authenticated;
grant execute on function uuid_ou_nulo(text) to authenticated;
grant execute on function pode_objeto(text, text, boolean) to authenticated;

-- 2) Policies por aba -------------------------------------------------------------------------
-- Uma policy de leitura e uma de escrita por tabela. Escrita exige "editar" (que já implica "ver").

do $$
declare
    -- tabela, expressão de leitura, expressão de escrita
    regras text[][] := array[
        -- Apartamento > Itens
        ['itens',                         'pode_aba(''apartamento:itens'', false)',    'pode_aba(''apartamento:itens'', true)'],
        ['item_documentos',               'pode_aba(''apartamento:itens'', false)',    'pode_aba(''apartamento:itens'', true)'],
        ['item_tags',                     'pode_aba(''apartamento:itens'', false)',    'pode_aba(''apartamento:itens'', true)'],
        -- Apartamento > Projetos
        ['projetos',                      'pode_aba(''apartamento:projetos'', false)', 'pode_aba(''apartamento:projetos'', true)'],
        ['projeto_anexos',                'pode_aba(''apartamento:projetos'', false)', 'pode_aba(''apartamento:projetos'', true)'],
        -- Apartamento > Tarefas (e Hoje)
        ['tarefas_manutencao',            'pode_tarefas(false)', 'pode_tarefas(true)'],
        ['tarefas_manutencao_historico',  'pode_tarefas(false)', 'pode_tarefas(true)'],
        ['tarefas_historico_pessoas',     'pode_tarefas(false)', 'pode_tarefas(true)'],
        ['tarefas_adiamentos',            'pode_tarefas(false)', 'pode_tarefas(true)'],
        ['tarefa_classificacoes',         'pode_tarefas(false)', 'pode_tarefas(true)'],
        -- Storage
        ['storage',                       'pode_aba(''principal:storage'', false)', 'pode_aba(''principal:storage'', true)'],
        ['storage_itens',                 'pode_aba(''principal:storage'', false)', 'pode_aba(''principal:storage'', true)'],
        ['storage_obs',                   'pode_aba(''principal:storage'', false)', 'pode_aba(''principal:storage'', true)'],
        ['storage_anexos',                'pode_aba(''principal:storage'', false)', 'pode_aba(''principal:storage'', true)'],
        ['storage_caixa_anexos',          'pode_aba(''principal:storage'', false)', 'pode_aba(''principal:storage'', true)'],
        -- Documentos > Gatos
        ['gatos',                         'pode_aba(''documentos:gatos'', false)', 'pode_aba(''documentos:gatos'', true)'],
        ['gato_vacinas',                  'pode_aba(''documentos:gatos'', false)', 'pode_aba(''documentos:gatos'', true)'],
        ['gato_vermifugos',               'pode_aba(''documentos:gatos'', false)', 'pode_aba(''documentos:gatos'', true)'],
        ['gato_consultas',                'pode_aba(''documentos:gatos'', false)', 'pode_aba(''documentos:gatos'', true)'],
        ['gato_exames',                   'pode_aba(''documentos:gatos'', false)', 'pode_aba(''documentos:gatos'', true)'],
        ['gato_pesos',                    'pode_aba(''documentos:gatos'', false)', 'pode_aba(''documentos:gatos'', true)'],
        -- Documentos (filhas): seguem o documento
        ['documentos_campos',             'pode_documento(documento_id, false)', 'pode_documento(documento_id, true)'],
        ['documentos_locais_renovacao',   'pode_documento(documento_id, false)', 'pode_documento(documento_id, true)'],
        ['documentos_anexos',             'pode_documento(documento_id, false)', 'pode_documento(documento_id, true)'],
        -- Documentos
        ['documentos',                    'pode_documento_linha(area, pessoa_id, false)', 'pode_documento_linha(area, pessoa_id, true)']
    ];
    i int;
    tabela text;
begin
    for i in 1 .. array_length(regras, 1) loop
        tabela := regras[i][1];
        execute format('drop policy if exists %I on %I', 'authenticated_full_access_' || tabela, tabela);
        execute format('create policy %I on %I for select to authenticated using (%s)', tabela || '_leitura', tabela, regras[i][2]);
        execute format('create policy %I on %I for insert to authenticated with check (%s)', tabela || '_insercao', tabela, regras[i][3]);
        execute format('create policy %I on %I for update to authenticated using (%s) with check (%s)', tabela || '_alteracao', tabela, regras[i][3], regras[i][3]);
        execute format('create policy %I on %I for delete to authenticated using (%s)', tabela || '_exclusao', tabela, regras[i][3]);
    end loop;
end $$;

-- Tags: usadas por Itens, Storage e Tarefas. Todos leem; edita quem edita alguma dessas abas.
drop policy if exists "authenticated_full_access_tags_itens" on tags_itens;
create policy "tags_itens_leitura" on tags_itens for select to authenticated using (true);
create policy "tags_itens_escrita" on tags_itens for all to authenticated
    using (pode_aba('apartamento:itens', true) or pode_aba('principal:storage', true) or pode_tarefas(true))
    with check (pode_aba('apartamento:itens', true) or pode_aba('principal:storage', true) or pode_tarefas(true));

-- 3) Pessoas e casais -------------------------------------------------------------------------

drop policy if exists "authenticated_full_access_documentos_pessoas" on documentos_pessoas;
create policy "documentos_pessoas_leitura" on documentos_pessoas for select to authenticated using (true);
create policy "documentos_pessoas_insercao" on documentos_pessoas for insert to authenticated with check (eh_admin());
create policy "documentos_pessoas_alteracao" on documentos_pessoas for update to authenticated
    using (eh_admin() or usuario_id = auth.uid()) with check (eh_admin() or usuario_id = auth.uid());
create policy "documentos_pessoas_exclusao" on documentos_pessoas for delete to authenticated using (eh_admin());

drop policy if exists "authenticated_full_access_documentos_casal_membros" on documentos_casal_membros;
create policy "documentos_casal_membros_leitura" on documentos_casal_membros for select to authenticated using (true);
create policy "documentos_casal_membros_escrita" on documentos_casal_membros for all to authenticated
    using (eh_admin()) with check (eh_admin());

-- 4) Links de calendário com dono --------------------------------------------------------------

alter table documentos_calendario_feeds
    add column criado_por uuid references auth.users(id) on delete cascade default auth.uid();

update documentos_calendario_feeds
set criado_por = (select usuario_id from perfis where papel = 'admin' order by criado_em limit 1)
where criado_por is null;

alter table documentos_calendario_feeds alter column criado_por set not null;

drop policy if exists "authenticated_full_access_documentos_calendario_feeds" on documentos_calendario_feeds;
create policy "calendario_feeds_dono" on documentos_calendario_feeds for all to authenticated
    using (criado_por = auth.uid()) with check (criado_por = auth.uid());

drop policy if exists "authenticated_full_access_documentos_calendario_feed_pessoas" on documentos_calendario_feed_pessoas;
create policy "calendario_feed_pessoas_leitura" on documentos_calendario_feed_pessoas for select to authenticated
    using (exists (select 1 from documentos_calendario_feeds f where f.id = feed_id and f.criado_por = auth.uid()));
create policy "calendario_feed_pessoas_escrita" on documentos_calendario_feed_pessoas for all to authenticated
    using (exists (select 1 from documentos_calendario_feeds f where f.id = feed_id and f.criado_por = auth.uid()))
    with check (
        exists (select 1 from documentos_calendario_feeds f where f.id = feed_id and f.criado_por = auth.uid())
        and ve_pessoa(pessoa_id)
    );

-- 5) Buckets privados -------------------------------------------------------------------------

drop policy if exists "authenticated_full_access_itens_docs" on storage.objects;
drop policy if exists "authenticated_full_access_projetos_anexos" on storage.objects;
drop policy if exists "authenticated_full_access_confidencial" on storage.objects;

create policy "privados_leitura" on storage.objects for select to authenticated
    using (bucket_id in ('itens-docs', 'projetos-anexos', 'confidencial') and pode_objeto(bucket_id, name, false));
create policy "privados_insercao" on storage.objects for insert to authenticated
    with check (bucket_id in ('itens-docs', 'projetos-anexos', 'confidencial') and pode_objeto(bucket_id, name, true));
create policy "privados_alteracao" on storage.objects for update to authenticated
    using (bucket_id in ('itens-docs', 'projetos-anexos', 'confidencial') and pode_objeto(bucket_id, name, true))
    with check (bucket_id in ('itens-docs', 'projetos-anexos', 'confidencial') and pode_objeto(bucket_id, name, true));
create policy "privados_exclusao" on storage.objects for delete to authenticated
    using (bucket_id in ('itens-docs', 'projetos-anexos', 'confidencial') and pode_objeto(bucket_id, name, true));

-- 6) Avisos de segurança do Supabase ----------------------------------------------------------

alter function proteger_ultimo_admin() set search_path = public;
alter function restringir_vinculo_usuario() set search_path = public;
alter function remover_uso_icone_categoria() set search_path = public;
alter function remover_uso_icone_pessoa() set search_path = public;
alter function remover_uso_icone_caixa() set search_path = public;

revoke execute on function eh_admin() from public, anon;
-- Funções de trigger não são para chamar pela API.
revoke execute on function sincronizar_perfil() from public, anon, authenticated;
-- Função do próprio Supabase que liga a RLS em toda tabela nova (event trigger); continua funcionando.
revoke execute on function rls_auto_enable() from public, anon, authenticated;
