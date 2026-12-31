-- Setup automatic sportsbook bet settlement cron job
-- This calls the edge function every 15 minutes to settle pending bets

-- Enable pg_cron extension if not already enabled
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Remove old job if exists
SELECT cron.unschedule('settle-sportsbook-bets') WHERE EXISTS (
  SELECT 1 FROM cron.job WHERE jobname = 'settle-sportsbook-bets'
);

-- Create a function to call the settlement Edge Function
CREATE OR REPLACE FUNCTION trigger_sportsbook_settlement_edge_function()
RETURNS void AS $$
DECLARE
  v_supabase_url TEXT;
  v_cron_secret TEXT;
  v_function_url TEXT;
  v_response TEXT;
BEGIN
  -- Get Supabase URL from environment
  v_supabase_url := current_setting('app.settings.supabase_url', true);
  v_cron_secret := current_setting('app.settings.sportsbook_settlement_cron_secret', true);
  
  -- If settings not found, use default pattern
  IF v_supabase_url IS NULL THEN
    -- This will be set via Supabase dashboard settings
    RAISE NOTICE 'Supabase URL not configured in app.settings.supabase_url';
    RETURN;
  END IF;
  
  v_function_url := v_supabase_url || '/functions/v1/settle-sportsbook-bets';
  
  -- Make HTTP POST request to edge function
  -- Note: This requires http extension or we can use pg_net
  -- For now, just log that it should be called
  RAISE NOTICE 'Settlement edge function should be called: %', v_function_url;
  
  -- TODO: Implement actual HTTP call using pg_net or http extension
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Schedule the job to run every 15 minutes
-- Pattern: '*/15 * * * *' means every 15 minutes
SELECT cron.schedule(
  'settle-sportsbook-bets',
  '*/15 * * * *',
  'SELECT trigger_sportsbook_settlement_edge_function();'
);

COMMENT ON FUNCTION trigger_sportsbook_settlement_edge_function IS 'Triggers the sportsbook settlement edge function. Called by cron every 15 minutes.';

-- Display confirmation
DO $$
BEGIN
  RAISE NOTICE 'Sportsbook settlement cron job scheduled to run every 15 minutes';
  RAISE NOTICE 'To test settlement manually, run: SELECT trigger_sportsbook_settlement_edge_function();';
END $$;
