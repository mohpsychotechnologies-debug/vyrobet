export const MIN_UPCOMING_VIRTUAL_FIXTURES = 5;
export const MAX_VIRTUAL_FIXTURES = 10;
export const VIRTUAL_MATCH_DURATION_MS = 50000;
export const VIRTUAL_PREMATCH_WINDOW_MS = 30000;
export const VIRTUAL_KICKOFF_COUNTDOWN_MS = 10000;

export function isSoccerFixture(match) {
  return String(match?.sport_name || '').toLowerCase() === 'soccer'
    || String(match?.sport_id || '').toLowerCase() === 'soccer'
    || String(match?.sport_id || '') === '1';
}

export function isVirtualLeagueFixture(category, match) {
  if (!isSoccerFixture(match)) return false;
  const country = String(match.country_name || '').toLowerCase();
  const competition = String(match.competition_name || '');
  const filters = {
    english: () => country === 'england' && /^Premier League$/i.test(competition),
    spanish: () => country === 'spain' && /^LaLiga$/i.test(competition),
    kenyan: () => country === 'kenya' && /^Premier League$/i.test(competition),
    italian: () => country === 'italy' && /^Serie A$/i.test(competition),
    champions: () => /Champions League/i.test(competition) && !/SRL/i.test(competition),
  };
  return filters[category]?.() || false;
}

export function virtualFixtureId(match) {
  return String(match.parent_match_id || match.game_id || match.id || '');
}

function kickoffTime(match) {
  return Date.parse(String(match.start_time || '').replace(' ', 'T'));
}

export function buildVirtualLeagueQueue(selectedFixtures, providerFixtures, category, now = Date.now(), cycle = 0) {
  const queue = [];
  const seenIds = new Set();
  const append = (match) => {
    if (!match || typeof match !== 'object') return;
    const id = virtualFixtureId(match);
    if (id && seenIds.has(id)) return;
    if (id) seenIds.add(id);
    queue.push(match);
  };

  (Array.isArray(selectedFixtures) ? selectedFixtures : []).forEach(append);
  if (queue.length < MIN_UPCOMING_VIRTUAL_FIXTURES) {
    const upcoming = (Array.isArray(providerFixtures) ? providerFixtures : [])
      .filter((match) => {
        const start = kickoffTime(match);
        return isVirtualLeagueFixture(category, match) && Number.isFinite(start) && start > now;
      })
      .sort((left, right) => kickoffTime(left) - kickoffTime(right));

    // Shuffle with a cycle-based seed so each round has a different fixture order
    const shuffled = [...upcoming];
    let seed = (cycle * 2654435761 + 1013904223) >>> 0;
    const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    shuffled.forEach((match) => {
      if (queue.length < MIN_UPCOMING_VIRTUAL_FIXTURES && queue.length < MAX_VIRTUAL_FIXTURES) append(match);
    });
  }
  return queue.slice(0, MAX_VIRTUAL_FIXTURES);
}

export function virtualFixtureStartTimes(cycleStart, fixtureCount) {
  return Array.from({ length: Math.max(0, fixtureCount) }, () => cycleStart);
}

export function isVirtualBettingOpen(startedAt, now = Date.now()) {
  return Number.isFinite(startedAt) && now < startedAt;
}

export function createVirtualGoalEvents(homeGoals, awayGoals, seed) {
  const homeCount = Math.max(0, Math.floor(Number(homeGoals) || 0));
  const awayCount = Math.max(0, Math.floor(Number(awayGoals) || 0));
  const scorers = [
    ...Array(homeCount).fill('home'),
    ...Array(awayCount).fill('away'),
  ];
  let state = (Number(seed) >>> 0) || 0x9e3779b9;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let index = scorers.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [scorers[index], scorers[swapIndex]] = [scorers[swapIndex], scorers[index]];
  }

  const usedTimes = new Set();
  return scorers.map((team, index) => {
    const half = index === 0 ? 0 : Math.floor(random() * 2);
    const halfStart = half * 25000;
    let offsetSeconds = 3 + Math.floor(random() * (index === 0 ? 12 : 20));
    let at = halfStart + offsetSeconds * 1000;
    while (usedTimes.has(at)) {
      offsetSeconds = offsetSeconds === 22 ? 3 : offsetSeconds + 1;
      at = halfStart + offsetSeconds * 1000;
    }
    usedTimes.add(at);
    return { team, at };
  }).sort((left, right) => left.at - right.at);
}

export function scoreVirtualGoals(goalEvents, elapsed) {
  const scored = (Array.isArray(goalEvents) ? goalEvents : [])
    .filter((goal) => goal && Number.isFinite(goal.at) && goal.at <= elapsed);
  return {
    home: scored.filter((goal) => goal.team === 'home').length,
    away: scored.filter((goal) => goal.team === 'away').length,
    latestGoal: scored[scored.length - 1] || null,
  };
}

export function getVirtualKickoffCountdown(startedAt, now = Date.now()) {
  const remaining = startedAt - now;
  return remaining > 0 && remaining <= VIRTUAL_KICKOFF_COUNTDOWN_MS
    ? Math.ceil(remaining / 1000)
    : null;
}

/**
 * Generate additional betting markets for virtual league fixtures
 * Returns GG/NG (Both Teams to Score), Over/Under 1.5, and Over/Under 2.5 markets
 */
export function generateVirtualAdditionalMarkets(match, seed = 0) {
  if (!match) return [];
  
  // Use match details to create a deterministic seed for odds generation
  const matchId = String(match.parent_match_id || match.game_id || match.id || '');
  const baseSeed = seed + matchId.split('').reduce((sum, char) => sum + char.charCodeAt(0), 0);
  
  // Seeded random number generator
  let state = (baseSeed >>> 0) || 0x9e3779b9;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  
  // Extract 1X2 odds to understand match expectations
  const matchOddsMarket = (match.markets || []).find((m) => 
    /1\s*x\s*2|match\s*odds/i.test(String(m.odd_type || ''))
  );
  
  let homeOdds = 2.5, drawOdds = 3.2, awayOdds = 2.8;
  if (matchOddsMarket && Array.isArray(matchOddsMarket.outcomes)) {
    const outcomes = matchOddsMarket.outcomes;
    homeOdds = Number(outcomes.find((o) => /^1$|home/i.test(String(o.outcome_key)))?.odd_value) || homeOdds;
    drawOdds = Number(outcomes.find((o) => /^x$|draw/i.test(String(o.outcome_key)))?.odd_value) || drawOdds;
    awayOdds = Number(outcomes.find((o) => /^2$|away/i.test(String(o.outcome_key)))?.odd_value) || awayOdds;
  }
  
  // Calculate expected goals based on 1X2 odds (lower odds = more likely to score)
  const homeStrength = 1 / homeOdds;
  const awayStrength = 1 / awayOdds;
  const totalStrength = homeStrength + awayStrength;
  const avgGoals = 2.5 + (random() * 0.4 - 0.2); // Average 2.3-2.7 goals
  
  // Generate realistic odds for additional markets
  const markets = [];
  
  // Both Teams to Score (GG/NG)
  const bothScoreProbability = 0.5 + (Math.min(homeStrength, awayStrength) / totalStrength) * 0.3;
  const ggOdds = Math.max(1.3, Math.min(2.5, 1 / bothScoreProbability));
  const ngOdds = Math.max(1.3, Math.min(3.5, 1 / (1 - bothScoreProbability)));
  
  markets.push({
    sub_type_id: 'virtual_ggng',
    odd_type: 'Both Teams to Score',
    specifiers: '',
    outcomes: [
      { outcome_id: 'gg', outcome_key: 'Yes', outcome_name: 'Yes (GG)', odd_value: ggOdds.toFixed(2) },
      { outcome_id: 'ng', outcome_key: 'No', outcome_name: 'No (NG)', odd_value: ngOdds.toFixed(2) },
    ],
  });
  
  // Over/Under 1.5 Goals
  const over15Probability = avgGoals > 1.5 ? 0.65 + (random() * 0.15) : 0.45 + (random() * 0.15);
  const over15Odds = Math.max(1.15, Math.min(2.0, 1 / over15Probability));
  const under15Odds = Math.max(1.8, Math.min(5.0, 1 / (1 - over15Probability)));
  
  markets.push({
    sub_type_id: 'virtual_ou15',
    odd_type: 'Over/Under',
    specifiers: 'total=1.5',
    outcomes: [
      { outcome_id: 'over_15', outcome_key: 'Over', outcome_name: 'Over 1.5', odd_value: over15Odds.toFixed(2) },
      { outcome_id: 'under_15', outcome_key: 'Under', outcome_name: 'Under 1.5', odd_value: under15Odds.toFixed(2) },
    ],
  });
  
  // Over/Under 2.5 Goals
  const over25Probability = avgGoals > 2.5 ? 0.52 + (random() * 0.1) : 0.42 + (random() * 0.1);
  const over25Odds = Math.max(1.4, Math.min(2.8, 1 / over25Probability));
  const under25Odds = Math.max(1.3, Math.min(2.5, 1 / (1 - over25Probability)));
  
  markets.push({
    sub_type_id: 'virtual_ou25',
    odd_type: 'Over/Under',
    specifiers: 'total=2.5',
    outcomes: [
      { outcome_id: 'over_25', outcome_key: 'Over', outcome_name: 'Over 2.5', odd_value: over25Odds.toFixed(2) },
      { outcome_id: 'under_25', outcome_key: 'Under', outcome_name: 'Under 2.5', odd_value: under25Odds.toFixed(2) },
    ],
  });
  
  return markets;
}

/**
 * Settle additional virtual markets based on final score
 * Returns the outcome for GG/NG, O/U 1.5, and O/U 2.5 markets
 */
export function settleVirtualMarket(marketSubtypeId, outcomeKey, homeScore, awayScore) {
  const home = Number(homeScore) || 0;
  const away = Number(awayScore) || 0;
  const totalGoals = home + away;
  const bothScored = home > 0 && away > 0;
  
  switch (marketSubtypeId) {
    case 'virtual_ggng':
      // Both Teams to Score
      if (outcomeKey === 'Yes' || outcomeKey === 'gg') return bothScored;
      if (outcomeKey === 'No' || outcomeKey === 'ng') return !bothScored;
      return false;
    
    case 'virtual_ou15':
      // Over/Under 1.5
      if (outcomeKey === 'Over' || outcomeKey === 'over_15') return totalGoals > 1.5;
      if (outcomeKey === 'Under' || outcomeKey === 'under_15') return totalGoals < 1.5;
      return false;
    
    case 'virtual_ou25':
      // Over/Under 2.5
      if (outcomeKey === 'Over' || outcomeKey === 'over_25') return totalGoals > 2.5;
      if (outcomeKey === 'Under' || outcomeKey === 'under_25') return totalGoals < 2.5;
      return false;
    
    default:
      return false;
  }
}
