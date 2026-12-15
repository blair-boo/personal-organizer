-- Esquemas de cores criados por cada login (Settings > App > Novo esquema).
-- Os 6 padrão ficam no código (src/lib/esquemasCores.ts) e todos veem; estes são só de quem criou.
-- "claro" e "escuro": {"bg": "#rrggbb", "text": "#rrggbb", ...}. O app só usa valores hex válidos.

create table public.esquemas_cores_usuario (
    id uuid primary key default gen_random_uuid(),
    usuario_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
    nome text not null check (length(trim(nome)) between 1 and 40),
    claro jsonb not null check (jsonb_typeof(claro) = 'object'),
    escuro jsonb not null check (jsonb_typeof(escuro) = 'object'),
    criado_em timestamptz not null default now(),
    atualizado_em timestamptz not null default now()
);

create index esquemas_cores_usuario_dono on public.esquemas_cores_usuario (usuario_id);

alter table public.esquemas_cores_usuario enable row level security;

create policy esquemas_cores_usuario_dono on public.esquemas_cores_usuario
    for all to authenticated
    using (usuario_id = (select auth.uid()))
    with check (usuario_id = (select auth.uid()));

create policy exige_mfa on public.esquemas_cores_usuario as restrictive for all to authenticated
    using ((select public.mfa_ok())) with check ((select public.mfa_ok()));
