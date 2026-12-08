create table if not exists public.bot_credentials (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null unique references public.bot_projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  token_ciphertext text not null,
  token_iv text not null,
  token_auth_tag text not null,
  bot_user_id text,
  bot_username text,
  enabled boolean not null default false,
  runtime_status text not null default 'stopped'
    check (runtime_status in ('stopped','starting','online','error')),
  runtime_message text,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists bot_credentials_user_idx
  on public.bot_credentials (user_id, updated_at desc);
create index if not exists bot_credentials_enabled_idx
  on public.bot_credentials (enabled) where enabled = true;

alter table public.bot_credentials enable row level security;

drop policy if exists "Users can view their own bot credentials" on public.bot_credentials;
create policy "Users can view their own bot credentials"
  on public.bot_credentials for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create their own bot credentials" on public.bot_credentials;
create policy "Users can create their own bot credentials"
  on public.bot_credentials for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own bot credentials" on public.bot_credentials;
create policy "Users can update their own bot credentials"
  on public.bot_credentials for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own bot credentials" on public.bot_credentials;
create policy "Users can delete their own bot credentials"
  on public.bot_credentials for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on table public.bot_credentials from anon;
revoke all on table public.bot_credentials from authenticated;
grant select, insert, update, delete on table public.bot_credentials to authenticated;
