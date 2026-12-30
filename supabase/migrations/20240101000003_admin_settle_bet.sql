-- Admin function to manually settle bets
-- The production project may already contain this function with a different
-- return type. PostgreSQL cannot change a function's return type in place.
DROP FUNCTION IF EXISTS admin_settle_bet(BIGINT, TEXT);

CREATE OR REPLACE FUNCTION admin_settle_bet(
  p_bet_id BIGINT,
  p_status TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_bet RECORD;
  v_payout NUMERIC;
  v_bonus_payout NUMERIC;
  v_profit NUMERIC;
BEGIN
  -- Validate status
  IF p_status NOT IN ('Won', 'Lost') THEN
    RAISE EXCEPTION 'Invalid status. Must be Won or Lost.';
  END IF;

  -- Get bet details
  SELECT * INTO v_bet
  FROM bets
  WHERE id = p_bet_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bet not found.';
  END IF;

  -- Only settle pending bets
  IF v_bet.status != 'Pending' THEN
    RAISE EXCEPTION 'Bet is already settled with status: %', v_bet.status;
  END IF;

  -- Update bet status
  UPDATE bets
  SET status = p_status
  WHERE id = p_bet_id;

  -- If bet won, credit the user
  IF p_status = 'Won' THEN
    -- Calculate payouts
    IF v_bet.bonus_stake > 0 THEN
      -- Bonus bet: payout = bonus_stake + (total_stake * odds - total_stake)
      -- Profit goes to cash balance
      v_bonus_payout := v_bet.bonus_stake;
      v_profit := (v_bet.stake + v_bet.bonus_stake) * v_bet.odds - (v_bet.stake + v_bet.bonus_stake);
      v_payout := v_bet.stake + v_profit;
    ELSE
      -- Regular bet: payout = stake * odds
      v_payout := v_bet.stake * v_bet.odds;
      v_bonus_payout := 0;
    END IF;

    -- Credit cash balance
    IF v_payout > 0 THEN
      UPDATE wallets
      SET balance = balance + v_payout
      WHERE user_id = v_bet.user_id;

      -- Record transaction
      INSERT INTO transactions (user_id, type, amount, status, description)
      VALUES (
        v_bet.user_id,
        'Payout',
        v_payout,
        'Completed',
        'Bet win payout (manual settlement)'
      );
    END IF;

    -- Return bonus stake to bonus balance if applicable
    IF v_bonus_payout > 0 THEN
      UPDATE wallets
      SET bonus_balance = bonus_balance + v_bonus_payout
      WHERE user_id = v_bet.user_id;
    END IF;
  END IF;

  -- If bet lost, no action needed (stake was already deducted)
  
END;
$$;

-- Grant execute permission to service role
GRANT EXECUTE ON FUNCTION admin_settle_bet TO service_role;
