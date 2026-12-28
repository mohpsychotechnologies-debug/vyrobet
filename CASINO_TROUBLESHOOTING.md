# Casino Games Loading Issue - Troubleshooting Guide

## Problem
Casino games are failing to fetch on vyrobet.co.ke hosted site.

## What I've Done
1. ✅ Added detailed error logging
2. ✅ Added explicit CORS mode
3. ✅ Improved error messages to identify specific issues
4. ✅ Added HTTP status code error handling

## Possible Causes & Solutions

### 1. CORS (Cross-Origin Resource Sharing) Issue
**Symptoms:** Browser console shows:
```
Access to fetch at 'https://api.pushvault.shop/...' from origin 'https://vyrobet.co.ke' has been blocked by CORS policy
```

**Solution:** You need to proxy the PushVault API through your backend.

#### Create Backend Proxy (Recommended)

Create a file: `api/casino/games.js`
```javascript
export default async function handler(req, res) {
  try {
    const { page = 1, limit = 60 } = req.query;
    
    const response = await fetch(
      `https://api.pushvault.shop/api/v1/admin/site-games?section=all&page=${page}&limit=${limit}&partnerCode=SQUIM`,
      {
        headers: { Accept: 'application/json' }
      }
    );
    
    if (!response.ok) {
      return res.status(response.status).json({ error: 'API request failed' });
    }
    
    const data = await response.json();
    res.status(200).json(data);
  } catch (error) {
    console.error('Casino games proxy error:', error);
    res.status(500).json({ error: error.message });
  }
}
```

Then update App.jsx to use your proxy:
```javascript
// Change line 2243 from:
'https://api.pushvault.shop/api/v1/admin/site-games?section=all&page=1&limit=60&partnerCode=SQUIM'

// To:
'https://vyrobet.co.ke/api/casino/games?page=1&limit=60'
```

---

### 2. SSL/HTTPS Mixed Content Issue
**Symptoms:** Console shows:
```
Mixed Content: The page at 'https://vyrobet.co.ke' was loaded over HTTPS, but requested an insecure resource
```

**Check:** PushVault API uses HTTPS ✅ (should be fine)

---

### 3. CDN/Hosting Service Blocking External APIs
**Symptoms:** Requests timeout or fail silently

**Solutions:**
- Whitelist `api.pushvault.shop` in your hosting provider settings
- Use backend proxy (Solution #1)

---

### 4. Rate Limiting / IP Blocking
**Symptoms:** API works locally but fails on hosted site

**Check:** Contact PushVault to verify your server IP isn't blocked

---

## Debugging Steps

### Step 1: Check Browser Console
1. Visit https://vyrobet.co.ke
2. Open Developer Tools (F12)
3. Go to Console tab
4. Navigate to Casino page
5. Look for error messages

**Copy the exact error and check below:**

#### If you see: `CORS policy`
→ Use **Solution #1** (Backend Proxy)

#### If you see: `Failed to fetch` or `Network request failed`
→ Check hosting firewall/CDN settings

#### If you see: `API returned 403` or `401`
→ PushVault credentials issue (contact them)

#### If you see: `API returned 500`
→ PushVault server issue (wait and retry)

---

### Step 2: Check Network Tab
1. Developer Tools → Network tab
2. Reload Casino page
3. Find request to `api.pushvault.shop`
4. Check:
   - **Status:** Should be 200
   - **Response:** Should have JSON with games array
   - **Headers:** Check if CORS headers are present

---

### Step 3: Test API Directly
Open browser console on vyrobet.co.ke and run:
```javascript
fetch('https://api.pushvault.shop/api/v1/admin/site-games?section=all&page=1&limit=5&partnerCode=SQUIM')
  .then(r => r.json())
  .then(data => console.log('SUCCESS:', data))
  .catch(err => console.error('ERROR:', err))
```

**If this fails** → CORS issue, use backend proxy  
**If this works** → Issue is in the app code (unlikely)

---

## Quick Fix: Backend Proxy Setup

### For Vercel/Next.js
1. Create `api/casino/games.js` (see code above)
2. Deploy to Vercel
3. Update App.jsx API URLs

### For Express.js
Add to your server:
```javascript
app.get('/api/casino/games', async (req, res) => {
  const { page = 1, limit = 60 } = req.query;
  try {
    const response = await fetch(
      `https://api.pushvault.shop/api/v1/admin/site-games?section=all&page=${page}&limit=${limit}&partnerCode=SQUIM`
    );
    const data = await response.json();
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
```

### Update Frontend
Find and replace in `App.jsx`:
```javascript
// OLD:
'https://api.pushvault.shop/api/v1/admin/site-games?...'

// NEW:
'/api/casino/games?page=${pg}&limit=60'
```

Do this for BOTH fetch calls (lines ~2243 and ~2267)

---

## Testing After Fix
1. Clear browser cache (Ctrl+Shift+Delete)
2. Clear localStorage: 
   ```javascript
   localStorage.removeItem('vyrobet-casino-games-v1')
   ```
3. Reload vyrobet.co.ke
4. Navigate to Casino
5. Games should load within 2-3 seconds

---

## Contact PushVault Support
If proxy doesn't work, contact PushVault:
- Verify your domain is whitelisted: `vyrobet.co.ke`
- Verify partnerCode: `SQUIM`
- Ask if CORS headers are enabled for your domain

---

## Next Steps
1. **Check browser console NOW** on vyrobet.co.ke → Copy exact error
2. **If CORS error** → Implement backend proxy
3. **Deploy and test**
4. Let me know the exact error message for further help
