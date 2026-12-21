-- Run this file in the Supabase SQL editor.

insert into public.account_profiles (user_id, email, full_name, is_admin)
select
  id,
  email,
  coalesce(raw_user_meta_data->>'full_name', split_part(email, '@', 1)),
  true
from auth.users
where email = 'mohammedhussein3562@gmail.com'
on conflict (user_id) do update
set email = excluded.email,
    is_admin = true
returning user_id, email, is_admin;
