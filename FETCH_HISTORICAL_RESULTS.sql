-- Check what dates your bets are actually from
SELECT 
  DATE(created_at) as bet_date,
  COUNT(*) as bet_count,
  COUNT(CASE WHEN status = 'Pending' THEN 1 END) as pending_count
FROM bets
WHERE category = 'Sportsbook'
GROUP BY DATE(created_at)
ORDER BY bet_date DESC
LIMIT 10;

-- Check the start_time dates from bet_legs
SELECT DISTINCT
  SUBSTRING(start_time FROM 1 FOR 10) as match_date,
  COUNT(*) as leg_count
FROM bets b
CROSS JOIN LATERAL jsonb_array_elements(b.bet_legs) as leg
WHERE b.category = 'Sportsbook'
  AND leg->>'start_time' IS NOT NULL
GROUP BY SUBSTRING(start_time FROM 1 FOR 10)
ORDER BY match_date DESC
LIMIT 20;
