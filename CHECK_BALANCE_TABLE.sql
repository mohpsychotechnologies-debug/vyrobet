-- Check which tables exist for balance management
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
  AND table_name IN ('wallets', 'account_profiles', 'profiles', 'users')
ORDER BY table_name;

-- Check columns in the balance table
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_schema = 'public' 
  AND (
    (table_name = 'wallets' AND column_name IN ('user_id', 'balance', 'bonus_balance'))
    OR (table_name = 'account_profiles' AND column_name IN ('user_id', 'balance', 'bonus_balance'))
    OR (table_name = 'profiles' AND column_name IN ('id', 'balance', 'bonus_balance'))
  )
ORDER BY table_name, column_name;
