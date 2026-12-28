-- Setup auto-settlement cron job

-- 1. Configure app settings (replace with your actual values)
ALTER DATABASE postgres SET app.settings.supabase_url = 'https://iuhqaxncpiskqtjyfyuy.supabase.co';
ALTER DATABASE postgres SET app.settings.settlement_secret = 'REPLACE_WITH_YOUR_CRON_SECRET';

-- 2. Enable required extensions
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- 3. Create function that calls the settlement edge function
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

-- 4. Remove old schedule if exists
DO $$
BEGIN
  PERFORM cron.unschedule('settle-sportsbook-bets')
  WHERE EXISTS (
    SELECT 1 FROM cron.job WHERE jobname = 'settle-sportsbook-bets'
  );
END $$;

-- 5. Create new schedule - runs every 5 minutes
SELECT cron.schedule(
  'settle-sportsbook-bets',
  '*/5 * * * *',
  'SELECT trigger_sportsbook_settlement();'
);

-- 6. Verify setup
SELECT 
  jobid, 
  jobname, 
  schedule, 
  active,
  command
FROM cron.job
WHERE jobname = 'settle-sportsbook-bets';
