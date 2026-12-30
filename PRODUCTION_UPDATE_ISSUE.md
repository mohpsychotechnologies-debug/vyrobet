# Fixing Bet Status Updates on vyrobet.co.ke

## Problem
Bet statuses (Won/Lost) update correctly on localhost but not on the hosted site (vyrobet.co.ke).

## Possible Causes & Solutions

### 1. **Service Worker Caching Old Code**

**The Fix:**
Users need to clear their browser cache. Add this to your site:

Go to vyrobet.co.ke → Press `Ctrl+Shift+R` (Windows) or `Cmd+Shift+R` (Mac) for hard refresh.

Or add cache-busting to your build:
- Update the cache version in your service worker
- Add version query params to your assets

### 2. **Settlement Cron Job Not Running**

**Check if cron is active:**
Run `CHECK_PRODUCTION_BETS.sql` in Supabase SQL Editor (section 4)

**If cron is missing or inactive:**
```sql
-- Enable pg_cron extension
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Check if trigger function exists
SELECT trigger_sportsbook_settlement();

-- If error, re-run the settlement_cron migration
```

### 3. **Edge Function Not Deployed**

**Check if edge function is deployed:**
```bash
cd c:\Users\hp\OneDrive\Desktop\vyrobet
npx supabase functions list --remote
```

**If `settle-sportsbook-bets` is missing, deploy it:**
```bash
npx supabase functions deploy settle-sportsbook-bets --remote
```

### 4. **Missing Environment Variables**

The settlement Edge Function needs these secrets set in Supabase Dashboard:

1. Go to: https://supabase.com/dashboard/project/iuhqaxncpiskqtjyfyuy/settings/functions
2. Add these secrets:
   - `SPORTSBOOK_SETTLEMENT_CRON_SECRET`: (create a random string, like: `sk_settle_prod_2024_xyz123`)
   - `SUPABASE_SERVICE_ROLE_KEY`: (copy from Settings → API)
   - `SUPABASE_URL`: https://iuhqaxncpiskqtjyfyuy.supabase.co

3. Update the cron secret in Supabase SQL:
```sql
ALTER DATABASE postgres SET app.settings.settlement_secret = 'sk_settle_prod_2024_xyz123';
ALTER DATABASE postgres SET app.settings.supabase_url = 'https://iuhqaxncpiskqtjyfyuy.supabase.co';
```

### 5. **Manual Settlement for Stuck Bets**

If bets are stuck, run `MANUAL_SETTLE_BETS.sql` to find and settle them manually.

## Step-by-Step Diagnosis

**Run these in order:**

1. **Check recent bets:**
   ```sql
   -- Run CHECK_PRODUCTION_BETS.sql section 1
   ```
   
2. **Check if results exist:**
   ```sql
   -- Run CHECK_PRODUCTION_BETS.sql section 3
   ```
   If no results → Your results fetching isn't working
   
3. **Check pending bets with results:**
   ```sql
   -- Run CHECK_PRODUCTION_BETS.sql section 2
   ```
   If bets are pending but results exist → Settlement isn't running

4. **Check cron job:**
   ```sql
   -- Run CHECK_PRODUCTION_BETS.sql section 4
   ```
   If not active → Re-enable it

5. **Manually settle stuck bets:**
   Use the query in `MANUAL_SETTLE_BETS.sql`

## Most Likely Issue

Based on "works on localhost but not production":
- **90% chance**: Edge function not deployed or cron not configured
- **10% chance**: Browser cache on user's device

## Quick Fix Commands

```bash
# 1. Deploy edge function
cd c:\Users\hp\OneDrive\Desktop\vyrobet
npx supabase functions deploy settle-sportsbook-bets --remote

# 2. Push latest code
git push origin main

# 3. Tell users to hard refresh
# Ctrl+Shift+R on Windows
# Cmd+Shift+R on Mac
```

## Verify It's Working

After fixing, check:
1. Place a test bet on localhost
2. Wait 15 minutes (cron runs every 15 min)
3. Check if bet status updates
4. Repeat on vyrobet.co.ke

If it works on both → Fixed! ✅
If only localhost → Edge function or cron issue
If neither → Settlement logic problem
