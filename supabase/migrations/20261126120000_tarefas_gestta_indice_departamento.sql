-- ---------------------------------------------------------------------------
-- Índice (departamento, id) em tarefas_gestta
-- ---------------------------------------------------------------------------
-- A tela Indicadores carrega só as tarefas do setor de quem a abre, por nome
-- exato de departamento e em páginas por id. Com este índice, cada página é uma
-- leitura direta do setor. Sem ele, o banco varre as ~475 mil linhas e estoura o
-- tempo limite (erro "canceling statement due to statement timeout").
--
-- Não apaga nem altera dados. Idempotente.
-- Como aplicar: cole no SQL editor do Lovable Cloud (ou Supabase).
-- ---------------------------------------------------------------------------

create index if not exists tarefas_gestta_departamento_id_idx
  on public.tarefas_gestta (departamento, id);

analyze public.tarefas_gestta;
