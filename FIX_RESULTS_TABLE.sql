-- Fix: Create sportsbook_results as view or rename table

-- Option 1: Create a view (recommended - doesn't change existing code)
CREATE OR REPLACE VIEW sportsbook_results AS
SELECT 
  id,
  match_id,
  sport_id,
  sport_name,
  competition_id,
  competition_name,
  home_team,
  away_team,
  fixture_name,
  home_score,
  away_score,
  score,
  status_label as status_desc,
  start_time,
  confirmed_at as updated_at
FROM match_results;

-- Grant permissions
GRANT SELECT ON sportsbook_results TO authenticated;
GRANT SELECT ON sportsbook_results TO anon;

-- Now test it
SELECT COUNT(*) as total_results FROM sportsbook_results;

-- Check recent results
SELECT * FROM sportsbook_results ORDER BY updated_at DESC LIMIT 5;
