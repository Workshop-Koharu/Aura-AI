create table if not exists public.aura_api_conversations (
  api_key_id uuid primary key references public.aura_api_keys(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  messages jsonb not null default '[]'::jsonb check (jsonb_typeof(messages) = 'array'),
  updated_at timestamptz not null default now()
);
create index if not exists aura_api_conversations_user_updated_idx on public.aura_api_conversations(user_id, updated_at desc);
alter table public.aura_api_conversations enable row level security;
revoke all on public.aura_api_conversations from anon, authenticated;
grant all on public.aura_api_conversations to service_role;
