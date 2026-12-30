-- Check if bet_legs have sport_id and match_id fields
SELECT 
  b.id as bet_id,
  b.status,
  b.created_at,
  jsonb_array_length(b.bet_legs) as leg_count,
  leg->>'match_id' as match_id,
  leg->>'sport_id' as sport_id,
  leg->>'home_team' as home_team,
  leg->>'away_team' as away_team,
  leg->>'start_time' as start_time
FROM bets b
CROSS JOIN LATERAL jsonb_array_elements(b.bet_legs) as leg
WHERE b.category = 'Sportsbook'
  AND b.status = 'Pending'
ORDER BY b.created_at DESC
LIMIT 10;
