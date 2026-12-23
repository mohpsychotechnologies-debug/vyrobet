-- Debug: What does the leaderboard query actually return?

-- 1. Check active week
SELECT 
  'Active Week' as check,
  id,
  week_start,
  week_end,
  status
FROM leaderboard_weeks
WHERE status = 'active';

-- 2. Check all entries in active week
SELECT 
  'All Entries in Active Week' as check,
  COUNT(*) as total_entries
FROM leaderboard_entries le
WHERE week_id = (SELECT id FROM leaderboard_weeks WHERE status = 'active' LIMIT 1);

-- 3. Simulate the exact query fetchLeaderboard() makes
SELECT 
  'Top 30 Query Result' as check,
  le.*
FROM leaderboard_entries le
WHERE week_id = (SELECT id FROM leaderboard_weeks WHERE status = 'active' LIMIT 1)
ORDER BY bet_count DESC, last_bet_at ASC
LIMIT 30;

-- 4. Test RLS as anon (what browser sees)
SET ROLE anon;

SELECT 'As Anon User - Active Week' as check, * 
FROM leaderboard_weeks 
WHERE status = 'active';

SELECT 
  'As Anon User - Entries Count' as check,
  COUNT(*) as visible_entries
FROM leaderboard_entries
WHERE week_id = (SELECT id FROM leaderboard_weeks WHERE status = 'active' LIMIT 1);

SELECT 
  'As Anon User - Top 30' as check,
  le.*
FROM leaderboard_entries le
WHERE week_id = (SELECT id FROM leaderboard_weeks WHERE status = 'active' LIMIT 1)
ORDER BY bet_count DESC, last_bet_at ASC
LIMIT 30;

RESET ROLE;

-- 5. Check RLS policies again
SELECT 
  'Current Policies' as check,
  tablename,
  policyname,
  cmd,
  SUBSTRING(qual::text, 1, 50) as policy_condition
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('leaderboard_weeks', 'leaderboard_entries', 'leaderboard_prizes')
ORDER BY tablename, policyname;
