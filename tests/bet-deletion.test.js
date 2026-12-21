import assert from 'node:assert/strict';
import test from 'node:test';
import { hasStartedBetFixture } from '../src/shared/bet-deletion.js';

test('locks a pending accumulator as soon as any fixture has started', () => {
  const now = Date.parse('2026-12-21T15:00:00Z');
  const bet = {
    bet_legs: [
      { start_time: '2026-12-21 17:59:00' },
      { start_time: '2026-12-21T18:30:00+03:00' },
    ],
  };

  assert.equal(hasStartedBetFixture(bet, now), true);
});

test('allows deletion only while all known fixtures are upcoming', () => {
  const now = Date.parse('2026-12-21T15:00:00Z');
  const bet = { bet_legs: [{ start_time: '2026-12-21 18:30:00' }] };

  assert.equal(hasStartedBetFixture(bet, now), false);
  assert.equal(hasStartedBetFixture({ bet_legs: [{ start_time: 'invalid' }] }, now), true);
});
