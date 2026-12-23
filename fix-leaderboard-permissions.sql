-- Grant permissions to service_role for leaderboard tables

-- Grant all privileges on leaderboard_weeks
GRANT SELECT, INSERT, UPDATE, DELETE ON public.leaderboard_weeks TO service_role;
GRANT USAGE, SELECT ON SEQUENCE leaderboard_weeks_id_seq TO service_role;

-- Grant all privileges on leaderboard_entries
GRANT SELECT, INSERT, UPDATE, DELETE ON public.leaderboard_entries TO service_role;
GRANT USAGE, SELECT ON SEQUENCE leaderboard_entries_id_seq TO service_role;

-- Grant select on leaderboard_prizes (read-only for Edge Function)
GRANT SELECT ON public.leaderboard_prizes TO service_role;

-- Grant execute permission on the RPC function
GRANT EXECUTE ON FUNCTION get_current_leaderboard_week() TO service_role;

-- Also grant to anon role for read access (frontend queries)
GRANT SELECT ON public.leaderboard_weeks TO anon;
GRANT SELECT ON public.leaderboard_entries TO anon;
GRANT SELECT ON public.leaderboard_prizes TO anon;
GRANT EXECUTE ON FUNCTION get_current_leaderboard_week() TO anon;

-- Verify permissions
SELECT 
    grantee, 
    table_name, 
    privilege_type 
FROM information_schema.role_table_grants 
WHERE table_schema = 'public' 
  AND table_name IN ('leaderboard_weeks', 'leaderboard_entries', 'leaderboard_prizes')
  AND grantee IN ('service_role', 'anon')
ORDER BY table_name, grantee, privilege_type;
