-- Manually increment leaderboard for a user
-- Replace 'YOUR_USER_ID' with your actual user ID

DO $$
DECLARE
  v_user_id UUID := 'YOUR_USER_ID'; -- Replace with actual user ID
  v_week_id BIGINT;
  v_entry_exists BOOLEAN;
BEGIN
  -- Get or create current week
  SELECT id INTO v_week_id
  FROM leaderboard_weeks
  WHERE status = 'active'
    AND CURRENT_DATE >= week_start
    AND CURRENT_DATE <= week_end
  LIMIT 1;
  
  -- If no active week, create one
  IF v_week_id IS NULL THEN
    INSERT INTO leaderboard_weeks (week_start, week_end, status)
    VALUES (
      CURRENT_DATE - (EXTRACT(DOW FROM CURRENT_DATE)::INTEGER),
      CURRENT_DATE - (EXTRACT(DOW FROM CURRENT_DATE)::INTEGER) + 6,
      'active'
    )
    RETURNING id INTO v_week_id;
    RAISE NOTICE 'Created new week with ID: %', v_week_id;
  ELSE
    RAISE NOTICE 'Using existing week ID: %', v_week_id;
  END IF;
  
  -- Check if entry exists
  SELECT EXISTS(
    SELECT 1 FROM leaderboard_entries 
    WHERE week_id = v_week_id AND user_id = v_user_id
  ) INTO v_entry_exists;
  
  IF v_entry_exists THEN
    -- Update existing entry
    UPDATE leaderboard_entries
    SET 
      bet_count = bet_count + 1,
      last_bet_at = NOW(),
      updated_at = NOW()
    WHERE week_id = v_week_id AND user_id = v_user_id;
    RAISE NOTICE 'Updated bet count for user';
  ELSE
    -- Insert new entry
    INSERT INTO leaderboard_entries (week_id, user_id, bet_count, last_bet_at)
    VALUES (v_week_id, v_user_id, 1, NOW());
    RAISE NOTICE 'Created new entry for user';
  END IF;
END $$;

-- View the result
SELECT 
  le.bet_count,
  le.last_bet_at,
  u.email,
  lw.week_start,
  lw.week_end
FROM leaderboard_entries le
JOIN leaderboard_weeks lw ON le.week_id = lw.id
LEFT JOIN auth.users u ON le.user_id = u.id
WHERE le.user_id = 'YOUR_USER_ID'
  AND lw.status = 'active';
