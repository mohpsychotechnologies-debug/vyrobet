-- Allow admins to continue settling legs even after a leg is marked as lost
-- This is useful for record-keeping and showing users which specific legs won/lost
-- The bet will only be finalized when explicitly settled or all legs are marked

DROP FUNCTION IF EXISTS admin_settle_bet_leg(BIGINT, INTEGER, TEXT);

CREATE OR REPLACE FUNCTION admin_settle_bet_leg(
  p_bet_id BIGINT,
  p_leg_index INTEGER,
  p_status TEXT,
  p_auto_finalize BOOLEAN DEFAULT true  -- New parameter: auto-settle when outcome is determined
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_bet RECORD;
  v_legs JSONB;
  v_leg JSONB;
  v_won INTEGER;
  v_lost INTEGER;
  v_pending INTEGER;
  v_total INTEGER;
  v_final_status TEXT;
  v_result JSON;
BEGIN
  IF p_status NOT IN ('Pending', 'Won', 'Lost') THEN
    RAISE EXCEPTION 'Invalid leg status. Must be Pending, Won, or Lost.';
  END IF;

  SELECT * INTO v_bet
  FROM bets
  WHERE id = p_bet_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bet not found: %', p_bet_id;
  END IF;

  IF v_bet.status != 'Pending' THEN
    RAISE EXCEPTION 'Bet is already settled with status: %', v_bet.status;
  END IF;

  v_legs := COALESCE(v_bet.bet_legs, '[]'::jsonb);
  v_total := jsonb_array_length(v_legs);
  IF v_total = 0 OR p_leg_index < 0 OR p_leg_index >= v_total THEN
    RAISE EXCEPTION 'Invalid bet leg index: %', p_leg_index;
  END IF;

  -- Update the specific leg's status
  v_leg := v_legs -> p_leg_index;
  IF p_status = 'Pending' THEN
    v_leg := v_leg - 'status';
  ELSE
    v_leg := jsonb_set(v_leg, '{status}', to_jsonb(p_status), true);
  END IF;
  v_legs := jsonb_set(v_legs, ARRAY[p_leg_index::TEXT], v_leg, false);

  -- Count leg statuses
  SELECT 
    COUNT(*) FILTER (WHERE COALESCE(leg ->> 'status', 'Pending') = 'Won'),
    COUNT(*) FILTER (WHERE COALESCE(leg ->> 'status', 'Pending') = 'Lost'),
    COUNT(*) FILTER (WHERE COALESCE(leg ->> 'status', 'Pending') = 'Pending')
  INTO v_won, v_lost, v_pending
  FROM jsonb_array_elements(v_legs) AS elements(leg);

  -- Determine if bet should be finalized
  v_final_status := NULL;
  
  IF p_auto_finalize THEN
    -- Auto-finalize if any leg is lost OR all legs are won
    IF v_lost > 0 THEN
      v_final_status := 'Lost';
    ELSIF v_won = v_total THEN
      v_final_status := 'Won';
    END IF;
  ELSE
    -- Only finalize if ALL legs have been explicitly marked (no pending legs)
    IF v_pending = 0 THEN
      IF v_lost > 0 THEN
        v_final_status := 'Lost';
      ELSIF v_won = v_total THEN
        v_final_status := 'Won';
      END IF;
    END IF;
  END IF;

  -- Update bet_legs and result
  UPDATE bets
  SET bet_legs = v_legs,
      result = CASE
        WHEN v_final_status IS NULL THEN v_won::TEXT || '/' || v_total::TEXT || ' won, ' || v_lost::TEXT || ' lost'
        ELSE result
      END
  WHERE id = p_bet_id;

  -- Finalize the bet if status is determined
  IF v_final_status IS NOT NULL THEN
    SELECT admin_settle_bet(p_bet_id, v_final_status) INTO v_result;
    RETURN json_build_object(
      'bet_id', p_bet_id,
      'status', v_final_status,
      'won_legs', v_won,
      'lost_legs', v_lost,
      'pending_legs', v_pending,
      'total_legs', v_total,
      'settlement', v_result
    );
  END IF;

  -- Bet still pending
  RETURN json_build_object(
    'bet_id', p_bet_id,
    'status', 'Pending',
    'won_legs', v_won,
    'lost_legs', v_lost,
    'pending_legs', v_pending,
    'total_legs', v_total,
    'progress', v_won::TEXT || '/' || v_total::TEXT || ' won, ' || v_lost::TEXT || '/' || v_total::TEXT || ' lost'
  );
END;
$$;

-- Grant permissions
GRANT EXECUTE ON FUNCTION admin_settle_bet_leg(BIGINT, INTEGER, TEXT, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION admin_settle_bet_leg(BIGINT, INTEGER, TEXT, BOOLEAN) TO service_role;

-- Keep backwards compatibility with old 3-parameter signature (defaults to auto_finalize = true)
GRANT EXECUTE ON FUNCTION admin_settle_bet_leg(BIGINT, INTEGER, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION admin_settle_bet_leg(BIGINT, INTEGER, TEXT) TO service_role;

COMMENT ON FUNCTION admin_settle_bet_leg IS 'Settle one accumulator leg. Set p_auto_finalize=false to continue marking legs after a loss for record-keeping.';
