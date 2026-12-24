-- COPY ALL OF THIS AND RUN IN SUPABASE SQL EDITOR

-- Drop existing function if it exists
DROP FUNCTION IF EXISTS admin_settle_bet(UUID, TEXT);
DROP FUNCTION IF EXISTS admin_settle_bet(BIGINT, TEXT);

-- Admin function to manually settle bets (corrected for actual schema)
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
  v_total_odds NUMERIC;
  v_profit NUMERIC;
  v_result JSON;
  v_leg JSONB;
BEGIN
  -- Validate status
  IF p_status NOT IN ('Won', 'Lost') THEN
    RAISE EXCEPTION 'Invalid status. Must be Won or Lost.';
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

  -- Update bet status
  UPDATE bets
  SET status = p_status
  WHERE id = p_bet_id;

  -- Initialize result
  v_result := json_build_object(
    'bet_id', p_bet_id,
    'status', p_status,
    'payout', 0,
    'bonus_returned', 0
  );

  -- If bet won, credit the user
  IF p_status = 'Won' THEN
    -- Calculate total odds from bet_legs (multiply all odds together)
    v_total_odds := 1.0;
    
    IF v_bet.bet_legs IS NOT NULL AND jsonb_array_length(v_bet.bet_legs) > 0 THEN
      FOR v_leg IN SELECT * FROM jsonb_array_elements(v_bet.bet_legs)
      LOOP
        -- Extract odds, ensure it's a valid number between 1.01 and 1000
        DECLARE
          v_leg_odds NUMERIC;
        BEGIN
          v_leg_odds := COALESCE((v_leg->>'odds')::NUMERIC, 1.0);
          -- Cap individual leg odds at 1000 to prevent insane multipliers
          IF v_leg_odds < 1.01 THEN
            v_leg_odds := 1.01;
          ELSIF v_leg_odds > 1000 THEN
            v_leg_odds := 1000;
          END IF;
          v_total_odds := v_total_odds * v_leg_odds;
        EXCEPTION WHEN OTHERS THEN
          -- If odds parsing fails, use 1.0
          v_total_odds := v_total_odds * 1.0;
        END;
      END LOOP;
      
      -- Cap total odds at 100,000 to prevent astronomical payouts
      IF v_total_odds > 100000 THEN
        v_total_odds := 100000;
      END IF;
    ELSE
      -- Fallback: if no bet_legs, assume odds of 2.0
      v_total_odds := 2.0;
    END IF;

    -- Calculate payouts
    IF v_bet.bonus_stake > 0 THEN
      -- Bonus bet: return bonus stake to bonus balance
      -- Profit (total_stake * odds - total_stake) goes to cash balance
      v_bonus_payout := v_bet.bonus_stake;
      v_profit := (v_bet.stake + v_bet.bonus_stake) * v_total_odds - (v_bet.stake + v_bet.bonus_stake);
      v_payout := v_bet.stake + v_profit;
    ELSE
      -- Regular bet: payout = stake * odds
      v_payout := v_bet.stake * v_total_odds;
      v_bonus_payout := 0;
    END IF;

    -- Cap maximum payout at 10 million KES to prevent errors
    IF v_payout > 10000000 THEN
      v_payout := 10000000;
    END IF;

    -- Credit cash balance
    IF v_payout > 0 THEN
      UPDATE account_profiles
      SET balance = balance + v_payout
      WHERE user_id = v_bet.user_id;

      -- Record transaction
      INSERT INTO transactions (user_id, type, amount, status, method)
      VALUES (
        v_bet.user_id,
        'Winnings',
        v_payout,
        'Completed',
        'Bet Settlement'
      );
    END IF;

    -- Return bonus stake to bonus balance if applicable (if column exists)
    IF v_bonus_payout > 0 THEN
      -- Try to update bonus_balance if the column exists
      BEGIN
        UPDATE account_profiles
        SET bonus_balance = bonus_balance + v_bonus_payout
        WHERE user_id = v_bet.user_id;
      EXCEPTION WHEN undefined_column THEN
        -- Column doesn't exist, skip bonus return
        NULL;
      END;
    END IF;

    -- Update result
    v_result := json_build_object(
      'bet_id', p_bet_id,
      'status', p_status,
      'stake', v_bet.stake,
      'total_odds', v_total_odds,
      'payout', v_payout,
      'bonus_returned', v_bonus_payout,
      'bet_legs_count', COALESCE(jsonb_array_length(v_bet.bet_legs), 0)
    );
  END IF;

  -- Return success result
  RETURN v_result;
END;
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION admin_settle_bet TO authenticated;
GRANT EXECUTE ON FUNCTION admin_settle_bet TO service_role;

-- Add comment
COMMENT ON FUNCTION admin_settle_bet IS 'Manually settle a bet as Won or Lost. Calculates odds from bet_legs. Only works on Pending bets.';
