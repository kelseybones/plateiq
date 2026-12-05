-- PlateIQ database schema. Run once in Supabase: Dashboard → SQL Editor → New query → paste → Run.
-- Row Level Security means each signed-in user can only read and change their own rows.

-- One row per user: their plan and body stats (see PROFILE_FIELDS in src/data.js)
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  data        jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- One row per logged food item
create table if not exists public.meals (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day         date not null,                 -- the user's local calendar day
  slot        text not null check (slot in ('breakfast', 'lunch', 'dinner', 'snack')),
  time        text,                          -- "HH:MM"
  name        text not null,
  grams       numeric,
  unit        text check (unit in ('g', 'ml')),
  kcal        numeric not null default 0,
  p           numeric not null default 0,
  c           numeric not null default 0,
  f           numeric not null default 0,
  food        jsonb,                         -- the food it was logged from (per-serving values)
  created_at  timestamptz not null default now()
);

create index if not exists meals_user_day_idx on public.meals (user_id, day);

-- Signed-in users may use these tables (rows are still limited by the policies below).
-- Newer Supabase projects don't grant this automatically. Signed-out visitors get nothing.
grant select, insert, update, delete on public.profiles, public.meals to authenticated;

alter table public.profiles enable row level security;
alter table public.meals    enable row level security;

drop policy if exists "Own profile" on public.profiles;
create policy "Own profile" on public.profiles
  for all to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Lets a signed-in user permanently delete their own account (the app's Settings → Delete account).
-- Their profile and meals are removed with it (on delete cascade).
create or replace function public.delete_account()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from auth.users where id = (select auth.uid());
$$;
revoke execute on function public.delete_account() from public, anon;
grant execute on function public.delete_account() to authenticated;

drop policy if exists "Own meals" on public.meals;
create policy "Own meals" on public.meals
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
