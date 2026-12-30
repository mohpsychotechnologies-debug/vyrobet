-- Check for daily jackpot bets on December 28th

SELECT 
  b.id as bet_id,
  b.user_id,
  b.stake,
  b.status,
  b.category,
  b.market,
  b.created_at,
  ap.full_name,
  ap.email,
  ap.phone,
  jsonb_array_length(b.bet_legs) as total_games
FROM bets b
LEFT JOIN account_profiles ap ON b.user_id = ap.user_id
WHERE 
  b.category = 'Jackpots'
  AND (b.market ILIKE '%daily%' OR b.market ILIKE '%Daily%')
  AND b.created_at >= '2024-12-28 00:00:00'
  AND b.created_at < '2024-12-29 00:00:00'
ORDER BY b.created_at DESC;
