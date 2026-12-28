-- Check if cron job exists
SELECT jobid, jobname, schedule, active, command
FROM cron.job
WHERE jobname = 'settle-sportsbook-bets';

-- Check app settings
SELECT current_setting('app.settings.supabase_url', true) as supabase_url;
SELECT current_setting('app.settings.settlement_secret', true) as settlement_secret;

-- Check pg_net is enabled
SELECT * FROM pg_extension WHERE extname = 'pg_net';

-- Check pg_cron is enabled  
SELECT * FROM pg_extension WHERE extname = 'pg_cron';
