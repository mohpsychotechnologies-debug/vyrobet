-- Disqualify reused-phone referrals, expose private histories to their owner,
-- and use East Africa time consistently for weekly rankings and awards.

alter table public.referrals
  add column if not exists eligibility_reason text
    check (eligibility_reason in ('duplicate_phone', 'invalid_phone'));

create index if not exists referrals_referrer_created_idx
  on public.referrals (referrer_id, created_at desc);
create index if not exists referrals_referrer_eligibility_idx
  on public.referrals (referrer_id, eligibility_reason, status);

create or replace function public.normalize_kenyan_referral_phone(p_phone text)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  with digits as (
    select regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g') as value
  )
  select case
    when value ~ '^0[17][0-9]{8}$' then '254' || substr(value, 2)
    when value ~ '^254[17][0-9]{8}$' then value
    else null
  end
  from digits;
$$;

revoke all on function public.normalize_kenyan_referral_phone(text) from public, anon, authenticated;

update public.referrals r
set eligibility_reason = 'duplicate_phone'
from public.account_profiles referred
where referred.user_id = r.referred_user_id
  and r.status = 'pending'
  and r.eligibility_reason is null
  and exists (
    select 1
    from public.account_profiles existing
    where existing.user_id <> r.referred_user_id
      and public.normalize_kenyan_referral_phone(existing.phone)
        = public.normalize_kenyan_referral_phone(referred.phone)
  );

drop function if exists public.validate_referral_code(text, text);

create or replace function public.validate_referral_code(p_referral_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_referrer_id uuid;
begin
  if nullif(trim(p_referral_code), '') is null then
    return jsonb_build_object('valid', false, 'eligible', false, 'reason', 'missing_code');
  end if;

  select user_id
  into v_referrer_id
  from public.account_profiles
  where referral_code = upper(trim(p_referral_code))
    and is_active = true;

  if v_referrer_id is null then
    return jsonb_build_object('valid', false, 'eligible', false, 'reason', 'invalid_code');
  end if;

  return jsonb_build_object('valid', true);
end;
$$;

revoke all on function public.validate_referral_code(text) from public;
grant execute on function public.validate_referral_code(text) to anon, authenticated;

create or replace function public.get_my_referral_eligibility()
returns text
language sql
stable
security definer
set search_path = public, auth, pg_temp
as $$
  select r.eligibility_reason
  from public.referrals r
  where r.referred_user_id = auth.uid()
  limit 1;
$$;

revoke all on function public.get_my_referral_eligibility() from public, anon;
grant execute on function public.get_my_referral_eligibility() to authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_referrer_id uuid;
  v_referral_code text;
  v_full_name text;
  v_phone_key text;
  v_eligibility_reason text;
begin
  v_full_name := coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1));
  v_referral_code := public.generate_referral_code(v_full_name);

  insert into public.account_profiles (user_id, email, full_name, phone, referral_code)
  values (
    new.id,
    new.email,
    v_full_name,
    new.raw_user_meta_data->>'phone',
    v_referral_code
  )
  on conflict (user_id) do update
  set email = excluded.email,
      full_name = excluded.full_name,
      phone = excluded.phone;

  if nullif(trim(new.raw_user_meta_data->>'referral_code'), '') is not null then
    select user_id
    into v_referrer_id
    from public.account_profiles
    where referral_code = upper(trim(new.raw_user_meta_data->>'referral_code'))
      and user_id <> new.id
      and is_active = true;

    if v_referrer_id is not null then
      v_phone_key := public.normalize_kenyan_referral_phone(new.raw_user_meta_data->>'phone');

      if v_phone_key is null then
        v_eligibility_reason := 'invalid_phone';
      else
        perform pg_advisory_xact_lock(hashtext(v_phone_key)::bigint);
        if exists (
          select 1
          from public.account_profiles p
          where p.user_id <> new.id
            and public.normalize_kenyan_referral_phone(p.phone) = v_phone_key
        ) then
          v_eligibility_reason := 'duplicate_phone';
        end if;
      end if;

      insert into public.referrals (referrer_id, referred_user_id, referral_code, eligibility_reason)
      values (
        v_referrer_id,
        new.id,
        upper(trim(new.raw_user_meta_data->>'referral_code')),
        v_eligibility_reason
      )
      on conflict (referred_user_id) do nothing;
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.award_verified_referral()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_referrer_id uuid;
  v_reward_amount numeric(14,2);
begin
  if old.email_confirmed_at is not null or new.email_confirmed_at is null then
    return new;
  end if;

  update public.referrals
  set status = 'verified',
      verified_at = new.email_confirmed_at
  where referred_user_id = new.id
    and status = 'pending'
    and eligibility_reason is null
  returning referrer_id, reward_amount into v_referrer_id, v_reward_amount;

  if v_referrer_id is null then
    return new;
  end if;

  update public.account_profiles
  set balance = balance + v_reward_amount,
      updated_at = now()
  where user_id = v_referrer_id
    and is_active = true;

  if not found then
    return new;
  end if;

  insert into public.transactions (user_id, type, method, amount, status)
  values (v_referrer_id, 'Winnings', 'Referral reward', v_reward_amount, 'Completed');

  return new;
end;
$$;

create or replace function public.get_weekly_referral_leaderboard()
returns table (
  rank integer,
  display_name text,
  verified_referrals bigint,
  prize_amount numeric,
  user_id uuid
)
language sql
stable
security definer
set search_path = public
as $$
  with current_week as (
    select date_trunc('week', now() at time zone 'Africa/Nairobi')::date as week_start
  ),
  counts as (
    select r.referrer_id,
      count(*) as referral_count,
      max(r.verified_at) as last_referral_at
    from public.referrals r
    cross join current_week w
    where r.status = 'verified'
      and r.verified_at >= (w.week_start::timestamp at time zone 'Africa/Nairobi')
      and r.verified_at < ((w.week_start + 7)::timestamp at time zone 'Africa/Nairobi')
    group by r.referrer_id
  ),
  ranked as (
    select row_number() over (order by c.referral_count desc, c.last_referral_at asc, c.referrer_id asc)::integer as place,
      coalesce(nullif(left(trim(p.full_name), 1), ''), 'U') || '***' as masked_name,
      c.referral_count,
      c.referrer_id
    from counts c
    join public.account_profiles p on p.user_id = c.referrer_id and p.is_active = true
  )
  select r.place,
    r.masked_name,
    r.referral_count,
    case r.place when 1 then 750::numeric when 2 then 450::numeric when 3 then 300::numeric else 0::numeric end,
    r.referrer_id
  from ranked r
  order by r.place
  limit 20;
$$;

create or replace function public.settle_weekly_referral_leaderboard()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_week_start date := date_trunc('week', now() at time zone 'Africa/Nairobi')::date - 7;
  v_award record;
  v_prize numeric(14,2);
begin
  insert into public.weekly_referral_settlements (week_start)
  values (v_week_start)
  on conflict (week_start) do nothing;

  if not found then
    return;
  end if;

  for v_award in
    select ranked.referrer_id, ranked.referral_count, ranked.rank
    from (
      select r.referrer_id,
        count(*)::integer as referral_count,
        row_number() over (order by count(*) desc, max(r.verified_at) asc, r.referrer_id asc)::integer as rank
      from public.referrals r
      join public.account_profiles p on p.user_id = r.referrer_id and p.is_active = true
      where r.status = 'verified'
        and r.verified_at >= (v_week_start::timestamp at time zone 'Africa/Nairobi')
        and r.verified_at < ((v_week_start + 7)::timestamp at time zone 'Africa/Nairobi')
      group by r.referrer_id
    ) ranked
    where ranked.rank <= 3
    order by ranked.rank
  loop
    v_prize := case v_award.rank when 1 then 750 when 2 then 450 else 300 end;

    insert into public.weekly_referral_awards (week_start, user_id, rank, referral_count, prize_amount)
    values (v_week_start, v_award.referrer_id, v_award.rank, v_award.referral_count, v_prize);

    update public.account_profiles
    set balance = balance + v_prize,
        updated_at = now()
    where user_id = v_award.referrer_id
      and is_active = true;

    if not found then
      raise exception 'Active referrer profile not found while settling weekly prize';
    end if;

    insert into public.transactions (user_id, type, method, amount, status)
    values (
      v_award.referrer_id,
      'Winnings',
      'Weekly referral prize - rank #' || v_award.rank,
      v_prize,
      'Completed'
    );
  end loop;
end;
$$;

drop policy if exists "Admins read all referrals" on public.referrals;
create policy "Admins read all referrals" on public.referrals
  for select using (public.is_admin());

grant select on public.weekly_referral_awards to authenticated;
drop policy if exists "Admins read weekly referral awards" on public.weekly_referral_awards;
create policy "Admins read weekly referral awards" on public.weekly_referral_awards
  for select using (public.is_admin());

comment on function public.validate_referral_code(text) is 'Checks that a submitted referral code belongs to an active account without exposing phone-registration status.';
comment on function public.get_my_referral_eligibility() is 'Returns the signed-in user’s referral ineligibility reason, if one was recorded.';
comment on function public.get_weekly_referral_leaderboard() is 'Returns current Monday-Sunday EAT referral standings; equal counts rank by earlier final qualifying referral.';
comment on function public.settle_weekly_referral_leaderboard() is 'Awards the weekly EAT top-three referral prizes once per completed week.';
