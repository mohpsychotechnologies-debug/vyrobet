-- Manually add match results to test bet settlement

-- First, check what matches your pending bets need results for
SELECT 
  b.id as bet_id,
  b.status,
  leg->>'match_id' as match_id,
  leg->>'sport_id' as sport_id,
  leg->>'home_team' as home_team,
  leg->>'away_team' as away_team,
  leg->>'start_time' as start_time
FROM bets b,
LATERAL jsonb_array_elements(b.bet_legs) as leg
WHERE b.status = 'Pending'
ORDER BY b.id;

-- After you see the match_ids, insert results manually:
-- Replace the values below with actual match data

/*
INSERT INTO match_results (
  match_id,
  sport_id,
  sport_name,
  competition_name,
  home_team,
  away_team,
  home_score,
  away_score,
  score,
  status_label,
  start_time
) VALUES 
(
  'YOUR_MATCH_ID_1',  -- match_id from query above
  'YOUR_SPORT_ID_1',  -- sport_id from query above
  'Football',         -- sport name
  'Premier League',   -- competition
  'Home Team',        -- home_team from query above
  'Away Team',        -- away_team from query above
  2,                  -- home goals (ACTUAL RESULT)
  1,                  -- away goals (ACTUAL RESULT)
  '2:1',              -- score string
  'FT',               -- status (FT = Full Time)
  '2024-12-28 15:00:00'  -- start_time from query above
),
(
  'YOUR_MATCH_ID_2',
  'YOUR_SPORT_ID_2',
  'Football',
  'Premier League',
  'Home Team 2',
  'Away Team 2',
  1,
  1,
  '1:1',
  'FT',
  '2024-12-28 17:00:00'
)
ON CONFLICT (match_id, sport_id) DO UPDATE SET
  home_score = EXCLUDED.home_score,
  away_score = EXCLUDED.away_score,
  score = EXCLUDED.score,
  status_label = EXCLUDED.status_label,
  confirmed_at = NOW();
*/

-- After inserting results, update bet predictions counts
SELECT update_jackpot_predictions();

-- Then run settlement
SELECT settle_sportsbook_bet_system(
  12345,  -- Replace with actual bet_id
  'Won',  -- or 'Lost'
  'Manual settlement',
  2.5    -- combined odds
);
