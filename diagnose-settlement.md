# Settlement Diagnostic - Why Bets Aren't Settling

## Current Status

### ✅ Working:
- Cron job running every 5 minutes (last run: 1:50 PM)
- Database function `settle_sportsbook_bet_system()` exists
- 5 pending bets waiting to be settled

### ❌ Problem:
- Edge function returns **500 Internal Server Error**
- Bets created 2 days ago still pending
- No bets have been settled

## Root Cause

The edge function is **crashing with error 500** when trying to settle bets. This means:
1. Cron calls the edge function ✅
2. Edge function starts ✅  
3. Edge function crashes before settling ❌
4. Returns 500 error ❌

## Likely Causes

### 1. PushVault Results API Issue
**Problem:** Edge function can't fetch match results from `https://api.pushvault.shop/api/v1/sports/results`

**Symptoms:**
- API might be down
- API might be rate-limiting
- API format might have changed

**Test:**
```bash
curl "https://api.pushvault.shop/api/v1/sports/results?date=2026-12-27"
```

### 2. Edge Function Timeout
**Problem:** Fetching 67 pages of results takes too long (15s timeout)

**Solution:** Already implemented - fetches 3 pages concurrently

### 3. Invalid Bet Data
**Problem:** Bet legs have unexpected format causing settlement logic to crash

**Check bet #50:**
- Match ID: 78195928
- Sport: Tennis (sport_id: 5)
- Market: Winner
- Started: Dec 27, 08:25 AM

### 4. Missing Environment Variables
**Problem:** Edge function might not have access to secrets

**Check these are set:**
- `SUPABASE_URL` ✅ (auto-set by Supabase)
- `SUPABASE_SERVICE_ROLE_KEY` ✅ (auto-set)
- `SPORTSBOOK_SETTLEMENT_CRON_SECRET` ✅ (we set it)

## Debugging Steps

### Step 1: Check Edge Function Logs (Dashboard)
1. Go to: https://supabase.com/dashboard/project/iuhqaxncpiskqtjyfyuy/logs/edge-functions
2. Filter by: `settle-sportsbook-bets`
3. Look for recent errors
4. Copy the exact error message

**Common Errors:**

**"TypeError: fetch failed"**
→ Can't reach PushVault API

**"ReferenceError: X is not defined"**
→ Code bug (missing import/variable)

**"Error: Settlement RPC failed"**
→ Database function issue

**"TimeoutError"**
→ Request taking too long

### Step 2: Check PushVault Results API
Test if results API is accessible:

```bash
# Test for today
curl "https://api.pushvault.shop/api/v1/sports/results?date=$(date +%Y-%m-%d)"

# Test for Dec 27 (when bet was placed)
curl "https://api.pushvault.shop/api/v1/sports/results?date=2026-12-27"
```

**Expected response:**
```json
{
  "success": true,
  "data": [
    {
      "n": "Soccer",
      "l": [...]
    }
  ]
}
```

**If fails:**
- PushVault API is down
- Need to contact PushVault support

### Step 3: Manually Test Settlement Function

```sql
-- Test settling a fake bet
SELECT settle_sportsbook_bet_system(
  999999::BIGINT,
  'Lost'::TEXT,
  'Test bet - Manual'::TEXT,
  1.0::NUMERIC
);
```

**If this fails:**
- Database function has a bug
- Check error message

**If this works:**
- Database function is fine
- Issue is in edge function logic

### Step 4: Check Edge Function Code

The edge function does this:
1. Fetch pending bets ✅
2. Get match dates from bets ✅
3. **Fetch results from PushVault** ← Likely failing here
4. Evaluate each bet
5. Call `settle_sportsbook_bet_system()`

**Problem is probably step 3** - Can't fetch results

## Quick Fixes to Try

### Fix 1: Redeploy Edge Function with Better Logging

Update `index.ts` line 318:
```typescript
  } catch (error) {
    console.error('Scheduled sportsbook, SRL, and jackpot settlement failed:', error);
    console.error('Error details:', {
      message: error.message,
      stack: error.stack,
      name: error.name
    });
    return jsonResponse(500, { 
      error: 'Scheduled bet settlement failed.',
      details: error.message  // Add error message to response
    });
  }
```

Then redeploy:
```bash
supabase functions deploy settle-sportsbook-bets --remote
```

### Fix 2: Add Timeout Handling

If PushVault API is slow, increase timeout in `index.ts` line 183:
```typescript
// From:
const response = await fetch(url, { signal: AbortSignal.timeout(20000) });

// To:
const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
```

### Fix 3: Check if Results API Changed

PushVault might have changed their API. Contact them to verify:
- Endpoint: `https://api.pushvault.shop/api/v1/sports/results`
- Partner code: `SQUIM`
- Expected response format

## Next Steps

1. **Check Edge Function Logs** (Step 1) - Get exact error
2. **Test Results API** (Step 2) - Verify it's working
3. **Share error with me** - I'll fix the specific issue

## Temporary Workaround: Manual Settlement

While we fix the auto-settlement, you can manually settle bets:

```sql
-- For a lost bet:
SELECT settle_sportsbook_bet_system(
  50::BIGINT,          -- Bet ID
  'Lost'::TEXT,        -- Status
  'Manual settlement'::TEXT,  -- Result
  1.0::NUMERIC         -- Payout odds (1 = no payout)
);

-- For a won bet:
SELECT settle_sportsbook_bet_system(
  50::BIGINT,
  'Won'::TEXT,
  'Manual settlement - Won'::TEXT,
  11.0::NUMERIC        -- Actual odds from bet
);
```

## Summary

**To fix automatic settlement:**
1. Go to Supabase Dashboard → Edge Functions → Logs
2. Find `settle-sportsbook-bets` errors
3. Copy exact error message
4. Share it with me

Then I'll know exactly what's failing and can fix it.

**Most likely issue:** PushVault results API is not responding or changed format.
