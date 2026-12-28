# How to Use Casino API Proxy

## Quick Fix for CORS Issue

If casino games aren't loading on vyrobet.co.ke, it's likely a CORS issue. Here's how to fix it:

## Option 1: Use Backend Proxy (Recommended)

### Step 1: Deploy the Proxy
The proxy file is already created: `api/casino/games.js`

**For Vercel:**
- File is in correct location
- Just deploy and it will work automatically
- URL will be: `https://vyrobet.co.ke/api/casino/games`

**For Other Hosting:**
- Copy `api/casino/games.js` to your backend
- Create endpoint at `/api/casino/games`

### Step 2: Update App.jsx

Find these two lines in `App.jsx`:

**Line ~2243:**
```javascript
// OLD:
const firstResponse = await fetch(
  'https://api.pushvault.shop/api/v1/admin/site-games?section=all&page=1&limit=60&partnerCode=SQUIM',

// NEW:
const firstResponse = await fetch(
  '/api/casino/games?page=1&limit=60',
```

**Line ~2267:**
```javascript
// OLD:
const res = await fetch(
  `https://api.pushvault.shop/api/v1/admin/site-games?section=all&page=${pg}&limit=60&partnerCode=SQUIM`,

// NEW:
const res = await fetch(
  `/api/casino/games?page=${pg}&limit=60`,
```

### Step 3: Rebuild and Deploy
```bash
npm run build
# Deploy to your hosting
```

---

## Option 2: Quick Test (Environment Variable)

Add to your `.env` or build config:
```
VITE_CASINO_API_URL=https://vyrobet.co.ke/api/casino/games
```

Then update App.jsx to use it:
```javascript
const API_BASE = import.meta.env.VITE_CASINO_API_URL || 'https://api.pushvault.shop/api/v1/admin/site-games';

// Use in fetch:
const firstResponse = await fetch(`${API_BASE}?page=1&limit=60`);
```

---

## Verification

After deployment, test by:

1. **Clear cache:**
   ```javascript
   // In browser console on vyrobet.co.ke:
   localStorage.removeItem('vyrobet-casino-games-v1')
   ```

2. **Check Network tab:**
   - Should see requests to `/api/casino/games`
   - Status should be 200
   - Response should have games array

3. **Check Console:**
   - Should see: `[Casino API Proxy] Success: XX games`
   - No CORS errors

---

## Benefits of Using Proxy

1. ✅ No CORS issues
2. ✅ Can add caching (10 min cache = faster loads)
3. ✅ Can add rate limiting
4. ✅ Can log requests for monitoring
5. ✅ Can transform/filter data before sending to frontend
6. ✅ Can handle API key rotation without frontend changes

---

## Troubleshooting

### Proxy returns 500
- Check server logs
- Verify PushVault API is accessible from your server
- Check partnerCode is correct

### Still getting CORS errors
- Make sure you're using `/api/casino/games` (relative URL)
- Not `https://vyrobet.co.ke/api/casino/games` (absolute URL)
- Relative URLs don't trigger CORS

### Games load slowly
- Increase cache time in proxy (line with `Cache-Control`)
- Consider caching in Redis/database

---

## Alternative: Ask PushVault to Enable CORS

Contact PushVault support and ask them to add CORS headers for `vyrobet.co.ke`:
```
Access-Control-Allow-Origin: https://vyrobet.co.ke
Access-Control-Allow-Methods: GET
```

But using a proxy is better for security and control.
