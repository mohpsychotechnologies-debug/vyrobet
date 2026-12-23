import supabase from './supabase.js';

/**
 * Increment user's bet count in the current weekly leaderboard
 * @param {string} userId - User ID
 * @returns {Promise<boolean>} Success status
 */
export async function incrementLeaderboardBet(userId) {
  if (!userId) return false;

  try {
    const { data, error } = await supabase.functions.invoke('update-leaderboard', {
      body: { action: 'increment', userId },
    });

    if (error) {
      console.error('Failed to update leaderboard:', error);
      return false;
    }

    return data?.success === true;
  } catch (error) {
    console.error('Leaderboard increment error:', error);
    return false;
  }
}

/**
 * Fetch current week's leaderboard standings (top 30)
 * @returns {Promise<Array>} Leaderboard entries
 */
export async function fetchLeaderboard() {
  try {
    // Get current active week
    const { data: currentWeek, error: weekError } = await supabase
      .rpc('get_current_leaderboard_week')
      .single();

    if (weekError || !currentWeek) {
      return { entries: [], week: null };
    }

    // Get top 30 entries
    const { data: entries, error: entriesError } = await supabase
      .from('leaderboard_entries')
      .select(`
        *,
        profiles:user_id (email)
      `)
      .eq('week_id', currentWeek.id)
      .order('bet_count', { ascending: false })
      .order('last_bet_at', { ascending: true })
      .limit(30);

    if (entriesError) {
      console.error('Failed to fetch leaderboard entries:', entriesError);
      return { entries: [], week: currentWeek };
    }

    return { entries: entries || [], week: currentWeek };
  } catch (error) {
    console.error('Leaderboard fetch error:', error);
    return { entries: [], week: null };
  }
}

/**
 * Fetch user's current position in leaderboard
 * @param {string} userId - User ID
 * @returns {Promise<Object|null>} User's entry or null
 */
export async function fetchUserLeaderboardPosition(userId) {
  if (!userId) return null;

  try {
    const { data: currentWeek, error: weekError } = await supabase
      .rpc('get_current_leaderboard_week')
      .single();

    if (weekError || !currentWeek) return null;

    const { data: entry, error: entryError } = await supabase
      .from('leaderboard_entries')
      .select('*')
      .eq('week_id', currentWeek.id)
      .eq('user_id', userId)
      .maybeSingle();

    if (entryError) {
      console.error('Failed to fetch user position:', entryError);
      return null;
    }

    if (!entry) return null;

    // Calculate rank
    const { count, error: countError } = await supabase
      .from('leaderboard_entries')
      .select('*', { count: 'exact', head: true })
      .eq('week_id', currentWeek.id)
      .or(`bet_count.gt.${entry.bet_count},and(bet_count.eq.${entry.bet_count},last_bet_at.lt.${entry.last_bet_at})`);

    if (countError) {
      console.error('Failed to calculate rank:', countError);
    }

    return {
      ...entry,
      rank: (count || 0) + 1,
      week: currentWeek,
    };
  } catch (error) {
    console.error('User position fetch error:', error);
    return null;
  }
}
