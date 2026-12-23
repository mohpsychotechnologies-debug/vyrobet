// Vercel serverless proxy for sports results
// Avoids CORS by fetching from the provider server-side
export default async function handler(req, res) {
  const { date } = req.query;
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return res.status(400).json({ error: 'Invalid or missing date parameter.' });
  }
  try {
    const upstream = await fetch(
      `https://api.pushvault.shop/api/v1/sports/results?date=${encodeURIComponent(date)}`,
      { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(20000) }
    );
    const payload = await upstream.json();
    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=120');
    res.setHeader('Access-Control-Allow-Origin', '*');
    return res.status(upstream.status).json(payload);
  } catch (error) {
    return res.status(502).json({ error: 'Results provider unavailable.' });
  }
}
