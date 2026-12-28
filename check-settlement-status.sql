-- Check if settlements have started working

-- 1. Check recent settlements (last hour)
SELECT 
  id,
  user_id,
  category,
  status,
  stake,
  bonus_stake,
  result,
  settled_at,
  created_at
FROM bets
WHERE settled_at > NOW() - INTERVAL '1 hour'
ORDER BY settled_at DESC
LIMIT 10;

-- 2. Current pending bets
SELECT 
  COUNT(*) as pending_count,
  category
FROM bets
WHERE status = 'Pending'
GROUP BY category;

-- 3. Check cron job run history (if available)
SELECT 
  jobid,
  runid,
  job_pid,
  database,
  username,
  command,
  status,
  return_message,
  start_time,
  end_time
FROM cron.job_run_details
WHERE jobid = (SELECT jobid FROM cron.job WHERE jobname = 'settle-sportsbook-bets')
ORDER BY start_time DESC
LIMIT 5;
