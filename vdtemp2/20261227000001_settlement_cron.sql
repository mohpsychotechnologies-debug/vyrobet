-- Auto-settlement cron job for sportsbook bets.
-- Runs every 15 minutes and calls the settle-sportsbook-bets Edge Function.
-- Prerequisites:
--   1. pg_cron extension enabled (available on Supabase Pro / pg_cron add-on)
--   2. pg_net extension enabled (for HTTP calls from SQL)
--   3. Supabase Edge Function "settle-sportsbook-bets" deployed
--   4. App settings configured:
--        app.settings.supabase_url        = your project URL
--        app.settings.service_role_key    = your service role key
--        app.settings.settlement_secret   = value of SPORTSBOOK_SETTLEMENT_CRON_SECRET

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Function that calls the settlement edge function
CREATE OR REPLACE FUNCTION trigger_sportsbook_settlement()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  _url    text := current_setting('app.settings.supabase_url', true)
                  || '/functions/v1/settle-sportsbook-bets';
  _secret text := current_setting('app.settings.settlement_secret', true);
BEGIN
  PERFORM net.http_post(
    url     := _url,
    headers := jsonb_build_object(
      'Content-Type',  'application/json',
      'x-cron-secret', _secret
    ),
    body    := '{}'::jsonb
  );
END;
$$;

-- Remove old schedule if it exists, then create a fresh one
SELECT cron.unschedule('settle-sportsbook-bets') WHERE EXISTS (
  SELECT 1 FROM cron.job WHERE jobname = 'settle-sportsbook-bets'
);

-- Run every 15 minutes
SELECT cron.schedule(
  'settle-sportsbook-bets',
  '*/15 * * * *',
  'SELECT trigger_sportsbook_settlement();'
);

COMMENT ON FUNCTION trigger_sportsbook_settlement IS
  'Calls the settle-sportsbook-bets Edge Function to auto-settle pending bets.';
