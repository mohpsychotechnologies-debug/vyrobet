function parseFixtureStartTime(value) {
  const startTime = String(value || '').trim();
  if (!startTime) return null;
  const normalized = startTime.replace(' ', 'T');
  const hasTimeZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized);
  const timestamp = Date.parse(hasTimeZone ? normalized : `${normalized}+03:00`);
  return Number.isFinite(timestamp) ? timestamp : null;
}

export function hasStartedBetFixture(bet, now = Date.now()) {
  const legs = Array.isArray(bet?.bet_legs) ? bet.bet_legs : [];
  return legs.some((leg) => {
    if (!leg?.start_time) return false;
    const kickoff = parseFixtureStartTime(leg.start_time);
    return kickoff === null || kickoff <= now;
  });
}
