-- Check if there's an active week
SELECT * FROM leaderboard_weeks WHERE status = 'active';

-- Check all entries
SELECT 
  le.*,
  p.email
FROM leaderboard_entries le
LEFT JOIN profiles p ON le.user_id = p.user_id
ORDER BY le.bet_count DESC, le.last_bet_at ASC;

-- Check if function exists
SELECT * FROM get_current_leaderboard_week();

-- Check your user's entries
SELECT 
  le.*,
  lw.week_start,
  lw.week_end,
  lw.status as week_status
FROM leaderboard_entries le
JOIN leaderboard_weeks lw ON le.week_id = lw.id
WHERE le.user_id = 'YOUR_USER_ID_HERE'
ORDER BY le.created_at DESC;
