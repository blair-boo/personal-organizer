-- Família no lugar de Casal.
--  * Pessoas ganham papel (só rótulo), nível de acesso na família e "participa das tarefas".
--  * Documento em comum: um documento pessoal pode ser de duas ou mais pessoas (documentos.participantes),
--    no lugar do cadastro "Casal". Os documentos do casal viram documentos em comum das duas pessoas.
--  * Vistos: ligados à pessoa e mostrados dentro do passaporte, cada um com vencimento e aviso próprios.
--  * Níveis: 0 nada, 1 só ver, 2 criar e editar sem excluir, 3 editar tudo.
--      - documento da própria pessoa: 3;
--      - documento de pessoa sem login: o nível de quem está usando (documentos_pessoas.nivel_acesso; admin = 3);
--      - documento de outra pessoa com login: só o que ela liberou (documentos_acessos); nem o admin vê;
--      - documento em comum: quem participa, ou todos os logins da família se algum participante não tem login,
--        sempre com o próprio nível na família.
--    Além disso continua valendo a permissão da aba (pode_aba): sem "editar" na aba, o máximo é ver.
--  * Só o admin muda nível, vínculo com login e tipo (trigger restringir_vinculo_usuario).
-- A tabela documentos_casal_membros e a coluna tarefas_manutencao.responsavel_casal_id ficam sem uso.

-- 1) Colunas e tabelas ------------------------------------------------------------------------

alter table documentos_pessoas
    add column papel text check (papel in ('parceiro', 'filho', 'pai_mae', 'irmao', 'outro')),
    add column nivel_acesso text not null default 'ver' check (nivel_acesso in ('ver', 'criar', 'editar')),
    add column participa_tarefas boolean not null default false;

alter table documentos
    add column modelo text,
    add column participantes uuid[];

create index idx_documentos_participantes on documentos using gin (participantes);

create table documentos_acessos (
    dono_id uuid not null references auth.users(id) on delete cascade,
    convidado_id uuid not null references auth.users(id) on delete cascade,
    nivel text not null check (nivel in ('ver', 'criar', 'editar')),
    criado_em timestamptz not null default now(),
    primary key (dono_id, convidado_id),
    check (dono_id <> convidado_id)
);
create index documentos_acessos_convidado_idx on documentos_acessos (convidado_id);

create table documentos_vistos (
    id uuid primary key default gen_random_uuid(),
    pessoa_id uuid not null references documentos_pessoas(id) on delete cascade,
    pais text not null,
    tipo text,
    numero text,
    numero_controle text,
    posto_emissor text,
    entradas text check (entradas in ('unica', 'duas', 'multiplas')),
    passaporte_numero text,
    emissao date,
    validade date,
    aviso_vencimento boolean not null default false,
    aviso_dias integer check (aviso_dias is null or aviso_dias > 0),
    anotacoes text,
    arquivo_url text,
    nome_arquivo text,
    criado_em timestamptz not null default now()
);
create index idx_documentos_vistos_pessoa on documentos_vistos (pessoa_id);

-- 2) Funções de nível (as "_de" recebem o usuário e servem à edge function) ----------------------

create function numero_do_nivel(p_nivel text) returns integer
language sql immutable set search_path = public as $$
    select case p_nivel when 'ver' then 1 when 'criar' then 2 when 'editar' then 3 else 0 end;
$$;

-- Nível de um login nos documentos da família (de quem não tem login e em comum).
create function nivel_familia_de(p_usuario uuid) returns integer
language sql stable security definer set search_path = public as $$
    select case
        when p_usuario is null then 0
        when eh_admin_de(p_usuario) then 3
        else coalesce((select numero_do_nivel(nivel_acesso) from documentos_pessoas where usuario_id = p_usuario and tipo = 'pessoa'), 0)
    end;
$$;

create function nivel_pessoa_de(p_usuario uuid, p_pessoa uuid) returns integer
language sql stable security definer set search_path = public as $$
    select coalesce((
        select case
            when p_usuario is null or p.tipo <> 'pessoa' then 0
            when p.usuario_id = p_usuario then 3
            when p.usuario_id is null then nivel_familia_de(p_usuario)
            else coalesce((select numero_do_nivel(a.nivel) from documentos_acessos a where a.dono_id = p.usuario_id and a.convidado_id = p_usuario), 0)
        end
        from documentos_pessoas p where p.id = p_pessoa
    ), 0);
$$;

create function nivel_documento_de(p_usuario uuid, p_area text, p_pessoa uuid, p_participantes uuid[]) returns integer
language sql stable security definer set search_path = public as $$
    select case
        when not pode_aba_de(p_usuario, 'documentos:' || p_area, false) then 0
        else least(
            case when pode_aba_de(p_usuario, 'documentos:' || p_area, true) then 3 else 1 end,
            case
                when p_area <> 'pessoais' then 3
                when p_pessoa is not null then nivel_pessoa_de(p_usuario, p_pessoa)
                when exists (
                    select 1 from documentos_pessoas p
                    where p.id = any (p_participantes) and p.tipo = 'pessoa' and (p.usuario_id = p_usuario or p.usuario_id is null)
                ) then nivel_familia_de(p_usuario)
                else 0
            end
        )
    end;
$$;

create function nivel_documento_linha(p_area text, p_pessoa uuid, p_participantes uuid[]) returns integer
language sql stable security definer set search_path = public as $$
    select nivel_documento_de(auth.uid(), p_area, p_pessoa, p_participantes);
$$;

create function nivel_documento(p_documento uuid) returns integer
language sql stable security definer set search_path = public as $$
    select coalesce((select nivel_documento_de(auth.uid(), d.area, d.pessoa_id, d.participantes) from documentos d where d.id = p_documento), 0);
$$;

-- Vistos seguem o passaporte, que é um documento pessoal da pessoa.
create function nivel_vistos(p_pessoa uuid) returns integer
language sql stable security definer set search_path = public as $$
    select nivel_documento_de(auth.uid(), 'pessoais', p_pessoa, null);
$$;

-- Pode mexer no cadastro da família (pessoas sem login)?
create function pode_familia(p_minimo integer) returns boolean
language sql stable security definer set search_path = public as $$
    select eh_admin_de(auth.uid()) or (nivel_familia_de(auth.uid()) >= p_minimo and pode_aba_de(auth.uid(), 'documentos:pessoais', true));
$$;

create or replace function ve_pessoa_de(p_usuario uuid, p_pessoa uuid) returns boolean
language sql stable security definer set search_path = public as $$
    select nivel_pessoa_de(p_usuario, p_pessoa) >= 1;
$$;

create or replace function pode_documento(p_documento uuid, p_editar boolean) returns boolean
language sql stable security definer set search_path = public as $$
    select nivel_documento(p_documento) >= case when p_editar then 2 else 1 end;
$$;

create or replace function pode_objeto(p_bucket text, p_nome text, p_editar boolean) returns boolean
language sql stable security definer set search_path = public as $$
    select case
        when p_bucket = 'itens-docs' then pode_aba('apartamento:itens', p_editar)
        when p_bucket = 'projetos-anexos' then pode_aba('apartamento:projetos', p_editar)
        when p_bucket = 'confidencial' then case split_part(p_nome, '/', 1)
            when 'documentos-pessoais' then pode_documento(uuid_ou_nulo(split_part(p_nome, '/', 2)), p_editar)
            when 'documentos-vistos' then nivel_vistos(uuid_ou_nulo(split_part(p_nome, '/', 2))) >= case when p_editar then 2 else 1 end
            when 'gatos' then pode_aba('documentos:gatos', p_editar)
            when 'storage' then pode_aba('principal:storage', p_editar)
            else eh_admin()
        end
        else false
    end;
$$;

-- Apagar, trocar ou mover um arquivo que já está em uso num documento ou visto exige o nível 3. Arquivo ainda
-- sem linha no banco (envio que caiu no meio) pode ser refeito por quem edita.
create function pode_objeto_excluir(p_bucket text, p_nome text) returns boolean
language sql stable security definer set search_path = public as $$
    select pode_objeto(p_bucket, p_nome, true) and case
        when p_bucket <> 'confidencial' then true
        when split_part(p_nome, '/', 1) = 'documentos-pessoais' then
            nivel_documento(uuid_ou_nulo(split_part(p_nome, '/', 2))) = 3
            or not exists (select 1 from documentos_anexos a where a.arquivo_url = p_nome)
        when split_part(p_nome, '/', 1) = 'documentos-vistos' then
            nivel_vistos(uuid_ou_nulo(split_part(p_nome, '/', 2))) = 3
            or not exists (select 1 from documentos_vistos v where v.arquivo_url = p_nome)
        else true
    end;
$$;

-- O link de calendário ganha os documentos em comum que o dono dele vê.
create or replace function calendario_escopo(p_usuario uuid) returns jsonb
language sql stable security definer set search_path = public as $$
    select jsonb_build_object(
        'pessoas', case when pode_aba_de(p_usuario, 'documentos:pessoais', false)
            then coalesce((select jsonb_agg(p.id) from documentos_pessoas p where ve_pessoa_de(p_usuario, p.id)), '[]'::jsonb)
            else '[]'::jsonb end,
        'em_comum', coalesce((
            select jsonb_agg(d.id) from documentos d
            where d.area = 'pessoais' and d.pessoa_id is null and nivel_documento_de(p_usuario, d.area, null, d.participantes) >= 1
        ), '[]'::jsonb),
        'gatos', pode_aba_de(p_usuario, 'documentos:gatos', false),
        'tarefas', pode_aba_de(p_usuario, 'apartamento:tarefas', false)
    );
$$;

revoke all on function nivel_familia_de(uuid) from public, anon, authenticated;
revoke all on function nivel_pessoa_de(uuid, uuid) from public, anon, authenticated;
revoke all on function nivel_documento_de(uuid, text, uuid, uuid[]) from public, anon, authenticated;
revoke all on function numero_do_nivel(text) from public, anon;
revoke all on function nivel_documento_linha(text, uuid, uuid[]) from public, anon;
revoke all on function nivel_documento(uuid) from public, anon;
revoke all on function nivel_vistos(uuid) from public, anon;
revoke all on function pode_familia(integer) from public, anon;
revoke all on function pode_objeto_excluir(text, text) from public, anon;
grant execute on function numero_do_nivel(text) to authenticated;
grant execute on function nivel_documento_linha(text, uuid, uuid[]) to authenticated;
grant execute on function nivel_documento(uuid) to authenticated;
grant execute on function nivel_vistos(uuid) to authenticated;
grant execute on function pode_familia(integer) to authenticated;
grant execute on function pode_objeto_excluir(text, text) to authenticated;

-- 3) Dados atuais: documentos do casal viram documentos em comum ------------------------------------

alter table documentos drop constraint pessoa_obrigatoria_se_pessoais;

update documentos_pessoas set participa_tarefas = true
where id in (select pessoa_id from documentos_casal_membros);

update documentos d set participantes = m.pessoas, pessoa_id = null
from (select casal_id, array_agg(pessoa_id) as pessoas from documentos_casal_membros group by casal_id having count(*) >= 2) m
where d.pessoa_id = m.casal_id;

-- O cadastro do casal sai só se nenhum documento ficou nele.
delete from documentos_pessoas p
where p.tipo = 'casal' and not exists (select 1 from documentos d where d.pessoa_id = p.id);

update documentos set modelo = case titulo
    when 'Certidão de Nascimento' then 'certidao_nascimento'
    when 'Carteira de Identidade Nacional (CIN)' then 'cin'
    when 'CPF (Cadastro de Pessoas Físicas)' then 'cpf'
    when 'Título de Eleitor' then 'titulo_eleitor'
    when 'CNH (Carteira Nacional de Habilitação)' then 'cnh'
    when 'Carteira de Trabalho (CTPS)' then 'ctps'
    when 'Passaporte' then 'passaporte'
    when 'Certidão de Casamento' then 'certidao_casamento'
    when 'Escritura Pública de Pacto Antenupcial' then 'pacto_escritura'
    when 'Certidão de Registro do Pacto Antenupcial' then 'pacto_registro'
end
where area = 'pessoais';

-- Documento pessoal é de uma pessoa ou de duas ou mais em comum, nunca dos dois jeitos.
alter table documentos add constraint dono_do_documento_pessoal check (
    case when area = 'pessoais'
        then (pessoa_id is not null) <> (coalesce(cardinality(participantes), 0) >= 2) and (pessoa_id is null or participantes is null)
        else participantes is null
    end
);

update icones_usos set alvo_id = 'settings:familia' where alvo_id = 'settings:casais';
update abas_config set chave = 'settings:familia' where chave = 'settings:casais';

-- 4) Travas que as policies não conseguem expressar -----------------------------------------------

create or replace function restringir_vinculo_usuario() returns trigger
language plpgsql set search_path = public as $$
begin
    if auth.uid() is not null and not eh_admin() then
        if new.usuario_id is distinct from (case when tg_op = 'UPDATE' then old.usuario_id else null end) then
            raise exception 'Só um admin pode vincular um login a uma pessoa.';
        end if;
        if new.nivel_acesso is distinct from (case when tg_op = 'UPDATE' then old.nivel_acesso else 'ver' end) then
            raise exception 'Só um admin pode mudar o acesso de alguém.';
        end if;
        if new.tipo is distinct from (case when tg_op = 'UPDATE' then old.tipo else 'pessoa' end) then
            raise exception 'Só um admin pode mudar o tipo do cadastro.';
        end if;
    end if;
    -- Login novo na pessoa começa em "só ver", a não ser que o nível venha na mesma alteração.
    if tg_op = 'UPDATE' and new.usuario_id is distinct from old.usuario_id and new.nivel_acesso = old.nivel_acesso then
        new.nivel_acesso := 'ver';
    end if;
    return new;
end;
$$;

drop trigger documentos_pessoas_restringir_vinculo on documentos_pessoas;
create trigger documentos_pessoas_restringir_vinculo
    before insert or update on documentos_pessoas
    for each row execute function restringir_vinculo_usuario();

-- Passar um documento para outra pessoa tira ele de quem o tinha: vale como excluir.
create function proteger_dono_documento() returns trigger
language plpgsql security definer set search_path = public as $$
begin
    if auth.uid() is null or pg_trigger_depth() > 1 then return new; end if;
    if (new.area, new.pessoa_id, new.participantes, new.gato_id) is distinct from (old.area, old.pessoa_id, old.participantes, old.gato_id)
       and nivel_documento_de(auth.uid(), old.area, old.pessoa_id, old.participantes) < 3 then
        raise exception 'Seu acesso não permite mudar de quem é este documento.';
    end if;
    return new;
end;
$$;
create trigger documentos_proteger_dono before update on documentos
    for each row execute function proteger_dono_documento();

create function proteger_anexo_documento() returns trigger
language plpgsql security definer set search_path = public as $$
begin
    if auth.uid() is not null
       and (new.documento_id, new.arquivo_url) is distinct from (old.documento_id, old.arquivo_url)
       and nivel_documento(old.documento_id) < 3 then
        raise exception 'Seu acesso não permite trocar ou excluir anexos.';
    end if;
    return new;
end;
$$;
create trigger documentos_anexos_proteger before update on documentos_anexos
    for each row execute function proteger_anexo_documento();

create function proteger_visto() returns trigger
language plpgsql security definer set search_path = public as $$
begin
    if auth.uid() is not null and nivel_vistos(old.pessoa_id) < 3 then
        if new.pessoa_id <> old.pessoa_id then
            raise exception 'Seu acesso não permite mudar de quem é este visto.';
        end if;
        if old.arquivo_url is not null and new.arquivo_url is distinct from old.arquivo_url then
            raise exception 'Seu acesso não permite trocar ou excluir anexos.';
        end if;
    end if;
    return new;
end;
$$;
create trigger documentos_vistos_proteger before update on documentos_vistos
    for each row execute function proteger_visto();

-- Pessoa excluída sai dos documentos em comum; se sobrar uma só, o documento passa a ser dela. Nada é apagado.
create function soltar_documentos_em_comum() returns trigger
language plpgsql security definer set search_path = public as $$
begin
    update documentos
    set participantes = case when cardinality(array_remove(participantes, old.id)) >= 2 then array_remove(participantes, old.id) end,
        pessoa_id = case when cardinality(array_remove(participantes, old.id)) = 1 then (array_remove(participantes, old.id))[1] end
    where participantes @> array[old.id];
    return old;
end;
$$;
create trigger documentos_pessoas_soltar_em_comum before delete on documentos_pessoas
    for each row execute function soltar_documentos_em_comum();

revoke all on function proteger_dono_documento() from public, anon, authenticated;
revoke all on function proteger_anexo_documento() from public, anon, authenticated;
revoke all on function proteger_visto() from public, anon, authenticated;
revoke all on function soltar_documentos_em_comum() from public, anon, authenticated;

-- 5) Policies ----------------------------------------------------------------------------------

drop policy documentos_leitura on documentos;
drop policy documentos_insercao on documentos;
drop policy documentos_alteracao on documentos;
drop policy documentos_exclusao on documentos;
create policy documentos_leitura on documentos for select to authenticated using (nivel_documento_linha(area, pessoa_id, participantes) >= 1);
create policy documentos_insercao on documentos for insert to authenticated with check (nivel_documento_linha(area, pessoa_id, participantes) >= 2);
create policy documentos_alteracao on documentos for update to authenticated
    using (nivel_documento_linha(area, pessoa_id, participantes) >= 2) with check (nivel_documento_linha(area, pessoa_id, participantes) >= 2);
create policy documentos_exclusao on documentos for delete to authenticated using (nivel_documento_linha(area, pessoa_id, participantes) >= 3);

drop function pode_documento_linha(text, uuid, boolean);

-- Campos e locais continuam em pode_documento(..., true): salvar o documento regrava o conjunto deles.
drop policy documentos_anexos_exclusao on documentos_anexos;
create policy documentos_anexos_exclusao on documentos_anexos for delete to authenticated using (nivel_documento(documento_id) >= 3);

alter table documentos_vistos enable row level security;
create policy documentos_vistos_leitura on documentos_vistos for select to authenticated using (nivel_vistos(pessoa_id) >= 1);
create policy documentos_vistos_insercao on documentos_vistos for insert to authenticated with check (nivel_vistos(pessoa_id) >= 2);
create policy documentos_vistos_alteracao on documentos_vistos for update to authenticated
    using (nivel_vistos(pessoa_id) >= 2) with check (nivel_vistos(pessoa_id) >= 2);
create policy documentos_vistos_exclusao on documentos_vistos for delete to authenticated using (nivel_vistos(pessoa_id) >= 3);

alter table documentos_acessos enable row level security;
create policy documentos_acessos_leitura on documentos_acessos for select to authenticated using (dono_id = auth.uid() or convidado_id = auth.uid());
create policy documentos_acessos_escrita on documentos_acessos for all to authenticated using (dono_id = auth.uid()) with check (dono_id = auth.uid());

drop policy documentos_pessoas_insercao on documentos_pessoas;
drop policy documentos_pessoas_alteracao on documentos_pessoas;
drop policy documentos_pessoas_exclusao on documentos_pessoas;
create policy documentos_pessoas_insercao on documentos_pessoas for insert to authenticated with check (pode_familia(2));
create policy documentos_pessoas_alteracao on documentos_pessoas for update to authenticated
    using (eh_admin() or usuario_id = auth.uid() or (usuario_id is null and pode_familia(2)))
    with check (eh_admin() or usuario_id = auth.uid() or (usuario_id is null and pode_familia(2)));
create policy documentos_pessoas_exclusao on documentos_pessoas for delete to authenticated
    using (eh_admin() or (usuario_id is null and pode_familia(3)));

drop policy privados_alteracao on storage.objects;
drop policy privados_exclusao on storage.objects;
create policy privados_alteracao on storage.objects for update to authenticated
    using (bucket_id in ('itens-docs', 'projetos-anexos', 'confidencial') and pode_objeto_excluir(bucket_id, name))
    with check (bucket_id in ('itens-docs', 'projetos-anexos', 'confidencial') and pode_objeto(bucket_id, name, true));
create policy privados_exclusao on storage.objects for delete to authenticated
    using (bucket_id in ('itens-docs', 'projetos-anexos', 'confidencial') and pode_objeto_excluir(bucket_id, name));

-- Tabelas novas também exigem o código de quem tem app autenticador (migration 0038).
create policy exige_mfa on documentos_vistos as restrictive for all to authenticated
    using ((select public.mfa_ok())) with check ((select public.mfa_ok()));
create policy exige_mfa on documentos_acessos as restrictive for all to authenticated
    using ((select public.mfa_ok())) with check ((select public.mfa_ok()));
