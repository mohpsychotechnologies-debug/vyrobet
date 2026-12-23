-- Check current RLS status
SELECT 
  'Current RLS Status' as check,
  tablename,
  rowsecurity as rls_enabled
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN ('leaderboard_weeks', 'leaderboard_entries', 'leaderboard_prizes');

-- Check existing policies
SELECT 
  'Existing Policies' as check,
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd as command,
  SUBSTRING(qual::text, 1, 100) as policy_definition
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('leaderboard_weeks', 'leaderboard_entries', 'leaderboard_prizes');

-- FORCE DISABLE RLS
ALTER TABLE public.leaderboard_weeks DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.leaderboard_entries DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.leaderboard_prizes DISABLE ROW LEVEL SECURITY;

-- Drop any existing restrictive policies
DROP POLICY IF EXISTS "Users can view own entries" ON public.leaderboard_entries;
DROP POLICY IF EXISTS "Users can view their leaderboard" ON public.leaderboard_entries;
DROP POLICY IF EXISTS "Users can only see own data" ON public.leaderboard_entries;

-- Create PUBLIC READ policies (everyone can see all entries)
ALTER TABLE public.leaderboard_weeks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leaderboard_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leaderboard_prizes ENABLE ROW LEVEL SECURITY;

-- Allow everyone to read all weeks
CREATE POLICY "Anyone can view leaderboard weeks"
ON public.leaderboard_weeks FOR SELECT
TO public
USING (true);

-- Allow everyone to read ALL entries (not just their own)
CREATE POLICY "Anyone can view all leaderboard entries"
ON public.leaderboard_entries FOR SELECT
TO public
USING (true);

-- Allow everyone to read prize pool
CREATE POLICY "Anyone can view prizes"
ON public.leaderboard_prizes FOR SELECT
TO public
USING (true);

-- Verify policies were created
SELECT 
  'New Policies' as check,
  tablename,
  policyname,
  cmd,
  qual::text as policy
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('leaderboard_weeks', 'leaderboard_entries', 'leaderboard_prizes')
ORDER BY tablename;

-- Test query as anon user would see it
SET ROLE anon;
SELECT 
  'Test as anon user' as test,
  COUNT(*) as visible_entries
FROM leaderboard_entries
WHERE week_id = (SELECT id FROM leaderboard_weeks WHERE status = 'active' LIMIT 1);
RESET ROLE;
