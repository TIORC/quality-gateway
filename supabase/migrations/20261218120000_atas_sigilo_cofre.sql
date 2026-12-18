-- Cofre das atas sigilosas.
-- O conteúdo sigiloso é cifrado NO NAVEGADOR (AES-GCM) com uma chave de dados aleatória (DEK).
-- A DEK fica aqui só ENVOLVIDA (cifrada) por uma chave derivada da senha (PBKDF2) que apenas os
-- titulares conhecem. A senha e a DEK nunca chegam ao banco: quem lê o banco enxerga só texto cifrado.

create table if not exists public.sigilo_cofre (
  id integer primary key default 1 check (id = 1),
  salt text not null,
  iteracoes integer not null check (iteracoes >= 100000),
  dek_envolvida text not null,
  titulares text[] not null check (cardinality(titulares) between 1 and 5),
  atualizado_em timestamptz not null default now()
);

alter table public.sigilo_cofre enable row level security;

-- Texto cifrado: qualquer usuário ativo pode ler (sem a senha, não abre).
drop policy if exists "sigilo_cofre: leitura" on public.sigilo_cofre;
create policy "sigilo_cofre: leitura" on public.sigilo_cofre
  for select to authenticated using ((select public.usuario_ativo()));

-- Só existe um cofre (id = 1): criado uma vez, por alguém que já conste como titular.
drop policy if exists "sigilo_cofre: criacao" on public.sigilo_cofre;
create policy "sigilo_cofre: criacao" on public.sigilo_cofre
  for insert to authenticated
  with check (
    (select public.usuario_ativo())
    and lower(coalesce(auth.jwt() ->> 'email', '')) = any (select lower(t) from unnest(titulares) t)
  );

-- Troca de senha: só titulares.
drop policy if exists "sigilo_cofre: troca de senha" on public.sigilo_cofre;
create policy "sigilo_cofre: troca de senha" on public.sigilo_cofre
  for update to authenticated
  using (lower(coalesce(auth.jwt() ->> 'email', '')) = any (select lower(t) from unnest(titulares) t))
  with check (lower(coalesce(auth.jwt() ->> 'email', '')) = any (select lower(t) from unnest(titulares) t));
