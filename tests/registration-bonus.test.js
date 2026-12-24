import test from 'node:test';
import assert from 'node:assert/strict';
import { getRegistrationBonusEligibility } from '../src/public/registration-bonus.js';
import { validateRegistrationBonusProviderLegs } from '../src/shared/registration-bonus-provider.js';

const qualifyingPicks = Array.from({ length: 5 }, (_, index) => ({
  category: 'Sportsbook',
  matchId: `fixture-${index + 1}`,
  odds: 2,
}));

test('allows five distinct sportsbook fixtures when every selection is at least 2.00', () => {
  assert.deepEqual(getRegistrationBonusEligibility(qualifyingPicks), { eligible: true, reason: '' });
});

test('requires five distinct fixtures', () => {
  assert.equal(getRegistrationBonusEligibility(qualifyingPicks.slice(0, 4)).eligible, false);
  assert.equal(getRegistrationBonusEligibility([...qualifyingPicks, { ...qualifyingPicks[0] }]).eligible, true);
  assert.equal(getRegistrationBonusEligibility(qualifyingPicks.map((pick) => ({ ...pick, matchId: 'same' }))).eligible, false);
});

test('rejects a selection below 2.00 or from a non-sportsbook category', () => {
  assert.equal(getRegistrationBonusEligibility(qualifyingPicks.map((pick, index) => index === 4 ? { ...pick, odds: 1.99 } : pick)).eligible, false);
  assert.equal(getRegistrationBonusEligibility(qualifyingPicks.map((pick, index) => index === 4 ? { ...pick, category: 'SRL' } : pick)).eligible, false);
});

test('rejects invalid fixture IDs and invalid odds', () => {
  assert.equal(getRegistrationBonusEligibility(qualifyingPicks.map((pick, index) => index === 4 ? { ...pick, matchId: '' } : pick)).eligible, false);
  assert.equal(getRegistrationBonusEligibility(qualifyingPicks.map((pick, index) => index === 4 ? { ...pick, odds: NaN } : pick)).eligible, false);
});

const providerLegs = Array.from({ length: 5 }, (_, index) => ({
  category: 'Sportsbook',
  match_id: `fixture-${index + 1}`,
  sport_id: '1',
  competition_id: '100',
  start_time: '2030-01-01 12:00:00',
  market: 'Match odds',
  market_specifiers: '',
  outcome_id: `outcome-${index + 1}`,
  selection: `Selection ${index + 1}`,
  odds: 2.1,
}));

const providerFixtures = providerLegs.map((leg, index) => ({
  parent_match_id: leg.match_id,
  sport_id: leg.sport_id,
  competition_id: leg.competition_id,
  home_team: `Home ${index + 1}`,
  away_team: `Away ${index + 1}`,
  start_time: leg.start_time,
  markets: [{
    odd_type: 'Match odds',
    specifiers: '',
    status: '1',
    outcomes: [{
      outcome_id: leg.outcome_id,
      outcome_key: `key-${index + 1}`,
      outcome_name: `Selection ${index + 1}`,
      active: 1,
      odd_value: 2.1,
    }],
  }],
}));

test('accepts current provider odds and returns provider-backed bet legs', () => {
  const verified = validateRegistrationBonusProviderLegs(providerLegs, providerFixtures);
  assert.equal(verified.length, 5);
  assert.equal(verified[0].home_team, 'Home 1');
  assert.equal(verified[0].odds, 2.1);
});

test('preserves the provider subtype for additional-market bonus selections', () => {
  const legs = providerLegs.map((leg, index) => index === 0
    ? { ...leg, market: 'Correct score', market_subtype_id: '45', outcome_id: 'correct-score' }
    : leg);
  const fixtures = providerFixtures.map((fixture, index) => index === 0
    ? {
      ...fixture,
      markets: [{
        sub_type_id: '45',
        odd_type: 'Correct score',
        specifiers: '',
        status: '1',
        outcomes: [{
          outcome_id: 'correct-score',
          outcome_key: '1:0',
          outcome_name: '1:0',
          active: 1,
          odd_value: 2.1,
        }],
      }],
    }
    : fixture);
  const verified = validateRegistrationBonusProviderLegs(legs, fixtures);
  assert.equal(verified[0].market, 'Correct score');
  assert.equal(verified[0].market_subtype_id, '45');
});

test('accepts provider outcome status when the active flag is omitted', () => {
  const fixtures = providerFixtures.map((fixture, index) => {
    if (index !== 0) return fixture;
    const outcome = { ...fixture.markets[0].outcomes[0], status: '1' };
    delete outcome.active;
    return {
      ...fixture,
      markets: [{ ...fixture.markets[0], outcomes: [outcome] }],
    };
  });
  const verified = validateRegistrationBonusProviderLegs(providerLegs, fixtures);
  assert.equal(verified[0].odds, 2.1);
});

test('rejects stale odds, missing fixtures, and inactive selections', () => {
  assert.throws(
    () => validateRegistrationBonusProviderLegs(
      providerLegs.map((leg, index) => index === 0 ? { ...leg, odds: 2.2 } : leg),
      providerFixtures,
    ),
    /Odds have changed/,
  );
  assert.throws(
    () => validateRegistrationBonusProviderLegs(providerLegs, providerFixtures.slice(1)),
    /fixture is no longer available/,
  );
  const wrongDay = providerFixtures.map((fixture, index) => index === 0
    ? { ...fixture, start_time: '2030-01-02 12:00:00' }
    : fixture);
  assert.throws(
    () => validateRegistrationBonusProviderLegs(providerLegs, wrongDay),
    /fixture is no longer available/,
  );
  const inactive = providerFixtures.map((fixture, index) => index === 0
    ? { ...fixture, markets: [{ ...fixture.markets[0], outcomes: [{ ...fixture.markets[0].outcomes[0], active: 0 }] }] }
    : fixture);
  assert.throws(
    () => validateRegistrationBonusProviderLegs(providerLegs, inactive),
    /outcome is no longer available/,
  );
});

test('rejects inactive markets and provider odds below 2.00', () => {
  const inactiveMarket = providerFixtures.map((fixture, index) => index === 0
    ? { ...fixture, markets: [{ ...fixture.markets[0], status: '0' }] }
    : fixture);
  assert.throws(
    () => validateRegistrationBonusProviderLegs(providerLegs, inactiveMarket),
    /market is no longer available/,
  );

  const lowOdds = providerFixtures.map((fixture, index) => index === 0
    ? {
      ...fixture,
      markets: [{
        ...fixture.markets[0],
        outcomes: [{ ...fixture.markets[0].outcomes[0], odd_value: 1.99 }],
      }],
    }
    : fixture);
  assert.throws(
    () => validateRegistrationBonusProviderLegs(providerLegs, lowOdds),
    /current odds of 2.00 or higher/,
  );
});
