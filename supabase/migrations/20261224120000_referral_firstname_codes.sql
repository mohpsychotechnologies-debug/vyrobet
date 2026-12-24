-- Use each referrer's first name in a unique, shareable referral code.

create or replace function public.generate_referral_code(p_full_name text)
returns text
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_first_name text;
  v_candidate text;
begin
  v_first_name := upper(regexp_replace(
    split_part(regexp_replace(trim(coalesce(p_full_name, '')), '\s+', ' ', 'g'), ' ', 1),
    '[^[:alnum:]]',
    '',
    'g'
  ));

  if v_first_name = '' then
    v_first_name := 'USER';
  end if;

  loop
    v_candidate := v_first_name || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    exit when not exists (
      select 1
      from public.account_profiles
      where referral_code = v_candidate
    );
  end loop;

  return v_candidate;
end;
$$;

revoke all on function public.generate_referral_code(text) from public, anon, authenticated;

update public.account_profiles
set referral_code = public.generate_referral_code(full_name);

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
      and user_id <> new.id;

    if v_referrer_id is not null then
      insert into public.referrals (referrer_id, referred_user_id, referral_code)
      values (v_referrer_id, new.id, upper(trim(new.raw_user_meta_data->>'referral_code')))
      on conflict (referred_user_id) do nothing;
    end if;
  end if;

  return new;
end;
$$;
