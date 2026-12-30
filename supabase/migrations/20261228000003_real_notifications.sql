-- Durable, user-scoped notifications for settlement and wallet events.
-- Apply this migration in the Supabase SQL editor before testing the bell.

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null,
  title text not null,
  body text not null,
  data jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);

alter table public.notifications add column if not exists archived_at timestamptz;
create index if not exists notifications_user_active_created_idx
  on public.notifications (user_id, created_at desc) where archived_at is null;

alter table public.notifications enable row level security;

drop policy if exists "Users can read their notifications" on public.notifications;
create policy "Users can read their notifications"
  on public.notifications for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can update their notifications" on public.notifications;
create policy "Users can update their notifications"
  on public.notifications for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their notifications" on public.notifications;
create policy "Users can delete their notifications"
  on public.notifications for delete to authenticated
  using (auth.uid() = user_id);

revoke all on public.notifications from anon;
grant select, update, delete on public.notifications to authenticated;
grant all on public.notifications to service_role;

create or replace function public.create_bet_notification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text := new.status;
  v_stake numeric := coalesce((to_jsonb(new)->>'stake')::numeric, 0);
  v_payout numeric := coalesce((to_jsonb(new)->>'winnings')::numeric, (to_jsonb(new)->>'potential_win')::numeric, 0);
  v_type text;
  v_title text;
  v_body text;
begin
  if tg_op <> 'UPDATE' or old.status is not distinct from new.status then
    return new;
  end if;

  if v_status = 'Won' then
    v_type := 'bet_won';
    v_title := 'Bet #' || new.id || ' won';
    v_body := 'Your bet won' || case when v_payout > 0 then ' — payout KSh ' || to_char(v_payout, 'FM999999990.00') else '' end
      || ', stake KSh ' || to_char(v_stake, 'FM999999990.00') || '.';
  elsif v_status = 'Lost' then
    v_type := 'bet_lost';
    v_title := 'Bet #' || new.id || ' settled';
    v_body := 'Your bet was settled as lost. Stake: KSh ' || to_char(v_stake, 'FM999999990.00') || '.';
  elsif v_status = 'Cashed out' then
    v_type := 'bet_cashout';
    v_title := 'Bet #' || new.id || ' cashed out';
    v_body := 'Your cash-out was completed.';
  elsif v_status = 'Cancelled' then
    v_type := 'bet_cancelled';
    v_title := 'Bet #' || new.id || ' cancelled';
    v_body := 'Your bet was cancelled and any eligible refund was processed.';
  else
    return new;
  end if;

  insert into public.notifications (user_id, type, title, body, data)
  values (new.user_id, v_type, v_title, v_body,
    jsonb_build_object('bet_id', new.id, 'status', v_status, 'stake', v_stake, 'payout', v_payout));
  return new;
end;
$$;

drop trigger if exists bets_notification_trigger on public.bets;
create trigger bets_notification_trigger
  after update of status on public.bets
  for each row execute function public.create_bet_notification();

create or replace function public.create_wallet_notification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and old.status is not distinct from new.status then
    return new;
  end if;
  if new.type in ('Deposit', 'Withdrawal') and new.status in ('Completed', 'Failed', 'Rejected') then
    insert into public.notifications (user_id, type, title, body, data)
    values (
      new.user_id,
      lower(new.type) || '_' || lower(new.status),
      new.type || ' ' || lower(new.status),
      new.type || ' of KSh ' || to_char(coalesce(new.amount, 0), 'FM999999990.00') || ' is now ' || lower(new.status) || '.',
      jsonb_build_object('transaction_id', new.id, 'transaction_type', new.type, 'amount', new.amount, 'status', new.status)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists transactions_notification_trigger on public.transactions;
create trigger transactions_notification_trigger
  after insert or update of status on public.transactions
  for each row execute function public.create_wallet_notification();

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
exception when undefined_object then
  raise notice 'supabase_realtime publication is not available; enable Realtime for notifications manually.';
end $$;
