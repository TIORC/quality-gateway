-- Acervo de atas antigas: pastas (como no Google Drive) + arquivos de atas feitas antes do sistema.
-- Leitura: qualquer usuário ativo. Escrita: quem gerencia atas (Qualidade/Desenvolvedor).

create table if not exists public.acervo_pastas (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (btrim(nome) <> ''),
  pai_id uuid references public.acervo_pastas (id) on delete restrict,
  criado_por text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.acervo_atas (
  id uuid primary key default gen_random_uuid(),
  pasta_id uuid references public.acervo_pastas (id) on delete restrict,
  nome text not null check (btrim(nome) <> ''),
  data_ata date not null,
  arquivo text not null,
  nome_original text not null default '',
  tamanho bigint not null default 0,
  enviado_por text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists acervo_pastas_pai_idx on public.acervo_pastas (pai_id);
create index if not exists acervo_atas_pasta_idx on public.acervo_atas (pasta_id);

alter table public.acervo_pastas enable row level security;
alter table public.acervo_atas enable row level security;

create or replace function public.pode_gerir_acervo()
returns boolean
language sql stable security definer set search_path = public
as $$ select public.pode_gerenciar_tipos_reuniao(coalesce(auth.jwt() ->> 'email', '')) $$;
grant execute on function public.pode_gerir_acervo() to authenticated;

do $$
declare t text;
begin
  foreach t in array array['acervo_pastas', 'acervo_atas'] loop
    execute format('drop policy if exists "%1$s: leitura" on public.%1$s', t);
    execute format('create policy "%1$s: leitura" on public.%1$s for select to authenticated using ((select public.usuario_ativo()))', t);
    execute format('drop policy if exists "%1$s: escrita" on public.%1$s', t);
    execute format('create policy "%1$s: escrita" on public.%1$s for all to authenticated using ((select public.usuario_ativo()) and public.pode_gerir_acervo()) with check ((select public.usuario_ativo()) and public.pode_gerir_acervo())', t);
  end loop;
end $$;

-- Bucket privado dos arquivos.
insert into storage.buckets (id, name, public)
values ('atas-acervo', 'atas-acervo', false)
on conflict (id) do update set public = false;

drop policy if exists "atas-acervo: leitura" on storage.objects;
create policy "atas-acervo: leitura" on storage.objects for select to authenticated
  using (bucket_id = 'atas-acervo' and (select public.usuario_ativo()));

drop policy if exists "atas-acervo: envio" on storage.objects;
create policy "atas-acervo: envio" on storage.objects for insert to authenticated
  with check (bucket_id = 'atas-acervo' and (select public.usuario_ativo()) and public.pode_gerir_acervo());

drop policy if exists "atas-acervo: exclusao" on storage.objects;
create policy "atas-acervo: exclusao" on storage.objects for delete to authenticated
  using (bucket_id = 'atas-acervo' and (select public.usuario_ativo()) and public.pode_gerir_acervo());
