-- Step 1: Check current user and their admin status
SELECT 
  auth.uid() as current_user_id,
  auth.email() as current_email,
  auth.role() as current_role;

-- Step 2: Check if profiles table has is_admin column
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'profiles' 
  AND table_schema = 'public'
ORDER BY ordinal_position;

-- Step 3: Check one pending bet
SELECT 
  id,
  user_id,
  status,
  stake,
  odds,
  created_at
FROM bets
WHERE status = 'Pending'
ORDER BY created_at DESC
LIMIT 1;

-- Step 4: Test the settlement function (comment this out first, check steps 1-3)
-- Replace 123 with actual bet ID from step 3
-- SELECT admin_settle_bet(123, 'Lost');
