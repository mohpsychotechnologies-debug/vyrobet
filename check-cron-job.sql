-- Check if cron job exists and is active
SELECT 
  jobid, 
  jobname, 
  schedule, 
  active,
  command
FROM cron.job
WHERE jobname = 'settle-sportsbook-bets';
