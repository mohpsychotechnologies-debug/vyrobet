// Vercel Serverless Function for Leaderboard Settlement
// Triggered every Monday at 00:30 UTC

export default async function handler(req, res) {
  // Verify this is a cron request (Vercel sets this header)
  if (req.headers['user-agent'] !== 'vercel-cron/1.0') {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const response = await fetch(
      'https://iuhqaxncpiskqtjyfyuy.supabase.co/functions/v1/update-leaderboard',
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ action: 'settle' }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Settlement failed');
    }

    console.log('✅ Leaderboard settled:', data);
    
    return res.status(200).json({
      success: true,
      message: `${data.settled_weeks} weeks settled`,
      data,
    });
  } catch (error) {
    console.error('❌ Settlement error:', error);
    return res.status(500).json({
      success: false,
      error: error.message,
    });
  }
}
