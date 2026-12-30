-- Fix admin_settle_bet to calculate odds from bet_legs instead of non-existent odds column
DROP FUNCTION IF EXISTS admin_settle_bet(BIGINT, TEXT);

CREATE OR REPLACE FUNCTION admin_settle_bet(
  p_bet_id BIGINT,
  p_status TEXT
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
  v_combined_odds NUMERIC;
  v_result JSON;
  v_leg JSONB;
BEGIN
  -- Validate status
  IF p_status NOT IN ('Won', 'Lost', 'Cancelled') THEN
    RAISE EXCEPTION 'Invalid status. Must be Won, Lost, or Cancelled.';
  END IF;

  -- Get bet and lock it
  SELECT * INTO v_bet FROM bets WHERE id = p_bet_id FOR UPDATE;
  IF NOT FOUND THEN 
    RAISE EXCEPTION 'Bet not found: %', p_bet_id; 
  END IF;
  
  IF v_bet.status != 'Pending' THEN
    RAISE EXCEPTION 'Bet is already settled with status: %', v_bet.status;
  END IF;

  -- Calculate combined odds from bet_legs
  v_combined_odds := 1.0;
  IF v_bet.bet_legs IS NOT NULL AND jsonb_array_length(v_bet.bet_legs) > 0 THEN
    FOR v_leg IN SELECT * FROM jsonb_array_elements(v_bet.bet_legs)
    LOOP
      v_combined_odds := v_combined_odds * COALESCE((v_leg->>'odds')::NUMERIC, 1.0);
    END LOOP;
  END IF;

  -- Update bet status and settled_at timestamp
  UPDATE bets 
  SET status = p_status,
      settled_at = NOW()
  WHERE id = p_bet_id;

  v_result := json_build_object(
    'bet_id', p_bet_id, 
    'status', p_status, 
    'payout', 0, 
    'bonus_returned', 0,
    'combined_odds', v_combined_odds
  );

  -- Process winnings for Won status
  IF p_status = 'Won' THEN
    IF v_bet.bonus_stake > 0 THEN
      -- Bonus bet: return bonus stake + profit goes to cash balance
      v_bonus_payout := v_bet.bonus_stake;
      v_profit := (v_bet.stake + v_bet.bonus_stake) * v_combined_odds - (v_bet.stake + v_bet.bonus_stake);
      v_payout := v_bet.stake + v_profit;
    ELSE
      -- Regular bet: stake * odds
      v_payout := v_bet.stake * v_combined_odds;
      v_bonus_payout := 0;
    END IF;

    -- Credit cash payout
    IF v_payout > 0 THEN
      UPDATE wallets 
      SET balance = balance + v_payout 
      WHERE user_id = v_bet.user_id;
      
      INSERT INTO transactions (user_id, type, amount, status, description, created_at)
      VALUES (
        v_bet.user_id, 
        'Payout', 
        v_payout, 
        'Completed', 
        'Bet win payout (manual settlement) - Bet #' || v_bet.id,
        NOW()
      );
    END IF;

    -- Return bonus stake if applicable
    IF v_bonus_payout > 0 THEN
      UPDATE wallets 
      SET bonus_balance = bonus_balance + v_bonus_payout 
      WHERE user_id = v_bet.user_id;
    END IF;

    -- Update payout in bet record
    UPDATE bets
    SET payout = v_payout
    WHERE id = p_bet_id;

    v_result := json_build_object(
      'bet_id', p_bet_id, 
      'status', p_status, 
      'payout', v_payout, 
      'bonus_returned', v_bonus_payout,
      'combined_odds', v_combined_odds
    );
  END IF;

  -- For Cancelled bets, refund the stake
  IF p_status = 'Cancelled' THEN
    IF v_bet.stake > 0 THEN
      UPDATE wallets 
      SET balance = balance + v_bet.stake 
      WHERE user_id = v_bet.user_id;
      
      INSERT INTO transactions (user_id, type, amount, status, description, created_at)
      VALUES (
        v_bet.user_id, 
        'Refund', 
        v_bet.stake, 
        'Completed', 
        'Bet cancelled and refunded - Bet #' || v_bet.id,
        NOW()
      );
    END IF;

    IF v_bet.bonus_stake > 0 THEN
      UPDATE wallets 
      SET bonus_balance = bonus_balance + v_bet.bonus_stake 
      WHERE user_id = v_bet.user_id;
    END IF;

    v_result := json_build_object(
      'bet_id', p_bet_id, 
      'status', p_status, 
      'stake_refunded', v_bet.stake,
      'bonus_refunded', v_bet.bonus_stake
    );
  END IF;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION admin_settle_bet(BIGINT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION admin_settle_bet(BIGINT, TEXT) TO service_role;

COMMENT ON FUNCTION admin_settle_bet IS 'Manually settle a bet as Won, Lost, or Cancelled. Calculates odds from bet_legs. Only works on Pending bets.';
