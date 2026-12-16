-- ---------------------------------------------------------------------------
-- Controle de acesso por unidade (Configurações > Acesso por unidade).
-- Guarda em `unidades.acesso` as telas do menu que a unidade libera:
--   { "rotas": ["/ocorrencias", "/indicadores", ...] }
-- Sem valor (objeto vazio) = sem restrição, como antes desta migração.
-- Idempotente: pode rodar de novo sem efeito colateral.
-- ---------------------------------------------------------------------------
alter table public.unidades
  add column if not exists acesso jsonb not null default '{}'::jsonb;

comment on column public.unidades.acesso is
  'Controle de acesso da unidade: {"rotas": [...]} com as telas liberadas. Vazio = sem restrição.';
