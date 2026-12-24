-- Run this in Supabase SQL Editor to check bet data structure

-- Check a specific bet by ID (replace 31 with your bet ID)
SELECT 
  id,
  user_id,
  stake,
  bonus_stake,
  status,
  bet_legs,
  jsonb_array_length(bet_legs) as legs_count,
  created_at
FROM bets
WHERE id = 31; -- Change this to your bet ID

-- Check what the bet_legs structure looks like
SELECT 
  id,
  jsonb_array_elements(bet_legs) as leg_data
FROM bets
WHERE id = 31 AND bet_legs IS NOT NULL;

-- Check recent transactions for a user to see payouts
SELECT 
  id,
  user_id,
  type,
  amount,
  method,
  status,
  created_at
FROM transactions
WHERE user_id = 'YOUR_USER_ID_HERE' -- Replace with actual user_id
ORDER BY created_at DESC
LIMIT 10;

-- Check user balance
SELECT 
  user_id,
  balance,
  full_name,
  email
FROM account_profiles
WHERE user_id = 'YOUR_USER_ID_HERE'; -- Replace with actual user_id
