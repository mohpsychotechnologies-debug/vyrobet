import assert from 'node:assert/strict';
import test from 'node:test';
import { fetchReferralLeaderboard } from '../src/shared/referrals.js';

function countQuery(result) {
  const query = {
    select() { return this; },
    eq() { return this; },
    then(resolve, reject) { return Promise.resolve(result).then(resolve, reject); },
  };
  return query;
}

test('loads public referral rankings without requesting private referral counts', async () => {
  let queriedReferrals = false;
  const entries = [{ rank: 1, verified_referrals: 4 }];
  const supabase = {
    rpc: async () => ({ data: entries, error: null }),
    from: () => { queriedReferrals = true; return countQuery({ count: 0, error: null }); },
  };

  assert.deepEqual(await fetchReferralLeaderboard(supabase, null), {
    entries,
    verifiedCount: 0,
    pendingCount: 0,
  });
  assert.equal(queriedReferrals, false);
});

test('loads the signed-in user’s verified and pending referral counts', async () => {
  let queryCount = 0;
  const supabase = {
    rpc: async () => ({ data: [], error: null }),
    from: () => {
      queryCount += 1;
      return countQuery({ count: queryCount === 1 ? 3 : 2, error: null });
    },
  };

  assert.deepEqual(await fetchReferralLeaderboard(supabase, 'user-1'), {
    entries: [],
    verifiedCount: 3,
    pendingCount: 2,
  });
});

test('surfaces referral leaderboard RPC failures', async () => {
  const failure = new Error('RPC unavailable');
  await assert.rejects(
    fetchReferralLeaderboard({ rpc: async () => ({ data: null, error: failure }) }, null),
    failure,
  );
});
