-- Verify complete settlement setup

-- 1. Check cron job is active
SELECT 
  jobid,
  jobname,
  schedule,
  active,
  LEFT(command, 100) as command_preview
FROM cron.job
WHERE jobname = 'settle-sportsbook-bets';

-- 2. Check if function exists
SELECT 
  proname as function_name,
  pg_get_function_identity_arguments(oid) as arguments
FROM pg_proc
WHERE proname = 'settle_sportsbook_bet_system';

-- 3. Check pending bets that need settlement
SELECT 
  COUNT(*) as pending_bets,
  category
FROM bets
WHERE status = 'Pending'
GROUP BY category;
