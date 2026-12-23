-- COMPLETE FIX FOR FRONTEND ACCESS
-- This ensures the frontend can read leaderboard data

-- 1. Disable RLS (or create proper policies)
ALTER TABLE public.leaderboard_weeks DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.leaderboard_entries DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.leaderboard_prizes DISABLE ROW LEVEL SECURITY;

-- 2. Grant read permissions to anon and authenticated roles
GRANT SELECT ON public.leaderboard_weeks TO anon, authenticated;
GRANT SELECT ON public.leaderboard_entries TO anon, authenticated;
GRANT SELECT ON public.leaderboard_prizes TO anon, authenticated;

-- 3. Grant execute on RPC function
GRANT EXECUTE ON FUNCTION get_current_leaderboard_week() TO anon, authenticated;

-- 4. Verify permissions
SELECT 
  grantee,
  table_name,
  string_agg(privilege_type, ', ') as privileges
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND table_name IN ('leaderboard_weeks', 'leaderboard_entries', 'leaderboard_prizes')
  AND grantee IN ('anon', 'authenticated', 'service_role')
GROUP BY grantee, table_name
ORDER BY table_name, grantee;

-- 5. Test query that frontend uses
SELECT 
  'Frontend Query Test' as test,
  le.*,
  u.email
FROM leaderboard_entries le
LEFT JOIN auth.users u ON le.user_id = u.id
WHERE le.week_id = (SELECT id FROM leaderboard_weeks WHERE status = 'active' LIMIT 1)
ORDER BY le.bet_count DESC
LIMIT 10;
