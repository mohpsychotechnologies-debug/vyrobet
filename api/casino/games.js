/**
 * Casino Games API Proxy
 * 
 * Proxies requests to PushVault API to avoid CORS issues
 * Deploy this to your backend (Vercel, Express, etc.)
 */

export default async function handler(req, res) {
  // Only allow GET requests
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { page = 1, limit = 60, section = 'all' } = req.query;
    
    // Validate parameters
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    
    if (!Number.isInteger(pageNum) || pageNum < 1 || pageNum > 100) {
      return res.status(400).json({ error: 'Invalid page number' });
    }
    
    if (!Number.isInteger(limitNum) || limitNum < 1 || limitNum > 100) {
      return res.status(400).json({ error: 'Invalid limit' });
    }

    // Fetch from PushVault API
    const apiUrl = `https://api.pushvault.shop/api/v1/admin/site-games?section=${section}&page=${pageNum}&limit=${limitNum}&partnerCode=SQUIM`;
    
    console.log(`[Casino API Proxy] Fetching: ${apiUrl}`);
    
    const response = await fetch(apiUrl, {
      headers: { 
        Accept: 'application/json',
        'User-Agent': 'Vyrobet/1.0'
      },
      signal: AbortSignal.timeout(15000)
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[Casino API Proxy] Error ${response.status}:`, errorText);
      return res.status(response.status).json({ 
        error: `PushVault API error: ${response.status}`,
        details: errorText
      });
    }
    
    const data = await response.json();
    
    // Validate response structure
    if (!data || typeof data !== 'object') {
      console.error('[Casino API Proxy] Invalid response format');
      return res.status(500).json({ error: 'Invalid API response format' });
    }
    
    console.log(`[Casino API Proxy] Success: ${data.games?.length || 0} games`);
    
    // Set cache headers (cache for 10 minutes)
    res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=1200');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET');
    
    res.status(200).json(data);
    
  } catch (error) {
    console.error('[Casino API Proxy] Exception:', error);
    
    let errorMessage = 'Failed to fetch casino games';
    let statusCode = 500;
    
    if (error.name === 'AbortError') {
      errorMessage = 'Request timeout - PushVault API took too long to respond';
      statusCode = 504;
    } else if (error.message) {
      errorMessage = error.message;
    }
    
    res.status(statusCode).json({ 
      error: errorMessage,
      timestamp: new Date().toISOString()
    });
  }
}
