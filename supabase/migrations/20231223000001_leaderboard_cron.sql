-- Enable pg_cron extension
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Create a function to call the Edge Function for settlement
CREATE OR REPLACE FUNCTION settle_weekly_leaderboard()
RETURNS void AS $$
DECLARE
  response TEXT;
BEGIN
  SELECT content INTO response
  FROM http((
    'POST',
    current_setting('app.settings.supabase_url') || '/functions/v1/update-leaderboard',
    ARRAY[
      http_header('Authorization', 'Bearer ' || current_setting('app.settings.service_role_key')),
      http_header('Content-Type', 'application/json')
    ],
    'application/json',
    '{"action": "settle"}'
  )::http_request);

  RAISE NOTICE 'Leaderboard settlement completed: %', response;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

SELECT cron.schedule(
  'settle-weekly-leaderboard',
  '30 0 * * 1',
  'SELECT settle_weekly_leaderboard();'
);

COMMENT ON FUNCTION settle_weekly_leaderboard IS 'Settles weekly leaderboard and distributes prizes to top 10 winners';
