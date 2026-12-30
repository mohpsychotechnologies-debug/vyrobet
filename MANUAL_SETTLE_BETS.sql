-- Manual settlement for specific bets
-- Use this if automatic settlement isn't working on vyrobet.co.ke

-- First, check which bets need settlement
SELECT 
  b.id,
  b.user_id,
  b.status,
  b.category,
  b.stake,
  b.odds,
  b.created_at,
  jsonb_array_length(b.bet_legs) as legs,
  COUNT(sr.match_id) as results_found
FROM bets b
LEFT JOIN LATERAL (
  SELECT DISTINCT ON (leg->>'match_id') 
    leg->>'match_id' as match_id
  FROM jsonb_array_elements(b.bet_legs) as leg
  INNER JOIN sportsbook_results sr 
    ON sr.match_id = leg->>'match_id'
    AND sr.status_desc IN ('Finished', 'FT', 'After penalties')
) sr ON true
WHERE 
  b.status = 'Pending'
  AND b.category IN ('Sportsbook', 'SRL')
  AND b.created_at >= NOW() - INTERVAL '3 days'
GROUP BY b.id
HAVING COUNT(sr.match_id) = jsonb_array_length(b.bet_legs)
ORDER BY b.created_at DESC;

-- To settle a specific bet manually, replace BET_ID_HERE with actual bet ID:
/*
SELECT settle_sportsbook_bet_system(
  12345,  -- bet_id
  'Won',  -- status: 'Won', 'Lost', or 'Cancelled'
  'All selections correct',  -- result description
  2.50  -- payout odds (combined odds if won, 0 if lost)
);
*/

-- To check results for a specific match ID:
/*
SELECT * FROM sportsbook_results 
WHERE match_id = 'YOUR_MATCH_ID_HERE';
*/
