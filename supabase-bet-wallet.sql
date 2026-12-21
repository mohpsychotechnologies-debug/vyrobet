-- Run this in the Supabase SQL editor after supabase-schema.sql.
-- Automatic sportsbook and SRL settlement also requires deploying the Edge Function and cron SQL.
-- Admin user deactivation and deletion require deploying admin-manage-user-account.
-- Registration bonuses require deploying the /api/bonus-bet server route and applying
-- supabase-registration-bonus.sql before enabling the bonus UI.
-- Manual deposit reconciliation requires applying supabase-deposit-reconciliation.sql.

alter table public.account_profiles
  add column if not exists is_active boolean not null default true;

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
      and is_active = true
  );
$$;

create or replace function public.is_active_user()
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
      and is_active = true
  );
$$;

grant execute on function public.is_active_user() to authenticated;

drop policy if exists "Users read own profile" on public.account_profiles;
create policy "Users read own profile" on public.account_profiles
  for select using (auth.uid() = user_id);
drop policy if exists "Users update own profile" on public.account_profiles;
create policy "Users update own profile" on public.account_profiles
  for update using (auth.uid() = user_id and public.is_active_user())
  with check (auth.uid() = user_id and public.is_active_user());
drop policy if exists "Users read own transactions" on public.transactions;
create policy "Users read own transactions" on public.transactions
  for select using (auth.uid() = user_id and public.is_active_user());
drop policy if exists "Users read own bets" on public.bets;
create policy "Users read own bets" on public.bets
  for select using (auth.uid() = user_id and public.is_active_user());
drop policy if exists "Users manage own jackpot predictions" on public.jackpot_predictions;
create policy "Users manage own jackpot predictions" on public.jackpot_predictions
  for all using (auth.uid() = user_id and public.is_active_user())
  with check (auth.uid() = user_id and public.is_active_user());

alter table public.bets
  add column if not exists category text not null default 'Sportsbook',
  add column if not exists virtual_match_keys jsonb not null default '[]'::jsonb,
  add column if not exists predictions jsonb not null default '[]'::jsonb,
  add column if not exists bet_legs jsonb not null default '[]'::jsonb,
  add column if not exists result text,
  add column if not exists settled_at timestamptz;

alter table public.transactions
  drop constraint if exists transactions_type_check;
alter table public.transactions
  add constraint transactions_type_check
  check (type in ('Deposit', 'Withdrawal', 'Winnings', 'Refund'));
alter table public.transactions
  add column if not exists phone_number text;
alter table public.transactions
  add column if not exists external_reference text,
  add column if not exists external_receipt text,
  add column if not exists provider_reference text;
create unique index if not exists transactions_external_reference_uidx
  on public.transactions(external_reference)
  where external_reference is not null;
create unique index if not exists transactions_provider_reference_uidx
  on public.transactions(provider_reference)
  where provider_reference is not null;
revoke insert, update, delete on public.transactions from public, anon, authenticated;
grant select on public.account_profiles to service_role;

create table if not exists public.mpesa_callback_events (
  provider_reference text primary key,
  transaction_kind text not null check (transaction_kind in ('Deposit', 'Withdrawal')),
  succeeded boolean not null,
  amount numeric(14,2),
  phone_number text,
  receipt text,
  failure_reason text,
  received_at timestamptz not null default now(),
  processed_at timestamptz
);
revoke all on public.mpesa_callback_events from public, anon, authenticated;
grant select, insert, update, delete on public.mpesa_callback_events to service_role;

drop policy if exists "Users insert own bets" on public.bets;
drop policy if exists "Users update own bets" on public.bets;
drop policy if exists "Users delete own bets" on public.bets;
revoke insert, update, delete on public.bets from authenticated;
revoke update (status, result, settled_at) on public.bets from authenticated;

drop function if exists public.record_account_transaction(text, numeric, text);
create or replace function public.record_account_transaction(
  p_type text,
  p_amount numeric,
  p_method text,
  p_phone_number text
)
returns public.transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_amount numeric(14,2);
  v_phone text;
  v_registered_phone text;
  v_balance numeric(14,2);
  v_is_active boolean;
  v_inserted public.transactions;
  v_winnings_total numeric(14,2);
  v_withdrawn_today numeric(14,2);
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;
  if p_type is null or p_type not in ('Deposit', 'Withdrawal')
    or p_amount is null or p_amount <= 0 then
    raise exception 'Invalid transaction';
  end if;
  if p_method is null or btrim(p_method) = '' then
    raise exception 'Payment method is required';
  end if;
  v_amount := round(p_amount, 2);
  if v_amount <= 0 then
    raise exception 'Invalid transaction';
  end if;
  v_phone := regexp_replace(coalesce(p_phone_number, ''), '[[:space:]()-]', '', 'g');
  if v_phone ~ '^0[17][0-9]{8}$' then
    v_phone := '+254' || substr(v_phone, 2);
  elsif v_phone ~ '^254[17][0-9]{8}$' then
    v_phone := '+' || v_phone;
  elsif v_phone !~ '^\+254[17][0-9]{8}$' then
    raise exception 'Enter a valid Kenyan mobile number';
  end if;

  select balance, phone, is_active
  into v_balance, v_registered_phone, v_is_active
  from public.account_profiles
  where user_id = v_user_id
  for update;
  if not found then
    raise exception 'Account profile not found';
  end if;
  if not v_is_active then
    raise exception 'Account deactivated';
  end if;
  v_registered_phone := regexp_replace(coalesce(v_registered_phone, ''), '[[:space:]()-]', '', 'g');
  if v_registered_phone ~ '^0[17][0-9]{8}$' then
    v_registered_phone := '+254' || substr(v_registered_phone, 2);
  elsif v_registered_phone ~ '^254[17][0-9]{8}$' then
    v_registered_phone := '+' || v_registered_phone;
  elsif v_registered_phone !~ '^\+254[17][0-9]{8}$' then
    raise exception 'Register a valid Kenyan mobile number before making a transaction';
  end if;
  if v_phone <> v_registered_phone then
    raise exception 'Transaction phone must match your registered number';
  end if;
  if p_type = 'Withdrawal' then
    if v_amount < 100 or v_amount > 50000 then
      raise exception 'Withdraw between KSh 100 and KSh 50,000 per request';
    end if;
    select coalesce(sum(amount), 0)
    into v_withdrawn_today
    from public.transactions
    where user_id = v_user_id
      and type = 'Withdrawal'
      and created_at >= ((now() at time zone 'Africa/Nairobi')::date::timestamp at time zone 'Africa/Nairobi')
      and created_at < (((now() at time zone 'Africa/Nairobi')::date + 1)::timestamp at time zone 'Africa/Nairobi');
    if v_withdrawn_today + v_amount > 50000 then
      raise exception 'Daily withdrawal limit is KSh 50,000';
    end if;
    select coalesce(sum(amount), 0)
    into v_winnings_total
    from public.transactions
    where user_id = v_user_id and type = 'Winnings';
    if v_amount > v_winnings_total - v_withdrawn_today then
      raise exception 'Withdrawal amount exceeds available winnings';
    end if;
  end if;
  if p_type = 'Withdrawal' and v_balance < v_amount then
    raise exception 'Insufficient demo balance';
  end if;

  update public.account_profiles
  set balance = balance + case when p_type = 'Deposit' then v_amount else -v_amount end,
      updated_at = now()
  where user_id = v_user_id;

  insert into public.transactions (user_id, type, method, phone_number, amount, status)
  values (
    v_user_id,
    p_type,
    p_method,
    v_phone,
    v_amount,
    case when p_type = 'Deposit' then 'Completed' else 'Pending' end
  )
  returning * into v_inserted;
  return v_inserted;
end;
$$;

revoke all on function public.record_account_transaction(text, numeric, text, text) from public, anon, authenticated;

create or replace function public.create_m_pesa_deposit_request(
  p_user_id uuid,
  p_amount numeric,
  p_phone text,
  p_external_reference text,
  p_method text
)
returns public.transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_phone text;
  v_amount numeric(14,2);
  v_existing public.transactions;
  v_inserted public.transactions;
begin
  if p_user_id is null or p_external_reference is null or btrim(p_external_reference) = ''
    or p_amount is null or p_amount <= 0 then
    raise exception 'Invalid M-Pesa deposit request';
  end if;
  if not exists (
    select 1 from public.account_profiles where user_id = p_user_id and is_active = true
  ) then
    raise exception 'Account deactivated or not found';
  end if;
  v_amount := round(p_amount, 2);
  v_phone := regexp_replace(coalesce(p_phone, ''), '[[:space:]()-]', '', 'g');
  if v_phone ~ '^0[17][0-9]{8}$' then
    v_phone := '+254' || substr(v_phone, 2);
  elsif v_phone ~ '^254[17][0-9]{8}$' then
    v_phone := '+' || v_phone;
  elsif v_phone !~ '^\+254[17][0-9]{8}$' then
    raise exception 'Enter a valid Kenyan mobile number';
  end if;
  select * into v_existing
  from public.transactions
  where external_reference = p_external_reference
  limit 1;
  if found then
    return v_existing;
  end if;
  insert into public.transactions (
    user_id, type, method, phone_number, amount, status, external_reference
  )
  values (
    p_user_id, 'Deposit', coalesce(nullif(btrim(p_method), ''), 'M-Pesa'), v_phone, v_amount, 'Pending', p_external_reference
  )
  returning * into v_inserted;
  return v_inserted;
end;
$$;

create or replace function public.complete_m_pesa_deposit(
  p_external_reference text,
  p_receipt text,
  p_amount numeric,
  p_phone text
)
returns public.transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_phone text;
  v_amount numeric(14,2);
  v_transaction public.transactions;
  v_user_id uuid;
  v_phone_matches integer;
begin
  v_phone := regexp_replace(coalesce(p_phone, ''), '[[:space:]()-]', '', 'g');
  if v_phone ~ '^0[17][0-9]{8}$' then
    v_phone := '+254' || substr(v_phone, 2);
  elsif v_phone ~ '^254[17][0-9]{8}$' then
    v_phone := '+' || v_phone;
  end if;
  v_amount := round(coalesce(p_amount, 0), 2);
  select * into v_transaction
  from public.transactions
  where provider_reference = p_external_reference
     or external_reference = p_external_reference
  limit 1
  for update;
  if found then
    if v_transaction.status = 'Completed' then
      return v_transaction;
    end if;
    if v_transaction.status <> 'Pending' or v_transaction.amount <> v_amount
      or v_transaction.phone_number <> v_phone then
      raise exception 'M-Pesa deposit does not match the pending request';
    end if;
    update public.transactions
    set status = 'Completed', external_receipt = p_receipt
    where id = v_transaction.id
    returning * into v_transaction;
    update public.account_profiles
    set balance = balance + v_amount, updated_at = now()
    where user_id = v_transaction.user_id;
    return v_transaction;
  end if;
  select count(*) into v_phone_matches
  from public.account_profiles
  where regexp_replace(coalesce(phone, ''), '[[:space:]()-]', '', 'g') = v_phone
     or regexp_replace(coalesce(phone, ''), '[[:space:]()-]', '', 'g') = '+' || v_phone
     or regexp_replace(coalesce(phone, ''), '[[:space:]()-]', '', 'g') = '0' || substr(v_phone, 4);
  if v_phone_matches = 0 then
    raise exception 'No account found for the M-Pesa phone number';
  end if;
  if v_phone_matches > 1 then
    raise exception 'M-Pesa phone number is linked to multiple accounts';
  end if;
  select user_id into v_user_id
  from public.account_profiles
  where regexp_replace(coalesce(phone, ''), '[[:space:]()-]', '', 'g') = v_phone
     or regexp_replace(coalesce(phone, ''), '[[:space:]()-]', '', 'g') = '+' || v_phone
     or regexp_replace(coalesce(phone, ''), '[[:space:]()-]', '', 'g') = '0' || substr(v_phone, 4)
  limit 1;
  insert into public.transactions (
    user_id, type, method, phone_number, amount, status, external_reference, external_receipt
  )
  values (
    v_user_id, 'Deposit', 'M-Pesa Paybill', v_phone, v_amount, 'Completed', p_external_reference, p_receipt
  )
  returning * into v_transaction;
  update public.account_profiles
  set balance = balance + v_amount, updated_at = now()
  where user_id = v_user_id;
  return v_transaction;
end;
$$;

create or replace function public.fail_m_pesa_deposit(
  p_external_reference text,
  p_reason text
)
returns public.transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_transaction public.transactions;
begin
  select * into v_transaction
  from public.transactions
  where external_reference = p_external_reference
     or provider_reference = p_external_reference
  limit 1
  for update;
  if not found then
    raise exception 'M-Pesa deposit request not found';
  end if;
  if v_transaction.status = 'Pending' then
    update public.transactions
    set status = 'Failed', external_receipt = p_reason
    where id = v_transaction.id
    returning * into v_transaction;
  end if;
  return v_transaction;
end;
$$;

create or replace function public.update_m_pesa_deposit_reference(
  p_external_reference text,
  p_provider_reference text
)
returns public.transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_transaction public.transactions;
  v_callback public.mpesa_callback_events;
begin
  if p_provider_reference is null or btrim(p_provider_reference) = '' then
    raise exception 'M-Pesa provider reference is required';
  end if;
  perform pg_advisory_xact_lock(hashtext(p_provider_reference));
  select * into v_transaction
  from public.transactions
  where external_reference = p_external_reference
  for update;
  if not found or v_transaction.type <> 'Deposit' or v_transaction.status <> 'Pending' then
    raise exception 'Pending M-Pesa deposit request not found';
  end if;
  update public.transactions
  set provider_reference = p_provider_reference
  where id = v_transaction.id
  returning * into v_transaction;
  select * into v_callback
  from public.mpesa_callback_events
  where provider_reference = p_provider_reference and processed_at is null
  for update;
  if found then
    if v_callback.transaction_kind <> 'Deposit' then
      raise exception 'M-Pesa callback type does not match the deposit';
    elsif v_callback.succeeded then
      perform public.complete_m_pesa_deposit(
        p_provider_reference, v_callback.receipt, v_callback.amount, v_callback.phone_number
      );
    else
      perform public.fail_m_pesa_deposit(p_provider_reference, v_callback.failure_reason);
    end if;
    update public.mpesa_callback_events
    set processed_at = now()
    where provider_reference = p_provider_reference;
  end if;
  return v_transaction;
end;
$$;

create or replace function public.create_m_pesa_withdrawal_request(
  p_user_id uuid,
  p_amount numeric,
  p_phone text,
  p_external_reference text
)
returns public.transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_phone text;
  v_amount numeric(14,2);
  v_balance numeric(14,2);
  v_is_active boolean;
  v_winnings numeric(14,2);
  v_withdrawn numeric(14,2);
  v_withdrawn_today numeric(14,2);
  v_inserted public.transactions;
begin
  v_amount := round(coalesce(p_amount, 0), 2);
  if p_user_id is null or v_amount < 100 or v_amount > 50000
    or p_external_reference is null or btrim(p_external_reference) = '' then
    raise exception 'Invalid M-Pesa withdrawal request';
  end if;
  v_phone := regexp_replace(coalesce(p_phone, ''), '[[:space:]()-]', '', 'g');
  if v_phone ~ '^0[17][0-9]{8}$' then
    v_phone := '+254' || substr(v_phone, 2);
  elsif v_phone ~ '^254[17][0-9]{8}$' then
    v_phone := '+' || v_phone;
  elsif v_phone !~ '^\+254[17][0-9]{8}$' then
    raise exception 'Enter a valid Kenyan mobile number';
  end if;
  select balance, is_active into v_balance, v_is_active
  from public.account_profiles
  where user_id = p_user_id
  for update;
  if not found then
    raise exception 'Account profile not found';
  end if;
  if not v_is_active then
    raise exception 'Account deactivated';
  end if;
  select coalesce(sum(amount), 0) into v_winnings
  from public.transactions
  where user_id = p_user_id and type = 'Winnings';
  select coalesce(sum(amount), 0) into v_withdrawn
  from public.transactions
  where user_id = p_user_id and type = 'Withdrawal' and status <> 'Failed';
  if v_winnings - v_withdrawn < v_amount then
    raise exception 'Withdrawal amount exceeds available winnings';
  end if;
  select coalesce(sum(amount), 0) into v_withdrawn_today
  from public.transactions
  where user_id = p_user_id
    and type = 'Withdrawal'
    and status <> 'Failed'
    and created_at >= ((now() at time zone 'Africa/Nairobi')::date::timestamp at time zone 'Africa/Nairobi')
    and created_at < (((now() at time zone 'Africa/Nairobi')::date + 1)::timestamp at time zone 'Africa/Nairobi');
  if v_withdrawn_today + v_amount > 50000 then
    raise exception 'Daily withdrawal limit is KSh 50,000';
  end if;
  if v_balance < v_amount then
    raise exception 'Insufficient account balance';
  end if;
  update public.account_profiles
  set balance = balance - v_amount, updated_at = now()
  where user_id = p_user_id;
  insert into public.transactions (
    user_id, type, method, phone_number, amount, status, external_reference
  )
  values (
    p_user_id, 'Withdrawal', 'M-Pesa B2C', v_phone, v_amount, 'Pending', p_external_reference
  )
  returning * into v_inserted;
  return v_inserted;
end;
$$;

create or replace function public.update_m_pesa_withdrawal_reference(
  p_external_reference text,
  p_conversation_id text
)
returns public.transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_transaction public.transactions;
  v_callback public.mpesa_callback_events;
begin
  if p_conversation_id is null or btrim(p_conversation_id) = '' then
    raise exception 'M-Pesa conversation ID is required';
  end if;
  perform pg_advisory_xact_lock(hashtext(p_conversation_id));
  select * into v_transaction
  from public.transactions
  where external_reference = p_external_reference
  limit 1;
  if not found then
    raise exception 'M-Pesa withdrawal request not found';
  end if;
  update public.transactions
  set provider_reference = p_conversation_id
  where id = v_transaction.id
  returning * into v_transaction;
  select * into v_callback
  from public.mpesa_callback_events
  where provider_reference = p_conversation_id and processed_at is null
  for update;
  if found then
    if v_callback.transaction_kind <> 'Withdrawal' then
      raise exception 'M-Pesa callback type does not match the withdrawal';
    elsif v_callback.succeeded then
      perform public.complete_m_pesa_withdrawal(p_conversation_id, v_callback.receipt);
    else
      perform public.fail_m_pesa_withdrawal(p_conversation_id, v_callback.failure_reason);
    end if;
    update public.mpesa_callback_events
    set processed_at = now()
    where provider_reference = p_conversation_id;
  end if;
  return v_transaction;
end;
$$;

create or replace function public.complete_m_pesa_withdrawal(
  p_conversation_id text,
  p_receipt text
)
returns public.transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_transaction public.transactions;
begin
  select * into v_transaction
  from public.transactions
  where provider_reference = p_conversation_id
     or external_reference = p_conversation_id
  limit 1
  for update;
  if not found then
    raise exception 'M-Pesa withdrawal request not found';
  end if;
  if v_transaction.status = 'Completed' then
    return v_transaction;
  end if;
  if v_transaction.status <> 'Pending' then
    raise exception 'M-Pesa withdrawal is not pending';
  end if;
  update public.transactions
  set status = 'Completed', external_receipt = p_receipt
  where id = v_transaction.id
  returning * into v_transaction;
  return v_transaction;
end;
$$;

create or replace function public.fail_m_pesa_withdrawal(
  p_conversation_id text,
  p_reason text
)
returns public.transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_transaction public.transactions;
begin
  select * into v_transaction
  from public.transactions
  where provider_reference = p_conversation_id
     or external_reference = p_conversation_id
  limit 1
  for update;
  if not found then
    raise exception 'M-Pesa withdrawal request not found';
  end if;
  if v_transaction.status = 'Pending' then
    update public.transactions
    set status = 'Failed', external_receipt = p_reason
    where id = v_transaction.id
    returning * into v_transaction;
    update public.account_profiles
    set balance = balance + v_transaction.amount, updated_at = now()
    where user_id = v_transaction.user_id;
  end if;
  return v_transaction;
end;
$$;

create or replace function public.record_m_pesa_provider_callback(
  p_provider_reference text,
  p_transaction_kind text,
  p_succeeded boolean,
  p_amount numeric,
  p_phone text,
  p_receipt text,
  p_failure_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_transaction public.transactions;
  v_phone text;
begin
  if p_provider_reference is null or btrim(p_provider_reference) = ''
    or p_transaction_kind is null
    or p_transaction_kind not in ('Deposit', 'Withdrawal')
    or p_succeeded is null then
    raise exception 'Invalid M-Pesa callback';
  end if;
  perform pg_advisory_xact_lock(hashtext(p_provider_reference));
  v_phone := regexp_replace(coalesce(p_phone, ''), '[[:space:]()-]', '', 'g');
  if v_phone ~ '^0[17][0-9]{8}$' then
    v_phone := '+254' || substr(v_phone, 2);
  elsif v_phone ~ '^254[17][0-9]{8}$' then
    v_phone := '+' || v_phone;
  end if;
  select * into v_transaction
  from public.transactions
  where provider_reference = p_provider_reference
  limit 1
  for update;
  if not found then
    insert into public.mpesa_callback_events (
      provider_reference, transaction_kind, succeeded, amount, phone_number, receipt, failure_reason
    )
    values (
      p_provider_reference, p_transaction_kind, p_succeeded, p_amount, v_phone, p_receipt, p_failure_reason
    )
    on conflict (provider_reference) do nothing;
    return;
  end if;
  if (p_transaction_kind = 'Deposit' and v_transaction.type <> 'Deposit')
    or (p_transaction_kind = 'Withdrawal' and v_transaction.type <> 'Withdrawal') then
    raise exception 'M-Pesa callback type does not match the transaction';
  end if;
  if p_transaction_kind = 'Deposit' and p_succeeded then
    perform public.complete_m_pesa_deposit(
      p_provider_reference, p_receipt, p_amount, v_phone
    );
  elsif p_transaction_kind = 'Deposit' then
    perform public.fail_m_pesa_deposit(p_provider_reference, p_failure_reason);
  elsif p_succeeded then
    perform public.complete_m_pesa_withdrawal(p_provider_reference, p_receipt);
  else
    perform public.fail_m_pesa_withdrawal(p_provider_reference, p_failure_reason);
  end if;
end;
$$;

revoke all on function public.create_m_pesa_deposit_request(uuid, numeric, text, text, text) from public, anon, authenticated;
revoke all on function public.update_m_pesa_deposit_reference(text, text) from public, anon, authenticated;
revoke all on function public.complete_m_pesa_deposit(text, text, numeric, text) from public, anon, authenticated;
revoke all on function public.fail_m_pesa_deposit(text, text) from public, anon, authenticated;
revoke all on function public.create_m_pesa_withdrawal_request(uuid, numeric, text, text) from public, anon, authenticated;
revoke all on function public.update_m_pesa_withdrawal_reference(text, text) from public, anon, authenticated;
revoke all on function public.complete_m_pesa_withdrawal(text, text) from public, anon, authenticated;
revoke all on function public.fail_m_pesa_withdrawal(text, text) from public, anon, authenticated;
revoke all on function public.record_m_pesa_provider_callback(text, text, boolean, numeric, text, text, text) from public, anon, authenticated;
grant execute on function public.create_m_pesa_deposit_request(uuid, numeric, text, text, text) to service_role;
grant execute on function public.update_m_pesa_deposit_reference(text, text) to service_role;
grant execute on function public.complete_m_pesa_deposit(text, text, numeric, text) to service_role;
grant execute on function public.fail_m_pesa_deposit(text, text) to service_role;
grant execute on function public.create_m_pesa_withdrawal_request(uuid, numeric, text, text) to service_role;
grant execute on function public.update_m_pesa_withdrawal_reference(text, text) to service_role;
grant execute on function public.complete_m_pesa_withdrawal(text, text) to service_role;
grant execute on function public.fail_m_pesa_withdrawal(text, text) to service_role;
grant execute on function public.record_m_pesa_provider_callback(text, text, boolean, numeric, text, text, text) to service_role;

create or replace function public.place_demo_bet(
  p_market text,
  p_selection text,
  p_category text,
  p_stake numeric,
  p_virtual_match_keys jsonb,
  p_predictions jsonb,
  p_bet_legs jsonb
)
returns public.bets
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_wallet_balance numeric(14,2);
  v_account_active boolean;
  v_stake numeric(14,2);
  v_inserted public.bets;
  v_leg jsonb;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;
  if p_market is null or btrim(p_market) = ''
    or p_selection is null or btrim(p_selection) = ''
    or p_category is null or p_category not in ('Sportsbook', 'Virtuals', 'SRL', 'Jackpots') then
    raise exception 'Invalid bet';
  end if;
  if p_stake is null or p_stake <= 0 then
    raise exception 'Enter a valid demo stake';
  end if;
  v_stake := round(p_stake, 2);
  if v_stake <= 0 then
    raise exception 'Enter a valid demo stake';
  end if;
  if jsonb_typeof(coalesce(p_virtual_match_keys, '[]'::jsonb)) <> 'array'
    or jsonb_typeof(coalesce(p_predictions, '[]'::jsonb)) <> 'array'
    or jsonb_typeof(coalesce(p_bet_legs, '[]'::jsonb)) <> 'array' then
    raise exception 'Bet selections are invalid';
  end if;
  if jsonb_array_length(coalesce(p_bet_legs, '[]'::jsonb)) = 0 then
    raise exception 'Bet selections are invalid';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(coalesce(p_bet_legs, '[]'::jsonb)) as leg(value)
    where (p_category = 'Sportsbook' and value->>'category' is distinct from 'Sportsbook')
      or (p_category = 'SRL' and coalesce(value->>'category', '') not in ('Sportsbook', 'SRL'))
      or (p_category = 'Virtuals' and value->>'category' is distinct from 'Virtuals')
      or (p_category = 'Jackpots' and value->>'category' is distinct from 'Jackpots')
  ) then
    raise exception 'Bet category does not match selections';
  end if;
  if p_category = 'Jackpots' then
    for v_leg in select value from jsonb_array_elements(coalesce(p_bet_legs, '[]'::jsonb))
    loop
      if coalesce(v_leg->>'start_time', '') <> ''
        and timezone('Africa/Nairobi', (v_leg->>'start_time')::timestamp) <= now() then
        raise exception 'Jackpot betting closed because a game has started';
      end if;
    end loop;
  end if;

  select balance, is_active
  into v_wallet_balance, v_account_active
  from public.account_profiles
  where user_id = v_user_id
  for update;
  if not found then
    raise exception 'Account profile not found';
  end if;
  if not v_account_active then
    raise exception 'Account deactivated';
  end if;
  if v_wallet_balance < v_stake then
    raise exception 'Insufficient demo balance';
  end if;

  update public.account_profiles
  set balance = balance - v_stake,
      updated_at = now()
  where user_id = v_user_id;

  insert into public.bets (
    user_id,
    market,
    selection,
    category,
    virtual_match_keys,
    predictions,
    bet_legs,
    stake,
    status
  )
  values (
    v_user_id,
    p_market,
    p_selection,
    p_category,
    coalesce(p_virtual_match_keys, '[]'::jsonb),
    coalesce(p_predictions, '[]'::jsonb),
    coalesce(p_bet_legs, '[]'::jsonb),
    v_stake,
    'Pending'
  )
  returning * into v_inserted;

  return v_inserted;
end;
$$;

revoke all on function public.place_demo_bet(text, text, text, numeric, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.place_demo_bet(text, text, text, numeric, jsonb, jsonb, jsonb) to authenticated;

create or replace function public.settle_demo_bet(
  p_bet_id bigint,
  p_status text,
  p_result text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_bet public.bets;
  v_leg jsonb;
  v_odds numeric;
  v_total_odds numeric := 1;
  v_credit numeric(14,2) := 0;
  v_balance numeric(14,2);
  v_transaction public.transactions;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;
  if p_bet_id is null or p_status is null
    or p_status not in ('Won', 'Lost', 'Cancelled')
    or p_result is null then
    raise exception 'Invalid bet settlement';
  end if;

  select *
  into v_bet
  from public.bets
  where id = p_bet_id and user_id = v_user_id
  for update;
  if not found then
    raise exception 'Bet not found';
  end if;
  if v_bet.category in ('Sportsbook', 'SRL') then
    raise exception 'Sportsbook and SRL bets are settled by the server settlement job';
  end if;

  select balance
  into v_balance
  from public.account_profiles
  where user_id = v_user_id
  for update;
  if not found then
    raise exception 'Account profile not found';
  end if;

  if v_bet.status = 'Pending' then
    if p_status = 'Won' then
      if jsonb_typeof(v_bet.bet_legs) is distinct from 'array' then
        raise exception 'Bet selections are invalid';
      end if;
      if jsonb_array_length(v_bet.bet_legs) = 0 then
        raise exception 'Bet selections are invalid';
      end if;
      for v_leg in select value from jsonb_array_elements(v_bet.bet_legs)
      loop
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
      v_credit := round(v_bet.stake * v_total_odds, 2);
    elsif p_status = 'Cancelled' then
      v_credit := v_bet.stake;
    end if;

    if v_credit > 0 then
      update public.account_profiles
      set balance = balance + v_credit,
          updated_at = now()
      where user_id = v_user_id
      returning balance into v_balance;

      insert into public.transactions (user_id, type, method, amount, status)
      values (
        v_user_id,
        case when p_status = 'Won' then 'Winnings' else 'Refund' end,
        'Bet settlement',
        v_credit,
        'Completed'
      )
      returning * into v_transaction;
    end if;

    update public.bets
    set status = p_status,
        result = p_result,
        settled_at = now()
    where id = p_bet_id and user_id = v_user_id
    returning * into v_bet;
  end if;

  return jsonb_build_object(
    'status', v_bet.status,
    'result', v_bet.result,
    'settled_at', v_bet.settled_at,
    'balance', v_balance,
    'transaction', case when v_credit > 0 then to_jsonb(v_transaction) else null::jsonb end
  );
end;
$$;

revoke all on function public.settle_demo_bet(bigint, text, text) from public, anon;
grant execute on function public.settle_demo_bet(bigint, text, text) to authenticated;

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
  v_balance numeric(14,2);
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

  select balance
  into v_balance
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
      v_credit := round(v_bet.stake * p_payout_odds, 2);
    elsif p_status = 'Cancelled' then
      v_credit := v_bet.stake;
    end if;

    if v_credit > 0 then
      update public.account_profiles
      set balance = balance + v_credit,
          updated_at = now()
      where user_id = v_bet.user_id
      returning balance into v_balance;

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
    'transaction', case when v_credit > 0 then to_jsonb(v_transaction) else null::jsonb end
  );
end;
$$;

revoke all on function public.settle_sportsbook_bet_system(bigint, text, text, numeric) from public, anon, authenticated;
grant execute on function public.settle_sportsbook_bet_system(bigint, text, text, numeric) to service_role;
grant usage on schema public to service_role;
grant select on public.bets to service_role;

create or replace function public.delete_pending_bet(p_bet_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_bet public.bets;
  v_balance numeric(14,2);
  v_transaction public.transactions;
  v_leg jsonb;
  v_start_time_text text;
  v_fixture_start timestamptz;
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

  if jsonb_typeof(coalesce(v_bet.bet_legs, '[]'::jsonb)) <> 'array' then
    raise exception 'Unable to verify bet fixtures, so this bet cannot be deleted';
  end if;
  for v_leg in
    select value from jsonb_array_elements(coalesce(v_bet.bet_legs, '[]'::jsonb)) as leg(value)
  loop
    if jsonb_typeof(v_leg) <> 'object' then
      raise exception 'Unable to verify bet fixtures, so this bet cannot be deleted';
    end if;
    v_start_time_text := nullif(btrim(v_leg->>'start_time'), '');
    if v_start_time_text is null then
      continue;
    end if;
    begin
      if v_start_time_text ~* '(z|[+-][0-9]{2}:?[0-9]{2})$' then
        v_fixture_start := v_start_time_text::timestamptz;
      else
        v_fixture_start := timezone('Africa/Nairobi', v_start_time_text::timestamp);
      end if;
    exception
      when invalid_datetime_format or datetime_field_overflow or invalid_text_representation then
        raise exception 'Unable to verify a fixture start time, so this bet cannot be deleted';
    end;
    if v_fixture_start <= clock_timestamp() then
      raise exception 'A bet cannot be deleted after any fixture has started';
    end if;
  end loop;

  select balance
  into v_balance
  from public.account_profiles
  where user_id = v_user_id
  for update;
  if not found then
    raise exception 'Account profile not found';
  end if;

  update public.account_profiles
  set balance = balance + v_bet.stake,
      updated_at = now()
  where user_id = v_user_id
  returning balance into v_balance;

  insert into public.transactions (user_id, type, method, amount, status)
  values (v_user_id, 'Refund', 'Bet deletion', v_bet.stake, 'Completed')
  returning * into v_transaction;

  delete from public.bets
  where id = p_bet_id and user_id = v_user_id;

  return jsonb_build_object(
    'deleted', true,
    'balance', v_balance,
    'transaction', to_jsonb(v_transaction)
  );
end;
$$;

revoke all on function public.delete_pending_bet(bigint) from public, anon;
grant execute on function public.delete_pending_bet(bigint) to authenticated;
