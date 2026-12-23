-- Create current week if it doesn't exist
DO $$
DECLARE
  v_week_start DATE;
  v_week_end DATE;
BEGIN
  -- Calculate current week (Sunday to Saturday)
  v_week_start := CURRENT_DATE - (EXTRACT(DOW FROM CURRENT_DATE)::INTEGER);
  v_week_end := v_week_start + 6;
  
  -- Insert if doesn't exist
  INSERT INTO leaderboard_weeks (week_start, week_end, status)
  VALUES (v_week_start, v_week_end, 'active')
  ON CONFLICT (week_start) DO NOTHING;
  
  RAISE NOTICE 'Active week created: % to %', v_week_start, v_week_end;
END $$;

-- Verify it was created
SELECT * FROM leaderboard_weeks WHERE status = 'active';
