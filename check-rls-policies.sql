-- Check if RLS is enabled and blocking queries
SELECT 
  'RLS Status' as check,
  schemaname,
  tablename,
  rowsecurity as rls_enabled
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN ('leaderboard_weeks', 'leaderboard_entries', 'leaderboard_prizes')
ORDER BY tablename;

-- Check existing RLS policies
SELECT 
  'RLS Policies' as check,
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('leaderboard_weeks', 'leaderboard_entries', 'leaderboard_prizes')
ORDER BY tablename;

-- If RLS is enabled but no policies exist, disable it or create policies
-- Run this if needed:
/*
ALTER TABLE public.leaderboard_weeks DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.leaderboard_entries DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.leaderboard_prizes DISABLE ROW LEVEL SECURITY;
*/
