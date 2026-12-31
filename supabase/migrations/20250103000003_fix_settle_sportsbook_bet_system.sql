-- Fix settle_sportsbook_bet_system to use wallets table instead of account_profiles
DROP FUNCTION IF EXISTS settle_sportsbook_bet_system(BIGINT, TEXT, TEXT, NUMERIC);

CREATE OR REPLACE FUNCTION settle_sportsbook_bet_system(
  p_bet_id BIGINT,
  p_status TEXT,
  p_result TEXT,
  p_payout_odds NUMERIC
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_bet RECORD;
  v_payout NUMERIC;
  v_bonus_payout NUMERIC;
  v_profit NUMERIC;
  v_new_balance NUMERIC;
  v_new_bonus_balance NUMERIC;
  v_transaction_id BIGINT;
  v_result JSON;
  v_wallet_exists BOOLEAN;
BEGIN
  -- Validate status
  IF p_status NOT IN ('Won', 'Lost', 'Cancelled') THEN
    RAISE EXCEPTION 'Invalid status. Must be Won, Lost, or Cancelled.';
  END IF;

  -- Validate payout odds
  IF NOT (p_payout_odds >= 0 AND p_payout_odds IS NOT NULL) THEN
    RAISE EXCEPTION 'Invalid payout odds: %', p_payout_odds;
  END IF;

  -- Get bet details with FOR UPDATE to lock the row
  SELECT * INTO v_bet
  FROM bets
  WHERE id = p_bet_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bet not found: %', p_bet_id;
  END IF;

  -- Only settle pending bets
  IF v_bet.status != 'Pending' THEN
    RAISE EXCEPTION 'Bet is already settled with status: %', v_bet.status;
  END IF;

  -- Initialize payout amounts
  v_payout := 0;
  v_bonus_payout := 0;

  -- Calculate payouts based on status
  IF p_status = 'Won' THEN
    -- Won bet: payout = stake * payout_odds
    IF v_bet.bonus_stake > 0 THEN
      -- Mixed bet (cash + bonus): 
      -- Cash portion payout: cash_stake * payout_odds
      -- Bonus portion: return bonus_stake to bonus_balance
      -- Profit from bonus portion goes to cash balance
      v_payout := v_bet.stake * p_payout_odds;
      
      -- Calculate bonus profit (bonus_stake * payout_odds - bonus_stake)
      v_profit := v_bet.bonus_stake * p_payout_odds - v_bet.bonus_stake;
      IF v_profit > 0 THEN
        v_payout := v_payout + v_profit;
      END IF;
      
      -- Return original bonus stake
      v_bonus_payout := v_bet.bonus_stake;
    ELSE
      -- Regular cash bet: payout = stake * payout_odds
      v_payout := v_bet.stake * p_payout_odds;
    END IF;
  ELSIF p_status = 'Cancelled' THEN
    -- Cancelled/voided bet: return stakes
    v_payout := v_bet.stake;
    v_bonus_payout := v_bet.bonus_stake;
  END IF;
  -- Lost bets get nothing

  -- Check if wallet exists for this user
  SELECT EXISTS(SELECT 1 FROM wallets WHERE user_id = v_bet.user_id) INTO v_wallet_exists;
  
  -- Create wallet if it doesn't exist
  IF NOT v_wallet_exists THEN
    INSERT INTO wallets (user_id, balance, bonus_balance)
    VALUES (v_bet.user_id, 0, 0);
  END IF;

  -- Update wallet balances
  IF v_payout > 0 OR v_bonus_payout > 0 THEN
    UPDATE wallets
    SET 
      balance = balance + v_payout,
      bonus_balance = bonus_balance + v_bonus_payout
    WHERE user_id = v_bet.user_id
    RETURNING balance, bonus_balance INTO v_new_balance, v_new_bonus_balance;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Wallet not found for user: %', v_bet.user_id;
    END IF;
  ELSE
    -- Get current balances without updating
    SELECT balance, bonus_balance INTO v_new_balance, v_new_bonus_balance
    FROM wallets
    WHERE user_id = v_bet.user_id;
    
    -- If still not found, create wallet with zero balance
    IF NOT FOUND THEN
      INSERT INTO wallets (user_id, balance, bonus_balance)
      VALUES (v_bet.user_id, 0, 0)
      RETURNING balance, bonus_balance INTO v_new_balance, v_new_bonus_balance;
    END IF;
  END IF;

  -- Update bet status, result, payout, and settled_at
  UPDATE bets
  SET 
    status = p_status,
    result = p_result,
    payout = v_payout,
    settled_at = NOW()
  WHERE id = p_bet_id;

  -- Create transaction record for payouts
  IF v_payout > 0 THEN
    INSERT INTO transactions (user_id, type, amount, status, description, created_at)
    VALUES (
      v_bet.user_id,
      'Payout',
      v_payout,
      'Completed',
      CASE 
        WHEN p_status = 'Won' THEN 'Bet win payout - Bet #' || v_bet.id
        WHEN p_status = 'Cancelled' THEN 'Bet refund (voided) - Bet #' || v_bet.id
        ELSE 'Bet settlement - Bet #' || v_bet.id
      END,
      NOW()
    )
    RETURNING id INTO v_transaction_id;
  END IF;

  -- Build result JSON
  v_result := json_build_object(
    'bet_id', p_bet_id,
    'status', p_status,
    'result', p_result,
    'payout', v_payout,
    'bonus_returned', v_bonus_payout,
    'balance', v_new_balance,
    'bonus_balance', v_new_bonus_balance,
    'transaction_id', v_transaction_id,
    'settled_at', NOW()
  );

  RETURN v_result;
END;
$$;

-- Grant execute permission to service_role only (this is for system/cron use)
GRANT EXECUTE ON FUNCTION settle_sportsbook_bet_system(BIGINT, TEXT, TEXT, NUMERIC) TO service_role;

COMMENT ON FUNCTION settle_sportsbook_bet_system IS 'System function to automatically settle sportsbook bets. Uses wallets table. Called by edge function cron job.';
