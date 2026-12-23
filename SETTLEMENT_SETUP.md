# Leaderboard Weekly Settlement Setup

The leaderboard needs to be settled every week (preferably Monday at 00:30 after the week ends Saturday). Choose ONE of the following options:

## ✅ Option A: GitHub Actions (Recommended)

**Pros:** Reliable, free, easy to monitor
**Setup:**

1. The workflow file is already created at `.github/workflows/settle-leaderboard.yml`

2. Add your Supabase Service Role Key as a GitHub Secret:
   - Go to your GitHub repo → Settings → Secrets and variables → Actions
   - Click "New repository secret"
   - Name: `SUPABASE_SERVICE_ROLE_KEY`
   - Value: Your service role key from Supabase Dashboard → Settings → API

3. Push the workflow file to GitHub:
   ```bash
   git add .github/workflows/settle-leaderboard.yml
   git commit -m "Add weekly leaderboard settlement workflow"
   git push
   ```

4. Test it manually:
   - Go to Actions tab in your GitHub repo
   - Click "Settle Weekly Leaderboard"
   - Click "Run workflow"

**Schedule:** Runs every Monday at 00:30 UTC automatically

---

## Option B: Windows Task Scheduler

**Pros:** Runs on your local machine, good for development
**Setup:**

1. Set environment variable (run as Administrator):
   ```powershell
   [System.Environment]::SetEnvironmentVariable('SUPABASE_SERVICE_ROLE_KEY', 'YOUR_SERVICE_ROLE_KEY', 'User')
   ```

2. Open Task Scheduler (search "Task Scheduler" in Windows)

3. Click "Create Basic Task"
   - Name: `Settle Vyrobet Leaderboard`
   - Description: `Settles weekly leaderboard and distributes prizes`

4. Trigger: Weekly
   - Start date: Next Monday
   - Time: 00:30
   - Recur every: 1 week
   - Days: Monday

5. Action: Start a program
   - Program: `powershell.exe`
   - Arguments: `-ExecutionPolicy Bypass -File "C:\Users\hp\OneDrive\Desktop\vyrobet\scripts\settle-leaderboard.ps1"`
   - Start in: `C:\Users\hp\OneDrive\Desktop\vyrobet\scripts`

6. Test it:
   ```powershell
   cd C:\Users\hp\OneDrive\Desktop\vyrobet\scripts
   .\settle-leaderboard.ps1
   ```

**Logs:** Check `logs/leaderboard-settlement.log`

---

## Option C: Vercel Cron Jobs

**Pros:** Runs in the cloud, integrates with Vercel deployments
**Setup:**

1. The config is already created (`vercel.json` and `api/cron/settle-leaderboard.js`)

2. Add environment variable in Vercel Dashboard:
   - Go to your project → Settings → Environment Variables
   - Add: `SUPABASE_SERVICE_ROLE_KEY` = your service role key

3. Deploy to Vercel:
   ```bash
   vercel --prod
   ```

4. Test the cron endpoint:
   ```bash
   curl https://your-domain.vercel.app/api/cron/settle-leaderboard
   ```

**Note:** Vercel Cron requires a Pro plan ($20/month)

---

## Manual Settlement (Testing/Backup)

You can manually trigger settlement anytime:

**Using PowerShell:**
```powershell
$serviceKey = "YOUR_SERVICE_ROLE_KEY"
$body = '{"action": "settle"}' | ConvertFrom-Json | ConvertTo-Json

Invoke-RestMethod -Uri "https://iuhqaxncpiskqtjyfyuy.supabase.co/functions/v1/update-leaderboard" `
  -Method Post `
  -Headers @{
    "Authorization" = "Bearer $serviceKey"
    "Content-Type" = "application/json"
  } `
  -Body $body
```

**Using curl:**
```bash
curl -X POST https://iuhqaxncpiskqtjyfyuy.supabase.co/functions/v1/update-leaderboard \
  -H "Authorization: Bearer YOUR_SERVICE_ROLE_KEY" \
  -H "Content-Type: application/json" \
  -d '{"action": "settle"}'
```

---

## Monitoring Settlement

### Check if settlement ran successfully:

```sql
-- View recently settled weeks
SELECT * FROM leaderboard_weeks 
WHERE status = 'settled' 
ORDER BY settled_at DESC 
LIMIT 5;

-- Check if prizes were paid
SELECT 
  le.rank,
  le.bet_count,
  le.prize_amount,
  le.prize_paid,
  p.email
FROM leaderboard_entries le
JOIN profiles p ON le.user_id = p.user_id
WHERE le.week_id = (
  SELECT id FROM leaderboard_weeks 
  WHERE status = 'settled' 
  ORDER BY settled_at DESC 
  LIMIT 1
)
AND le.rank <= 10
ORDER BY le.rank;
```

### View settlement logs:
- **GitHub Actions**: Actions tab → Settle Weekly Leaderboard workflow
- **Windows Task**: Check `logs/leaderboard-settlement.log`
- **Vercel**: Function logs in Vercel Dashboard
- **Supabase**: Edge Function logs in Supabase Dashboard

---

## Troubleshooting

**Settlement didn't run:**
- Check cron job is active
- Verify service role key is correct
- Check Edge Function logs for errors

**Prizes not credited:**
- Ensure `credit_account` RPC function exists
- Check user accounts exist and are valid
- Review Edge Function logs for specific errors

**Multiple weeks being settled:**
- This is normal if settlement was missed
- The function settles all past weeks that ended

---

## Recommended Setup

For production, I recommend **Option A (GitHub Actions)** because:
- ✅ Free and reliable
- ✅ Runs in the cloud (doesn't depend on your machine)
- ✅ Easy to monitor and debug
- ✅ Integrates with your existing GitHub repo
- ✅ Can manually trigger for testing

Just add the secret and push the workflow file!
