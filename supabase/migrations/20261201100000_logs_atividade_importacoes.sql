-- ---------------------------------------------------------------------------
-- Logs de atividade: importações de tarefas (ação "importado", entidade "tarefas")
-- ---------------------------------------------------------------------------
-- Amplia as listas aceitas nas colunas acao e entidade. Não apaga nem altera
-- registros existentes. Idempotente.
-- Como aplicar: cole no SQL editor do Lovable Cloud (ou Supabase).
-- ---------------------------------------------------------------------------

alter table public.logs_atividade drop constraint if exists logs_atividade_acao_check;
alter table public.logs_atividade
  add constraint logs_atividade_acao_check
  check (acao in ('adicionado', 'editado', 'movimentado', 'excluido', 'importado', 'entrou', 'saiu', 'acessou'));

alter table public.logs_atividade drop constraint if exists logs_atividade_entidade_check;
alter table public.logs_atividade
  add constraint logs_atividade_entidade_check
  check (entidade in ('pop', 'politica', 'tarefas', 'sistema'));
