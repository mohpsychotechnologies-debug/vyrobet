function isActive(value) {
  return value === 1 || value === '1' || value === true;
}

function isFinished(fixture) {
  const status = `${fixture.status || ''} ${fixture.status_desc || ''} ${fixture.status_short || ''}`;
  return /\b(?:ft|full\s*time|finished|final|ended)\b/i.test(status);
}

function fail(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  throw error;
}

export function validateRegistrationBonusProviderLegs(legs, fixtures) {
  if (!Array.isArray(legs) || legs.length < 5) {
    fail('A bonus bet needs at least five different sportsbook fixtures.');
  }
  const fixtureIds = legs.map((leg) => String(leg?.match_id || '').trim());
  if (fixtureIds.some((id) => !id) || new Set(fixtureIds).size < 5) {
    fail('A bonus bet needs at least five different sportsbook fixtures.');
  }

  return legs.map((leg) => {
    if (leg?.category !== 'Sportsbook') {
      fail('Registration bonus is only valid on sportsbook bets.');
    }

    const fixture = fixtures.find((item) => (
      String(item?.parent_match_id || item?.game_id || '') === String(leg.match_id)
    ));
    if (!fixture) {
      fail('A selected fixture is no longer available. Refresh your bet slip.', 409);
    }
    if ((fixture.sport_id && String(fixture.sport_id) !== String(leg.sport_id))
      || (fixture.competition_id && String(fixture.competition_id) !== String(leg.competition_id))) {
      fail('A selected fixture is no longer available. Refresh your bet slip.', 409);
    }
    const fixtureDay = String(fixture.start_time || '').slice(0, 10);
    const selectedDay = String(leg.start_time || '').slice(0, 10);
    if (fixtureDay && selectedDay && fixtureDay !== selectedDay) {
      fail('A selected fixture is no longer available. Refresh your bet slip.', 409);
    }
    if (isFinished(fixture)) {
      fail('A selected fixture has finished. Remove it and refresh your bet slip.', 409);
    }

    const market = (Array.isArray(fixture.markets) ? fixture.markets : []).find((item) => (
      String(item?.odd_type || 'Match odds').trim().toLowerCase() === String(leg.market || '').trim().toLowerCase()
      && String(item?.specifiers || '') === String(leg.market_specifiers || '')
    ));
    if (!market || (market.status !== undefined && !isActive(market.status))) {
      fail('A selected market is no longer available. Refresh your bet slip.', 409);
    }

    const outcome = (Array.isArray(market.outcomes) ? market.outcomes : []).find((item) => (
      String(item?.outcome_id || item?.outcome_key || item?.outcome_name || '')
      === String(leg.outcome_id || '')
    ));
    if (!outcome || !isActive(outcome.active ?? outcome.status)) {
      fail('A selected outcome is no longer available. Refresh your bet slip.', 409);
    }

    const odds = Number(outcome.odd_value);
    const submittedOdds = Number(leg.odds);
    if (!Number.isFinite(odds) || odds < 2) {
      fail('Every bonus selection must have current odds of 2.00 or higher.');
    }
    if (!Number.isFinite(submittedOdds) || Math.abs(odds - submittedOdds) > 0.000001) {
      fail('Odds have changed. Refresh your bet slip before placing the bet.', 409);
    }

    const matchId = String(fixture.parent_match_id || fixture.game_id);
    return {
      match_id: matchId,
      home_team: String(fixture.home_team || leg.home_team || ''),
      away_team: String(fixture.away_team || leg.away_team || ''),
      sport_id: String(fixture.sport_id || leg.sport_id || ''),
      sport_name: String(fixture.sport_name || leg.sport_name || ''),
      competition_id: String(fixture.competition_id || leg.competition_id || ''),
      competition_name: String(fixture.competition_name || leg.competition_name || ''),
      start_time: String(fixture.start_time || leg.start_time || ''),
      market: String(market.odd_type || 'Match odds'),
      market_specifiers: String(market.specifiers || ''),
      market_subtype_id: String(market.sub_type_id || leg.market_subtype_id || ''),
      outcome_id: String(outcome.outcome_id || outcome.outcome_key || outcome.outcome_name || ''),
      outcome_key: String(outcome.outcome_key || outcome.outcome_name || ''),
      selection: String(outcome.outcome_name || outcome.outcome_key || leg.selection || ''),
      odds,
      category: 'Sportsbook',
    };
  });
}
