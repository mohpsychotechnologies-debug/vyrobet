-- Apply after supabase-bet-wallet.sql on existing projects.
-- New users must confirm email after this migration to receive the one-time bonus.

alter table public.account_profiles
  add column if not exists bonus_balance numeric(14,2) not null default 0
    check (bonus_balance >= 0);
revoke update on public.account_profiles from public, anon, authenticated;
grant update (email, full_name, phone) on public.account_profiles to authenticated;

alter table public.bets
  add column if not exists bonus_stake numeric(14,2) not null default 0
    check (bonus_stake >= 0 and bonus_stake <= stake);

create table if not exists public.registration_bonus_settings (
  singleton boolean primary key default true check (singleton),
  amount numeric(14,2) not null default 20 check (amount = 20),
  eligible_since timestamptz not null default now()
);

insert into public.registration_bonus_settings (singleton, amount)
values (true, 20)
on conflict (singleton) do nothing;

create table if not exists public.registration_bonus_awards (
  user_id uuid primary key references auth.users(id) on delete cascade,
  amount numeric(14,2) not null check (amount = 20),
  awarded_at timestamptz not null default now()
);

alter table public.registration_bonus_settings enable row level security;
alter table public.registration_bonus_awards enable row level security;
revoke all on public.registration_bonus_settings from public, anon, authenticated;
revoke all on public.registration_bonus_awards from public, anon, authenticated;

create or replace function public.claim_registration_bonus()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_user_id uuid := auth.uid();
  v_created_at timestamptz;
  v_email_confirmed_at timestamptz;
  v_eligible_since timestamptz;
  v_amount numeric(14,2);
  v_awarded_user_id uuid;
  v_bonus_balance numeric(14,2);
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select created_at, email_confirmed_at
  into v_created_at, v_email_confirmed_at
  from auth.users
  where id = v_user_id;
  if not found or v_email_confirmed_at is null then
    raise exception 'Confirm your email before claiming the registration bonus';
  end if;

  select amount, eligible_since
  into v_amount, v_eligible_since
  from public.registration_bonus_settings
  where singleton = true;
  if not found then
    raise exception 'Registration bonus is not configured';
  end if;

  if v_created_at < v_eligible_since then
    select bonus_balance into v_bonus_balance
    from public.account_profiles where user_id = v_user_id;
    return jsonb_build_object('awarded', false, 'eligible', false, 'bonus_balance', coalesce(v_bonus_balance, 0));
  end if;

  insert into public.registration_bonus_awards (user_id, amount)
  values (v_user_id, v_amount)
  on conflict (user_id) do nothing
  returning user_id into v_awarded_user_id;

  if v_awarded_user_id is null then
    select bonus_balance into v_bonus_balance
    from public.account_profiles where user_id = v_user_id;
    return jsonb_build_object('awarded', false, 'eligible', true, 'bonus_balance', coalesce(v_bonus_balance, 0));
  end if;

  update public.account_profiles
  set bonus_balance = bonus_balance + v_amount,
      updated_at = now()
  where user_id = v_user_id and is_active = true
  returning bonus_balance into v_bonus_balance;
  if not found then
    raise exception 'Active account profile not found';
  end if;

  return jsonb_build_object('awarded', true, 'eligible', true, 'amount', v_amount, 'bonus_balance', v_bonus_balance);
end;
$$;

revoke all on function public.claim_registration_bonus() from public, anon;
grant execute on function public.claim_registration_bonus() to authenticated;

drop function if exists public.place_bonus_bet(text, text, numeric, jsonb);

create or replace function public.place_bonus_bet(
  p_user_id uuid,
  p_market text,
  p_selection text,
  p_stake numeric,
  p_bet_legs jsonb
)
returns public.bets
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_bonus_balance numeric(14,2);
  v_account_active boolean;
  v_stake numeric(14,2);
  v_leg jsonb;
  v_match_id text;
  v_odds numeric;
  v_fixture_count integer;
  v_inserted public.bets;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service role required';
  end if;
  if p_user_id is null then
    raise exception 'User ID is required';
  end if;
  v_user_id := p_user_id;
  if p_market is null or btrim(p_market) = ''
    or p_selection is null or btrim(p_selection) = ''
    or p_stake is null or p_stake <= 0
    or p_stake::text in ('NaN', 'Infinity', '-Infinity') then
    raise exception 'Enter a valid bonus bet';
  end if;
  if jsonb_typeof(coalesce(p_bet_legs, '[]'::jsonb)) <> 'array'
    or jsonb_array_length(coalesce(p_bet_legs, '[]'::jsonb)) < 5 then
    raise exception 'A bonus bet needs at least five different sportsbook fixtures';
  end if;

  for v_leg in select value from jsonb_array_elements(p_bet_legs)
  loop
    if v_leg->>'category' is distinct from 'Sportsbook' then
      raise exception 'Registration bonus is only valid on sportsbook bets';
    end if;
    v_match_id := nullif(btrim(coalesce(v_leg->>'match_id', '')), '');
    if v_match_id is null then
      raise exception 'Each bonus selection must belong to a sportsbook fixture';
    end if;
    begin
      v_odds := nullif(v_leg->>'odds', '')::numeric;
    exception when invalid_text_representation then
      raise exception 'Bonus bet odds are invalid';
    end;
    if v_odds is null or v_odds < 2 or v_odds::text in ('NaN', 'Infinity', '-Infinity') then
      raise exception 'Every bonus selection must have odds of 2.00 or higher';
    end if;
  end loop;

  select count(distinct btrim(value->>'match_id'))
  into v_fixture_count
  from jsonb_array_elements(p_bet_legs) as leg(value);
  if v_fixture_count < 5 then
    raise exception 'A bonus bet needs at least five different sportsbook fixtures';
  end if;

  v_stake := round(p_stake, 2);
  if v_stake <= 0 then
    raise exception 'Enter a valid bonus stake';
  end if;

  select bonus_balance, is_active
  into v_bonus_balance, v_account_active
  from public.account_profiles
  where user_id = v_user_id
  for update;
  if not found then
    raise exception 'Account profile not found';
  end if;
  if not v_account_active then
    raise exception 'Account deactivated';
  end if;
  if v_bonus_balance < v_stake then
    raise exception 'Insufficient registration bonus balance';
  end if;

  update public.account_profiles
  set bonus_balance = bonus_balance - v_stake,
      updated_at = now()
  where user_id = v_user_id;

  insert into public.bets (
    user_id, market, selection, category, bet_legs, stake, bonus_stake, status
  )
  values (
    v_user_id, p_market, p_selection, 'Sportsbook', p_bet_legs, v_stake, v_stake, 'Pending'
  )
  returning * into v_inserted;

  return v_inserted;
end;
$$;

revoke all on function public.place_bonus_bet(uuid, text, text, numeric, jsonb) from public, anon, authenticated;
grant execute on function public.place_bonus_bet(uuid, text, text, numeric, jsonb) to service_role;

create or replace function public.settle_sportsbook_bet_system(
  p_bet_id bigint,
  p_status text,
  p_result text,
  p_payout_odds numeric
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_bet public.bets;
  v_leg jsonb;
  v_odds numeric;
  v_total_odds numeric := 1;
  v_credit numeric(14,2) := 0;
  v_bonus_refund numeric(14,2) := 0;
  v_balance numeric(14,2);
  v_bonus_balance numeric(14,2);
  v_transaction public.transactions;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service role required';
  end if;
  if p_bet_id is null
    or p_status is null
    or p_status not in ('Won', 'Lost', 'Cancelled')
    or p_result is null
    or btrim(p_result) = ''
    or p_payout_odds is null
    or p_payout_odds <= 0 then
    raise exception 'Invalid automated bet settlement';
  end if;

  select *
  into v_bet
  from public.bets
  where id = p_bet_id and category in ('Sportsbook', 'SRL')
  for update;
  if not found then
    raise exception 'Automated bet not found';
  end if;

  select balance, bonus_balance
  into v_balance, v_bonus_balance
  from public.account_profiles
  where user_id = v_bet.user_id
  for update;
  if not found then
    raise exception 'Account profile not found';
  end if;

  if v_bet.status = 'Pending' then
    if jsonb_typeof(v_bet.bet_legs) is distinct from 'array' then
      raise exception 'Bet selections are invalid';
    end if;
    if jsonb_array_length(v_bet.bet_legs) = 0 then
      raise exception 'Bet selections are invalid';
    end if;
    for v_leg in select value from jsonb_array_elements(v_bet.bet_legs)
    loop
      if (v_bet.category = 'Sportsbook' and v_leg->>'category' is distinct from 'Sportsbook')
        or (v_bet.category = 'SRL' and coalesce(v_leg->>'category', '') not in ('Sportsbook', 'SRL')) then
        raise exception 'Bet contains an unsupported selection category';
      end if;
      begin
        v_odds := nullif(v_leg->>'odds', '')::numeric;
      exception when invalid_text_representation then
        raise exception 'Bet odds are invalid';
      end;
      if v_odds is null or v_odds <= 0 then
        raise exception 'Bet odds are invalid';
      end if;
      v_total_odds := v_total_odds * v_odds;
    end loop;

    if p_status = 'Won' then
      if p_payout_odds > v_total_odds + 0.000001 then
        raise exception 'Settlement payout odds exceed the bet odds';
      end if;
      v_credit := round(
        (v_bet.stake - v_bet.bonus_stake) * p_payout_odds
        + v_bet.bonus_stake * (p_payout_odds - 1),
        2
      );
    elsif p_status = 'Cancelled' then
      v_credit := v_bet.stake - v_bet.bonus_stake;
      v_bonus_refund := v_bet.bonus_stake;
    end if;

    if v_credit > 0 or v_bonus_refund > 0 then
      update public.account_profiles
      set balance = balance + v_credit,
          bonus_balance = bonus_balance + v_bonus_refund,
          updated_at = now()
      where user_id = v_bet.user_id
      returning balance, bonus_balance into v_balance, v_bonus_balance;

      if v_credit > 0 then
        insert into public.transactions (user_id, type, method, amount, status)
        values (
          v_bet.user_id,
          case when p_status = 'Won' then 'Winnings' else 'Refund' end,
          'Bet settlement',
          v_credit,
          'Completed'
        )
        returning * into v_transaction;
      end if;
    end if;

    update public.bets
    set status = p_status,
        result = p_result,
        settled_at = now()
    where id = p_bet_id
    returning * into v_bet;
  end if;

  return jsonb_build_object(
    'status', v_bet.status,
    'result', v_bet.result,
    'settled_at', v_bet.settled_at,
    'balance', v_balance,
    'bonus_balance', v_bonus_balance,
    'transaction', case when v_credit > 0 then to_jsonb(v_transaction) else null::jsonb end
  );
end;
$$;

revoke all on function public.settle_sportsbook_bet_system(bigint, text, text, numeric) from public, anon, authenticated;
grant execute on function public.settle_sportsbook_bet_system(bigint, text, text, numeric) to service_role;

create or replace function public.delete_pending_bet(p_bet_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_bet public.bets;
  v_cash_refund numeric(14,2);
  v_balance numeric(14,2);
  v_bonus_balance numeric(14,2);
  v_transaction public.transactions;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;
  if p_bet_id is null then
    raise exception 'Bet ID is required';
  end if;

  select *
  into v_bet
  from public.bets
  where id = p_bet_id and user_id = v_user_id
  for update;
  if not found then
    raise exception 'Bet not found';
  end if;
  if v_bet.status <> 'Pending' then
    raise exception 'Only pending bets can be deleted';
  end if;

  v_cash_refund := v_bet.stake - v_bet.bonus_stake;
  select balance, bonus_balance
  into v_balance, v_bonus_balance
  from public.account_profiles
  where user_id = v_user_id
  for update;
  if not found then
    raise exception 'Account profile not found';
  end if;

  update public.account_profiles
  set balance = balance + v_cash_refund,
      bonus_balance = bonus_balance + v_bet.bonus_stake,
      updated_at = now()
  where user_id = v_user_id
  returning balance, bonus_balance into v_balance, v_bonus_balance;

  if v_cash_refund > 0 then
    insert into public.transactions (user_id, type, method, amount, status)
    values (v_user_id, 'Refund', 'Bet deletion', v_cash_refund, 'Completed')
    returning * into v_transaction;
  end if;

  delete from public.bets
  where id = p_bet_id and user_id = v_user_id;

  return jsonb_build_object(
    'deleted', true,
    'balance', v_balance,
    'bonus_balance', v_bonus_balance,
    'transaction', case when v_cash_refund > 0 then to_jsonb(v_transaction) else null::jsonb end
  );
end;
$$;

revoke all on function public.delete_pending_bet(bigint) from public, anon;
grant execute on function public.delete_pending_bet(bigint) to authenticated;
