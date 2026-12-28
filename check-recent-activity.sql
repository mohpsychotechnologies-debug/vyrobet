-- Check recent settlement activity

-- 1. All bets status summary
SELECT 
  status,
  category,
  COUNT(*) as count,
  SUM(stake) as total_stake
FROM bets
GROUP BY status, category
ORDER BY status, category;

-- 2. Recent bets (last 24 hours)
SELECT 
  id,
  user_id,
  category,
  status,
  stake,
  CASE WHEN result IS NOT NULL THEN LEFT(result, 100) ELSE NULL END as result_preview,
  created_at,
  settled_at
FROM bets
WHERE created_at > NOW() - INTERVAL '24 hours'
ORDER BY created_at DESC
LIMIT 20;

-- 3. Check for pending bets
SELECT 
  id,
  category,
  stake,
  bonus_stake,
  created_at,
  JSONB_ARRAY_LENGTH(bet_legs) as num_legs
FROM bets
WHERE status = 'Pending'
ORDER BY created_at DESC
LIMIT 10;
