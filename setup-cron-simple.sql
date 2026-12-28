-- Simple cron setup that calls the edge function every 5 minutes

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
END $$;

-- Create cron job that calls edge function every 5 minutes
-- Note: Replace YOUR_CRON_SECRET with the actual SPORTSBOOK_SETTLEMENT_CRON_SECRET value
SELECT cron.schedule(
  'settle-sportsbook-bets',
  '*/5 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://iuhqaxncpiskqtjyfyuy.supabase.co/functions/v1/settle-sportsbook-bets',
    headers := '{"Content-Type": "application/json", "x-cron-secret": "YOUR_CRON_SECRET"}'::jsonb,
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
