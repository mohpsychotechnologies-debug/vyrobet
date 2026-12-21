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
