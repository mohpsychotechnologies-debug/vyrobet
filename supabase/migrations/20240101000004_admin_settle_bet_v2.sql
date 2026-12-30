-- Improved admin settlement function; this supersedes the earlier version.
DROP FUNCTION IF EXISTS admin_settle_bet(UUID, TEXT);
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
  v_result JSON;
BEGIN
  IF p_status NOT IN ('Won', 'Lost') THEN
    RAISE EXCEPTION 'Invalid status. Must be Won or Lost.';
  END IF;

  SELECT * INTO v_bet FROM bets WHERE id = p_bet_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Bet not found: %', p_bet_id; END IF;
  IF v_bet.status != 'Pending' THEN
    RAISE EXCEPTION 'Bet is already settled with status: %', v_bet.status;
  END IF;

  UPDATE bets SET status = p_status WHERE id = p_bet_id;
  v_result := json_build_object('bet_id', p_bet_id, 'status', p_status, 'payout', 0, 'bonus_returned', 0);

  IF p_status = 'Won' THEN
    IF v_bet.bonus_stake > 0 THEN
      v_bonus_payout := v_bet.bonus_stake;
      v_profit := (v_bet.stake + v_bet.bonus_stake) * v_bet.odds - (v_bet.stake + v_bet.bonus_stake);
      v_payout := v_bet.stake + v_profit;
    ELSE
      v_payout := v_bet.stake * v_bet.odds;
      v_bonus_payout := 0;
    END IF;

    IF v_payout > 0 THEN
      UPDATE wallets SET balance = balance + v_payout WHERE user_id = v_bet.user_id;
      INSERT INTO transactions (user_id, type, amount, status, description)
      VALUES (v_bet.user_id, 'Payout', v_payout, 'Completed', 'Bet win payout (manual settlement) - Bet #' || v_bet.id);
    END IF;
    IF v_bonus_payout > 0 THEN
      UPDATE wallets SET bonus_balance = bonus_balance + v_bonus_payout WHERE user_id = v_bet.user_id;
    END IF;

    v_result := json_build_object('bet_id', p_bet_id, 'status', p_status, 'payout', v_payout, 'bonus_returned', v_bonus_payout);
  END IF;
  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION admin_settle_bet TO authenticated;
GRANT EXECUTE ON FUNCTION admin_settle_bet TO service_role;

COMMENT ON FUNCTION admin_settle_bet IS 'Manually settle a bet as Won or Lost. Only works on Pending bets.';
