-- Run this in the Supabase SQL editor to enable admin operational views.

alter table public.bets
  add column if not exists category text not null default 'Sportsbook';

alter table public.bets
  add column if not exists virtual_match_keys jsonb not null default '[]'::jsonb,
  add column if not exists predictions jsonb not null default '[]'::jsonb,
  add column if not exists bet_legs jsonb not null default '[]'::jsonb,
  add column if not exists result text,
  add column if not exists settled_at timestamptz;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'bets_category_check'
      and conrelid = 'public.bets'::regclass
  ) then
    alter table public.bets
      add constraint bets_category_check
      check (category in ('Sportsbook', 'Virtuals', 'SRL', 'Jackpots'));
  end if;
end;
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.account_profiles
    where user_id = auth.uid()
      and is_admin = true
  );
$$;

grant execute on function public.is_admin() to authenticated;

grant select on public.weekly_referral_awards to authenticated;
drop policy if exists "Admins read weekly referral awards" on public.weekly_referral_awards;
create policy "Admins read weekly referral awards" on public.weekly_referral_awards
  for select using (public.is_admin());

drop policy if exists "Admins read all profiles" on public.account_profiles;
create policy "Admins read all profiles" on public.account_profiles
  for select using (public.is_admin());

drop policy if exists "Admins read all transactions" on public.transactions;
create policy "Admins read all transactions" on public.transactions
  for select using (public.is_admin());

drop policy if exists "Admins read all bets" on public.bets;
create policy "Admins read all bets" on public.bets
  for select using (public.is_admin());

drop policy if exists "Users insert own bets" on public.bets;
revoke insert on public.bets from authenticated;

drop policy if exists "Users update own bets" on public.bets;
drop policy if exists "Users delete own bets" on public.bets;
revoke update on public.bets from authenticated;
revoke update (status, result, settled_at) on public.bets from authenticated;
revoke delete on public.bets from authenticated;
