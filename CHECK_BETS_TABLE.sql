-- Check actual columns in bets table
SELECT column_name, data_type, is_nullable
FROM information_schema.columns 
WHERE table_name = 'bets' 
  AND table_schema = 'public'
ORDER BY ordinal_position;
