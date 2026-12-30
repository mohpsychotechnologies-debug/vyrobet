-- Simple diagnostic - Run each section separately

-- SECTION 1: Check if there are any pending bets
SELECT 
  COUNT(*) as pending_bets_count,
  MIN(created_at) as oldest_pending,
  MAX(created_at) as newest_pending
FROM bets
WHERE status = 'Pending';

-- SECTION 2: Check recent bet activity (last 24 hours)
SELECT 
  id,
  status,
  category,
  created_at,
  settled_at
FROM bets
WHERE created_at >= NOW() - INTERVAL '24 hours'
ORDER BY created_at DESC
LIMIT 10;

-- SECTION 3: Check if sportsbook_results table exists and has data
SELECT COUNT(*) as results_count,
       MAX(updated_at) as latest_result
FROM sportsbook_results;

-- SECTION 4: Check if settlement cron job exists
SELECT * FROM cron.job WHERE jobname LIKE '%settle%';

-- SECTION 5: Check if settlement function exists
SELECT proname 
FROM pg_proc 
WHERE proname LIKE '%settle%'
AND pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public');
