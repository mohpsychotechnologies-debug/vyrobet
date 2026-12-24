import assert from 'node:assert/strict';
import test from 'node:test';
import { fetchReferralLeaderboard, validateReferralCode } from '../src/shared/referrals.js';

function queryResult(result) {
  const query = {
    select(columns) { this.columns = columns; return this; },
    eq() { return this; },
    is() { return this; },
    not() { return this; },
    order() { return this; },
    limit() { return this; },
    then(resolve, reject) { return Promise.resolve(result).then(resolve, reject); },
  };
  return query;
}

test('loads public referral rankings without requesting private referral counts', async () => {
  let queriedReferrals = false;
  const entries = [{ rank: 1, verified_referrals: 4 }];
  const supabase = {
    rpc: async () => ({ data: entries, error: null }),
    from: () => { queriedReferrals = true; return queryResult({ count: 0, error: null }); },
  };

  assert.deepEqual(await fetchReferralLeaderboard(supabase, null), {
    entries,
    verifiedCount: 0,
    pendingCount: 0,
    ineligibleCount: 0,
    history: [],
  });
  assert.equal(queriedReferrals, false);
});

test('loads signed-in referral counts and recent history without invitee details', async () => {
  let queryCount = 0;
  let historyColumns = '';
  const history = [{ id: 8, status: 'pending', reward_amount: 10, eligibility_reason: null }];
  const supabase = {
    rpc: async () => ({ data: [], error: null }),
    from: () => ({
      select(columns) {
        queryCount += 1;
        const isHistory = String(columns).includes('created_at');
        if (isHistory) historyColumns = columns;
        return queryResult(isHistory
          ? { data: history, error: null }
          : { count: queryCount === 1 ? 3 : queryCount === 2 ? 2 : 1, error: null });
      },
    }),
  };

  assert.deepEqual(await fetchReferralLeaderboard(supabase, 'user-1'), {
    entries: [],
    verifiedCount: 3,
    pendingCount: 2,
    ineligibleCount: 1,
    history,
  });
  assert.equal(queryCount, 4);
  assert.equal(historyColumns.includes('referred_user_id'), false);
});

test('validates referral codes without exposing phone registration status', async () => {
  const validation = { valid: true };
  let rpcCall;
  const result = await validateReferralCode({
    rpc: async (...args) => {
      rpcCall = args;
      return { data: validation, error: null };
    },
  }, 'AMINA-ABC123');

  assert.deepEqual(result, validation);
  assert.deepEqual(rpcCall, ['validate_referral_code', {
    p_referral_code: 'AMINA-ABC123',
  }]);
});

test('surfaces referral eligibility RPC failures', async () => {
  const failure = new Error('RPC unavailable');
  await assert.rejects(
    validateReferralCode({ rpc: async () => ({ data: null, error: failure }) }, 'CODE'),
    failure,
  );
});

test('surfaces referral leaderboard RPC failures', async () => {
  const failure = new Error('RPC unavailable');
  await assert.rejects(
    fetchReferralLeaderboard({ rpc: async () => ({ data: null, error: failure }) }, null),
    failure,
  );
});
