# Refer & Earn setup

Apply `supabase/migrations/20261224_referrals.sql` to the Supabase project after the base schema has created `account_profiles`, `transactions`, and the `on_auth_user_created` trigger.

The migration creates referral codes, records referred signups as pending, credits KSh 10 to the referrer after the referred account confirms its email, and adds a separate Monday-to-Sunday referral leaderboard. It schedules weekly awards through `pg_cron`; the top three active referrers receive KSh 750, KSh 450, and KSh 300 in cash balance after the week closes.

Referral links use the `?ref=CODE` query parameter. Referrers can copy their personal link and see their verified and pending referrals on the Refer & Earn page.
