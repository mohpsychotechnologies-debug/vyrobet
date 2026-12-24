# Manual Bet Settlement Setup Instructions

## Issue
The "Mark Won" and "Mark Lost" buttons in the admin panel don't work because the database function hasn't been created yet.

## Solution
You need to run the SQL migration in your Supabase dashboard.

### Steps:

1. **Open Supabase Dashboard**
   - Go to https://supabase.com/dashboard
   - Select your Vyrobet project

2. **Open SQL Editor**
   - Click "SQL Editor" in the left sidebar
   - Click "New query"

3. **Copy and Run the Migration**
   - Open the file: `supabase/migrations/20240101000003_admin_settle_bet.sql`
   - Copy ALL the contents
   - Paste into the SQL Editor
   - Click "Run" or press Ctrl+Enter

4. **Verify**
   - You should see "Success. No rows returned"
   - The function `admin_settle_bet` is now created

5. **Test**
   - Go to your admin panel: http://localhost:3000/admin.html
   - Find a Pending bet
   - Click "Mark Won" or "Mark Lost"
   - Confirm the action
   - The bet should be settled and the wallet credited (if won)

## What the Function Does

**When you mark a bet as WON:**
- Updates bet status to "Won"
- Calculates payout based on bet type:
  - Regular bet: `stake × odds`
  - Bonus bet: returns bonus stake to bonus balance + profit to cash balance
- Credits the user's wallet
- Creates a transaction record

**When you mark a bet as LOST:**
- Updates bet status to "Lost"
- No wallet changes (stake was already deducted when bet was placed)

## Security
- Function has `SECURITY DEFINER` - runs with database owner privileges
- Only accessible via RPC calls (which require service role key)
- Validates that bet is in "Pending" status before settling

## After Running the Migration
The manual settlement buttons will work immediately - no need to restart the server or rebuild the app.
