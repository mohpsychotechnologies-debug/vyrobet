-- Allow admins to settle accumulator legs individually.
-- A bet remains Pending while only part of its legs are resolved, with a
-- result such as "3/4 won". The existing admin_settle_bet RPC handles the
-- final payout once all legs are Won or a leg is Lost.

CREATE OR REPLACE FUNCTION admin_settle_bet_leg(
  p_bet_id BIGINT,
  p_leg_index INTEGER,
  p_status TEXT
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

  v_leg := v_legs -> p_leg_index;
  IF p_status = 'Pending' THEN
    v_leg := v_leg - 'status';
  ELSE
    v_leg := jsonb_set(v_leg, '{status}', to_jsonb(p_status), true);
  END IF;
  v_legs := jsonb_set(v_legs, ARRAY[p_leg_index::TEXT], v_leg, false);

  SELECT COUNT(*) FILTER (WHERE COALESCE(leg ->> 'status', 'Pending') = 'Won'),
         COUNT(*) FILTER (WHERE COALESCE(leg ->> 'status', 'Pending') = 'Lost')
  INTO v_won, v_lost
  FROM jsonb_array_elements(v_legs) AS elements(leg);

  IF v_lost > 0 THEN
    v_final_status := 'Lost';
  ELSIF v_won = v_total THEN
    v_final_status := 'Won';
  END IF;

  UPDATE bets
  SET bet_legs = v_legs,
      result = CASE
        WHEN v_final_status IS NULL THEN v_won::TEXT || '/' || v_total::TEXT || ' won'
        ELSE result
      END
  WHERE id = p_bet_id;

  IF v_final_status IS NOT NULL THEN
    SELECT admin_settle_bet(p_bet_id, v_final_status) INTO v_result;
    RETURN json_build_object(
      'bet_id', p_bet_id,
      'status', v_final_status,
      'won_legs', v_won,
      'lost_legs', v_lost,
      'total_legs', v_total,
      'settlement', v_result
    );
  END IF;

  RETURN json_build_object(
    'bet_id', p_bet_id,
    'status', 'Pending',
    'won_legs', v_won,
    'lost_legs', v_lost,
    'total_legs', v_total,
    'progress', v_won::TEXT || '/' || v_total::TEXT || ' won'
  );
END;
$$;

GRANT EXECUTE ON FUNCTION admin_settle_bet_leg(BIGINT, INTEGER, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION admin_settle_bet_leg(BIGINT, INTEGER, TEXT) TO service_role;

COMMENT ON FUNCTION admin_settle_bet_leg IS 'Settle one accumulator leg as Pending, Won, or Lost and finalize the parent bet when appropriate.';
