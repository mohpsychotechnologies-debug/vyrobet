-- Check what wallet/balance table exists
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
  AND (table_name LIKE '%wallet%' OR table_name LIKE '%balance%' OR table_name LIKE '%account%')
ORDER BY table_name;

-- Check profiles table for balance columns
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_schema = 'public' 
  AND table_name = 'profiles'
  AND (column_name LIKE '%balance%' OR column_name LIKE '%wallet%')
ORDER BY column_name;
