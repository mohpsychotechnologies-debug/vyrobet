import { evaluateSportsbookBet } from './settlement.js';

type ProviderResult = {
  matchId: string;
  sportId: string;
  homeScore: number;
  awayScore: number;
  score: string;
  htScore?: [number, number];
  goalTimes?: Array<{ team: '1' | '2'; time: string }>;
};

type ProviderEvent = {
  i?: string | number;
  resultPeriod?: string;
  s?: string;
};

type ProviderPayload = {
  success?: boolean;
  data?: Array<{
    n?: string;
    l?: Array<{ e?: ProviderEvent[] }>;
  }>;
};

type PendingBet = {
  id: number | string;
  category: 'Sportsbook' | 'SRL' | 'Jackpots';
  bet_legs: Array<Record<string, unknown>>;
  predictions?: string[];
  virtual_match_keys?: string[];
};

type BetSettlement = {
  status: 'Won' | 'Lost' | 'Cancelled';
  result: string;
  payoutOdds: number;
};

const providerResultsUrl = 'https://api.pushvault.shop/api/v1/sports/results';
const providerSportIds = {
  soccer: '1',
  esoccer: '137',
  'e-soccer': '137',
  basketball: '2',
  baseball: '3',
  'ice hockey': '4',
  tennis: '5',
  handball: '6',
  boxing: '10',
  rugby: '12',
  'american football': '16',
  'table tennis': '20',
  cricket: '21',
  volleyball: '23',
  futsal: '29',
};
const pageSize = 500;

function jsonResponse(status: number, payload: Record<string, unknown>) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

async function secretsMatch(expected: string | undefined, supplied: string | null) {
  if (!expected || !supplied) return false;
  const encoder = new TextEncoder();
  const [expectedHash, suppliedHash] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(expected)),
    crypto.subtle.digest('SHA-256', encoder.encode(supplied)),
  ]);
  const expectedBytes = new Uint8Array(expectedHash);
  const suppliedBytes = new Uint8Array(suppliedHash);
  let difference = expected.length ^ supplied.length;
  for (let index = 0; index < expectedBytes.length; index += 1) {
    difference |= expectedBytes[index] ^ suppliedBytes[index];
  }
  return difference === 0;
}

function getNairobiDate(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Nairobi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function offsetDate(day: string, offset: number): string {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function getBetResultDates(bets: PendingBet[]): string[] {
  const dates = new Set();
  let hasUndatedLeg = false;
  const today = getNairobiDate();
  for (const bet of bets) {
    for (const leg of Array.isArray(bet.bet_legs) ? bet.bet_legs : []) {
      const date = /^(\d{4}-\d{2}-\d{2})/.exec(String(leg.start_time || ''))?.[1];
      if (date && isValidDate(date) && date <= today) dates.add(date);
      else hasUndatedLeg = true;
    }
  }
  if (hasUndatedLeg || dates.size === 0) {
    dates.add(today);
    dates.add(offsetDate(today, -1));
  }
  return [...dates].sort();
}

function parseFinalResults(payload: ProviderPayload): ProviderResult[] {
  if (payload?.success !== true || !Array.isArray(payload.data)) {
    throw new Error('The results provider returned an unexpected response.');
  }
  const results = [];
  for (const sportGroup of payload.data) {
    const sportId = providerSportIds[String(sportGroup?.n || '').trim().toLowerCase()];
    if (!sportId || !Array.isArray(sportGroup?.l)) continue;
    for (const competition of sportGroup.l) {
      if (!Array.isArray(competition?.e)) continue;
      for (const event of competition.e) {
        const period = String(event?.resultPeriod || '').trim();
        // Provider uses several labels for a completed event depending on the
        // sport/league. Treat all final variants as settlement-ready results.
        if (!/^(?:nt|ended|ft|finished|aet|ap)$/i.test(period) || !event?.i) continue;
        const score = /^(\d+)\s*[:\-]\s*(\d+)$/.exec(String(event.s || '').trim());
        if (!score) continue;
        
        // Parse half-time score if available (from event.htScore or similar field)
        const htScore = event?.htScore ? /^(\d+)\s*[:\-]\s*(\d+)$/.exec(String(event.htScore).trim()) : null;
        
        // Parse goal times (M1 for home, M2 for away)
        const goalTimes = [];
        if (Array.isArray(event?.M1)) {
          event.M1.forEach(time => goalTimes.push({ team: '1', time: String(time) }));
        }
        if (Array.isArray(event?.M2)) {
          event.M2.forEach(time => goalTimes.push({ team: '2', time: String(time) }));
        }
        // Sort by time
        goalTimes.sort((a, b) => {
          const timeA = parseInt(a.time.replace(/\D/g, '')) || 0;
          const timeB = parseInt(b.time.replace(/\D/g, '')) || 0;
          return timeA - timeB;
        });
        
        results.push({
          matchId: String(event.i),
          sportId,
          homeScore: Number(score[1]),
          awayScore: Number(score[2]),
          score: `${score[1]}:${score[2]}`,
          htScore: htScore ? [Number(htScore[1]), Number(htScore[2])] : undefined,
          goalTimes: goalTimes.length > 0 ? goalTimes : undefined,
        });
      }
    }
  }
  return results;
}

async function mapWithConcurrency<T, U>(
  items: T[],
  concurrency: number,
  callback: (item: T) => Promise<U>,
): Promise<U[]> {
  const output = new Array(items.length);
  let nextIndex = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      output[index] = await callback(items[index]);
    }
  });
  await Promise.all(workers);
  return output;
}

async function fetchProviderResults(day: string): Promise<ProviderResult[]> {
  const url = new URL(providerResultsUrl);
  url.searchParams.set('date', day);
  const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`Results provider request failed (${response.status}) for ${day}.`);
  return parseFinalResults(await response.json() as ProviderPayload);
}

async function fetchPendingBets(supabaseUrl: string, serviceRoleKey: string): Promise<PendingBet[]> {
  const bets: PendingBet[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const url = new URL('/rest/v1/bets', supabaseUrl);
    url.searchParams.set('select', 'id,category,bet_legs,predictions,virtual_match_keys');
    url.searchParams.set('category', 'in.(Sportsbook,SRL,Jackpots)');
    url.searchParams.set('status', 'eq.Pending');
    url.searchParams.set('order', 'created_at.asc');
    const response = await fetch(url, {
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        Range: `${offset}-${offset + pageSize - 1}`,
      },
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`Could not load pending bets (${response.status}): ${detail}`);
    }
    const pageData: unknown = await response.json();
    if (!Array.isArray(pageData) || !pageData.every(isPendingBet)) {
      throw new Error('Supabase returned an invalid pending-bets response.');
    }
    const page = pageData as PendingBet[];
    bets.push(...page);
    if (page.length < pageSize) return bets;
  }
}

function isPendingBet(value: unknown): value is PendingBet {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (typeof candidate.id === 'number' || typeof candidate.id === 'string')
    && (candidate.category === 'Sportsbook' || candidate.category === 'SRL' || candidate.category === 'Jackpots')
    && Array.isArray(candidate.bet_legs)
    && candidate.bet_legs.every((leg) => Boolean(leg && typeof leg === 'object'));
}

async function settleBet(
  supabaseUrl: string,
  serviceRoleKey: string,
  bet: PendingBet,
  settlement: BetSettlement,
) {
  const response = await fetch(new URL('/rest/v1/rpc/settle_sportsbook_bet_system', supabaseUrl), {
    method: 'POST',
    headers: {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      p_bet_id: bet.id,
      p_status: settlement.status,
      p_result: settlement.result,
      p_payout_odds: settlement.payoutOdds,
    }),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Settlement RPC failed (${response.status}): ${detail}`);
  }
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') {
    return jsonResponse(405, { error: 'Method not allowed.' });
  }

  const expectedSecret = Deno.env.get('SPORTSBOOK_SETTLEMENT_CRON_SECRET');
  const suppliedSecret = request.headers.get('x-cron-secret');
  if (!await secretsMatch(expectedSecret, suppliedSecret)) {
    return jsonResponse(401, { error: 'Unauthorized.' });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) {
    console.error('Required Supabase Edge Function environment variables are missing.');
    return jsonResponse(500, { error: 'Settlement service is not configured.' });
  }

  console.info('Scheduled sportsbook, SRL, and jackpot settlement invocation started.');
  try {
    const pendingBets = await fetchPendingBets(supabaseUrl, serviceRoleKey);
    if (!pendingBets.length) {
      console.info('No pending sportsbook, SRL, or jackpot bets found.');
      return jsonResponse(200, { pending: 0, settled: 0, unresolved: 0 });
    }

    const days = getBetResultDates(pendingBets);
    const dailyResults = await mapWithConcurrency(days, 3, fetchProviderResults);
    const results = dailyResults.flat();
    let settled = 0;
    let unresolved = 0;

    for (const bet of pendingBets) {
      const settlement = evaluateSportsbookBet(bet, results);
      if (!settlement) {
        unresolved += 1;
        continue;
      }
      await settleBet(supabaseUrl, serviceRoleKey, bet, settlement);
      settled += 1;
    }

    const summary = {
      pending: pendingBets.length,
      settled,
      unresolved,
    };
    console.info('Scheduled sportsbook, SRL, and jackpot settlement completed.', summary);
    return jsonResponse(200, summary);
  } catch (error) {
    console.error('Scheduled sportsbook, SRL, and jackpot settlement failed:', error);
    return jsonResponse(500, { error: 'Scheduled bet settlement failed.' });
  }
});
