create table if not exists public.aura_api_keys (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 name text not null default 'My API key' check (char_length(name) between 1 and 60),
 key_prefix text not null, key_hash text not null unique,
 created_at timestamptz not null default now(), last_used_at timestamptz, revoked_at timestamptz
);
create index if not exists aura_api_keys_user_created_idx on public.aura_api_keys(user_id,created_at desc);
alter table public.aura_api_keys enable row level security;
revoke all on public.aura_api_keys from anon,authenticated;
grant select(id,user_id,name,key_prefix,created_at,last_used_at,revoked_at),insert on public.aura_api_keys to authenticated;
grant update(revoked_at) on public.aura_api_keys to authenticated;
create policy "Users can view their own Aura API keys" on public.aura_api_keys for select to authenticated using ((select auth.uid())=user_id);
create policy "Users can create their own Aura API keys" on public.aura_api_keys for insert to authenticated with check ((select auth.uid())=user_id);
create policy "Users can revoke their own Aura API keys" on public.aura_api_keys for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
grant select(id,key_hash) on public.aura_api_keys to anon;
grant update(last_used_at) on public.aura_api_keys to anon;
create policy "Anon can verify an Aura API key hash" on public.aura_api_keys for select to anon using (revoked_at is null and key_hash=coalesce((current_setting('request.headers',true)::jsonb->>'x-aura-key-hash'),''));
create policy "Anon can update last used for matching Aura key" on public.aura_api_keys for update to anon using (revoked_at is null and key_hash=coalesce((current_setting('request.headers',true)::jsonb->>'x-aura-key-hash'),'')) with check (revoked_at is null and key_hash=coalesce((current_setting('request.headers',true)::jsonb->>'x-aura-key-hash'),''));
