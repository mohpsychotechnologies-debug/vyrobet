-- Secure cash-out settlement. The server calculates the quote from provider live odds
-- and this function performs the wallet/bet/transaction update atomically.
DROP FUNCTION IF EXISTS public.cashout_bet(uuid, bigint, numeric, numeric, numeric);

CREATE OR REPLACE FUNCTION public.cashout_bet(
  p_user_id uuid,
  p_bet_id bigint,
  p_cashout_amount numeric,
  p_original_odds numeric,
  p_current_odds numeric
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_bet public.bets;
  v_profile public.account_profiles;
  v_amount numeric(14,2);
  v_transaction_id bigint;
BEGIN
  IF p_user_id IS NULL OR p_bet_id IS NULL OR p_cashout_amount IS NULL OR p_cashout_amount <= 0 THEN
    RAISE EXCEPTION 'Invalid cash-out request';
  END IF;
  IF p_original_odds IS NULL OR p_original_odds <= 0 OR p_current_odds IS NULL OR p_current_odds <= 0 THEN
    RAISE EXCEPTION 'Invalid odds for cash-out';
  END IF;

  SELECT * INTO v_bet FROM public.bets
  WHERE id = p_bet_id AND user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Bet not found'; END IF;
  IF v_bet.status <> 'Pending' THEN RAISE EXCEPTION 'This bet is no longer eligible for cash-out'; END IF;
  IF v_bet.category NOT IN ('Sportsbook', 'SRL') THEN RAISE EXCEPTION 'Cash-out is only available for sportsbook bets'; END IF;

  v_amount := round(p_cashout_amount, 2);
  IF v_amount <= 0 OR v_amount > round(v_bet.stake * p_original_odds, 2) THEN
    RAISE EXCEPTION 'Invalid cash-out amount';
  END IF;

  SELECT * INTO v_profile FROM public.account_profiles
  WHERE user_id = p_user_id AND is_active = true FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Account profile not found or inactive'; END IF;

  UPDATE public.bets SET status = 'Cashed out', result = json_build_object(
    'cashout_amount', v_amount, 'original_odds', p_original_odds,
    'current_odds', p_current_odds, 'settled_by', 'cashout'
  )::text, settled_at = now() WHERE id = p_bet_id;

  UPDATE public.account_profiles SET balance = balance + v_amount, updated_at = now()
  WHERE user_id = p_user_id;

  INSERT INTO public.transactions (user_id, type, method, amount, status)
  VALUES (p_user_id, 'Winnings', 'Cash-out', v_amount, 'Completed')
  RETURNING id INTO v_transaction_id;

  RETURN json_build_object('bet_id', p_bet_id, 'status', 'Cashed out', 'cashout_amount', v_amount,
    'original_odds', p_original_odds, 'current_odds', p_current_odds,
    'transaction_id', v_transaction_id, 'balance', v_profile.balance + v_amount);
END;
$$;

REVOKE ALL ON FUNCTION public.cashout_bet(uuid, bigint, numeric, numeric, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cashout_bet(uuid, bigint, numeric, numeric, numeric) TO service_role;
