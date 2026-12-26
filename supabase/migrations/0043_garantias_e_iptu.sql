-- Garantias em lista e parcelas do IPTU (leitor de documentos).
--  * itens_garantias: cada item pode ter várias garantias, de três origens: prazo contado da nota fiscal,
--    documento de garantia (certificado) e garantia estendida comprada. Segue a permissão de Apartamento > Itens.
--    A data que já existia em itens.garantia_ate vira a primeira garantia do item. A coluna itens.garantia_ate
--    fica como está, sem uso.
--  * documentos_parcelas: parcelas de um documento (IPTU). Segue o documento, que é da área Apartamento.
--  * Link de calendário: opção de incluir as parcelas do IPTU em aberto.
-- O tipo do documento fica em documentos.modelo ('iptu' ou 'certidao_debitos') e o aviso das parcelas em
-- documentos.aviso_dias, que já existem.

-- 1) Tabelas -------------------------------------------------------------------------------------

create table itens_garantias (
    id uuid primary key default gen_random_uuid(),
    item_id uuid not null references itens(id) on delete cascade,
    origem text not null check (origem in ('nota', 'documento', 'estendida')),
    cobre text,
    prazo_meses integer check (prazo_meses is null or prazo_meses > 0),
    inicio date,
    fim date not null,
    -- Seguradora, loja ou fabricante.
    empresa text,
    -- Número da apólice ou do certificado.
    numero text,
    valor_pago numeric(12, 2),
    arquivo_url text,
    nome_arquivo text,
    criado_em timestamptz not null default now(),
    check (inicio is null or inicio <= fim)
);
create index idx_itens_garantias_item on itens_garantias (item_id);

create table documentos_parcelas (
    id uuid primary key default gen_random_uuid(),
    documento_id uuid not null references documentos(id) on delete cascade,
    numero integer not null check (numero > 0),
    vencimento date not null,
    valor numeric(12, 2),
    linha_digitavel text,
    paga_em date,
    criado_em timestamptz not null default now()
);
create index idx_documentos_parcelas_documento on documentos_parcelas (documento_id);

-- 2) Dados atuais: "Garantia até" vira a primeira garantia -------------------------------------------

insert into itens_garantias (item_id, origem, cobre, inicio, fim)
select id, 'nota', 'Produto', case when data_compra <= garantia_ate then data_compra end, garantia_ate
from itens
where garantia_ate is not null;

-- 3) Policies ------------------------------------------------------------------------------------

alter table itens_garantias enable row level security;
create policy itens_garantias_leitura on itens_garantias for select to authenticated using (pode_aba('apartamento:itens', false));
create policy itens_garantias_insercao on itens_garantias for insert to authenticated with check (pode_aba('apartamento:itens', true));
create policy itens_garantias_alteracao on itens_garantias for update to authenticated
    using (pode_aba('apartamento:itens', true)) with check (pode_aba('apartamento:itens', true));
create policy itens_garantias_exclusao on itens_garantias for delete to authenticated using (pode_aba('apartamento:itens', true));

alter table documentos_parcelas enable row level security;
create policy documentos_parcelas_leitura on documentos_parcelas for select to authenticated using (pode_documento(documento_id, false));
create policy documentos_parcelas_insercao on documentos_parcelas for insert to authenticated with check (pode_documento(documento_id, true));
create policy documentos_parcelas_alteracao on documentos_parcelas for update to authenticated
    using (pode_documento(documento_id, true)) with check (pode_documento(documento_id, true));
create policy documentos_parcelas_exclusao on documentos_parcelas for delete to authenticated using (pode_documento(documento_id, true));

-- Tabelas novas também exigem o código de quem tem app autenticador (migration 0038).
create policy exige_mfa on itens_garantias as restrictive for all to authenticated
    using ((select public.mfa_ok())) with check ((select public.mfa_ok()));
create policy exige_mfa on documentos_parcelas as restrictive for all to authenticated
    using ((select public.mfa_ok())) with check ((select public.mfa_ok()));

-- 4) Calendário ----------------------------------------------------------------------------------

alter table documentos_calendario_feeds add column incluir_iptu boolean not null default false;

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
        'tarefas', pode_aba_de(p_usuario, 'apartamento:tarefas', false),
        'iptu', pode_aba_de(p_usuario, 'documentos:apartamento', false)
    );
$$;
