-- ---------------------------------------------------------------------------
-- Atas de Reunião — sugestão na ciência, histórico de versões assinadas,
-- alterações destacadas após a assinatura e registro de leitura por unidade/setor.
-- Idempotente. Cole no SQL editor do Lovable Cloud (ou Supabase).
-- ---------------------------------------------------------------------------

-- 1) Sugestão como resposta da ciência -----------------------------------------------
alter table public.ata_assinaturas drop constraint if exists ata_assinaturas_decisao_check;
alter table public.ata_assinaturas
  add constraint ata_assinaturas_decisao_check check (decisao in ('ciente', 'discordo', 'sugestao'));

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
  if decisao not in ('ciente', 'discordo', 'sugestao') then
    raise exception 'Resposta inválida.';
  end if;
  -- Discordância e sugestão exigem o texto; a sugestão não conta como ciência.
  if decisao in ('discordo', 'sugestao') and btrim(coalesce(motivo, '')) = '' then
    raise exception 'Informe o texto da resposta.';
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
    case when decisao in ('discordo', 'sugestao') then btrim(motivo) else '' end,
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

grant execute on function public.registrar_ciencia(text, uuid, text, text) to anon, authenticated;

-- 2) Histórico: conteúdo de cada versão enviada ------------------------------------
create table if not exists public.ata_versoes (
  ata uuid not null references public.atas (id) on delete cascade,
  versao integer not null,
  titulo text not null default '',
  data_reuniao date,
  texto text not null default '',
  documento jsonb not null default '{}'::jsonb,
  criado_em timestamptz not null default now(),
  primary key (ata, versao)
);

create or replace function public.guardar_versao_ata()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'aguardando_assinatura' and old.status is distinct from new.status then
    insert into public.ata_versoes (ata, versao, titulo, data_reuniao, texto, documento)
    values (new.id, new.versao, new.titulo, new.data_reuniao, new.texto, new.documento)
    on conflict (ata, versao) do update
      set titulo = excluded.titulo,
          data_reuniao = excluded.data_reuniao,
          texto = excluded.texto,
          documento = excluded.documento,
          criado_em = now();
  end if;
  return new;
end;
$$;

drop trigger if exists atas_guardar_versao on public.atas;
create trigger atas_guardar_versao
  after update of status on public.atas
  for each row execute function public.guardar_versao_ata();

-- 3) Alterações destacadas após a assinatura ---------------------------------------
create table if not exists public.ata_alteracoes (
  id uuid primary key default gen_random_uuid(),
  ata uuid not null references public.atas (id) on delete cascade,
  versao integer not null,
  secao text not null default '',
  item integer,
  rotulo text not null default '',
  antes text not null default '',
  depois text not null default '',
  criado_em timestamptz not null default now()
);
create index if not exists ata_alteracoes_ata_versao_idx on public.ata_alteracoes (ata, versao);

-- Grava as alterações da versão nova e avisa os convocados. Só conta quando a versão
-- anterior foi assinada por todos (ata concluída); antes disso não há o que destacar.
create or replace function public.registrar_alteracoes_ata(
  email_caller text,
  ata_id uuid,
  itens jsonb
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  ata public.atas%rowtype;
  anterior_assinada boolean;
  item jsonb;
  total integer := 0;
  dest record;
  caller_nome text := '';
  caller_email text := '';
begin
  if not public.pode_gerenciar_tipos_reuniao(email_caller) then
    raise exception 'Sem permissão para registrar alterações desta ata.';
  end if;

  select * into ata from public.atas a where a.id = ata_id;
  if ata.id is null then
    raise exception 'Ata não encontrada.';
  end if;
  if ata.status <> 'aguardando_assinatura' or ata.versao < 2 then
    return 0;
  end if;

  select not exists (
    select 1 from public.convocados_da_ata(ata_id) c
     where not exists (
       select 1 from public.ata_assinaturas s
        where s.ata = ata_id and s.usuario = c and s.versao = ata.versao - 1 and s.decisao = 'ciente'
     )
  ) into anterior_assinada;
  if not anterior_assinada then
    return 0;
  end if;

  select coalesce(u.nome, ''), coalesce(lower(trim(u.email)), '')
    into caller_nome, caller_email
    from public.usuarios u
   where lower(trim(u.email)) = lower(trim(email_caller))
   limit 1;

  delete from public.ata_alteracoes a where a.ata = ata_id and a.versao = ata.versao;

  for item in select value from jsonb_array_elements(coalesce(itens, '[]'::jsonb))
  loop
    insert into public.ata_alteracoes (ata, versao, secao, item, rotulo, antes, depois)
    values (
      ata_id, ata.versao,
      coalesce(item ->> 'secao', ''),
      nullif(item ->> 'item', '')::integer,
      coalesce(item ->> 'rotulo', ''),
      coalesce(item ->> 'antes', ''),
      coalesce(item ->> 'depois', '')
    );
    total := total + 1;
  end loop;

  if total = 0 then
    return 0;
  end if;

  -- Aviso no sino de cada convocado ativo.
  for dest in
    select u.email, u.nome
      from public.convocados_da_ata(ata_id) c
      join public.usuarios u on u.id::text = c
     where u.ativo and coalesce(trim(u.email), '') <> ''
  loop
    insert into public.notificacoes (
      destinatario_email, destinatario_nome, titulo, mensagem, tipo, ata_id, autor_nome, autor_email
    ) values (
      lower(trim(dest.email)), coalesce(dest.nome, ''),
      'Ata alterada após a assinatura',
      coalesce(ata.titulo, '') || ' · versão ' || ata.versao || ' · ' || total || ' ponto(s) alterado(s), destacados na ata',
      'ata_alterada', ata.id, caller_nome, caller_email
    );
  end loop;

  return total;
end;
$$;

grant execute on function public.registrar_alteracoes_ata(text, uuid, jsonb) to authenticated;

-- 4) Registro de leitura (unidade e setor de quem abriu a ata) ----------------------
create table if not exists public.ata_leituras (
  ata uuid not null references public.atas (id) on delete cascade,
  usuario text not null,
  versao integer not null,
  visto_em timestamptz not null default now(),
  unidade text not null default '',
  setor text not null default '',
  primary key (ata, usuario, versao)
);

create or replace function public.registrar_leitura_ata(email_caller text, ata_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  ata public.atas%rowtype;
  usuario_id text := public.usuario_id_por_email(email_caller);
  eu public.usuarios%rowtype;
begin
  if usuario_id is null then
    raise exception 'Usuário não encontrado.';
  end if;
  select * into ata from public.atas a where a.id = ata_id;
  if ata.id is null then
    raise exception 'Ata não encontrada.';
  end if;
  if not (
    exists (select 1 from public.convocados_da_ata(ata_id) c where c = usuario_id)
    or public.pode_gerenciar_tipos_reuniao(email_caller)
  ) then
    return;
  end if;

  select * into eu from public.usuarios u where u.id::text = usuario_id limit 1;

  insert into public.ata_leituras (ata, usuario, versao, unidade, setor)
  values (ata_id, usuario_id, ata.versao, coalesce(eu.unidade, ''), coalesce(eu.setor, ''))
  on conflict (ata, usuario, versao) do nothing;
end;
$$;

grant execute on function public.registrar_leitura_ata(text, uuid) to authenticated;

-- Acompanhamento para a Qualidade: cada convocado com leitura, unidade, setor e ciência.
create or replace function public.acompanhamento_ata(email_caller text, ata_id uuid)
returns table (
  usuario text,
  nome text,
  unidade text,
  setor text,
  visto_em timestamptz,
  decisao text,
  assinado_em timestamptz,
  motivo text
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  versao_atual integer;
begin
  if not public.pode_gerenciar_tipos_reuniao(email_caller) then
    raise exception 'Sem permissão para acompanhar esta ata.';
  end if;
  select a.versao into versao_atual from public.atas a where a.id = ata_id;
  if versao_atual is null then
    raise exception 'Ata não encontrada.';
  end if;

  return query
  select c.usuario_id,
         coalesce(u.nome, '')::text,
         coalesce(l.unidade, u.unidade, '')::text,
         coalesce(l.setor, u.setor, '')::text,
         l.visto_em,
         s.decisao,
         s.assinado_em,
         coalesce(s.motivo, '')::text
    from (select distinct x as usuario_id from public.convocados_da_ata(ata_id) x) c
    left join public.usuarios u on u.id::text = c.usuario_id
    left join public.ata_leituras l
      on l.ata = ata_id and l.usuario = c.usuario_id and l.versao = versao_atual
    left join public.ata_assinaturas s
      on s.ata = ata_id and s.usuario = c.usuario_id and s.versao = versao_atual
   order by coalesce(u.nome, '');
end;
$$;

grant execute on function public.acompanhamento_ata(text, uuid) to authenticated;

-- 5) RLS: histórico e alterações legíveis por usuários ativos; leitura só pelas funções.
alter table public.ata_versoes enable row level security;
alter table public.ata_alteracoes enable row level security;
alter table public.ata_leituras enable row level security;

drop policy if exists "ata_versoes: leitura" on public.ata_versoes;
create policy "ata_versoes: leitura" on public.ata_versoes for select to authenticated
  using ((select public.usuario_ativo()));

drop policy if exists "ata_alteracoes: leitura" on public.ata_alteracoes;
create policy "ata_alteracoes: leitura" on public.ata_alteracoes for select to authenticated
  using ((select public.usuario_ativo()));

-- ata_leituras: sem políticas de acesso direto (somente pelas funções acima).
