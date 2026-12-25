-- FIX GRA REVENUE - Remove the massive erroneous payout transactions
-- This will find and delete transactions with abnormal amounts (over 10 million)

-- Step 1: Show what will be deleted
DO $$
DECLARE
  v_count INTEGER;
  v_total NUMERIC;
BEGIN
  -- Count and sum abnormal transactions
  SELECT COUNT(*), COALESCE(SUM(amount), 0)
  INTO v_count, v_total
  FROM transactions
  WHERE type = 'Winnings'
    AND amount > 10000000
    AND status = 'Completed';
  
  RAISE NOTICE '=================================================';
  RAISE NOTICE 'FOUND % ABNORMAL TRANSACTIONS', v_count;
  RAISE NOTICE 'TOTAL AMOUNT TO BE REMOVED: KSh %', v_total;
  RAISE NOTICE '=================================================';
END $$;

-- Step 2: Show details of transactions to be deleted
SELECT 
  id,
  user_id,
  type,
  amount,
  status,
  method,
  created_at,
  (SELECT email FROM account_profiles WHERE user_id = transactions.user_id) as user_email
FROM transactions
WHERE type = 'Winnings'
  AND amount > 10000000
  AND status = 'Completed'
ORDER BY amount DESC;

-- Step 3: DELETE THE ABNORMAL TRANSACTIONS
-- This removes the erroneous massive payouts from GRA calculations
DELETE FROM transactions
WHERE type = 'Winnings'
  AND amount > 10000000
  AND status = 'Completed';

-- Step 4: Verify deletion
DO $$
DECLARE
  v_count INTEGER;
BEGIN
  SELECT COUNT(*)
  INTO v_count
  FROM transactions
  WHERE type = 'Winnings'
    AND amount > 10000000;
  
  IF v_count = 0 THEN
    RAISE NOTICE '✓ SUCCESS: All abnormal transactions removed';
  ELSE
    RAISE NOTICE '⚠ WARNING: % abnormal transactions still remain', v_count;
  END IF;
END $$;

-- Step 5: Show corrected GRA revenue totals
SELECT 
  type,
  COUNT(*) as transaction_count,
  ROUND(SUM(amount), 2) as total_amount,
  ROUND(MIN(amount), 2) as min_amount,
  ROUND(MAX(amount), 2) as max_amount,
  ROUND(AVG(amount), 2) as avg_amount
FROM transactions
WHERE status = 'Completed'
GROUP BY type
ORDER BY type;

-- Step 6: Calculate corrected GRA tax (7.5% of Winnings)
SELECT 
  'GRA Tax Summary' as description,
  ROUND(SUM(CASE WHEN type = 'Winnings' THEN amount ELSE 0 END), 2) as total_winnings,
  ROUND(SUM(CASE WHEN type = 'Winnings' THEN amount ELSE 0 END) * 0.075, 2) as gra_tax_owed
FROM transactions
WHERE status = 'Completed';
