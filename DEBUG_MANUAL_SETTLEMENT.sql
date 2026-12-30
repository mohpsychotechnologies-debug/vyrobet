-- Check if admin_settle_bet function exists and its permissions
SELECT 
  routine_name, 
  routine_type,
  security_type,
  specific_name
FROM information_schema.routines
WHERE routine_schema = 'public' 
  AND routine_name = 'admin_settle_bet';

-- Check a pending bet that can be settled
SELECT 
  id,
  user_id,
  status,
  stake,
  odds,
  bonus_stake,
  created_at,
  jsonb_array_length(bet_legs) as leg_count
FROM bets
WHERE status = 'Pending'
  AND category = 'Sportsbook'
ORDER BY created_at DESC
LIMIT 5;

-- Try to manually settle a bet (replace BET_ID with actual ID from above)
-- SELECT admin_settle_bet(BET_ID, 'Lost');
