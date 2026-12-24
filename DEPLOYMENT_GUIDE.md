# Deployment Guide for Vyrobet

## Latest Changes to Deploy:
1. ✅ Manual bet settlement with safety caps
2. ✅ Game markets inline page view (mobile optimized)
3. ✅ Enhanced auth modal styling
4. ✅ Casino provider panel removed
5. ✅ Additional game markets support in server.mjs
6. ✅ View all markets button mobile styling

---

## Deployment Steps

### Method 1: If using VPS/Cloud Server (Recommended)

#### Step 1: Connect to Your Server
```bash
# SSH into your server
ssh username@vyrobet.co.ke
# Or use your server's IP address
ssh username@your.server.ip
```

#### Step 2: Navigate to Your Project
```bash
cd /path/to/vyrobet
# Common paths:
# cd /var/www/vyrobet
# cd ~/vyrobet
# cd /home/username/vyrobet
```

#### Step 3: Pull Latest Changes
```bash
# Stop the running server first
pm2 stop vyrobet
# Or if using systemd: sudo systemctl stop vyrobet

# Pull latest code from GitHub
git pull origin main

# Install any new dependencies (if needed)
npm install
```

#### Step 4: Build the Application
```bash
npm run build
```

#### Step 5: Restart the Server
```bash
# If using PM2 (recommended):
pm2 restart vyrobet
pm2 save

# Or if using systemd:
sudo systemctl restart vyrobet

# Or if running directly:
npm start
```

#### Step 6: Verify Deployment
```bash
# Check if server is running
pm2 status
# Or
sudo systemctl status vyrobet

# Check server logs
pm2 logs vyrobet
# Or
sudo journalctl -u vyrobet -f
```

---

### Method 2: If using Render/Railway/Heroku

These platforms auto-deploy when you push to GitHub:

1. ✅ **Already done!** - Changes are pushed to GitHub
2. Wait 2-5 minutes for automatic deployment
3. Check your platform's dashboard for deployment status
4. Visit https://vyrobet.co.ke to verify

---

### Method 3: Manual File Upload (Not Recommended)

If you must upload files manually:

#### Files to Upload:
```
dist/                    (entire folder - built files)
server.mjs              (updated with new markets)
package.json
package-lock.json
.env                    (if changed)
```

#### Steps:
1. Use FTP/SFTP client (FileZilla, WinSCP)
2. Upload the files above
3. SSH into server and run:
   ```bash
   cd /path/to/vyrobet
   npm install
   pm2 restart vyrobet
   ```

---

## Important: Database Migration

**After deploying, run this SQL in Supabase:**

1. Go to https://supabase.com/dashboard
2. Select your Vyrobet project
3. Click "SQL Editor"
4. Copy contents from `RUN_THIS_SQL.sql`
5. Paste and run

This updates the `admin_settle_bet` function with safety caps.

---

## Verification Checklist

After deployment, check:

- [ ] Website loads at https://vyrobet.co.ke
- [ ] Auth modals look styled (larger logo, gradient borders)
- [ ] "View all markets" button works on mobile
- [ ] Game markets open as inline page (not modal)
- [ ] Casino page doesn't show "Provider Embed" panel
- [ ] Admin panel works at /admin.html
- [ ] Manual bet settlement works (test on small bet first)

---

## Rollback (If Something Goes Wrong)

```bash
# SSH into server
cd /path/to/vyrobet

# Revert to previous commit
git log --oneline -5  # Find previous commit hash
git reset --hard <previous-commit-hash>

# Rebuild and restart
npm run build
pm2 restart vyrobet
```

---

## Need Help?

**Common Issues:**

1. **Port already in use**
   ```bash
   sudo lsof -i :3000
   sudo kill -9 <PID>
   pm2 restart vyrobet
   ```

2. **Build fails**
   ```bash
   rm -rf node_modules package-lock.json
   npm install
   npm run build
   ```

3. **Server won't start**
   ```bash
   pm2 logs vyrobet --lines 50
   # Check for errors
   ```

4. **Changes not visible**
   - Clear browser cache (Ctrl+Shift+Delete)
   - Hard refresh (Ctrl+Shift+R)
   - Check if you're on the right URL

---

## Server Management Commands

```bash
# View all PM2 processes
pm2 list

# View logs
pm2 logs vyrobet

# Monitor resources
pm2 monit

# Restart server
pm2 restart vyrobet

# Stop server
pm2 stop vyrobet

# Start server
pm2 start server.mjs --name vyrobet

# Save PM2 config
pm2 save

# Setup PM2 startup
pm2 startup
```

---

## What Changed in This Deployment?

### Frontend (dist/ folder):
- Enhanced auth modal styling with gradients
- Game markets now inline page instead of modal
- Mobile optimizations
- Casino provider panel removed
- Better button styling

### Backend (server.mjs):
- Additional game markets support
- Server-side caching improvements
- Increased concurrency for fixtures

### Database (Supabase):
- Safe manual bet settlement function
- Odds validation and caps
- Maximum payout limits

---

## Production Environment Variables

Make sure these are set in your `.env` file on the server:

```env
SUPABASE_URL=your_supabase_url
SUPABASE_ANON_KEY=your_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
PUSHVAULT_PARTNER_CODE=your_partner_code
PUSHVAULT_REAL_MONEY_ENABLED=true
NODE_ENV=production
PORT=3000
```

---

Good luck with the deployment! 🚀
