-- Aura AI v1: database hardening for authenticated conversation history.
-- Guest conversations are intentionally not persisted in the database.

create index if not exists conversations_user_updated_idx
  on public.conversations (user_id, updated_at desc);

create index if not exists messages_conversation_created_idx
  on public.messages (conversation_id, created_at asc);

create index if not exists messages_user_created_idx
  on public.messages (user_id, created_at desc);

alter table public.profiles enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'messages_role_check'
      and conrelid = 'public.messages'::regclass
  ) then
    alter table public.messages
      add constraint messages_role_check
      check (role in ('user', 'assistant'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'messages_content_length_check'
      and conrelid = 'public.messages'::regclass
  ) then
    alter table public.messages
      add constraint messages_content_length_check
      check (char_length(content) between 1 and 24000);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'conversations_title_length_check'
      and conrelid = 'public.conversations'::regclass
  ) then
    alter table public.conversations
      add constraint conversations_title_length_check
      check (char_length(title) between 1 and 120);
  end if;
end $$;

revoke all on table public.profiles, public.conversations, public.messages from anon;
grant select, insert, update, delete on table public.profiles, public.conversations, public.messages to authenticated;
