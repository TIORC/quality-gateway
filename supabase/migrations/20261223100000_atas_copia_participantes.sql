-- Atas de Reunião — cópia da ata aos participantes marcados com @ (com cadastro).
-- A notificação aparece no sino da plataforma; a ata não exige ciência dos participantes.

alter table public.notificacoes
  add column if not exists ata_id uuid references public.atas (id) on delete cascade;
create index if not exists notificacoes_ata_idx on public.notificacoes (ata_id);

comment on column public.notificacoes.ata_id is
  'Ata de reunião relacionada à notificação (ex.: cópia de ata a um participante).';

create or replace function public.notificar_copia_ata(email_caller text, ata_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  ata public.atas%rowtype;
  caller_nome text := '';
  caller_email text := '';
  pessoa jsonb;
  dest public.usuarios%rowtype;
  enviados integer := 0;
begin
  if not public.pode_gerenciar_tipos_reuniao(email_caller) then
    raise exception 'Sem permissão para enviar cópias desta ata.';
  end if;

  select * into ata from public.atas a where a.id = ata_id;
  if ata.id is null then
    raise exception 'Ata não encontrada.';
  end if;

  select coalesce(u.nome, ''), coalesce(lower(trim(u.email)), '')
    into caller_nome, caller_email
    from public.usuarios u
   where lower(trim(u.email)) = lower(trim(email_caller))
   limit 1;

  for pessoa in
    select value
      from jsonb_array_elements(
        coalesce(case when jsonb_typeof(ata.documento -> 'participantes') = 'array'
                      then ata.documento -> 'participantes' end, '[]'::jsonb)
      )
  loop
    -- Só participantes escolhidos com @ (com cadastro) recebem a cópia.
    if coalesce(pessoa ->> 'usuarioId', '') = '' then
      continue;
    end if;

    select * into dest
      from public.usuarios u
     where u.id::text = pessoa ->> 'usuarioId'
       and u.ativo
     limit 1;
    if dest.id is null or coalesce(trim(dest.email), '') = '' then
      continue;
    end if;

    -- Ata efetivada de novo não duplica a cópia.
    if exists (
      select 1 from public.notificacoes n
       where n.ata_id = ata.id
         and n.tipo = 'ata_copia'
         and lower(trim(n.destinatario_email)) = lower(trim(dest.email))
    ) then
      continue;
    end if;

    insert into public.notificacoes (
      destinatario_email, destinatario_nome, titulo, mensagem, tipo, ata_id, autor_nome, autor_email
    ) values (
      lower(trim(dest.email)), coalesce(dest.nome, ''),
      'Cópia de ata de reunião',
      coalesce(ata.titulo, '') || ' · ' || to_char(ata.data_reuniao, 'DD/MM/YYYY'),
      'ata_copia', ata.id, caller_nome, caller_email
    );
    enviados := enviados + 1;
  end loop;

  return enviados;
end;
$$;

comment on function public.notificar_copia_ata(text, uuid) is
  'Envia a cópia da ata, por notificação no sino, aos participantes marcados com @ que têm cadastro. Retorna quantas notificações foram criadas.';

grant execute on function public.notificar_copia_ata(text, uuid) to authenticated;
