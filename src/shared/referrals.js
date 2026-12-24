export async function fetchReferralLeaderboard(supabase, userId) {
  const { data: entries, error: leaderboardError } = await supabase.rpc('get_weekly_referral_leaderboard');
  if (leaderboardError) throw leaderboardError;

  if (!userId) {
    return { entries: entries || [], verifiedCount: 0, pendingCount: 0 };
  }

  const [verified, pending] = await Promise.all([
    supabase.from('referrals').select('id', { count: 'exact', head: true }).eq('referrer_id', userId).eq('status', 'verified'),
    supabase.from('referrals').select('id', { count: 'exact', head: true }).eq('referrer_id', userId).eq('status', 'pending'),
  ]);
  if (verified.error) throw verified.error;
  if (pending.error) throw pending.error;

  return {
    entries: entries || [],
    verifiedCount: verified.count || 0,
    pendingCount: pending.count || 0,
  };
}
