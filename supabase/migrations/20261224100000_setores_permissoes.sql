-- ---------------------------------------------------------------------------
-- Permissões por setor (ex.: "Visualizar todos os POPs" para o setor Qualidade*)
-- ---------------------------------------------------------------------------
-- Adiciona `permissoes` em public.setores. Quem pertence ao setor herda as
-- permissões gravadas aqui, sem depender de grupo de acesso individual.
-- Chave conhecida hoje: {"ver_todos_pops": true}.
--
-- Como aplicar: cole este arquivo inteiro no SQL editor do Lovable Cloud (aba
-- Cloud). É idempotente: pode rodar novamente sem efeito colateral.
-- ---------------------------------------------------------------------------

alter table public.setores
  add column if not exists permissoes jsonb not null default '{}'::jsonb;

comment on column public.setores.permissoes is
  'Permissões concedidas ao setor inteiro, ex.: {"ver_todos_pops": true}.';
