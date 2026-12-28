# Settlement Function Fix - December 28, 2026

## Problem
The `settle-sportsbook-bets` edge function was failing with error:
```
Settlement RPC failed: Error: Settlement RPC failed (XXX): <details>
```

## Root Cause
The edge function was calling `settle_sportsbook_bet_system()` RPC function, but this function **did not exist** in the database. Only `admin_settle_bet()` existed, which was for manual admin settlements, not automated system settlements.

## Solution
Created the missing `settle_sportsbook_bet_system()` database function with proper parameters:

### Function Parameters
- `p_bet_id` (BIGINT): The bet ID to settle
- `p_status` (TEXT): Settlement status ('Won', 'Lost', or 'Cancelled')
- `p_result` (TEXT): Human-readable result description
- `p_payout_odds` (NUMERIC): The calculated payout odds

### Key Features
1. **Validates inputs**: Checks status and payout odds
2. **Locks bet row**: Uses `FOR UPDATE` to prevent race conditions
3. **Handles bonus bets**: 
   - Returns bonus stake to bonus_balance
   - Profit from bonus portion goes to cash balance
4. **Creates transactions**: Records payout transactions for audit
5. **Returns complete settlement info**: Includes new balances, transaction ID, etc.
6. **Security**: Only accessible by `service_role` (edge functions/cron)

## Files Changed

### 1. Database Migration
**File**: `supabase/migrations/20261228000001_settle_sportsbook_bet_system.sql`
- Created the `settle_sportsbook_bet_system()` function
- Granted execute permission to `service_role` only

### 2. Deployment Script
**File**: `apply-settlement-function.ps1`
- PowerShell script to apply the function to remote database
- Usage: `./apply-settlement-function.ps1`

## Deployment Status
✅ **Function successfully deployed** to production database (iuhqaxncpiskqtjyfyuy)

## Testing Required

### 1. Check if Settlement is Now Working
Monitor the edge function logs at:
https://supabase.com/dashboard/project/iuhqaxncpiskqtjyfyuy/logs/edge-functions

Look for:
- ✅ Successful settlements (status 200)
- ❌ Any remaining errors

### 2. Verify Database Records
Check if bets are being settled:
```sql
-- Check recent settlements
SELECT 
  id, 
  user_id, 
  status, 
  result, 
  stake, 
  odds, 
  settled_at,
  created_at
FROM bets
WHERE settled_at > NOW() - INTERVAL '1 hour'
ORDER BY settled_at DESC
LIMIT 20;

-- Check pending bets
SELECT COUNT(*), category
FROM bets
WHERE status = 'Pending'
GROUP BY category;
```

### 3. Verify Transactions
Check if payout transactions are created:
```sql
-- Check recent payouts
SELECT 
  t.id,
  t.user_id,
  t.type,
  t.amount,
  t.status,
  t.description,
  t.created_at
FROM transactions t
WHERE t.type = 'Payout'
  AND t.created_at > NOW() - INTERVAL '1 hour'
ORDER BY t.created_at DESC
LIMIT 20;
```

### 4. Verify User Balances
Check if winning users received their payouts:
```sql
-- Check wallets for recent payout recipients
SELECT 
  w.user_id,
  w.balance,
  w.bonus_balance,
  u.email
FROM wallets w
JOIN users u ON u.id = w.user_id
WHERE w.user_id IN (
  SELECT DISTINCT user_id 
  FROM bets 
  WHERE status = 'Won' 
    AND settled_at > NOW() - INTERVAL '1 hour'
);
```

## Edge Function Details

### Settlement Logic (from settlement.js)
The edge function now supports these market types:

**Basic Markets:**
- 1X2 / Match Odds / Full Time Result
- Double Chance
- Over/Under (Total Goals/Points/Runs)
- Both Teams to Score (GG/NG)

**Advanced Markets (Auto-settlement):**
- Correct Score
- Draw No Bet (voids on draw)
- Total Goals Odd/Even
- Exact Total Goals
- Half Time Result
- Half Time/Full Time (HT/FT)
- Half Time Over/Under
- Second Half Winner
- Highest Scoring Half
- First/Last Goal Scorer (requires goal times)

### Jackpots
Separate evaluation for jackpot bets:
- Checks predictions against actual outcomes
- Calculates correct predictions count
- Uses fixed prize pools (not odds-based)

## Cron Schedule
The edge function is triggered by pg_cron every 5 minutes:
```sql
SELECT cron.schedule(
  'settle-sportsbook-bets',
  '*/5 * * * *',
  $$
  SELECT net.http_post(
    url:='https://iuhqaxncpiskqtjyfyuy.supabase.co/functions/v1/settle-sportsbook-bets',
    headers:='{"Content-Type": "application/json", "Authorization": "Bearer [SERVICE_ROLE_KEY]", "x-cron-secret": "[CRON_SECRET]"}'::jsonb,
    body:='{}'::jsonb
  ) as request_id;
  $$
);
```

## Environment Variables Required
Make sure these are set in Supabase Edge Function secrets:
- `SUPABASE_URL`: Your project URL
- `SUPABASE_SERVICE_ROLE_KEY`: Service role key
- `SPORTSBOOK_SETTLEMENT_CRON_SECRET`: Secret for cron authentication

## Next Steps
1. ✅ Function deployed successfully
2. ⏳ Wait for next cron run (every 5 minutes)
3. ⏳ Monitor logs for successful settlements
4. ⏳ Verify bets are being settled correctly
5. ⏳ Check user balances and transactions

## Support
If issues persist, check:
1. Edge function logs for detailed error messages
2. Database function exists: `SELECT * FROM pg_proc WHERE proname = 'settle_sportsbook_bet_system';`
3. Service role permissions: `SELECT grantor, grantee, privilege_type FROM information_schema.routine_privileges WHERE routine_name = 'settle_sportsbook_bet_system';`
4. Cron job status: Check pg_cron logs

## Related Files
- Edge Function: `supabase/functions/settle-sportsbook-bets/index.ts`
- Settlement Logic: `supabase/functions/settle-sportsbook-bets/settlement.js`
- Cron Setup: `supabase/migrations/20261227000001_settlement_cron.sql`
- Database Function: `supabase/migrations/20261228000001_settle_sportsbook_bet_system.sql`
