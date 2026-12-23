function findLegResult(leg, results) {
  return results.find((result) => (
    result.matchId === String(leg.match_id)
    && (!leg.sport_id || !result.sportId || result.sportId === String(leg.sport_id))
  ));
}

function getLegOutcome(leg, result) {
  const homeScore = Number(result.homeScore);
  const awayScore = Number(result.awayScore);
  if (!Number.isInteger(homeScore) || !Number.isInteger(awayScore)) return null;

  const market = String(leg.market || '').toLowerCase();
  const outcome = String(leg.outcome_key || leg.selection || '').trim().toLowerCase();
  const outcomeCode = outcome === 'draw' ? 'x'
    : outcome === 'home' ? '1'
      : outcome === 'away' ? '2'
        : outcome;
  const matchOutcome = homeScore > awayScore ? '1' : homeScore < awayScore ? '2' : 'x';

  if (/1x2|match odds|match winner|full.?time result/.test(market)) {
    const selectedOutcome = outcomeCode === '1' || outcome === String(leg.home_team || '').toLowerCase()
      ? '1'
      : outcomeCode === '2' || outcome === String(leg.away_team || '').toLowerCase()
        ? '2'
        : outcomeCode === 'x' ? 'x' : '';
    return selectedOutcome ? selectedOutcome === matchOutcome : null;
  }

  if (/double chance/.test(market)) {
    const picks = outcomeCode.split(/\s+or\s+/);
    const compactPicks = outcomeCode.replace(/[^1x2]/g, '');
    const selectedOutcomes = picks.length === 2
      ? picks
      : ['1x', 'x1', '12', '21', 'x2', '2x'].includes(compactPicks)
        ? compactPicks.split('')
        : [];
    if (selectedOutcomes.length !== 2 || selectedOutcomes.some((pick) => !['1', 'x', '2'].includes(pick))) {
      return null;
    }
    return selectedOutcomes.includes(matchOutcome);
  }

  if (/over.?under|total goals|total points|total runs/.test(market)) {
    const selection = /^(over|under)\s+(\d+(?:\.\d+)?)$/.exec(outcomeCode);
    if (!selection) return null;
    const total = homeScore + awayScore;
    const line = Number(selection[2]);
    if (total === line) return 'void';
    return selection[1] === 'over' ? total > line : total < line;
  }

  if (/gg\/ng|both teams.*score/.test(market)) {
    const bothScored = homeScore > 0 && awayScore > 0;
    if (outcomeCode === 'yes' || outcomeCode === 'gg') return bothScored;
    if (outcomeCode === 'no' || outcomeCode === 'ng') return !bothScored;
  }

  return null;
}

export function evaluateSportsbookBet(bet, results) {
  const legs = bet?.bet_legs;
  const category = bet?.category || 'Sportsbook';
  
  // Handle Jackpots separately
  if (category === 'Jackpots') {
    return evaluateJackpotBet(bet, results);
  }
  
  if (!['Sportsbook', 'SRL'].includes(category)
    || !Array.isArray(legs)
    || legs.length === 0
    || legs.some((leg) => !['Sportsbook', 'SRL'].includes(leg.category)
      || (category === 'Sportsbook' && leg.category !== 'Sportsbook'))) {
    return null;
  }

  let payoutOdds = 1;
  let hasPricedLeg = false;
  let hasLostLeg = false;
  const resultDescriptions = [];

  for (const leg of legs) {
    const odds = Number(leg.odds);
    if (!Number.isFinite(odds) || odds <= 0) return null;
    const result = findLegResult(leg, results);
    if (!result) return null;
    const outcome = getLegOutcome(leg, result);
    if (outcome === null) return null;

    resultDescriptions.push(`${leg.home_team} ${result.score} ${leg.away_team}`);
    if (outcome === 'void') continue;
    hasPricedLeg = true;
    if (outcome === false) {
      hasLostLeg = true;
    } else {
      payoutOdds *= odds;
      if (!Number.isFinite(payoutOdds)) return null;
    }
  }

  return {
    status: !hasPricedLeg ? 'Cancelled' : hasLostLeg ? 'Lost' : 'Won',
    result: resultDescriptions.join(' | '),
    payoutOdds: hasPricedLeg && !hasLostLeg ? payoutOdds : 1,
  };
}

function evaluateJackpotBet(bet, results) {
  const legs = bet?.bet_legs;
  const predictions = bet?.predictions;
  
  if (!Array.isArray(legs) || !Array.isArray(predictions) || legs.length !== predictions.length || legs.length === 0) {
    return null;
  }

  let correctPredictions = 0;
  const resultDescriptions = [];

  for (let i = 0; i < legs.length; i++) {
    const leg = legs[i];
    const prediction = String(predictions[i] || '').trim();
    
    const result = findLegResult(leg, results);
    if (!result) return null; // Not all results available yet

    const homeScore = Number(result.homeScore);
    const awayScore = Number(result.awayScore);
    if (!Number.isInteger(homeScore) || !Number.isInteger(awayScore)) return null;

    const matchOutcome = homeScore > awayScore ? '1' : homeScore < awayScore ? '2' : 'X';
    const isCorrect = prediction === matchOutcome;
    
    if (isCorrect) correctPredictions++;
    resultDescriptions.push(`${leg.home_team} ${result.score} ${leg.away_team} (${matchOutcome})`);
  }

  // Calculate payout based on correct predictions
  // Jackpot payout is typically fixed based on the stake, not odds
  const totalGames = legs.length;
  const payoutOdds = correctPredictions === totalGames ? 1 : 1; // Will use stake for payout calculation
  
  return {
    status: correctPredictions === totalGames ? 'Won' : 'Lost',
    result: `${correctPredictions}/${totalGames} correct | ${resultDescriptions.join(' | ')}`,
    payoutOdds: 1, // Jackpots use fixed prize pools, not odds-based payouts
  };
}
  };
}
