-- Combined Jackpot SQL - Run this in Supabase SQL Editor

-- First, drop any existing jackpot functions
DROP FUNCTION IF EXISTS settle_jackpot_round(TEXT, TEXT, NUMERIC);
DROP FUNCTION IF EXISTS settle_jackpot_round(TEXT, TEXT);
DROP FUNCTION IF EXISTS calculate_jackpot_correct_predictions(BIGINT);
DROP FUNCTION IF EXISTS update_jackpot_predictions();

-- Add jackpot configuration to promo_settings
INSERT INTO public.promo_settings (id, enabled, settings) VALUES
  ('jackpot_daily', TRUE, jsonb_build_object(
    'total_prize', 100000,
    'stake_per_entry', 20,
    'total_games', 13,
    'tiers', jsonb_build_array(
      jsonb_build_object('correct', 13, 'percentage', 50, 'label', '13/13 Perfect Score'),
      jsonb_build_object('correct', 12, 'percentage', 40, 'label', '12/13 Near Perfect'),
      jsonb_build_object('correct', 11, 'percentage', 30, 'label', '11/13 Great Score'),
      jsonb_build_object('correct', 10, 'percentage', 20, 'label', '10/13 Good Score')
    )
  )),
  ('jackpot_weekly', TRUE, jsonb_build_object(
    'total_prize', 500000,
    'stake_per_entry', 50,
    'total_games', 17,
    'tiers', jsonb_build_array(
      jsonb_build_object('correct', 17, 'percentage', 50, 'label', '17/17 Perfect Score'),
      jsonb_build_object('correct', 16, 'percentage', 30, 'label', '16/17 Near Perfect'),
      jsonb_build_object('correct', 15, 'percentage', 20, 'label', '15/17 Great Score')
    )
  ))
ON CONFLICT (id) DO UPDATE SET
  settings = EXCLUDED.settings,
  updated_at = NOW();

-- Function to settle jackpot round using promo_settings
CREATE OR REPLACE FUNCTION settle_jackpot_round(
  p_jackpot_type TEXT, -- 'daily' or 'weekly'
  p_round_id TEXT      -- identifier for the round (e.g., date or round number)
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_settings JSONB;
  v_total_prize NUMERIC;
  v_total_games INTEGER;
  v_tier RECORD;
  v_bet RECORD;
  v_winners_count INTEGER;
  v_prize_per_winner NUMERIC;
  v_total_distributed NUMERIC := 0;
  v_results JSON[] := '{}';
  v_promo_id TEXT;
BEGIN
  -- Validate jackpot type
  IF p_jackpot_type NOT IN ('daily', 'weekly') THEN
    RAISE EXCEPTION 'Invalid jackpot type. Must be daily or weekly.';
  END IF;

  -- Get jackpot settings from promo_settings
  v_promo_id := 'jackpot_' || p_jackpot_type;
  
  SELECT settings INTO v_settings
  FROM promo_settings
  WHERE id = v_promo_id;

  IF v_settings IS NULL THEN
    RAISE EXCEPTION 'Jackpot settings not found for type: %', p_jackpot_type;
  END IF;

  -- Extract configuration
  v_total_prize := (v_settings->>'total_prize')::NUMERIC;
  v_total_games := (v_settings->>'total_games')::INTEGER;

  -- Process each tier (starting from highest to avoid double-counting)
  FOR v_tier IN 
    SELECT 
      (value->>'correct')::INTEGER as correct_predictions,
      (value->>'percentage')::NUMERIC as prize_percentage,
      value->>'label' as tier_label
    FROM jsonb_array_elements(v_settings->'tiers')
    ORDER BY (value->>'correct')::INTEGER DESC
  LOOP
    -- Count winners in this tier
    SELECT COUNT(*) INTO v_winners_count
    FROM bets
    WHERE 
      category = 'Jackpots'
      AND status = 'Pending'
      AND (metadata->>'jackpot_type')::TEXT = p_jackpot_type
      AND (metadata->>'round_id')::TEXT = p_round_id
      AND (metadata->>'correct_predictions')::INTEGER = v_tier.correct_predictions;

    -- Skip if no winners in this tier
    IF v_winners_count = 0 THEN
      v_results := array_append(v_results, json_build_object(
        'tier', v_tier.tier_label,
        'correct', v_tier.correct_predictions,
        'percentage', v_tier.prize_percentage,
        'winners', 0,
        'prize_per_winner', 0,
        'total_distributed', 0
      ));
      CONTINUE;
    END IF;

    -- Calculate prize per winner for this tier
    v_prize_per_winner := (v_total_prize * v_tier.prize_percentage / 100) / v_winners_count;

    -- Distribute prizes to all winners in this tier
    FOR v_bet IN 
      SELECT *
      FROM bets
      WHERE 
        category = 'Jackpots'
        AND status = 'Pending'
        AND (metadata->>'jackpot_type')::TEXT = p_jackpot_type
        AND (metadata->>'round_id')::TEXT = p_round_id
        AND (metadata->>'correct_predictions')::INTEGER = v_tier.correct_predictions
      FOR UPDATE
    LOOP
      -- Update bet status to Won
      UPDATE bets
      SET 
        status = 'Won',
        settled_at = NOW(),
        result = v_tier.tier_label || ' - ' || v_tier.correct_predictions || '/' || v_total_games || ' correct'
      WHERE id = v_bet.id;

      -- Credit user account (return stake + prize)
      UPDATE account_profiles
      SET balance = balance + v_bet.stake + v_prize_per_winner
      WHERE user_id = v_bet.user_id;

      -- Create payout transaction
      INSERT INTO transactions (user_id, type, amount, status, description)
      VALUES (
        v_bet.user_id,
        'Payout',
        v_bet.stake + v_prize_per_winner,
        'Completed',
        'Jackpot win: ' || v_tier.tier_label || ' - Bet #' || v_bet.id || ' - Prize: KSh ' || ROUND(v_prize_per_winner, 2)
      );

      v_total_distributed := v_total_distributed + v_prize_per_winner;
    END LOOP;

    -- Record tier results
    v_results := array_append(v_results, json_build_object(
      'tier', v_tier.tier_label,
      'correct', v_tier.correct_predictions,
      'percentage', v_tier.prize_percentage,
      'winners', v_winners_count,
      'prize_per_winner', ROUND(v_prize_per_winner, 2),
      'total_distributed', ROUND(v_prize_per_winner * v_winners_count, 2)
    ));
  END LOOP;

  -- Mark all remaining bets in this round as Lost
  UPDATE bets
  SET 
    status = 'Lost',
    settled_at = NOW(),
    result = 'Did not reach winning tier'
  WHERE 
    category = 'Jackpots'
    AND status = 'Pending'
    AND (metadata->>'jackpot_type')::TEXT = p_jackpot_type
    AND (metadata->>'round_id')::TEXT = p_round_id;

  -- Return summary
  RETURN json_build_object(
    'jackpot_type', p_jackpot_type,
    'round_id', p_round_id,
    'total_prize', v_total_prize,
    'total_distributed', ROUND(v_total_distributed, 2),
    'tiers', array_to_json(v_results),
    'settled_at', NOW()
  );
END;
$$;

-- Grant permissions
GRANT EXECUTE ON FUNCTION settle_jackpot_round TO service_role;
GRANT EXECUTE ON FUNCTION settle_jackpot_round TO authenticated;

COMMENT ON FUNCTION settle_jackpot_round IS 'Settle a jackpot round using promo_settings configuration. Distributes prizes based on tiered correct predictions.';

-- Helper function to calculate correct predictions for a jackpot bet
CREATE OR REPLACE FUNCTION calculate_jackpot_correct_predictions(p_bet_id BIGINT)
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_correct_count INTEGER := 0;
  v_bet RECORD;
  v_leg RECORD;
BEGIN
  -- Get bet details
  SELECT * INTO v_bet
  FROM bets
  WHERE id = p_bet_id;

  IF NOT FOUND OR v_bet.category != 'Jackpots' THEN
    RETURN 0;
  END IF;

  -- Count correct predictions from bet_legs
  IF v_bet.bet_legs IS NOT NULL AND jsonb_array_length(v_bet.bet_legs) > 0 THEN
    FOR v_leg IN 
      SELECT 
        value->>'prediction' as prediction,
        value->>'result' as result
      FROM jsonb_array_elements(v_bet.bet_legs)
    LOOP
      IF v_leg.prediction IS NOT NULL 
         AND v_leg.result IS NOT NULL 
         AND v_leg.prediction = v_leg.result THEN
        v_correct_count := v_correct_count + 1;
      END IF;
    END LOOP;
  END IF;

  RETURN v_correct_count;
END;
$$;

GRANT EXECUTE ON FUNCTION calculate_jackpot_correct_predictions TO authenticated;
GRANT EXECUTE ON FUNCTION calculate_jackpot_correct_predictions TO service_role;

COMMENT ON FUNCTION calculate_jackpot_correct_predictions IS 'Calculate number of correct predictions for a jackpot bet based on bet_legs';

-- Function to update jackpot bet with correct prediction count
CREATE OR REPLACE FUNCTION update_jackpot_predictions()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_bet RECORD;
  v_correct_count INTEGER;
  v_updated_count INTEGER := 0;
BEGIN
  -- Find all pending jackpot bets that have results
  FOR v_bet IN 
    SELECT id
    FROM bets
    WHERE 
      category = 'Jackpots'
      AND status = 'Pending'
      AND bet_legs IS NOT NULL
      AND jsonb_array_length(bet_legs) > 0
  LOOP
    -- Calculate correct predictions
    v_correct_count := calculate_jackpot_correct_predictions(v_bet.id);

    -- Update bet metadata with correct prediction count
    UPDATE bets
    SET metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('correct_predictions', v_correct_count)
    WHERE id = v_bet.id;

    v_updated_count := v_updated_count + 1;
  END LOOP;

  RETURN v_updated_count;
END;
$$;

GRANT EXECUTE ON FUNCTION update_jackpot_predictions TO service_role;
GRANT EXECUTE ON FUNCTION update_jackpot_predictions TO authenticated;

COMMENT ON FUNCTION update_jackpot_predictions IS 'Update all pending jackpot bets with their correct prediction counts. Run before settlement.';

