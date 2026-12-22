-- ---------------------------------------------------------------------------
-- Políticas: unidades aplicáveis.
-- `unidades` guarda os nomes das unidades (public.unidades.nome) em que a
-- política vale. Lista vazia = "Todas as unidades" (padrão para as políticas
-- já existentes, que continuam visíveis a todos).
-- Só a Qualidade altera o campo (regra aplicada em src/lib/politicas.ts).
-- Idempotente: pode rodar de novo sem efeito colateral.
-- ---------------------------------------------------------------------------
alter table public.politicas
  add column if not exists unidades text[] not null default '{}'::text[];

comment on column public.politicas.unidades is
  'Unidades em que a política vale (nomes de public.unidades). Vazio = todas as unidades.';
