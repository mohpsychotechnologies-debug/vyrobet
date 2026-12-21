import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildVirtualLeagueQueue,
  createVirtualGoalEvents,
  getVirtualKickoffCountdown,
  isVirtualBettingOpen,
  isVirtualLeagueFixture,
  scoreVirtualGoals,
  virtualFixtureStartTimes,
  VIRTUAL_MATCH_DURATION_MS,
  VIRTUAL_PREMATCH_WINDOW_MS,
} from '../src/shared/virtual-leagues.js';

const now = Date.parse('2026-01-01T12:00:00Z');
const fixture = (id, overrides = {}) => ({
  parent_match_id: id,
  sport_id: '1',
  sport_name: 'Soccer',
  country_name: 'England',
  competition_name: 'Premier League',
  start_time: '2026-01-02T12:00:00Z',
  ...overrides,
});

test('matches provider fixtures to their own virtual league', () => {
  assert.equal(isVirtualLeagueFixture('english', fixture('eng-1')), true);
  assert.equal(isVirtualLeagueFixture('english', fixture('spa-1', { country_name: 'Spain', competition_name: 'LaLiga' })), false);
  assert.equal(isVirtualLeagueFixture('spanish', fixture('spa-1', { country_name: 'Spain', competition_name: 'LaLiga' })), true);
});

test('fills a league queue to five with unique upcoming fixtures from that league', () => {
  const selected = [fixture('eng-1')];
  const providers = [
    fixture('eng-1'),
    fixture('eng-2'),
    fixture('spa-1', { country_name: 'Spain', competition_name: 'LaLiga' }),
    fixture('eng-past', { start_time: '2025-12-31T12:00:00Z' }),
    fixture('eng-3'),
    fixture('eng-4'),
    fixture('eng-5'),
  ];

  const queue = buildVirtualLeagueQueue(selected, providers, 'english', now);

  assert.deepEqual(queue.map((match) => match.parent_match_id), ['eng-1', 'eng-2', 'eng-3', 'eng-4', 'eng-5']);
});

test('keeps all selected fixtures after their original provider kickoffs', () => {
  const selected = Array.from({ length: 7 }, (_, index) => fixture(`eng-old-${index}`, {
    start_time: '2025-12-31T12:00:00Z',
  }));
  const queue = buildVirtualLeagueQueue(selected, [], 'english', now);
  assert.equal(queue.length, 7);
  assert.deepEqual(queue, selected);
});

test('retains cached auto-filled fixtures across queue reloads', () => {
  const cachedFixtures = Array.from({ length: 5 }, (_, index) => fixture(`cached-${index}`, {
    start_time: '2025-12-31T12:00:00Z',
  }));
  const queue = buildVirtualLeagueQueue(cachedFixtures, [], 'english', now);
  assert.equal(queue.length, 5);
  assert.deepEqual(queue, cachedFixtures);
});

test('keeps the available unique queue when fewer than five fixtures exist', () => {
  const queue = buildVirtualLeagueQueue([], [fixture('eng-1'), fixture('eng-1')], 'english', now);
  assert.deepEqual(queue.map((match) => match.parent_match_id), ['eng-1']);
});

test('starts all fixtures in a league round together', () => {
  const startTime = 100000 + VIRTUAL_PREMATCH_WINDOW_MS;
  assert.equal(VIRTUAL_MATCH_DURATION_MS, 50000);
  assert.deepEqual(virtualFixtureStartTimes(startTime, 3), [startTime, startTime, startTime]);
});

test('allows virtual betting before kickoff and closes it at kickoff', () => {
  const kickoff = 100000;
  assert.equal(isVirtualBettingOpen(kickoff, kickoff - 1), true);
  assert.equal(isVirtualBettingOpen(kickoff, kickoff), false);
  assert.equal(isVirtualBettingOpen(kickoff, kickoff + 1), false);
});

test('shows the large countdown only during the final ten seconds before kickoff', () => {
  const kickoff = 100000;
  assert.equal(getVirtualKickoffCountdown(kickoff, kickoff - 10000), 10);
  assert.equal(getVirtualKickoffCountdown(kickoff, kickoff - 1000), 1);
  assert.equal(getVirtualKickoffCountdown(kickoff, kickoff - 10001), null);
  assert.equal(getVirtualKickoffCountdown(kickoff, kickoff), null);
});

test('virtual goals update the score at their scheduled moments', () => {
  const goals = createVirtualGoalEvents(2, 1, 12345);
  assert.equal(goals.length, 3);
  assert.equal(goals[0].at <= 15000, true);
  assert.deepEqual(scoreVirtualGoals(goals, goals[0].at - 1), { home: 0, away: 0, latestGoal: null });
  assert.equal(scoreVirtualGoals(goals, goals[0].at).home + scoreVirtualGoals(goals, goals[0].at).away, 1);
  assert.deepEqual(scoreVirtualGoals(goals, 50000), { home: 2, away: 1, latestGoal: goals[2] });
});

test('scoreless virtual matches remain 0-0 through half time', () => {
  assert.deepEqual(scoreVirtualGoals([], 25000), { home: 0, away: 0, latestGoal: null });
});
