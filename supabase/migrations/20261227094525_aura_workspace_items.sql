create table if not exists public.aura_workspace_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('memory', 'skill', 'plugin')),
  name text not null check (char_length(name) between 1 and 100),
  description text not null default '' check (char_length(description) <= 500),
  content text not null default '' check (char_length(content) <= 12000),
  config jsonb not null default '{}'::jsonb,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists aura_workspace_items_user_kind_idx
  on public.aura_workspace_items(user_id, kind, created_at desc);
alter table public.aura_workspace_items enable row level security;
drop policy if exists aura_workspace_items_select_own on public.aura_workspace_items;
create policy aura_workspace_items_select_own on public.aura_workspace_items for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists aura_workspace_items_insert_own on public.aura_workspace_items;
create policy aura_workspace_items_insert_own on public.aura_workspace_items for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists aura_workspace_items_update_own on public.aura_workspace_items;
create policy aura_workspace_items_update_own on public.aura_workspace_items for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists aura_workspace_items_delete_own on public.aura_workspace_items;
create policy aura_workspace_items_delete_own on public.aura_workspace_items for delete to authenticated
  using ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.aura_workspace_items to authenticated;
grant select(user_id) on public.aura_api_keys to anon;
