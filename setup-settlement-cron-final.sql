-- Setup auto-settlement cron job

-- Enable extensions
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Remove old schedule if exists
DO $$
BEGIN
  PERFORM cron.unschedule('settle-sportsbook-bets')
  WHERE EXISTS (
    SELECT 1 FROM cron.job WHERE jobname = 'settle-sportsbook-bets'
  );
EXCEPTION WHEN OTHERS THEN
  NULL; -- Ignore if job doesn't exist
END $$;

-- Create cron job that calls edge function every 5 minutes
SELECT cron.schedule(
  'settle-sportsbook-bets',
  '*/5 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://iuhqaxncpiskqtjyfyuy.supabase.co/functions/v1/settle-sportsbook-bets',
    headers := '{"Content-Type": "application/json", "x-cron-secret": "GmauzDLe3290YdXBoF46Ntlj1pZrhIwvUbH8VqknQgTMJEOxCWi5yfc7PASsRK"}'::jsonb,
    body := '{}'::jsonb
  );
  $$
);

-- Verify the cron job was created
SELECT 
  jobid, 
  jobname, 
  schedule, 
  active,
  command
FROM cron.job
WHERE jobname = 'settle-sportsbook-bets';
