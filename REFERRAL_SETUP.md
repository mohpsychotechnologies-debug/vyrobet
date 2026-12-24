# Refer & Earn setup

Apply `supabase/migrations/20261224_referrals.sql` and then `supabase/migrations/20261224120000_referral_firstname_codes.sql` to the Supabase project after the base schema has created `account_profiles`, `transactions`, and the `on_auth_user_created` trigger. If deploying with Supabase CLI, both migrations run in order; if using the SQL Editor, run both files in that order.

The migration creates referral codes, records referred signups as pending, credits KSh 10 to the referrer after the referred account confirms its email, and adds a separate Monday-to-Sunday referral leaderboard. It schedules weekly awards through `pg_cron`; the top three active referrers receive KSh 750, KSh 450, and KSh 300 in cash balance after the week closes.

Referral codes use the user's first name plus a six-character unique suffix, such as `AMINA-7F2B1C`. Existing referral codes are replaced when the second migration runs, so users need to share their new link afterward. Referral links use the `?ref=CODE` query parameter. Signed-in users can copy their personal link and see their verified and pending referrals, along with the separate referral leaderboard, under **My account → Refer & Win**.
