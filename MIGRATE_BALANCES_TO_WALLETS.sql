-- Check if profiles table has balance columns
SELECT column_name 
FROM information_schema.columns 
WHERE table_name = 'profiles' 
  AND column_name IN ('balance', 'bonus_balance');

-- If profiles has balance columns, migrate data to wallets
-- (Run this only if the query above shows balance columns exist in profiles)

-- INSERT INTO wallets (user_id, balance, bonus_balance, created_at)
-- SELECT 
--   id as user_id,
--   COALESCE(balance, 0) as balance,
--   COALESCE(bonus_balance, 0) as bonus_balance,
--   created_at
-- FROM profiles
-- WHERE id NOT IN (SELECT user_id FROM wallets)
-- ON CONFLICT (user_id) DO NOTHING;
