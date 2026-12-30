// List match results from database
import { createClient } from '@supabase/supabase-js';

export default async function handler(req, res) {
  const { limit = 1000 } = req.query;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return res.status(500).json({ error: 'Server configuration error' });
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey);

  try {
    const { data, error } = await supabase
      .from('match_results')
      .select('*')
      .order('confirmed_at', { ascending: false })
      .limit(parseInt(limit));

    if (error) {
      console.error('Database error:', error);
      return res.status(500).json({ error: 'Failed to fetch results' });
    }

    // Transform to frontend format
    const results = data.map(r => ({
      matchId: r.match_id,
      sportId: r.sport_id,
      sportName: r.sport_name,
      competitionId: r.competition_id,
      competitionName: r.competition_name,
      homeTeam: r.home_team,
      awayTeam: r.away_team,
      homeScore: r.home_score,
      awayScore: r.away_score,
      score: r.score,
      startTime: r.start_time,
      confirmedAt: r.confirmed_at
    }));

    res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=60');
    return res.status(200).json({ results, count: results.length });

  } catch (error) {
    console.error('Error listing results:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
