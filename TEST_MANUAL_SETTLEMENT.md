# Test Automatic Settlement

The automatic settlement should work now. Here's how to test it:

## What's Fixed:
1. ✅ `settle_sportsbook_bet_system` function now uses `wallets` table (not `account_profiles`)
2. ✅ Function automatically creates wallet if user doesn't have one
3. ✅ Edge function `settle-sportsbook-bets` is deployed (VERSION 9)

## How Automatic Settlement Works:
The edge function is designed to be called by:
1. **Supabase Cron** (configured in dashboard) - Every 15 minutes
2. **Manual trigger** - Via HTTP POST request

## To Set Up Automatic Settlement:

### Option 1: Supabase Dashboard Cron (Recommended)
1. Go to Supabase Dashboard → Database → Cron Jobs
2. Create new cron job:
   - **Name**: settle-sportsbook-bets
   - **Schedule**: `*/15 * * * *` (every 15 minutes)
   - **Command**: 
     ```sql
     SELECT
       net.http_post(
         url:='https://iuhqaxncpiskqtjyfyuy.supabase.co/functions/v1/settle-sportsbook-bets',
         headers:='{"Content-Type": "application/json", "x-cron-secret": "YOUR_SECRET_HERE"}'::jsonb,
         body:='{}'::jsonb
       ) as request_id;
     ```
3. Replace `YOUR_SECRET_HERE` with the value of `SPORTSBOOK_SETTLEMENT_CRON_SECRET` env var

### Option 2: Test Manual Settlement Now
Run this in Supabase SQL Editor:

```sql
-- Check pending bets
SELECT id, user_id, stake, category, created_at, 
       jsonb_array_length(bet_legs) as legs
FROM bets 
WHERE status = 'Pending' 
  AND category IN ('Sportsbook', 'SRL', 'Jackpots')
ORDER BY created_at DESC 
LIMIT 10;

-- Manually settle one bet for testing
-- Replace BET_ID, STATUS, RESULT, and PAYOUT_ODDS with actual values
SELECT settle_sportsbook_bet_system(
  123,           -- p_bet_id
  'Won',         -- p_status: 'Won', 'Lost', or 'Cancelled'
  'Arsenal 2:1 Chelsea | Liverpool 3:0 Spurs',  -- p_result
  5.25           -- p_payout_odds (multiply all leg odds)
);
```

## To Trigger Edge Function Manually:
Using curl or Postman:

```bash
curl -X POST https://iuhqaxncpiskqtjyfyuy.supabase.co/functions/v1/settle-sportsbook-bets \
  -H "Content-Type: application/json" \
  -H "x-cron-secret: YOUR_SECRET_VALUE" \
  -d '{}'
```

## Why Settlement Might Not Be Working:
1. **No results in database** - The `match_results` table is empty (we confirmed this earlier)
   - Fix: Deploy new dist folder so results start saving
   - Or manually add test results to `match_results` table

2. **Cron not configured** - No automatic trigger is set up
   - Fix: Set up cron job in Supabase dashboard (see Option 1 above)

3. **Edge function environment variables missing**:
   - `SPORTSBOOK_SETTLEMENT_CRON_SECRET` - Secret to authenticate cron requests
   - Fix: Add this in Supabase Dashboard → Edge Functions → settle-sportsbook-bets → Settings

## Check Edge Function Logs:
1. Go to Supabase Dashboard → Edge Functions → settle-sportsbook-bets
2. Click "Logs" tab
3. Look for errors or successful settlement messages

## Next Steps:
1. Upload the new dist folder to vyrobet.co.ke (so results start saving)
2. Wait for matches to finish (results will auto-save to `match_results`)
3. Set up cron job in Supabase dashboard (Option 1 above)
4. Wait 15 minutes for first automatic settlement run
5. Check logs and verify bets are settling
