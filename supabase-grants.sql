-- Run this in the Supabase SQL editor after supabase-schema.sql.

grant usage on schema public to anon, authenticated;

grant select on public.account_profiles to authenticated;
grant select on public.account_profiles to service_role;
revoke update on public.account_profiles from authenticated;
grant update (email, full_name, phone) on public.account_profiles to authenticated;
grant select on public.account_profiles to anon;
grant select on public.transactions to authenticated;
revoke insert, update, delete on public.transactions from public, anon, authenticated;
grant select on public.bets to authenticated;
revoke insert on public.bets from authenticated;
revoke update on public.bets from authenticated;
revoke update (status, result, settled_at) on public.bets from authenticated;
revoke delete on public.bets from authenticated;
grant all on public.jackpot_predictions to authenticated;

grant select on public.vyro_league_games to anon, authenticated;
grant insert, update, delete on public.vyro_league_games to authenticated;
grant select on public.admin_settings to anon, authenticated;
grant insert, update, delete on public.admin_settings to authenticated;

grant usage, select on sequence public.transactions_id_seq to authenticated;
grant usage, select on sequence public.vyro_league_games_id_seq to authenticated;

revoke all on function public.record_account_transaction(text, numeric, text, text) from public, anon, authenticated;
grant execute on function public.place_demo_bet(text, text, text, numeric, jsonb, jsonb, jsonb) to authenticated;
grant execute on function public.settle_demo_bet(bigint, text, text) to authenticated;
revoke all on function public.settle_sportsbook_bet_system(bigint, text, text, numeric) from public, anon, authenticated;
grant execute on function public.settle_sportsbook_bet_system(bigint, text, text, numeric) to service_role;
grant usage on schema public to service_role;
grant select on public.bets to service_role;
grant execute on function public.delete_pending_bet(bigint) to authenticated;
