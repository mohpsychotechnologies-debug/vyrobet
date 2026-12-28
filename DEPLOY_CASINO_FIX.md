# Deploy Casino Fix - Ready to Upload

## ✅ What I Changed

### Frontend (App.jsx)
Changed casino API calls from direct PushVault API to your backend proxy:

**Before:**
```javascript
fetch('https://api.pushvault.shop/api/v1/admin/site-games?...')
```

**After:**
```javascript
fetch('/api/casino/games?page=1&limit=60')
```

This means:
- ✅ No CORS issues (same domain)
- ✅ No network filters blocking PushVault
- ✅ All requests go through your backend
- ✅ Visitors never directly connect to pushvault.shop

### Backend Proxy Created
**File:** `api/casino/games.js`

This proxy:
- Fetches from PushVault on the server side
- Validates parameters
- Handles errors properly
- Adds caching (10 minutes)
- Logs requests for monitoring

---

## 📦 Files to Deploy

### 1. Frontend Build
**Location:** `dist/` folder

**Deploy to:** Your web hosting (Vercel, Netlify, etc.)

**Files:**
- `dist/index.html`
- `dist/admin.html`
- `dist/assets/main-D4t7saHF.js` ← Updated with proxy
- `dist/assets/main-CKQUVcDO.css`
- All other files in `dist/`

### 2. Backend Proxy
**File:** `api/casino/games.js`

**Deploy to:** Your backend/serverless functions

**For Vercel:**
- File is already in correct location: `api/casino/games.js`
- Vercel will automatically create endpoint: `https://vyrobet.co.ke/api/casino/games`
- No extra configuration needed

**For Other Platforms:**
- Copy `api/casino/games.js` to your functions/api folder
- Ensure endpoint is accessible at `/api/casino/games`

---

## 🚀 Deployment Steps

### Option 1: Vercel (Automatic)
```bash
# From project root
vercel --prod
```

That's it! Vercel will:
1. Deploy frontend from `dist/`
2. Deploy API function from `api/casino/games.js`
3. Everything works automatically

### Option 2: Manual Upload
1. **Upload frontend:**
   - Upload entire `dist/` folder to your web hosting
   - Make sure `dist/index.html` is served at root

2. **Upload backend:**
   - Deploy `api/casino/games.js` to your serverless platform
   - Verify it's accessible at `https://vyrobet.co.ke/api/casino/games`

3. **Test endpoint:**
   ```bash
   curl https://vyrobet.co.ke/api/casino/games?page=1&limit=5
   ```
   Should return JSON with games array

---

## ✅ Verification Checklist

After deployment:

### 1. Test Backend Proxy
```bash
curl https://vyrobet.co.ke/api/casino/games?page=1&limit=5
```

**Expected response:**
```json
{
  "games": [...],
  "pagination": {
    "page": 1,
    "limit": 5,
    "total": 3961,
    "totalPages": 793
  }
}
```

### 2. Test Frontend
1. Visit `https://vyrobet.co.ke`
2. Clear cache:
   - Press `Ctrl + Shift + Delete`
   - Select "Cached images and files"
   - Click "Clear data"

3. Open browser console (`F12`)
4. Run:
   ```javascript
   localStorage.removeItem('vyrobet-casino-games-v1')
   ```

5. Navigate to Casino tab
6. Watch console and network tab

**Expected behavior:**
- ✅ Requests go to `/api/casino/games` (not pushvault.shop)
- ✅ Status 200
- ✅ Games load within 2-3 seconds
- ✅ No CORS errors
- ✅ No network errors

### 3. Check Logs
If using Vercel, check function logs:
```bash
vercel logs --follow
```

Look for:
```
[Casino API Proxy] Fetching: https://api.pushvault.shop/...
[Casino API Proxy] Success: 60 games
```

---

## 🐛 If Issues Persist

### Backend endpoint not found (404)
**Problem:** `/api/casino/games` returns 404

**Solutions:**
- Verify `api/casino/games.js` is deployed
- Check your hosting platform's function/API configuration
- For Vercel: File must be in `api/` or `pages/api/` folder

### Backend returns 500
**Problem:** Proxy crashes or errors

**Check:**
1. Server logs for error details
2. Can your server reach `api.pushvault.shop`?
3. Node.js version compatible? (needs v18+)

**Test manually:**
```bash
# On your server
curl https://api.pushvault.shop/api/v1/admin/site-games?section=all&page=1&limit=5&partnerCode=SQUIM
```

If this fails on server → Server's network is blocking PushVault

### Games still don't load
**Check browser console for:**

1. **"Failed to fetch /api/casino/games"**
   - Backend not deployed or wrong path
   - Check backend is at correct URL

2. **"API returned 403/401"**
   - PushVault credentials issue
   - Verify partnerCode: `SQUIM`

3. **"Request timeout"**
   - PushVault API slow
   - Increase timeout in proxy (line with `AbortSignal.timeout`)

---

## 📊 Performance Notes

**Caching:**
- Backend caches responses for 10 minutes
- Frontend caches in localStorage for 1 hour
- First load: ~2-3 seconds
- Subsequent loads: Instant (from cache)

**Data Usage:**
- Full catalogue: ~4000 games
- JSON size: ~2MB
- Loads in pages (60 games each)
- First page shows immediately

---

## 🔄 To Roll Back

If you need to revert to direct API calls:

1. In `App.jsx` line 2243, change back to:
   ```javascript
   'https://api.pushvault.shop/api/v1/admin/site-games?section=all&page=1&limit=60&partnerCode=SQUIM'
   ```

2. Same for line ~2267

3. Rebuild:
   ```bash
   npm run build
   ```

4. Redeploy `dist/` folder

---

## Summary

**Current Status:**
- ✅ Code updated to use proxy
- ✅ Build completed successfully
- ✅ Proxy file ready
- ⏳ Ready to deploy

**Next Step:**
Deploy both `dist/` folder and `api/casino/games.js` to your hosting, then test!
