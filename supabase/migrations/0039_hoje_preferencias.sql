-- Personalização da aba Hoje, por login (vale em todos os aparelhos da pessoa).
-- "blocos" é a lista ordenada de assuntos com o modo de cada um:
--   [{"chave": "tarefas", "modo": "ambos"}, ...]  modo: cartao | secao | ambos | oculto
-- Sem linha = o app usa o padrão (src/lib/painelHoje.ts). Cada login só vê e grava a própria linha.

create table public.hoje_preferencias (
    usuario_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
    blocos jsonb not null default '[]'::jsonb,
    atualizado_em timestamptz not null default now(),
    constraint blocos_e_lista check (jsonb_typeof(blocos) = 'array')
);

alter table public.hoje_preferencias enable row level security;

create policy hoje_preferencias_dono on public.hoje_preferencias
    for all to authenticated
    using (usuario_id = (select auth.uid()))
    with check (usuario_id = (select auth.uid()));

create policy exige_mfa on public.hoje_preferencias as restrictive for all to authenticated
    using ((select public.mfa_ok())) with check ((select public.mfa_ok()));
