-- ============================================================================
-- Daewon Today Ultimate — Supabase Auth + Cloud Sync Schema
-- Run this once in your Supabase Project -> SQL Editor
-- ============================================================================

create table if not exists public.user_app_data (
  user_id uuid primary key references auth.users(id) on delete cascade,
  grade integer not null default 2,
  class_name text not null default 'Asia',
  theme text not null default 'dark',
  settings jsonb not null default '{}'::jsonb,
  assignments jsonb not null default '[]'::jsonb,
  todos jsonb not null default '[]'::jsonb,
  notices jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_app_data enable row level security;

drop policy if exists "Users can view own app data" on public.user_app_data;
create policy "Users can view own app data"
  on public.user_app_data for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own app data" on public.user_app_data;
create policy "Users can insert own app data"
  on public.user_app_data for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own app data" on public.user_app_data;
create policy "Users can update own app data"
  on public.user_app_data for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
