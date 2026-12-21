import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateSportsbookBet } from '../supabase/functions/settle-sportsbook-bets/settlement.js';

function makeLeg(overrides = {}) {
  return {
    category: 'Sportsbook',
    match_id: 'match-1',
    sport_id: '1',
    home_team: 'Home',
    away_team: 'Away',
    market: '1X2',
    outcome_key: '1',
    odds: 2,
    ...overrides,
  };
}

function makeResult(overrides = {}) {
  return {
    matchId: 'match-1',
    sportId: '1',
    homeScore: 2,
    awayScore: 0,
    score: '2:0',
    ...overrides,
  };
}

test('evaluates a winning sportsbook accumulator', () => {
  const result = evaluateSportsbookBet({
    bet_legs: [makeLeg(), makeLeg({ match_id: 'match-2', odds: 1.5 })],
  }, [makeResult(), makeResult({ matchId: 'match-2' })]);

  assert.equal(result.status, 'Won');
  assert.equal(result.payoutOdds, 3);
});

test('marks an accumulator lost when a supported selection loses', () => {
  const result = evaluateSportsbookBet({
    bet_legs: [makeLeg({ outcome_key: '2' })],
  }, [makeResult()]);

  assert.equal(result.status, 'Lost');
});

test('excludes a void total from accumulator payout odds', () => {
  const result = evaluateSportsbookBet({
    bet_legs: [
      makeLeg({ market: 'Over/Under', outcome_key: 'Over 2.0', odds: 1.8 }),
      makeLeg({ match_id: 'match-2', odds: 2.4 }),
    ],
  }, [
    makeResult({ homeScore: 1, awayScore: 1 }),
    makeResult({ matchId: 'match-2' }),
  ]);

  assert.equal(result.status, 'Won');
  assert.equal(result.payoutOdds, 2.4);
});

test('refunds an accumulator when every selection is void', () => {
  const result = evaluateSportsbookBet({
    bet_legs: [
      makeLeg({ market: 'Over/Under', outcome_key: 'Over 2.0' }),
    ],
  }, [makeResult({ homeScore: 1, awayScore: 1 })]);

  assert.equal(result.status, 'Cancelled');
});

test('leaves unsupported markets unsettled', () => {
  const result = evaluateSportsbookBet({
    bet_legs: [makeLeg({ market: 'Correct Score', outcome_key: '2-0' })],
  }, [makeResult()]);

  assert.equal(result, null);
});

test('does not match the same fixture id from a different sport', () => {
  const result = evaluateSportsbookBet({
    bet_legs: [makeLeg({ sport_id: '2' })],
  }, [makeResult()]);

  assert.equal(result, null);
});

test('settles SRL bets from provider-confirmed final results', () => {
  const result = evaluateSportsbookBet({
    category: 'SRL',
    bet_legs: [makeLeg({ category: 'SRL', sport_id: '1' })],
  }, [makeResult()]);

  assert.equal(result.status, 'Won');
  assert.equal(result.payoutOdds, 2);
});

test('settles accumulators containing sportsbook and SRL selections', () => {
  const result = evaluateSportsbookBet({
    category: 'SRL',
    bet_legs: [
      makeLeg({ category: 'Sportsbook' }),
      makeLeg({ category: 'SRL', match_id: 'match-2', odds: 1.5 }),
    ],
  }, [makeResult(), makeResult({ matchId: 'match-2' })]);

  assert.equal(result.status, 'Won');
  assert.equal(result.payoutOdds, 3);
});

test('does not settle preview selections through the SRL settlement job', () => {
  const result = evaluateSportsbookBet({
    category: 'SRL',
    bet_legs: [makeLeg({ category: 'Virtuals' })],
  }, [makeResult()]);

  assert.equal(result, null);
});
