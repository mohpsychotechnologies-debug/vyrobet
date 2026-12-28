export const REGISTRATION_BONUS_MIN_FIXTURES = 5;
export const REGISTRATION_BONUS_MIN_ODDS = 2;

export function getRegistrationBonusEligibility(picks) {
  if (!Array.isArray(picks) || picks.length === 0) {
    return { eligible: false, reason: 'Add at least five sportsbook fixtures.' };
  }
  if (picks.some((pick) => pick.category !== 'Sportsbook')) {
    return { eligible: false, reason: 'Bonus bets are limited to sportsbook fixtures.' };
  }
  const fixtureIds = picks.map((pick) => String(pick.matchId ?? pick.match_id ?? '').trim());
  if (fixtureIds.some((id) => !id)) {
    return { eligible: false, reason: 'Each selection must belong to a sportsbook fixture.' };
  }
  if (new Set(fixtureIds).size < REGISTRATION_BONUS_MIN_FIXTURES) {
    return { eligible: false, reason: 'Choose at least five different sportsbook fixtures.' };
  }
  if (picks.some((pick) => !Number.isFinite(Number(pick.odds)) || Number(pick.odds) < REGISTRATION_BONUS_MIN_ODDS)) {
    return { eligible: false, reason: 'Every selection must have odds of 2.00 or higher.' };
  }
  return { eligible: true, reason: '' };
}
