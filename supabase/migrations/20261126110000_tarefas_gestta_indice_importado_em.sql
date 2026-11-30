-- ---------------------------------------------------------------------------
-- Índice em tarefas_gestta.importado_em
-- ---------------------------------------------------------------------------
-- A sincronização incremental da tela Indicadores busca "importado_em > última
-- sincronização". Sem índice, o banco varre a tabela inteira (~400 mil linhas) a
-- cada página e estoura o tempo limite (erro 500). Este índice resolve isso.
--
-- Não apaga nem altera dados. Idempotente.
-- Como aplicar: cole no SQL editor do Lovable Cloud (ou Supabase).
-- ---------------------------------------------------------------------------

create index if not exists tarefas_gestta_importado_em_idx
  on public.tarefas_gestta (importado_em);

analyze public.tarefas_gestta;
