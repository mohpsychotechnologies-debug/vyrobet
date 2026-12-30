function findLegResult(leg, results) {
  const legMatchId = String(
    leg?.match_id || leg?.matchId || leg?.parent_match_id || leg?.game_id || '',
  ).trim();
  if (!legMatchId) return undefined;
  return results.find((result) => (
    String(result.matchId || '').trim() === legMatchId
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
  const totalGoals = homeScore + awayScore;

  // === EXISTING MARKETS ===
  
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

  // === NEW AUTO-SETTLEMENT MARKETS ===

  // Correct Score
  if (/correct score|exact score/.test(market)) {
    const scoreMatch = /^(\d+)\s*[-:]\s*(\d+)$/.exec(outcomeCode);
    if (!scoreMatch) return null;
    return Number(scoreMatch[1]) === homeScore && Number(scoreMatch[2]) === awayScore;
  }

  // Draw No Bet
  if (/draw no bet/.test(market)) {
    if (matchOutcome === 'x') return 'void'; // Refund on draw
    const selectedWinner = outcomeCode === '1' || outcome.includes('home') ? '1' : '2';
    return selectedWinner === matchOutcome;
  }

  // Total Goals Odd/Even
  if (/odd.?even|total.*odd|total.*even/.test(market)) {
    const isOdd = totalGoals % 2 === 1;
    if (outcomeCode === 'odd') return isOdd;
    if (outcomeCode === 'even') return !isOdd;
    return null;
  }

  // Exact Total Goals
  if (/exact.*goals|total.*goals.*exact/.test(market)) {
    const exactMatch = /^(\d+)\+?$/.exec(outcomeCode);
    if (!exactMatch) return null;
    const targetGoals = Number(exactMatch[1]);
    // Handle "4+" case (4 or more)
    if (outcomeCode.includes('+')) {
      return totalGoals >= targetGoals;
    }
    return totalGoals === targetGoals;
  }

  // Half Time Result (1X2 at HT)
  if (/half.?time.*result|ht.*result|1st half.*winner/.test(market) && result.htScore) {
    const htHome = Number(result.htScore[0]);
    const htAway = Number(result.htScore[1]);
    if (!Number.isInteger(htHome) || !Number.isInteger(htAway)) return null;
    const htOutcome = htHome > htAway ? '1' : htHome < htAway ? '2' : 'x';
    const selectedHT = outcomeCode === '1' || outcome.includes('home') ? '1' 
      : outcomeCode === '2' || outcome.includes('away') ? '2' 
      : 'x';
    return selectedHT === htOutcome;
  }

  // Half Time/Full Time
  if (/half.?time.*full.?time|ht.*ft/.test(market) && result.htScore) {
    const htHome = Number(result.htScore[0]);
    const htAway = Number(result.htScore[1]);
    if (!Number.isInteger(htHome) || !Number.isInteger(htAway)) return null;
    const htOutcome = htHome > htAway ? '1' : htHome < htAway ? '2' : 'x';
    // Parse outcome like "1/X", "X/2", "1/1", etc.
    const htftMatch = /^([1x2])\s*[\/\-]\s*([1x2])$/i.exec(outcomeCode);
    if (!htftMatch) return null;
    return htftMatch[1].toLowerCase() === htOutcome && htftMatch[2].toLowerCase() === matchOutcome;
  }

  // Half Time Over/Under
  if (/half.?time.*over|half.?time.*under|ht.*over|ht.*under|1st half.*over|1st half.*under/.test(market) && result.htScore) {
    const selection = /^(over|under)\s+(\d+(?:\.\d+)?)$/.exec(outcomeCode);
    if (!selection) return null;
    const htHome = Number(result.htScore[0]);
    const htAway = Number(result.htScore[1]);
    if (!Number.isInteger(htHome) || !Number.isInteger(htAway)) return null;
    const htTotal = htHome + htAway;
    const line = Number(selection[2]);
    if (htTotal === line) return 'void';
    return selection[1] === 'over' ? htTotal > line : htTotal < line;
  }

  // Second Half Winner
  if (/2nd half.*winner|second half.*result/.test(market) && result.htScore) {
    const htHome = Number(result.htScore[0]);
    const htAway = Number(result.htScore[1]);
    if (!Number.isInteger(htHome) || !Number.isInteger(htAway)) return null;
    const secondHalfHome = homeScore - htHome;
    const secondHalfAway = awayScore - htAway;
    const shOutcome = secondHalfHome > secondHalfAway ? '1' 
      : secondHalfHome < secondHalfAway ? '2' 
      : 'x';
    const selectedSH = outcomeCode === '1' || outcome.includes('home') ? '1'
      : outcomeCode === '2' || outcome.includes('away') ? '2'
      : 'x';
    return selectedSH === shOutcome;
  }

  // Highest Scoring Half
  if (/highest scoring half/.test(market) && result.htScore) {
    const htHome = Number(result.htScore[0]);
    const htAway = Number(result.htScore[1]);
    if (!Number.isInteger(htHome) || !Number.isInteger(htAway)) return null;
    const firstHalfGoals = htHome + htAway;
    const secondHalfGoals = (homeScore - htHome) + (awayScore - htAway);
    const highest = firstHalfGoals > secondHalfGoals ? '1st'
      : secondHalfGoals > firstHalfGoals ? '2nd'
      : 'equal';
    if (outcomeCode.includes('1st') || outcomeCode.includes('first')) return highest === '1st';
    if (outcomeCode.includes('2nd') || outcomeCode.includes('second')) return highest === '2nd';
    if (outcomeCode.includes('equal') || outcomeCode.includes('same')) return highest === 'equal';
    return null;
  }

  // Team to Score First/Last (requires goal times)
  if (/first.*goal|to score first/.test(market) && result.goalTimes) {
    const firstGoal = result.goalTimes[0]; // {team: '1' or '2', time: 'XX'}
    if (!firstGoal) return homeScore === 0 && awayScore === 0 ? 'void' : null;
    const selectedTeam = outcomeCode === '1' || outcome.includes('home') ? '1' : '2';
    return selectedTeam === firstGoal.team;
  }

  if (/last.*goal|to score last/.test(market) && result.goalTimes) {
    const lastGoal = result.goalTimes[result.goalTimes.length - 1];
    if (!lastGoal) return homeScore === 0 && awayScore === 0 ? 'void' : null;
    const selectedTeam = outcomeCode === '1' || outcome.includes('home') ? '1' : '2';
    return selectedTeam === lastGoal.team;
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
