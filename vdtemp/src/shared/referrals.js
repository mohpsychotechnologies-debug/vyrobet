export async function fetchReferralLeaderboard(supabase, userId) {
  const { data: entries, error: leaderboardError } = await supabase.rpc('get_weekly_referral_leaderboard');
  if (leaderboardError) throw leaderboardError;

  if (!userId) {
    return { entries: entries || [], verifiedCount: 0, pendingCount: 0, ineligibleCount: 0, history: [] };
  }

  const [verified, pending, ineligible, history] = await Promise.all([
    supabase.from('referrals').select('id', { count: 'exact', head: true }).eq('referrer_id', userId).eq('status', 'verified'),
    supabase.from('referrals').select('id', { count: 'exact', head: true }).eq('referrer_id', userId).eq('status', 'pending').is('eligibility_reason', null),
    supabase.from('referrals').select('id', { count: 'exact', head: true }).eq('referrer_id', userId).not('eligibility_reason', 'is', null),
    supabase.from('referrals').select('id, status, reward_amount, eligibility_reason, created_at, verified_at')
      .eq('referrer_id', userId).order('created_at', { ascending: false }).limit(30),
  ]);
  if (verified.error) throw verified.error;
  if (pending.error) throw pending.error;
  if (ineligible.error) throw ineligible.error;
  if (history.error) throw history.error;

  return {
    entries: entries || [],
    verifiedCount: verified.count || 0,
    pendingCount: pending.count || 0,
    ineligibleCount: ineligible.count || 0,
    history: history.data || [],
  };
}

export async function validateReferralCode(supabase, referralCode) {
  const { data, error } = await supabase.rpc('validate_referral_code', {
    p_referral_code: referralCode,
  });
  if (error) throw error;
  return data;
}
