-- Check why bet statuses aren't updating on vyrobet.co.ke

-- 1. Check recent bets and their statuses
SELECT 
  id as bet_id,
  user_id,
  category,
  status,
  stake,
  odds,
  created_at,
  settled_at,
  result,
  jsonb_array_length(bet_legs) as leg_count
FROM bets
WHERE created_at >= NOW() - INTERVAL '7 days'
ORDER BY created_at DESC
LIMIT 20;

-- 2. Check if there are pending bets with finished matches
SELECT 
  b.id as bet_id,
  b.status as bet_status,
  b.created_at,
  jsonb_array_length(b.bet_legs) as total_legs,
  b.bet_legs
FROM bets b
WHERE 
  b.status = 'Pending'
  AND b.category IN ('Sportsbook', 'SRL')
  AND b.created_at >= NOW() - INTERVAL '3 days'
ORDER BY b.created_at DESC
LIMIT 10;

-- 3. Check if sportsbook_results table has recent results
SELECT 
  match_id,
  sport_name,
  home_team,
  away_team,
  score,
  status_desc,
  start_time,
  updated_at
FROM sportsbook_results
WHERE updated_at >= NOW() - INTERVAL '24 hours'
ORDER BY updated_at DESC
LIMIT 20;

-- 4. Check settlement cron job status (if exists)
SELECT 
  jobname,
  schedule,
  active,
  database
FROM cron.job
WHERE jobname LIKE '%settle%'
OR jobname LIKE '%sportsbook%';

-- 5. Check if settlement function exists
SELECT 
  routine_name,
  routine_type,
  data_type
FROM information_schema.routines
WHERE routine_name LIKE '%settle%'
AND routine_schema = 'public';
