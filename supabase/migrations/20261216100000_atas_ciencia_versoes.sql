-- ---------------------------------------------------------------------------
-- Atas de Reunião — ciência dos convocados e versões da ata
-- ---------------------------------------------------------------------------
-- Fluxo: a Qualidade finaliza e envia (efetivar_ata -> "aguardando_assinatura").
-- Cada convocado marca "Ciente e concordo" (vale como assinatura) ou "Discordo",
-- com o motivo. Quando todos os convocados estão cientes na versão atual, a ata
-- vira "assinada" (concluída). Se alguém discordar, a Qualidade volta a ata para
-- rascunho (`voltar_ata_rascunho`), edita e envia de novo: isso abre a próxima
-- versão, e as respostas das versões anteriores ficam guardadas como histórico.
--
-- Convocados = pessoas marcadas na ata (documento.marcados) + participantes do
-- tipo de reunião, quando a ata tem tipo.
--
-- Como aplicar: cole no SQL editor do Lovable Cloud (ou Supabase). Idempotente.
-- ---------------------------------------------------------------------------

alter table public.atas
  add column if not exists versao integer not null default 1;
comment on column public.atas.versao is 'Versão da ata; sobe a cada vez que ela volta para rascunho após o envio.';

alter table public.ata_assinaturas
  add column if not exists versao integer not null default 1,
  add column if not exists decisao text not null default 'ciente',
  add column if not exists motivo text not null default '';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'ata_assinaturas_decisao_check') then
    alter table public.ata_assinaturas
      add constraint ata_assinaturas_decisao_check check (decisao in ('ciente', 'discordo'));
  end if;
end;
$$;

-- Uma resposta por usuário por versão (antes era uma por ata).
alter table public.ata_assinaturas drop constraint if exists ata_assinaturas_ata_usuario_key;
create unique index if not exists ata_assinaturas_ata_usuario_versao_key
  on public.ata_assinaturas (ata, usuario, versao);

-- Convocados da ata (ids de public.usuarios) -------------------------------------------
create or replace function public.convocados_da_ata(ata_id uuid)
returns setof text
language sql
stable
security definer
set search_path = public
as $$
  select distinct pessoa ->> 'id'
    from public.atas a
    left join public.tipos_reuniao t on t.id = a.tipo_reuniao
    cross join lateral jsonb_array_elements(
      coalesce(case when jsonb_typeof(a.documento -> 'marcados') = 'array'
                    then a.documento -> 'marcados' end, '[]'::jsonb)
      || coalesce(case when jsonb_typeof(t.participantes) = 'array'
                       then t.participantes end, '[]'::jsonb)
    ) as pessoa
   where a.id = ata_id
     and coalesce(pessoa ->> 'id', '') <> '';
$$;

grant execute on function public.convocados_da_ata(uuid) to anon, authenticated;

-- Registrar a resposta do convocado ----------------------------------------------------
create or replace function public.registrar_ciencia(
  email_caller text,
  ata_id uuid,
  decisao text,
  motivo text default ''
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  ata public.atas%rowtype;
  usuario_id text := public.usuario_id_por_email(email_caller);
  pendentes integer;
begin
  if usuario_id is null then
    raise exception 'Usuário não encontrado.';
  end if;
  if decisao not in ('ciente', 'discordo') then
    raise exception 'Resposta inválida.';
  end if;
  if decisao = 'discordo' and btrim(coalesce(motivo, '')) = '' then
    raise exception 'Informe o motivo da discordância.';
  end if;

  select * into ata from public.atas a where a.id = ata_id for update;
  if ata.id is null then
    raise exception 'Ata não encontrada.';
  end if;
  if ata.status <> 'aguardando_assinatura' then
    raise exception 'Esta ata não está aberta para ciência.';
  end if;
  if not exists (select 1 from public.convocados_da_ata(ata_id) c where c = usuario_id) then
    raise exception 'Você não foi convocado para esta reunião.';
  end if;

  insert into public.ata_assinaturas (ata, usuario, versao, decisao, motivo, hash_conteudo, assinado_em)
  values (
    ata_id, usuario_id, ata.versao, decisao,
    case when decisao = 'discordo' then btrim(motivo) else '' end,
    md5(coalesce(ata.titulo, '') || coalesce(ata.texto, '') || ata.documento::text),
    now()
  )
  on conflict (ata, usuario, versao) do update
    set decisao = excluded.decisao,
        motivo = excluded.motivo,
        hash_conteudo = excluded.hash_conteudo,
        assinado_em = excluded.assinado_em;

  -- Concluída quando todos os convocados estão cientes na versão atual.
  select count(*) into pendentes
    from public.convocados_da_ata(ata_id) c
   where not exists (
     select 1 from public.ata_assinaturas s
      where s.ata = ata_id and s.usuario = c and s.versao = ata.versao and s.decisao = 'ciente'
   );
  if pendentes = 0 then
    update public.atas a set status = 'assinada' where a.id = ata_id;
    return 'assinada';
  end if;
  return 'aguardando_assinatura';
end;
$$;

comment on function public.registrar_ciencia(text, uuid, text, text) is
  'Registra "Ciente e concordo" ou "Discordo" (com motivo) de um convocado na versão atual da ata. Quando todos estão cientes, a ata vira assinada.';

grant execute on function public.registrar_ciencia(text, uuid, text, text) to anon, authenticated;

-- Voltar para rascunho abre a próxima versão ---------------------------------------------
create or replace function public.voltar_ata_rascunho(email_caller text, ata_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  ata public.atas%rowtype;
begin
  if not public.pode_gerenciar_tipos_reuniao(email_caller) then
    raise exception 'Sem permissão para alterar esta ata.';
  end if;

  select * into ata from public.atas a where a.id = ata_id;
  if ata.id is null then
    raise exception 'Ata não encontrada.';
  end if;
  if ata.status <> 'aguardando_assinatura' then
    raise exception 'Somente atas aguardando assinatura voltam para rascunho.';
  end if;

  update public.atas a
     set status = 'rascunho',
         versao = a.versao + 1
   where a.id = ata_id;
end;
$$;

grant execute on function public.voltar_ata_rascunho(text, uuid) to anon, authenticated;
