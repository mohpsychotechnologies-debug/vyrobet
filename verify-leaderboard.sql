-- Verify leaderboard is working correctly

-- 1. Check if active week exists
SELECT 
  'Active Week' as check_type,
  id,
  week_start,
  week_end,
  status,
  created_at
FROM leaderboard_weeks 
WHERE status = 'active'
ORDER BY week_start DESC
LIMIT 1;

-- 2. Check all entries for current week
SELECT 
  'Current Entries' as check_type,
  le.id,
  le.user_id,
  u.email as user_email,
  le.bet_count,
  le.last_bet_at,
  le.rank,
  le.prize_amount
FROM leaderboard_entries le
LEFT JOIN auth.users u ON le.user_id = u.id
WHERE le.week_id = (SELECT id FROM leaderboard_weeks WHERE status = 'active' LIMIT 1)
ORDER BY le.bet_count DESC, le.last_bet_at ASC;

-- 3. Check permissions
SELECT 
  'Permissions Check' as check_type,
  grantee, 
  table_name, 
  string_agg(privilege_type, ', ') as privileges
FROM information_schema.role_table_grants 
WHERE table_schema = 'public' 
  AND table_name IN ('leaderboard_weeks', 'leaderboard_entries', 'leaderboard_prizes')
  AND grantee IN ('service_role', 'anon')
GROUP BY grantee, table_name
ORDER BY table_name, grantee;

-- 4. Test the RPC function
SELECT 
  'RPC Function Test' as check_type,
  *
FROM get_current_leaderboard_week();
