// Save match results to database
import { createClient } from '@supabase/supabase-js';

export default async function handler(req, res) {
  // Only allow POST
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    console.error('Missing Supabase credentials');
    return res.status(500).json({ error: 'Server configuration error' });
  }

  const supabase = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false }
  });

  try {
    const results = req.body;
    
    if (!Array.isArray(results) || results.length === 0) {
      return res.status(400).json({ error: 'Invalid results data' });
    }

    // Transform to match_results table format
    const rows = results.map(r => ({
      match_id: r.matchId,
      sport_id: r.sportId || '',
      sport_name: r.sportName || '',
      competition_id: r.competitionId || '',
      competition_name: r.competitionName || '',
      home_team: r.homeTeam,
      away_team: r.awayTeam,
      fixture_name: `${r.homeTeam} vs ${r.awayTeam}`,
      home_score: r.homeScore,
      away_score: r.awayScore,
      score: r.score,
      status_label: 'FT',
      start_time: r.startTime || '',
      confirmed_at: r.confirmedAt || new Date().toISOString()
    }));

    // Upsert into match_results table
    const { data, error } = await supabase
      .from('match_results')
      .upsert(rows, { 
        onConflict: 'match_id,sport_id',
        ignoreDuplicates: false 
      });

    if (error) {
      console.error('Database error:', error);
      return res.status(500).json({ error: 'Failed to save results', details: error.message });
    }

    return res.status(200).json({ 
      success: true, 
      saved: rows.length,
      message: `Saved ${rows.length} match results` 
    });

  } catch (error) {
    console.error('Error saving results:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
}
