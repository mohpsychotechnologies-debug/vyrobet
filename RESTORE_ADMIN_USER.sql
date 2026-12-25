-- RUN THIS IN SUPABASE SQL EDITOR TO RESTORE ADMIN USER
-- This will find and restore mohammedhussein3562@gmail.com automatically

DO $$
DECLARE
  v_user_id UUID;
  v_cancelled_count INTEGER;
BEGIN
  -- Find the user_id by email
  SELECT user_id INTO v_user_id
  FROM account_profiles
  WHERE email = 'mohammedhussein3562@gmail.com';
  
  IF v_user_id IS NULL THEN
    RAISE NOTICE 'User not found with email: mohammedhussein3562@gmail.com';
  ELSE
    RAISE NOTICE 'Found user_id: %', v_user_id;
    
    -- Cancel all active limits and exclusions
    UPDATE user_limits
    SET 
      status = 'cancelled',
      approved_at = NOW(),
      notes = 'Admin user restored - all limits removed by system admin'
    WHERE user_id = v_user_id
      AND status = 'active';
    
    GET DIAGNOSTICS v_cancelled_count = ROW_COUNT;
    RAISE NOTICE 'Cancelled % active limits', v_cancelled_count;
    
    -- Ensure account is active
    UPDATE account_profiles
    SET is_active = true
    WHERE user_id = v_user_id;
    
    RAISE NOTICE 'Admin user restored successfully! They can now login.';
  END IF;
END $$;

-- Verify - check user status
SELECT 
  email,
  full_name,
  is_admin,
  is_active,
  balance
FROM account_profiles
WHERE email = 'mohammedhussein3562@gmail.com';

-- Check if any limits remain
SELECT 
  limit_type,
  limit_value,
  status,
  end_date,
  notes
FROM user_limits
WHERE user_id = (
  SELECT user_id FROM account_profiles WHERE email = 'mohammedhussein3562@gmail.com'
)
ORDER BY created_at DESC;
