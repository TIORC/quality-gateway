-- ---------------------------------------------------------------------------
-- Atas de Reunião — Desenvolvedor do Sistema volta a gerenciar atas e tipos
-- ---------------------------------------------------------------------------
-- A migration 20261009000000 reescreveu `pode_gerenciar_tipos_reuniao` sem o
-- nível "Desenvolvedor do Sistema" (o front já o libera). Esta função é a base
-- de criar/editar tipos, efetivar a ata (enviar) e voltar para rascunho.
--
-- Como aplicar: cole no SQL editor do Lovable Cloud (ou Supabase). Idempotente.
-- ---------------------------------------------------------------------------

create or replace function public.pode_gerenciar_tipos_reuniao(email_caller text)
returns boolean
language sql
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.usuarios u
    left join public.colaboradores c
      on c.id = u.colaborador_id or lower(c.email) = lower(u.email)
    where lower(u.email) = lower(trim(coalesce(email_caller, '')))
      and u.ativo
      and (
        u.role in ('admin', 'gestor')
        or translate(lower(coalesce(c.setor, u.setor, '')),
                     'áàâãäéèêëíìîïóòôõöúùûüç',
                     'aaaaaeeeeiiiiooooouuuuc') = 'qualidade'
        or c.nivel_acesso in ('Gestor da Qualidade', 'Auxiliar da Qualidade', 'Desenvolvedor do Sistema')
        or translate(lower(coalesce(c.cargo, '')),
                     'áàâãäéèêëíìîïóòôõöúùûüç',
                     'aaaaaeeeeiiiiooooouuuuc') = 'coordenador da qualidade'
      )
  );
$$;

comment on function public.pode_gerenciar_tipos_reuniao(text) is
  'Indica se o usuário gerencia tipos de reunião e envia/reabre atas (Qualidade, Gestor, Auxiliar e Desenvolvedor do Sistema).';

grant execute on function public.pode_gerenciar_tipos_reuniao(text) to anon, authenticated;
