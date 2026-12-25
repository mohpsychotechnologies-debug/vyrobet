-- Check current jackpot history
SELECT key, value 
FROM admin_settings 
WHERE key = 'jackpot_history';

-- If empty, here's how to add sample history
-- (Uncomment and modify the dates/games as needed)

/*
INSERT INTO admin_settings (key, value, updated_at)
VALUES (
  'jackpot_history',
  '[
    {
      "type": "daily",
      "date": "2024-12-20",
      "prize": 100000,
      "games": [
        {
          "fixture": {
            "home_team": "Arsenal",
            "away_team": "Liverpool",
            "parent_match_id": "12345"
          }
        },
        {
          "fixture": {
            "home_team": "Man City",
            "away_team": "Chelsea",
            "parent_match_id": "12346"
          }
        }
      ]
    },
    {
      "type": "weekly",
      "date": "2024-12-15",
      "prize": 500000,
      "games": [
        {
          "fixture": {
            "home_team": "Real Madrid",
            "away_team": "Barcelona",
            "parent_match_id": "12347"
          }
        }
      ]
    }
  ]'::jsonb,
  NOW()
)
ON CONFLICT (key) 
DO UPDATE SET 
  value = EXCLUDED.value,
  updated_at = NOW();
*/
