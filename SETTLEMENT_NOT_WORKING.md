# Settlement System Not Working - Action Required

## Problem Summary

**Status:** Automatic bet settlement is NOT working  
**Edge Function Error:** 500 Internal Server Error  
**Pending Bets:** 5 bets (oldest from Dec 25)  
**Last Successful Settlement:** None

## What's Happening

1. ✅ Cron job runs every 5 minutes
2. ✅ Cron calls edge function successfully  
3. ❌ Edge function crashes with 500 error
4. ❌ No bets are being settled
5. ✅ Database function exists and is correct

## Root Cause

The edge function (`settle-sportsbook-bets`) is **crashing internally**. This could be due to:

1. **PushVault Results API failing** - Can't fetch match results
2. **Invalid response format** - API response changed
3. **Timeout** - Taking too long to process
4. **Code bug** - Logic error in settlement code

## What I've Done

1. ✅ Created database function `settle_sportsbook_bet_system()`
2. ✅ Set up cron job (running every 5 minutes)
3. ✅ Set cron secret correctly
4. ✅ Redeployed edge function
5. ❌ Still getting 500 error

## What You Need to Do

### URGENT: Check Edge Function Logs

This is the ONLY way to see what's actually failing:

1. Go to: https://supabase.com/dashboard/project/iuhqaxncpiskqtjyfyuy/logs/edge-functions

2. Click "Edge Functions" in sidebar

3. Filter by: `settle-sportsbook-bets`

4. Look at recent logs (last hour)

5. **Find the error message** - it will show you exactly what's failing

6. **Copy the exact error** and send it to me

### Common Errors You Might See

#### Error: "TypeError: fetch failed"
**Meaning:** Can't reach PushVault results API  
**Fix:** PushVault API might be down or blocking requests  
**Action:** Contact PushVault support

#### Error: "Failed to load pending bets"
**Meaning:** Can't read from database  
**Fix:** Permissions issue  
**Action:** Check service role key is set

#### Error: "Settlement RPC failed"
**Meaning:** Database function call failed  
**Fix:** Function might have a bug  
**Action:** Share error details

#### Error: "The results provider returned an unexpected response"
**Meaning:** PushVault API changed format  
**Fix:** Update parsing logic  
**Action:** Share error details

#### Error: "AbortError" or "TimeoutError"
**Meaning:** Request taking too long (>15s)  
**Fix:** Increase timeout or optimize  
**Action:** Let me know

## Temporary Fix: Manual Settlement

While we debug, you can manually settle bets:

### Check if tennis match finished:
1. Visit PushVault or check sports results
2. Find match: Nakamae, Koshiro vs Shibano, Kosuke (Dec 27, 08:25)
3. Check who won

### Settle the bet manually:

```sql
-- If Nakamae won (user bet on Nakamae):
SELECT settle_sportsbook_bet_system(
  50,
  'Won',
  'Nakamae, Koshiro 2:1 Shibano, Kosuke',
  11.0  -- Payout: 10 KES x 11 = 110 KES
);

-- If Shibano won (user loses):
SELECT settle_sportsbook_bet_system(
  50,
  'Lost',
  'Nakamae, Koshiro 0:2 Shibano, Kosuke',
  1.0  -- No payout
);
```

Run this in Supabase SQL Editor to settle bet #50.

For jackpots (#37, #38, #49) - need to check all 13 matches.

## Files for Reference

1. **`diagnose-settlement.md`** - Detailed debugging steps
2. **`test-settlement.ps1`** - Script to test edge function
3. **`SETTLEMENT_FIX.md`** - Original setup documentation
4. **`SETTLEMENT_STATUS.md`** - System status overview

## Next Steps

**Step 1 (REQUIRED):** Check edge function logs and find error message

**Step 2:** Send me the exact error message

**Step 3:** I'll fix the specific issue

**Step 4:** Redeploy edge function

**Step 5:** Test and verify settlements work

## Why This Is Important

- Users placed bets 2 days ago
- They're waiting for payouts
- System should settle automatically
- Currently requires manual intervention

## Summary

The settlement system is **partially working**:
- ✅ Infrastructure (cron, database function)
- ❌ Edge function (crashing with 500)

**We need the error logs to fix it.**

Go to the dashboard, check the logs, and share the error message!
