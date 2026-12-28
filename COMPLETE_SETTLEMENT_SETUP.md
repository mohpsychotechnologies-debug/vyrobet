# Complete Settlement Setup - Final Steps

## What I've Done ✅
1. ✅ Created the missing `settle_sportsbook_bet_system()` database function
2. ✅ Deployed it to production database
3. ✅ Created the cron job that runs every 5 minutes
4. ✅ Generated a secure cron secret: `GmauzDLe3290YdXBoF46Ntlj1pZrhIwvUbH8VqknQgTMJEOxCWi5yfc7PASsRK`

## What You Need to Do (2 minutes)

### Option 1: Using Command Line (Easiest)
Open PowerShell in `c:\Users\hp\OneDrive\Desktop\vyrobet` and run:

```powershell
supabase secrets set --env-file .secrets --remote
```

When prompted "Set 1 secret on project vyrok's Project?", type **`Yes`** and press Enter.

That's it! Done.

---

### Option 2: Using Supabase Dashboard (Alternative)
1. Go to: https://supabase.com/dashboard/project/iuhqaxncpiskqtjyfyuy/settings/functions
2. Click on "Edge Functions" in the left sidebar
3. Click "Manage secrets" button
4. Find or add `SPORTSBOOK_SETTLEMENT_CRON_SECRET`
5. Set the value to: `GmauzDLe3290YdXBoF46Ntlj1pZrhIwvUbH8VqknQgTMJEOxCWi5yfc7PASsRK`
6. Click "Save"

---

## How to Verify It's Working

### Wait 5 minutes, then check:

**1. Check Edge Function Logs:**
https://supabase.com/dashboard/project/iuhqaxncpiskqtjyfyuy/logs/edge-functions

Look for `/functions/v1/settle-sportsbook-bets` with:
- Status: **200** (success, not 500)
- Message: "Scheduled sportsbook, SRL, and jackpot settlement completed"

**2. Check Cron Job Status:**
Run this in Supabase SQL Editor:
```sql
SELECT 
  jobid,
  jobname,
  schedule,
  active,
  command
FROM cron.job
WHERE jobname = 'settle-sportsbook-bets';
```

Should show:
- active: **true**
- schedule: ***/5 * * * *** (every 5 minutes)

**3. Check Recent Settlements:**
```sql
SELECT 
  id,
  user_id,
  status,
  stake,
  odds,
  result,
  settled_at,
  created_at
FROM bets
WHERE settled_at > NOW() - INTERVAL '1 hour'
ORDER BY settled_at DESC
LIMIT 10;
```

---

## What Happens Now

Every 5 minutes, the system will:
1. Cron job triggers at XX:00, XX:05, XX:10, etc.
2. Calls the edge function with the secret
3. Edge function fetches pending bets
4. Gets match results from PushVault API  
5. Evaluates each bet (Win/Loss/Cancelled)
6. Calls `settle_sportsbook_bet_system()` database function
7. Updates bet status and credits winners

---

## Troubleshooting

**If you see errors after 10 minutes:**

1. **Check the secret is set correctly:**
   ```powershell
   supabase secrets list --remote
   ```
   Should show `SPORTSBOOK_SETTLEMENT_CRON_SECRET`

2. **Check cron job is active:**
   ```sql
   SELECT * FROM cron.job WHERE jobname = 'settle-sportsbook-bets';
   ```

3. **Manually trigger the edge function (for testing):**
   ```powershell
   curl -X POST https://iuhqaxncpiskqtjyfyuy.supabase.co/functions/v1/settle-sportsbook-bets `
     -H "Content-Type: application/json" `
     -H "x-cron-secret: GmauzDLe3290YdXBoF46Ntlj1pZrhIwvUbH8VqknQgTMJEOxCWi5yfc7PASsRK" `
     -d '{}'
   ```

---

## Summary

**Current Status:**
- ✅ Database function: Created and deployed
- ✅ Cron job: Active, runs every 5 minutes
- ⏳ Secret: Needs to be set (1 command, takes 10 seconds)

**Next Step:**
Run this ONE command and type "Yes" when asked:
```powershell
supabase secrets set --env-file .secrets --remote
```

Then wait 5 minutes and check the logs!
