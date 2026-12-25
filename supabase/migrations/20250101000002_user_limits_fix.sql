-- User limits fix - only add missing pieces

-- Drop and recreate policies to ensure they're correct
DROP POLICY IF EXISTS user_limits_select_own ON public.user_limits;
DROP POLICY IF EXISTS user_limits_insert_own ON public.user_limits;

-- Recreate policies
CREATE POLICY user_limits_select_own ON public.user_limits
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY user_limits_insert_own ON public.user_limits
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Ensure functions exist and are up to date
CREATE OR REPLACE FUNCTION public.user_has_active_exclusion(p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1
    FROM user_limits
    WHERE user_id = p_user_id
      AND limit_type IN ('self_exclusion', 'cooling_off')
      AND status = 'active'
      AND (end_date IS NULL OR end_date > NOW())
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_active_limit(p_user_id UUID, p_limit_type TEXT)
RETURNS NUMERIC
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_limit NUMERIC;
BEGIN
  SELECT limit_value INTO v_limit
  FROM user_limits
  WHERE user_id = p_user_id
    AND limit_type = p_limit_type
    AND status = 'active'
    AND (end_date IS NULL OR end_date > NOW())
  ORDER BY created_at DESC
  LIMIT 1;
  
  RETURN v_limit;
END;
$$;

CREATE OR REPLACE FUNCTION public.calculate_limit_usage(
  p_user_id UUID,
  p_limit_type TEXT,
  p_period_start TIMESTAMPTZ DEFAULT NOW()
)
RETURNS NUMERIC
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_usage NUMERIC := 0;
  v_period_end TIMESTAMPTZ := NOW();
BEGIN
  CASE p_limit_type
    WHEN 'deposit_daily' THEN
      p_period_start := DATE_TRUNC('day', NOW());
      SELECT COALESCE(SUM(amount), 0) INTO v_usage
      FROM transactions
      WHERE user_id = p_user_id
        AND type = 'Deposit'
        AND status = 'Completed'
        AND created_at >= p_period_start
        AND created_at <= v_period_end;
        
    WHEN 'deposit_weekly' THEN
      p_period_start := DATE_TRUNC('week', NOW());
      SELECT COALESCE(SUM(amount), 0) INTO v_usage
      FROM transactions
      WHERE user_id = p_user_id
        AND type = 'Deposit'
        AND status = 'Completed'
        AND created_at >= p_period_start
        AND created_at <= v_period_end;
        
    WHEN 'deposit_monthly' THEN
      p_period_start := DATE_TRUNC('month', NOW());
      SELECT COALESCE(SUM(amount), 0) INTO v_usage
      FROM transactions
      WHERE user_id = p_user_id
        AND type = 'Deposit'
        AND status = 'Completed'
        AND created_at >= p_period_start
        AND created_at <= v_period_end;
        
    WHEN 'bet_daily' THEN
      p_period_start := DATE_TRUNC('day', NOW());
      SELECT COALESCE(SUM(stake), 0) INTO v_usage
      FROM bets
      WHERE user_id = p_user_id
        AND created_at >= p_period_start
        AND created_at <= v_period_end;
        
    WHEN 'bet_weekly' THEN
      p_period_start := DATE_TRUNC('week', NOW());
      SELECT COALESCE(SUM(stake), 0) INTO v_usage
      FROM bets
      WHERE user_id = p_user_id
        AND created_at >= p_period_start
        AND created_at <= v_period_end;
        
    WHEN 'loss_daily' THEN
      p_period_start := DATE_TRUNC('day', NOW());
      SELECT COALESCE(SUM(stake), 0) INTO v_usage
      FROM bets
      WHERE user_id = p_user_id
        AND status = 'Lost'
        AND created_at >= p_period_start
        AND created_at <= v_period_end;
        
    WHEN 'loss_weekly' THEN
      p_period_start := DATE_TRUNC('week', NOW());
      SELECT COALESCE(SUM(stake), 0) INTO v_usage
      FROM bets
      WHERE user_id = p_user_id
        AND status = 'Lost'
        AND created_at >= p_period_start
        AND created_at <= v_period_end;
  END CASE;
  
  RETURN v_usage;
END;
$$;

CREATE OR REPLACE FUNCTION public.request_user_limit(
  p_limit_type TEXT,
  p_limit_value NUMERIC DEFAULT NULL,
  p_duration_days INTEGER DEFAULT NULL
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_end_date TIMESTAMPTZ;
  v_result JSON;
BEGIN
  v_user_id := auth.uid();
  
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  
  IF p_limit_type NOT IN ('deposit_daily', 'deposit_weekly', 'deposit_monthly', 'bet_daily', 'bet_weekly', 'loss_daily', 'loss_weekly', 'self_exclusion', 'cooling_off') THEN
    RAISE EXCEPTION 'Invalid limit type';
  END IF;
  
  IF p_duration_days IS NOT NULL THEN
    v_end_date := NOW() + (p_duration_days || ' days')::INTERVAL;
  END IF;
  
  UPDATE user_limits
  SET status = 'completed', approved_at = NOW()
  WHERE user_id = v_user_id
    AND limit_type = p_limit_type
    AND status = 'active';
  
  INSERT INTO user_limits (user_id, limit_type, limit_value, end_date)
  VALUES (v_user_id, p_limit_type, p_limit_value, v_end_date)
  RETURNING json_build_object(
    'id', id,
    'limit_type', limit_type,
    'limit_value', limit_value,
    'end_date', end_date,
    'status', status
  ) INTO v_result;
  
  RETURN v_result;
END;
$$;

-- Grant permissions
GRANT EXECUTE ON FUNCTION public.user_has_active_exclusion TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_active_limit TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.calculate_limit_usage TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.request_user_limit TO authenticated;

-- Success message
DO $$ 
BEGIN 
  RAISE NOTICE 'User limits functions updated successfully';
END $$;
