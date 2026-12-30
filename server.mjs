import 'dotenv/config';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateRegistrationBonusProviderLegs } from './src/shared/registration-bonus-provider.js';

const root = dirname(fileURLToPath(import.meta.url));
const apiUrl = new URL('https://api.pushvault.shop/api/v1/sports/odibets/sport');
const liveApiUrl = new URL('https://api.pushvault.shop/api/v1/sports/odibets/live');
const eventMarketsApiUrl = new URL('https://api.pushvault.shop/api/v1/sports/odibets/sportevent');
const casinoGamesApiUrl = new URL('https://app.pushvault.shop/api/v1/catalog/games');
const legacyCasinoGamesApiUrl = new URL('https://api.pushvault.shop/api/v1/admin/site-games?section=chicken-games&page=1&limit=60&partnerCode=SQUIM');
const pushvaultLaunchApiUrl = new URL('https://app.pushvault.shop/api/v1/launch/token');
const pushvaultPartnerCode = process.env.PUSHVAULT_PARTNER_CODE?.trim() || '';
const pushvaultRealMoneyEnabled = process.env.PUSHVAULT_REAL_MONEY_ENABLED?.trim().toLowerCase() === 'true';
const liveSportIds = {
  soccer: '1',
  basketball: '2',
  baseball: '3',
  'ice-hockey': '4',
  tennis: '5',
  handball: '6',
  boxing: '10',
  rugby: '12',
  'american-football': '16',
  'table-tennis': '20',
  cricket: '21',
  volleyball: '23',
  futsal: '29',
};
const sportsCatalog = [
  { id: 'soccer', name: 'Soccer' },
  { id: 'basketball', name: 'Basketball' },
  { id: 'tennis', name: 'Tennis' },
  { id: 'table-tennis', name: 'Table Tennis' },
  { id: 'ice-hockey', name: 'Ice Hockey' },
  { id: 'volleyball', name: 'Volleyball' },
  { id: 'handball', name: 'Handball' },
  { id: 'rugby', name: 'Rugby' },
  { id: 'baseball', name: 'Baseball' },
  { id: 'cricket', name: 'Cricket' },
  { id: 'american-football', name: 'American Football' },
  { id: 'boxing', name: 'Boxing' },
  { id: 'futsal', name: 'Futsal' },
];
const staticFiles = new Map([
  ['/', ['dist/index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['dist/index.html', 'text/html; charset=utf-8']],
  ['/manifest.webmanifest', ['dist/manifest.webmanifest', 'application/manifest+json; charset=utf-8']],
  ['/app-icon.svg', ['dist/app-icon.svg', 'image/svg+xml; charset=utf-8']],
  ['/vyrobet-logo.png', ['dist/vyrobet-logo.png', 'image/png']],
  ['/admin', ['dist/admin.html', 'text/html; charset=utf-8']],
  ['/admin.html', ['dist/admin.html', 'text/html; charset=utf-8']],
  ['/supabase-config.js', ['dist/supabase-config.js', 'text/javascript; charset=utf-8']],
  ['/robots.txt', ['dist/robots.txt', 'text/plain; charset=utf-8']],
  ['/sitemap.xml', ['dist/sitemap.xml', 'application/xml; charset=utf-8']],
  ['/sports', ['dist/index.html', 'text/html; charset=utf-8']],
  ['/live', ['dist/index.html', 'text/html; charset=utf-8']],
  ['/casino', ['dist/index.html', 'text/html; charset=utf-8']],
  ['/vyro-league', ['dist/index.html', 'text/html; charset=utf-8']],
  ['/jackpots', ['dist/index.html', 'text/html; charset=utf-8']],
  ['/leaderboard', ['dist/index.html', 'text/html; charset=utf-8']],
  ['/promotions', ['dist/index.html', 'text/html; charset=utf-8']],
  ['/app', ['dist/index.html', 'text/html; charset=utf-8']],
  ['/account', ['dist/index.html', 'text/html; charset=utf-8']],
  ['/faq', ['dist/index.html', 'text/html; charset=utf-8']],
  ['/help', ['dist/index.html', 'text/html; charset=utf-8']],
  ['/about', ['dist/index.html', 'text/html; charset=utf-8']],
  ['/terms-and-conditions', ['dist/index.html', 'text/html; charset=utf-8']],
]);
const assetContentTypes = new Map([
  ['.css', 'text/css; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.svg', 'image/svg+xml; charset=utf-8'],
  ['.png', 'image/png'],
  ['.webp', 'image/webp'],
  ['.woff', 'font/woff'],
  ['.woff2', 'font/woff2'],
]);
const port = Number(process.env.PORT || 3000);
let casinoGamesCache = null;
let casinoGamesCacheExpiresAt = 0;
const apiResponseCache = new Map();
const CATALOG_CACHE_TTL = 5 * 60 * 1000;
const FIXTURES_CACHE_TTL = 60 * 1000;
const supabaseUrl = process.env.SUPABASE_URL?.trim() || 'https://iuhqaxncpiskqtjyfyuy.supabase.co';
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY?.trim() || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Iml1aHFheG5jcGlza3F0anlmeXV5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc3NTM0NzksImV4cCI6MjExMzMyOTQ3OX0.UFdwQJFIkiagTg3SnPjXzISIoBi2d9Gr_1hZxXbfb8g';
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';
const settlementCronSecret = process.env.SPORTSBOOK_SETTLEMENT_CRON_SECRET?.trim() || '';
const publicSiteUrl = (process.env.PUBLIC_SITE_URL?.trim() || 'https://vyrobet.co.ke').replace(/\/+$/, '');
const safaricomShortcode = process.env.SAFARICOM_SHORTCODE?.trim()
  || process.env.MPESA_SHORTCODE?.trim()
  || '4123159';
const safaricomCallbackUrl = process.env.SAFARICOM_CALLBACK_URL?.trim()
  || process.env.MPESA_CALLBACK_URL?.trim()
  || `${publicSiteUrl}/api/pay/callback/c2b`;
const safaricomCallbackToken = process.env.SAFARICOM_CALLBACK_TOKEN?.trim() || '';
const safaricomEnvironment = (process.env.SAFARICOM_ENVIRONMENT?.trim()
  || process.env.MPESA_ENVIRONMENT?.trim()
  || 'production').toLowerCase();
const safaricomConsumerKey = process.env.SAFARICOM_CONSUMER_KEY?.trim()
  || process.env.MPESA_CONSUMER_KEY?.trim()
  || '';
const safaricomConsumerSecret = process.env.SAFARICOM_CONSUMER_SECRET?.trim()
  || process.env.MPESA_CONSUMER_SECRET?.trim()
  || '';
const safaricomPasskey = process.env.SAFARICOM_PASSKEY?.trim()
  || process.env.MPESA_PASSKEY?.trim()
  || '';
const safaricomInitiatorName = process.env.SAFARICOM_B2C_INITIATOR_NAME?.trim()
  || process.env.MPESA_B2C_INITIATOR_NAME?.trim()
  || '';
const safaricomSecurityCredential = process.env.SAFARICOM_B2C_SECURITY_CREDENTIAL?.trim()
  || process.env.MPESA_B2C_SECURITY_CREDENTIAL?.trim()
  || '';
const safaricomB2cResultUrl = process.env.SAFARICOM_B2C_RESULT_URL?.trim()
  || process.env.MPESA_B2C_RESULT_URL?.trim()
  || '';
const safaricomB2cTimeoutUrl = process.env.SAFARICOM_B2C_QUEUE_TIMEOUT_URL?.trim()
  || process.env.MPESA_B2C_QUEUE_TIMEOUT_URL?.trim()
  || '';
let safaricomAccessToken = null;
let safaricomAccessTokenExpiresAt = 0;

function sendJson(response, statusCode, value) {
  response.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(JSON.stringify(value));
}

async function readJsonBody(request) {
  const chunks = [];
  let totalSize = 0;
  for await (const chunk of request) {
    totalSize += chunk.length;
    if (totalSize > 64 * 1024) {
      const error = new Error('Request body is too large.');
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch (error) {
    error.statusCode = 400;
    throw error;
  }
}

async function readJsonBodyLarge(request, maxBytes = 512 * 1024) {
  const chunks = [];
  let totalSize = 0;
  for await (const chunk of request) {
    totalSize += chunk.length;
    if (totalSize > maxBytes) {
      const error = new Error('Request body is too large.');
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  if (!chunks.length) return [];
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch (error) {
    error.statusCode = 400;
    throw error;
  }
}

function normalizeKenyanPhone(value) {
  const phone = String(value || '').trim().replace(/[\s()-]/g, '');
  if (/^0[17]\d{8}$/.test(phone)) return `254${phone.slice(1)}`;
  if (/^254[17]\d{8}$/.test(phone)) return phone;
  if (/^\+254[17]\d{8}$/.test(phone)) return phone.slice(1);
  return '';
}

function getSafaricomBaseUrl() {
  return safaricomEnvironment === 'sandbox'
    ? 'https://sandbox.safaricom.co.ke'
    : 'https://api.safaricom.co.ke';
}

function getSafaricomCallbackUrl(value, callbackPath) {
  const callbackUrl = new URL(value);
  if (callbackUrl.protocol !== 'https:') {
    throw new Error('Safaricom callback URLs must use HTTPS.');
  }
  if (!callbackUrl.pathname.endsWith(callbackPath)) {
    throw new Error(`Safaricom callback URL must end with ${callbackPath}.`);
  }
  callbackUrl.searchParams.set('token', safaricomCallbackToken);
  return callbackUrl.href;
}

function isAuthorizedSafaricomCallback(request) {
  if (!safaricomCallbackToken) return false;
  const suppliedToken = new URL(request.url || '/', 'http://localhost').searchParams.get('token') || '';
  const expected = Buffer.from(safaricomCallbackToken);
  const supplied = Buffer.from(suppliedToken);
  return expected.length === supplied.length && timingSafeEqual(expected, supplied);
}

async function getSafaricomAccessToken() {
  if (safaricomAccessToken && Date.now() < safaricomAccessTokenExpiresAt) {
    return safaricomAccessToken;
  }
  if (!safaricomConsumerKey || !safaricomConsumerSecret) {
    throw new Error('Safaricom consumer credentials are not configured.');
  }
  const response = await fetch(`${getSafaricomBaseUrl()}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: {
      Authorization: `Basic ${Buffer.from(`${safaricomConsumerKey}:${safaricomConsumerSecret}`).toString('base64')}`,
    },
    signal: AbortSignal.timeout(15000),
  });
  const payload = await response.json();
  if (!response.ok || !payload.access_token) {
    throw new Error(payload.error_description || payload.error || 'Unable to authenticate with Safaricom.');
  }
  safaricomAccessToken = payload.access_token;
  safaricomAccessTokenExpiresAt = Date.now() + (Number(payload.expires_in || 3599) * 1000) - 60000;
  return safaricomAccessToken;
}

function getSafaricomTimestamp() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Nairobi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}${values.month}${values.day}${values.hour}${values.minute}${values.second}`;
}

async function verifySupabaseUser(request) {
  const authorization = request.headers.authorization || '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  if (!token) {
    const error = new Error('Authentication required.');
    error.statusCode = 401;
    throw error;
  }
  const response = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: {
      apikey: supabaseAnonKey,
      Authorization: `Bearer ${token}`,
    },
    signal: AbortSignal.timeout(15000),
  });
  const payload = await response.json();
  if (!response.ok || !payload?.id) {
    const error = new Error('Invalid Supabase session.');
    error.statusCode = 401;
    throw error;
  }
  if (!supabaseServiceRoleKey) throw new Error('Supabase service credentials are not configured.');
  const profileResponse = await fetch(`${supabaseUrl}/rest/v1/account_profiles?select=is_active&user_id=eq.${encodeURIComponent(payload.id)}&limit=1`, {
    headers: {
      apikey: supabaseServiceRoleKey,
      Authorization: `Bearer ${supabaseServiceRoleKey}`,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(15000),
  });
  const profiles = await profileResponse.json();
  if (!profileResponse.ok) throw new Error(profiles.message || 'Unable to verify account status.');
  if (!profiles[0] || profiles[0].is_active === false) {
    const error = new Error('This account is deactivated.');
    error.statusCode = 403;
    throw error;
  }
  return payload;
}

async function verifySupabaseAdmin(request) {
  const user = await verifySupabaseUser(request);
  const response = await fetch(`${supabaseUrl}/rest/v1/account_profiles?select=is_admin&user_id=eq.${encodeURIComponent(user.id)}&limit=1`, {
    headers: {
      apikey: supabaseServiceRoleKey,
      Authorization: `Bearer ${supabaseServiceRoleKey}`,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(15000),
  });
  const profiles = await response.json();
  if (!response.ok) throw new Error(profiles.message || 'Unable to verify admin access.');
  if (profiles[0]?.is_admin !== true) {
    const error = new Error('Admin access required.');
    error.statusCode = 403;
    throw error;
  }
  return user;
}

async function supabaseRpc(functionName, args, useServiceRole = true) {
  const apiKey = useServiceRole ? supabaseServiceRoleKey : supabaseAnonKey;
  if (!apiKey) throw new Error('Supabase service credentials are not configured.');
  const response = await fetch(`${supabaseUrl}/rest/v1/rpc/${functionName}`, {
    method: 'POST',
    headers: {
      apikey: apiKey,
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(15000),
  });
  const responseText = await response.text();
  let payload = null;
  if (responseText) {
    try {
      payload = JSON.parse(responseText);
    } catch {
      if (response.ok) throw new Error(`Supabase RPC ${functionName} returned an invalid response.`);
      payload = { message: responseText };
    }
  }
  if (!response.ok) {
    const error = new Error(payload?.message || payload?.error || `Supabase RPC ${functionName} failed.`);
    error.statusCode = response.status >= 500 ? 502 : 400;
    throw error;
  }
  return payload;
}

async function getSupabaseProfilePhone(userId) {
  const response = await fetch(`${supabaseUrl}/rest/v1/account_profiles?select=phone&user_id=eq.${encodeURIComponent(userId)}&limit=1`, {
    headers: {
      apikey: supabaseServiceRoleKey,
      Authorization: `Bearer ${supabaseServiceRoleKey}`,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(15000),
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.message || 'Unable to load your account phone.');
  return normalizeKenyanPhone(payload[0]?.phone);
}

function getCachedApiResponse(key) {
  const cached = apiResponseCache.get(key);
  if (!cached) return null;
  if (Date.now() >= cached.expiresAt) {
    apiResponseCache.delete(key);
    return null;
  }
  return cached.value;
}

function cacheApiResponse(key, value, ttl) {
  apiResponseCache.set(key, { value, expiresAt: Date.now() + ttl });
  if (apiResponseCache.size > 100) {
    apiResponseCache.delete(apiResponseCache.keys().next().value);
  }
}

function getHttpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}

function getPushVaultIframeUrl(value) {
  const httpsUrl = getHttpsUrl(value);
  if (!httpsUrl) return '';
  const hostname = new URL(httpsUrl).hostname.toLowerCase();
  return hostname === 'pushvault.shop' || hostname.endsWith('.pushvault.shop') ? httpsUrl : '';
}

async function loadCasinoGamesCatalog() {
  if (casinoGamesCache && Date.now() < casinoGamesCacheExpiresAt) {
    return casinoGamesCache;
  }
  const apiKey = process.env.PUSHVAULT_API_KEY?.trim() || '';
  const apiSecret = process.env.PUSHVAULT_API_SECRET?.trim() || '';
  if (Boolean(apiKey) !== Boolean(apiSecret)) {
    const error = new Error('Set both PUSHVAULT_API_KEY and PUSHVAULT_API_SECRET to use the PushVault catalog API.');
    error.statusCode = 503;
    throw error;
  }
  const useCatalogApi = Boolean(apiKey && apiSecret);
  try {
    const headers = { Accept: 'application/json' };
    if (useCatalogApi) {
      headers['X-Api-Key'] = apiKey;
      headers['X-Api-Secret'] = apiSecret;
    } else {
      console.warn('PushVault catalog credentials are not configured; using the legacy casino catalogue.');
    }
    const upstreamResponse = await fetch(useCatalogApi ? casinoGamesApiUrl : legacyCasinoGamesApiUrl, {
      headers,
      signal: AbortSignal.timeout(15000),
    });
    if (!upstreamResponse.ok) {
      throw new Error(`Casino games API returned HTTP ${upstreamResponse.status}.`);
    }
    const payload = await upstreamResponse.json();
    const sourceGames = Array.isArray(payload?.games)
      ? payload.games
      : Array.isArray(payload?.data?.games)
        ? payload.data.games
        : Array.isArray(payload?.data)
          ? payload.data
          : null;
    if (!sourceGames) {
      throw new Error('Casino games API returned an invalid game list.');
    }
    const games = sourceGames.flatMap((game) => {
      if (!game || typeof game !== 'object') return [];
      const active = game.isActive ?? game.is_active;
      if (active === false || active === 0 || active === '0' || active === 'false') return [];
      const gameId = game.gameId ?? game.game_id ?? game.id;
      const title = game.title ?? game.name ?? game.gameName ?? game.game_name;
      if ((typeof gameId !== 'string' && typeof gameId !== 'number') || typeof title !== 'string') return [];
      const providerGameId = game.providerGameId ?? game.provider_game_id ?? gameId;
      const gameKey = game.gameKey ?? game.game_key ?? game.configGameKey ?? game.config_game_key;
      const categories = Array.isArray(game.categories)
        ? game.categories.filter((category) => typeof category === 'string').map((category) => category.toLowerCase())
        : [];
      const rtpValue = game.rtp;
      const playersValue = game.players;
      return [{
        id: String(game.id ?? gameId),
        gameId: String(gameId),
        providerGameId: String(providerGameId),
        gameKey: typeof gameKey === 'string' ? gameKey.trim().toUpperCase() : '',
        iframeBaseUrl: getPushVaultIframeUrl(game.iframeBaseUrl ?? game.iframe_base_url),
        demoSupported: game.demoSupported === true || game.demo_supported === true,
        title,
        provider: String(game.provider ?? game.providerName ?? game.provider_name ?? 'Unknown'),
        category: String(game.category ?? game.gameType ?? game.game_type ?? categories[0] ?? 'other').toLowerCase(),
        categories,
        thumbnail: typeof (game.thumbnail ?? game.image ?? game.image_url) === 'string'
          ? game.thumbnail ?? game.image ?? game.image_url
          : '',
        demoUrl: getHttpsUrl(game.demoUrl ?? game.demo_url ?? game.previewUrl ?? game.preview_url),
        isFeatured: game.isFeatured === true || game.is_featured === true,
        isHot: game.isHot === true || game.is_hot === true,
        isNew: game.isNew === true || game.is_new === true,
        rtp: (typeof rtpValue === 'number' || (typeof rtpValue === 'string' && rtpValue.trim()))
          && Number.isFinite(Number(rtpValue)) ? Number(rtpValue) : null,
        players: (typeof playersValue === 'number' || (typeof playersValue === 'string' && playersValue.trim()))
          && Number.isFinite(Number(playersValue)) ? Number(playersValue) : null,
      }];
    });
    casinoGamesCache = {
      games,
      source: useCatalogApi ? 'catalog' : 'legacy',
      pagination: {
        total: Number.isFinite(Number(payload.pagination?.total ?? payload.data?.pagination?.total))
          ? Number(payload.pagination?.total ?? payload.data?.pagination?.total)
          : games.length,
      },
    };
    casinoGamesCacheExpiresAt = Date.now() + 5 * 60 * 1000;
    return casinoGamesCache;
  } catch (error) {
    console.error('Casino games catalogue request failed:', error);
    if (error.statusCode) throw error;
    const upstreamError = new Error('Unable to load the casino games catalogue.');
    upstreamError.statusCode = 502;
    throw upstreamError;
  }
}

async function handleCasinoGames(request, response) {
  try {
    const catalog = await loadCasinoGamesCatalog();
    const apiKey = process.env.PUSHVAULT_API_KEY?.trim() || '';
    const apiSecret = process.env.PUSHVAULT_API_SECRET?.trim() || '';
    
    // Parse pagination parameters from query string
    const url = new URL(request.url || '/', 'http://localhost');
    const page = Math.max(1, parseInt(url.searchParams.get('page') || '1'));
    const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit') || '60')));
    
    // Calculate pagination
    const totalGames = catalog.games.length;
    const totalPages = Math.ceil(totalGames / limit);
    const startIndex = (page - 1) * limit;
    const endIndex = startIndex + limit;
    const paginatedGames = catalog.games.slice(startIndex, endIndex);
    
    sendJson(response, 200, {
      games: paginatedGames,
      pagination: {
        page,
        limit,
        total: totalGames,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1
      },
      source: catalog.source,
      realMoneyLaunchEnabled: catalog.source === 'catalog'
        && Boolean(apiKey && apiSecret && pushvaultPartnerCode && supabaseServiceRoleKey && pushvaultRealMoneyEnabled),
    });
  } catch (error) {
    sendJson(response, error.statusCode || 502, { error: error.message || 'Unable to load the casino games catalogue.' });
  }
}

async function handleCasinoLaunch(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    sendJson(response, 405, { error: 'Method not allowed.' });
    return;
  }
  try {
    const user = await verifySupabaseUser(request);
    if (!pushvaultRealMoneyEnabled) {
      const error = new Error('Real-money casino launches are disabled until PushVault certification is complete.');
      error.statusCode = 503;
      throw error;
    }

    const apiKey = process.env.PUSHVAULT_API_KEY?.trim() || '';
    const apiSecret = process.env.PUSHVAULT_API_SECRET?.trim() || '';
    if (!apiKey || !apiSecret || !pushvaultPartnerCode || !supabaseServiceRoleKey) {
      const error = new Error('PushVault partner credentials and Supabase service credentials must be configured on the server.');
      error.statusCode = 503;
      throw error;
    }

    const body = await readJsonBody(request);
    const gameKey = typeof body.gameKey === 'string' ? body.gameKey.trim().toUpperCase() : '';
    if (!/^[A-Z0-9_-]{1,60}$/.test(gameKey)) {
      const error = new Error('Choose a valid casino game.');
      error.statusCode = 400;
      throw error;
    }

    const catalog = await loadCasinoGamesCatalog();
    if (catalog.source !== 'catalog') {
      const error = new Error('The authenticated PushVault game catalogue is not configured.');
      error.statusCode = 503;
      throw error;
    }
    const game = catalog.games.find((item) => item.gameKey === gameKey);
    if (!game || !game.iframeBaseUrl) {
      const error = new Error('This game is not available for secure launch.');
      error.statusCode = 404;
      throw error;
    }

    const playerToken = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(playerToken).digest('hex');
    await supabaseRpc('create_pushvault_launch_token', {
      p_token_hash: tokenHash,
      p_user_id: user.id,
      p_expires_at: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
    });

    const upstreamResponse = await fetch(pushvaultLaunchApiUrl, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-Api-Key': apiKey,
        'X-Api-Secret': apiSecret,
      },
      body: JSON.stringify({
        token: playerToken,
        partnerId: pushvaultPartnerCode,
        gameKey,
        currency: 'KES',
        isDemo: false,
      }),
      signal: AbortSignal.timeout(15000),
    });
    let launchPayload = null;
    try { launchPayload = await upstreamResponse.json(); }
    catch { launchPayload = null; }
    if (!upstreamResponse.ok || launchPayload?.success !== true || typeof launchPayload.token !== 'string' || !launchPayload.token) {
      console.error('PushVault game launch rejected with HTTP status:', upstreamResponse.status);
      const error = new Error('PushVault could not create a game session. Try again or contact support.');
      error.statusCode = 502;
      throw error;
    }

    const iframeUrl = new URL(game.iframeBaseUrl);
    iframeUrl.searchParams.set('token', launchPayload.token);
    if (game.providerGameId) iframeUrl.searchParams.set('gameId', game.providerGameId);
    sendJson(response, 200, { iframeUrl: iframeUrl.href, gameKey, title: game.title });
  } catch (error) {
    if (error.statusCode >= 500) console.error('Unable to launch PushVault game:', error.message);
    sendJson(response, error.statusCode || 500, { error: error.message || 'Unable to launch this casino game.' });
  }
}

async function handleCasinoAdminStatus(request, response) {
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    sendJson(response, 405, { error: 'Method not allowed.' });
    return;
  }
  try {
    await verifySupabaseAdmin(request);
    const apiKey = process.env.PUSHVAULT_API_KEY?.trim() || '';
    const apiSecret = process.env.PUSHVAULT_API_SECRET?.trim() || '';
    const walletReady = Boolean(apiKey && pushvaultPartnerCode && supabaseServiceRoleKey);
    const launchReady = Boolean(apiKey && apiSecret && pushvaultPartnerCode && supabaseServiceRoleKey);
    sendJson(response, 200, {
      provider: 'PushVault',
      catalogueReady: Boolean(apiKey && apiSecret),
      launchReady,
      walletCallbacksReady: walletReady,
      realMoneyEnabled: launchReady && walletReady && pushvaultRealMoneyEnabled,
      walletBasePath: '/api/aviator',
    });
  } catch (error) {
    sendJson(response, error.statusCode || 500, { error: error.message || 'Unable to load casino integration status.' });
  }
}

function isValidPushVaultWalletAuth(request) {
  const expectedApiKey = process.env.PUSHVAULT_API_KEY?.trim() || '';
  const expectedPartnerCode = pushvaultPartnerCode;
  const receivedApiKey = String(request.headers['x-api-key'] || '');
  const receivedPartnerCode = String(request.headers['x-partner-code'] || '');
  if (!expectedApiKey || !expectedPartnerCode || !supabaseServiceRoleKey) return null;
  const apiKeyMatches = Buffer.byteLength(receivedApiKey) === Buffer.byteLength(expectedApiKey)
    && timingSafeEqual(Buffer.from(receivedApiKey), Buffer.from(expectedApiKey));
  const partnerCodeMatches = Buffer.byteLength(receivedPartnerCode) === Buffer.byteLength(expectedPartnerCode)
    && timingSafeEqual(Buffer.from(receivedPartnerCode), Buffer.from(expectedPartnerCode));
  return apiKeyMatches && partnerCodeMatches;
}

async function handlePushVaultWallet(request, response, action) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    sendJson(response, 405, { message: 'Method not allowed.' });
    return;
  }
  const authenticated = isValidPushVaultWalletAuth(request);
  if (authenticated === null) {
    sendJson(response, 503, { message: 'PushVault wallet callbacks are not configured.' });
    return;
  }
  if (!authenticated) {
    sendJson(response, 401, { message: 'Invalid provider credentials.' });
    return;
  }

  try {
    const body = await readJsonBody(request);
    if (action === 'validate') {
      const token = typeof body.token === 'string' ? body.token.trim() : '';
      if (!/^[0-9a-f]{64}$/.test(token)) {
        sendJson(response, 401, { message: 'Invalid or expired player token.' });
        return;
      }
      try {
        const player = await supabaseRpc('consume_pushvault_launch_token', {
          p_token_hash: createHash('sha256').update(token).digest('hex'),
        });
        sendJson(response, 200, player);
      } catch (error) {
        if (error.statusCode === 400) {
          sendJson(response, 401, { message: 'Invalid or expired player token.' });
          return;
        }
        throw error;
      }
      return;
    }

    const userId = typeof body.externalPlayerId === 'string' ? body.externalPlayerId : '';
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) {
      sendJson(response, 400, { message: 'Invalid player identity.' });
      return;
    }
    if (action === 'balance') {
      try {
        sendJson(response, 200, await supabaseRpc('get_pushvault_player_balance', { p_user_id: userId }));
      } catch (error) {
        if (error.statusCode === 400) {
          sendJson(response, 404, { message: 'Player account is unavailable.' });
          return;
        }
        throw error;
      }
      return;
    }

    const transactionId = typeof body.transactionId === 'string' ? body.transactionId.trim() : '';
    const amount = typeof body.amount === 'number' ? body.amount
      : typeof body.amount === 'string' && body.amount.trim() ? Number(body.amount) : NaN;
    const reason = action === 'debit' ? 'BET' : String(body.reason || '');
    const roundId = body.roundId == null ? null : String(body.roundId);
    const gameType = body.gameType == null ? null : String(body.gameType);
    const gameName = body.gameName == null ? null : String(body.gameName);
    if (!transactionId || transactionId.length > 160 || !Number.isFinite(amount) || amount < 0
      || (action === 'debit' && amount <= 0)
      || (roundId && roundId.length > 160)
      || (gameType && gameType.length > 80)
      || (gameName && gameName.length > 120)) {
      sendJson(response, 400, { message: 'Invalid wallet transaction.' });
      return;
    }
    const transaction = await supabaseRpc('process_pushvault_wallet_transaction', {
      p_provider_transaction_id: transactionId,
      p_user_id: userId,
      p_operation: action,
      p_amount: amount,
      p_reason: reason,
      p_round_id: roundId,
      p_game_type: gameType,
      p_game_name: gameName,
    });
    sendJson(response, 200, transaction);
  } catch (error) {
    console.error(`PushVault ${action} callback failed:`, error.message);
    sendJson(response, error.statusCode || 500, { message: error.message || 'Unable to process wallet callback.' });
  }
}

function isValidDay(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
  if (!match) return false;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.getUTCFullYear() === Number(match[1])
    && date.getUTCMonth() === Number(match[2]) - 1
    && date.getUTCDate() === Number(match[3]);
}

function currentProviderDay() {
  const dateParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Nairobi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const parts = Object.fromEntries(dateParts.map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function resolveDay(value) {
  const day = String(value || '').trim() || currentProviderDay();
  return isValidDay(day) ? day : null;
}

async function getProviderData({ day, sportId, providerSportId, competitionId, perPage, live = false }) {
  const upstreamUrl = new URL(live ? liveApiUrl : apiUrl);
  const upstreamSportId = live
    ? (sportId ? liveSportIds[sportId] : providerSportId)
    : sportId;
  if ((!live || sportId || providerSportId) && !upstreamSportId) {
    throw new Error(`No ${live ? 'live feed ' : ''}sport ID is configured for ${sportId}.`);
  }
  const query = new URLSearchParams({
    per_page: String(perPage),
  });
  if (upstreamSportId) query.set('sport_id', upstreamSportId);
  if (day) query.set('day', day);
  if (competitionId) query.set('competition_id', competitionId);
  upstreamUrl.search = query.toString();

  const upstreamResponse = await fetch(upstreamUrl, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(15000),
  });
  if (!upstreamResponse.ok) {
    throw new Error(`Sports API returned HTTP ${upstreamResponse.status}.`);
  }
  const payload = await upstreamResponse.json();
  if (payload?.status_code !== 200 || !payload?.data) {
    throw new Error('Sports API returned an unexpected response.');
  }
  return payload;
}

async function mapWithConcurrency(items, concurrency, callback) {
  const results = new Array(items.length);
  let nextIndex = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      try {
        results[index] = await callback(items[index]);
      } catch (error) {
        results[index] = { error };
      }
    }
  });
  await Promise.all(workers);
  return results;
}

async function getAvailableFixtureDays(sportId) {
  const payload = await getProviderData({ sportId, perPage: 1 });
  if (!Array.isArray(payload.data.days)) {
    throw new Error(`Sports API returned invalid fixture days for ${sportId}.`);
  }
  const today = currentProviderDay();
  return [...new Set(payload.data.days
    .filter((entry) => (
      String(entry.unit || '').toLowerCase() === 'day'
      && isValidDay(String(entry.schedule_date || ''))
      && String(entry.schedule_date) >= today
    ))
    .map((entry) => String(entry.schedule_date)))]
    .sort();
}

async function getAllSportFixtures(day, sportId) {
  const payload = await getProviderData({ day, sportId, perPage: 1 });
  if (!Array.isArray(payload.data.competitions)) {
    throw new Error(`Sports API returned invalid competitions for ${sportId}.`);
  }
  const competitions = payload.data.competitions.filter((competition) => (
    /^\d+$/.test(String(competition.competition_id || ''))
    && Number(competition.match_count) > 0
  ));
  const results = await mapWithConcurrency(competitions, 6, async (competition) => {
    const fixtures = await getProviderData({
      day,
      sportId,
      competitionId: String(competition.competition_id),
      perPage: 200,
    });
    if (!Array.isArray(fixtures.data.matches)) {
      throw new Error(`Sports API returned invalid fixtures for ${competition.competition_name}.`);
    }
    return {
      competition,
      matches: fixtures.data.matches,
      expectedCount: Number(competition.match_count) || 0,
    };
  });

  const matches = [];
  const failures = [];
  const seenMatchIds = new Set();
  results.forEach((result, index) => {
    const competition = competitions[index];
    if (result.error) {
      failures.push({ id: String(competition.competition_id), name: String(competition.competition_name || 'Competition') });
      console.error(`Failed to load fixtures for ${competition.competition_name}:`, result.error);
      return;
    }
    if (result.matches.length < result.expectedCount) {
      failures.push({ id: String(competition.competition_id), name: String(competition.competition_name || 'Competition') });
      console.error(`Sports API returned ${result.matches.length} of ${result.expectedCount} fixtures for ${competition.competition_name}.`);
    }
    result.matches.forEach((match) => {
      const matchId = String(match.parent_match_id || match.game_id || '');
      if (!matchId || seenMatchIds.has(matchId)) return;
      seenMatchIds.add(matchId);
      matches.push(match);
    });
  });
  matches.sort((left, right) => String(left.start_time || '').localeCompare(String(right.start_time || '')));
  return {
    matches,
    failures,
    competitionCount: competitions.length,
    competitionIds: competitions.map((competition) => String(competition.competition_id)),
  };
}

async function getAllFutureSportFixtures(sportId) {
  const days = await getAvailableFixtureDays(sportId);
  const results = await mapWithConcurrency(days, 3, (day) => getAllSportFixtures(day, sportId));
  const matches = [];
  const failures = [];
  const seenMatchIds = new Set();
  const competitionIds = new Set();

  results.forEach((result, index) => {
    const day = days[index];
    if (result.error) {
      failures.push({ id: day, name: `${day} fixtures` });
      console.error(`Failed to load ${sportId} fixtures for ${day}:`, result.error);
      return;
    }
    result.competitionIds.forEach((id) => competitionIds.add(id));
    result.failures.forEach((failure) => {
      failures.push({ ...failure, name: `${failure.name} (${day})` });
    });
    result.matches.forEach((match) => {
      const matchId = String(match.parent_match_id || match.game_id || '');
      if (!matchId || seenMatchIds.has(matchId)) return;
      seenMatchIds.add(matchId);
      matches.push(match);
    });
  });
  matches.sort((left, right) => String(left.start_time || '').localeCompare(String(right.start_time || '')));
  return { matches, failures, competitionCount: competitionIds.size, fixtureDayCount: days.length };
}

async function getAllSportsFixtures(day) {
  // Increased concurrency from 2 to 6 for faster parallel loading
  const results = await mapWithConcurrency(sportsCatalog, 6, async (sport) => ({
    sport,
    fixtures: day
      ? { ...(await getAllSportFixtures(day, sport.id)), fixtureDayCount: 1 }
      : await getAllFutureSportFixtures(sport.id),
  }));
  const matches = [];
  const failures = [];
  const seenMatchIds = new Set();
  let competitionCount = 0;
  let fixtureDayCount = 0;
  let successfulSports = 0;

  results.forEach((result, index) => {
    const sport = sportsCatalog[index];
    if (result.error) {
      failures.push({ id: sport.id, name: `${sport.name} fixtures` });
      console.error(`Failed to load all ${sport.name} fixtures:`, result.error);
      return;
    }

    successfulSports += 1;
    competitionCount += result.fixtures.competitionCount;
    fixtureDayCount = Math.max(fixtureDayCount, result.fixtures.fixtureDayCount);
    result.fixtures.failures.forEach((failure) => {
      failures.push({
        id: `${sport.id}:${failure.id}`,
        name: `${sport.name} Â· ${failure.name}`,
      });
    });
    result.fixtures.matches.forEach((match) => {
      const providerMatchId = String(match.parent_match_id || match.game_id || '');
      const matchId = `${sport.id}:${providerMatchId}`;
      if (!providerMatchId || seenMatchIds.has(matchId)) return;
      seenMatchIds.add(matchId);
      matches.push({
        ...match,
        sport_id: String(match.sport_id || sport.id),
        sport_name: String(match.sport_name || sport.name),
      });
    });
  });

  if (!successfulSports && sportsCatalog.length) {
    throw new Error('Unable to load fixtures for any supported sport.');
  }
  matches.sort((left, right) => String(left.start_time || '').localeCompare(String(right.start_time || '')));
  return { matches, failures, competitionCount, fixtureDayCount };
}

async function getFutureCatalog() {
  const results = await mapWithConcurrency(sportsCatalog, 4, async (sport) => {
    const days = await getAvailableFixtureDays(sport.id);
    const dailyCatalogs = await mapWithConcurrency(days, 3, async (day) => {
      const payload = await getProviderData({ day, sportId: sport.id, perPage: 1 });
      if (!Array.isArray(payload.data.competitions)) {
        throw new Error(`Sports API returned invalid competitions for ${sport.id} on ${day}.`);
      }
      return payload.data.competitions;
    });
    const competitionsById = new Map();
    const failedDays = [];
    dailyCatalogs.forEach((dailyCatalog, index) => {
      if (dailyCatalog.error) {
        failedDays.push(days[index]);
        return;
      }
      dailyCatalog.forEach((competition) => {
        const id = String(competition.competition_id || '');
        if (!/^\d+$/.test(id)) return;
        const matchCount = Number(competition.match_count) || 0;
        if (matchCount <= 0) return;
        const existing = competitionsById.get(id);
        if (existing) {
          existing.matchCount += matchCount;
        } else {
          competitionsById.set(id, {
            id,
            name: String(competition.competition_name || 'Competition'),
            country: String(competition.country_name || ''),
            matchCount,
          });
        }
      });
    });
    return {
      ...sport,
      fixtureDays: days,
      competitions: [...competitionsById.values()].sort((left, right) => left.name.localeCompare(right.name)),
      failedDays,
    };
  });
  const failures = results.flatMap((result, index) => (
    result.error
      ? [{ id: sportsCatalog[index].id, name: sportsCatalog[index].name }]
      : result.failedDays.map((day) => ({
        id: `${sportsCatalog[index].id}:${day}`,
        name: `${sportsCatalog[index].name} (${day})`,
      }))
  ));
  if (failures.length === sportsCatalog.length) {
    throw results.find((result) => result.error).error;
  }
  const sports = results.map((result, index) => {
    if (result.error) return { ...sportsCatalog[index], fixtureDays: [], competitions: [] };
    const sport = { ...result };
    delete sport.failedDays;
    return sport;
  });
  const days = [...new Set(sports.flatMap((sport) => sport.fixtureDays))].sort();
  return { sports, days, failures };
}

async function handleCatalog(requestUrl, response) {
  const requestedDay = String(requestUrl.searchParams.get('day') || '').trim();
  const day = requestedDay ? resolveDay(requestedDay) : null;
  if (requestedDay && !day) {
    sendJson(response, 400, { error: 'Provide a valid day in YYYY-MM-DD format.' });
    return;
  }
  const cacheKey = `catalog:${day || currentProviderDay()}`;
  const cached = getCachedApiResponse(cacheKey);
  if (cached) {
    sendJson(response, 200, cached);
    return;
  }

  try {
    if (!day) {
      const catalog = await getFutureCatalog();
      const payload = {
        day: currentProviderDay(),
        mode: 'future',
        fixture_days: catalog.days,
        sports: catalog.sports,
        failures: catalog.failures,
      };
      if (catalog.failures.length === 0) cacheApiResponse(cacheKey, payload, CATALOG_CACHE_TTL);
      sendJson(response, 200, payload);
      return;
    }

    const results = await mapWithConcurrency(sportsCatalog, 4, async (sport) => {
      const payload = await getProviderData({ day, sportId: sport.id, perPage: 1 });
      if (!Array.isArray(payload.data.competitions)) {
        throw new Error(`Sports API returned invalid competitions for ${sport.id}.`);
      }
      const competitions = payload.data.competitions
        .filter((competition) => /^\d+$/.test(String(competition.competition_id || '')))
        .map((competition) => ({
          id: String(competition.competition_id),
          name: String(competition.competition_name || 'Competition'),
          country: String(competition.country_name || ''),
          matchCount: Number(competition.match_count) || 0,
        }));
      return { ...sport, competitions };
    });
    const failures = results.flatMap((result, index) => (
      result.error
        ? [{ id: sportsCatalog[index].id, name: sportsCatalog[index].name }]
        : []
    ));
    if (failures.length === sportsCatalog.length) {
      throw results.find((result) => result.error).error;
    }
    const sports = results.map((result, index) => (
      result.error ? { ...sportsCatalog[index], competitions: [] } : result
    ));
    const payload = { day, sports, failures };
    if (failures.length === 0) cacheApiResponse(cacheKey, payload, CATALOG_CACHE_TTL);
    sendJson(response, 200, payload);
  } catch (error) {
    console.error('Sports catalog request failed:', error);
    sendJson(response, 502, { error: 'Unable to load the sports and league catalog.' });
  }
}

async function fetchProviderEventMarkets(eventId, subTypeId = '') {
  const upstreamUrl = new URL(eventMarketsApiUrl);
  upstreamUrl.searchParams.set('id', eventId);
  if (subTypeId) upstreamUrl.searchParams.set('sub_type_id', subTypeId);
  const upstreamResponse = await fetch(upstreamUrl, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(15000),
  });
  if (!upstreamResponse.ok) {
    throw new Error(`Sports API returned HTTP ${upstreamResponse.status}.`);
  }
  const payload = await upstreamResponse.json();
  if (payload?.status_code !== 200
    || !payload.data
    || !Array.isArray(payload.data.markets_list)
    || !Array.isArray(payload.data.markets)) {
    throw new Error('Sports API returned invalid event markets.');
  }
  return payload;
}

async function handleEventMarkets(requestUrl, response) {
  const eventId = String(requestUrl.searchParams.get('id') || '').trim();
  const subTypeId = String(requestUrl.searchParams.get('sub_type_id') || '').trim();
  if (!/^\d+$/.test(eventId)) {
    sendJson(response, 400, { error: 'Provide a valid event ID.' });
    return;
  }
  if (subTypeId && !/^\d+$/.test(subTypeId)) {
    sendJson(response, 400, { error: 'Provide a valid market type ID.' });
    return;
  }

  try {
    const payload = await fetchProviderEventMarkets(eventId, subTypeId);
    sendJson(response, 200, payload);
  } catch (error) {
    console.error('Sports event markets request failed:', error);
    sendJson(response, 502, { error: 'Unable to load additional markets for this event.' });
  }
}

async function getAllLiveMatches() {
  const overview = await getProviderData({ perPage: 200, live: true });
  if (!Array.isArray(overview.data.sports)) {
    throw new Error('Sports API returned an invalid live sports list.');
  }
  const activeSports = overview.data.sports.filter((sport) => (
    /^\d+$/.test(String(sport.sport_id || ''))
    && Number(sport.match_count) > 0
  ));
  const results = await mapWithConcurrency(activeSports, 4, async (sport) => {
    const payload = await getProviderData({
      providerSportId: String(sport.sport_id),
      perPage: 200,
      live: true,
    });
    if (!Array.isArray(payload.data.matches)) {
      throw new Error(`Sports API returned invalid live fixtures for ${sport.sport_name}.`);
    }
    return payload.data.matches;
  });
  const matches = [];
  const failures = [];
  results.forEach((result, index) => {
    const sport = activeSports[index];
    if (result.error) {
      failures.push({ id: String(sport.sport_id), name: String(sport.sport_name || 'Sport') });
      console.error(`Failed to load ${sport.sport_name} live fixtures:`, result.error);
      return;
    }
    matches.push(...result);
  });
  return { matches, failures };
}

async function handleLive(requestUrl, response) {
  const requestedSportId = requestUrl.searchParams.get('sport_id');
  // Bet legs store the provider's numeric sport ID (for example, 1 for
  // soccer), while the public live endpoint normally receives catalog IDs
  // (for example, "soccer"). Accept both forms for bet-history lookups.
  const sportId = requestedSportId
    ? (sportsCatalog.some((sport) => sport.id === requestedSportId)
      ? requestedSportId
      : Object.entries(liveSportIds).find(([, providerId]) => providerId === requestedSportId)?.[0] || '')
    : '';
  if (requestedSportId && !sportId) {
    sendJson(response, 400, { error: 'Choose a supported sport.' });
    return;
  }

  try {
    let matches;
    let failures = [];
    if (sportId) {
      const payload = await getProviderData({ sportId, perPage: 200, live: true });
      if (!Array.isArray(payload.data.matches)) {
        throw new Error('Sports API returned an invalid live matches list.');
      }
      matches = payload.data.matches;
    } else {
      const liveFeed = await getAllLiveMatches();
      matches = liveFeed.matches;
      failures = liveFeed.failures;
    }

    const matchesById = new Map();
    const matchesWithoutId = [];
    const seenMatchIds = new Set();
    const competitionIds = new Set();
    matches.forEach((match) => {
      const matchId = String(match.parent_match_id || match.game_id || '');
      if (matchId && seenMatchIds.has(matchId)) return;
      if (matchId) {
        seenMatchIds.add(matchId);
        matchesById.set(matchId, match);
      } else {
        matchesWithoutId.push(match);
      }
      const competitionId = String(match.competition_id || '');
      if (/^\d+$/.test(competitionId)) competitionIds.add(competitionId);
    });
    const uniqueMatches = [...matchesById.values(), ...matchesWithoutId]
      .sort((left, right) => String(left.start_time || '').localeCompare(String(right.start_time || '')));
    sendJson(response, 200, {
      status_code: 200,
      data: {
        matches: uniqueMatches,
        failures,
        competition_count: competitionIds.size,
        fixture_day_count: 0,
        meta: { total: uniqueMatches.length },
      },
    });
  } catch (error) {
    console.error('Live fixtures request failed:', error);
    sendJson(response, 502, { error: 'Unable to load live fixtures from the sports data provider.' });
  }
}

async function handleAllEvents(requestUrl, response) {
  const requestedDay = String(requestUrl.searchParams.get('day') || '').trim();
  const day = requestedDay ? resolveDay(requestedDay) : null;
  if (requestedDay && !day) {
    sendJson(response, 400, { error: 'Provide a valid day in YYYY-MM-DD format.' });
    return;
  }

  // Add server-side caching to avoid repeated API calls
  const cacheKey = `all-events:${day || 'future'}`;
  const cached = apiResponseCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    response.setHeader('X-Cache', 'HIT');
    response.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=120');
    sendJson(response, 200, cached.data);
    return;
  }

  try {
    const result = await getAllSportsFixtures(day);
    const responseData = {
      status_code: 200,
      data: {
        matches: result.matches,
        failures: result.failures,
        competition_count: result.competitionCount,
        fixture_day_count: result.fixtureDayCount,
        meta: { total: result.matches.length },
      },
    };
    
    // Cache for 60 seconds
    apiResponseCache.set(cacheKey, {
      data: responseData,
      expiresAt: Date.now() + FIXTURES_CACHE_TTL,
    });
    
    response.setHeader('X-Cache', 'MISS');
    response.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=120');
    sendJson(response, 200, responseData);
  } catch (error) {
    console.error('All-sports fixtures request failed:', error);
    sendJson(response, 502, { error: 'Unable to load fixtures across all sports.' });
  }
}

async function handleResults(requestUrl, response) {
  const date = String(requestUrl.searchParams.get('date') || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    sendJson(response, 400, { error: 'Invalid or missing date parameter. Use YYYY-MM-DD format.' });
    return;
  }
  try {
    const upstream = await fetch(
      `https://api.pushvault.shop/api/v1/sports/results?date=${encodeURIComponent(date)}`,
      { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(20000) }
    );
    const payload = await upstream.json();
    response.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=120');
    sendJson(response, upstream.status, payload);
  } catch (error) {
    console.error('Results proxy error:', error);
    sendJson(response, 502, { error: 'Results provider unavailable. Try again shortly.' });
  }
}

const CASHOUT_MARGIN = Math.min(Math.max(Number(process.env.CASHOUT_MARGIN || 0.08), 0), 0.5);

function findLiveOutcomeOdd(match, leg) {
  const markets = Array.isArray(match?.markets) ? match.markets : [];
  const market = markets.find((item) => String(item.sub_type_id || '') === String(leg.market_subtype_id || ''))
    || markets.find((item) => (item.outcomes || []).some((outcome) => String(outcome.outcome_id || '') === String(leg.outcome_id || '')));
  const outcome = market?.outcomes?.find((item) => String(item.outcome_id || '') === String(leg.outcome_id || '')
    || String(item.outcome_key || '') === String(leg.outcome_key || ''));
  const odd = Number(outcome?.odd_value);
  return Number.isFinite(odd) && odd > 1 ? odd : 0;
}

async function quoteCashout(userId, betId) {
  const betResponse = await fetch(`${supabaseUrl}/rest/v1/bets?select=*&id=eq.${encodeURIComponent(betId)}&user_id=eq.${encodeURIComponent(userId)}&limit=1`, {
    headers: { apikey: supabaseServiceRoleKey, Authorization: `Bearer ${supabaseServiceRoleKey}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(15000),
  });
  const bets = await betResponse.json();
  if (!betResponse.ok || !bets[0]) throw new Error('Bet not found.');
  const bet = bets[0];
  if (bet.status !== 'Pending') throw new Error('This bet is no longer eligible for cash-out.');
  if (!['Sportsbook', 'SRL'].includes(bet.category || 'Sportsbook')) throw new Error('Cash-out is only available for sportsbook bets.');
  const legs = Array.isArray(bet.bet_legs) ? bet.bet_legs : [];
  if (!legs.length) throw new Error('This bet has no cash-out leg details.');
  const live = await getAllLiveMatches();
  const currentOdds = [];
  for (const leg of legs) {
    const matchId = String(leg.match_id || leg.matchId || leg.parent_match_id || leg.game_id || '');
    const match = live.matches.find((item) => String(item.parent_match_id || item.game_id || '') === matchId);
    if (!match) throw new Error('Cash-out is unavailable until all selections are live.');
    const odd = findLiveOutcomeOdd(match, leg);
    if (!odd) throw new Error('Cash-out odds are unavailable for one or more selections.');
    currentOdds.push(odd);
  }
  const originalOdds = legs.reduce((total, leg) => total * (Number(leg.odds) || 1), 1);
  const currentCombinedOdds = currentOdds.reduce((total, odd) => total * odd, 1);
  const cashoutAmount = Math.max(0, Number(bet.stake) * originalOdds / currentCombinedOdds * (1 - CASHOUT_MARGIN));
  return { bet, originalOdds, currentCombinedOdds, cashoutAmount: Math.round(cashoutAmount * 100) / 100, margin: CASHOUT_MARGIN };
}

async function handleCashout(request, response) {
  if (request.method !== 'POST') { response.setHeader('Allow', 'POST'); sendJson(response, 405, { error: 'Method not allowed.' }); return; }
  try {
    const user = await verifySupabaseUser(request);
    const body = await readJsonBody(request);
    const betId = Number(body.betId);
    if (!Number.isInteger(betId) || betId <= 0) { sendJson(response, 400, { error: 'Provide a valid bet ID.' }); return; }
    const quote = await quoteCashout(user.id, betId);
    if (body.preview === true) { sendJson(response, 200, { quote: { betId, cashoutAmount: quote.cashoutAmount, originalOdds: quote.originalOdds, currentOdds: quote.currentCombinedOdds, margin: quote.margin } }); return; }
    const result = await supabaseRpc('cashout_bet', {
      p_user_id: user.id, p_bet_id: betId, p_cashout_amount: quote.cashoutAmount,
      p_original_odds: quote.originalOdds, p_current_odds: quote.currentCombinedOdds,
    });
    sendJson(response, 200, { result });
  } catch (error) {
    console.error('Cash-out request failed:', error);
    sendJson(response, error.statusCode || 400, { error: error.message || 'Cash-out unavailable.' });
  }
}

// Fire-and-forget: call the settlement edge function after results are saved
function triggerSettlement() {
  if (!settlementCronSecret || !supabaseUrl) return;
  const edgeUrl = `${supabaseUrl}/functions/v1/settle-sportsbook-bets`;
  fetch(edgeUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-cron-secret': settlementCronSecret,
    },
    body: '{}',
    signal: AbortSignal.timeout(60000),
  })
    .then(async (res) => {
      const text = await res.text();
      console.info(`[settlement] triggered → HTTP ${res.status}: ${text}`);
    })
    .catch((err) => console.warn('[settlement] trigger failed:', err.message));
}

async function handleResultsSave(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    sendJson(response, 405, { error: 'Method not allowed.' });
    return;
  }
  try {
    const rows = await readJsonBodyLarge(request);
    if (!Array.isArray(rows) || !rows.length) {
      sendJson(response, 400, { error: 'Expected a non-empty array of results.' });
      return;
    }
    // Validate and sanitise each row
    const records = rows.flatMap((r) => {
      if (!r.matchId || r.homeScore == null || r.awayScore == null) return [];
      return [{
        match_id:         String(r.matchId),
        sport_id:         String(r.sportId        || ''),
        sport_name:       String(r.sportName       || ''),
        competition_id:   String(r.competitionId   || ''),
        competition_name: String(r.competitionName || ''),
        home_team:        String(r.homeTeam        || ''),
        away_team:        String(r.awayTeam        || ''),
        fixture_name:     String(r.fixtureName     || `${r.homeTeam} vs ${r.awayTeam}`),
        home_score:       Number(r.homeScore),
        away_score:       Number(r.awayScore),
        score:            String(r.score           || `${r.homeScore}:${r.awayScore}`),
        status_label:     String(r.statusLabel     || 'FT'),
        start_time:       String(r.startTime       || ''),
        confirmed_at:     String(r.confirmedAt     || new Date().toISOString()),
      }];
    });
    if (!records.length) {
      sendJson(response, 400, { error: 'No valid result rows found.' });
      return;
    }
    // Upsert to Supabase (conflict on match_id + sport_id = update score)
    const sbResponse = await fetch(
      `${supabaseUrl}/rest/v1/match_results`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          apikey: supabaseServiceRoleKey,
          Authorization: `Bearer ${supabaseServiceRoleKey}`,
          Prefer: 'resolution=merge-duplicates',
        },
        body: JSON.stringify(records),
        signal: AbortSignal.timeout(15000),
      }
    );
    if (!sbResponse.ok) {
      const err = await sbResponse.text();
      console.error('match_results upsert error:', err);
      sendJson(response, 502, { error: 'Failed to save results to database.' });
      return;
    }
    sendJson(response, 200, { saved: records.length });
    // Trigger settlement immediately after new results are saved
    triggerSettlement();
  } catch (error) {
    console.error('handleResultsSave error:', error);
    sendJson(response, 500, { error: 'Internal server error saving results.' });
  }
}

async function handleResultsList(requestUrl, response) {
  try {
    const limit  = Math.min(Number(requestUrl.searchParams.get('limit')  || 1000), 1000);
    const offset = Math.max(Number(requestUrl.searchParams.get('offset') || 0),    0);
    const sportId = String(requestUrl.searchParams.get('sport_id') || '').trim();

    let url = `${supabaseUrl}/rest/v1/match_results?select=*&order=confirmed_at.desc&limit=${limit}&offset=${offset}`;
    if (sportId) url += `&sport_id=eq.${encodeURIComponent(sportId)}`;

    const sbResponse = await fetch(url, {
      headers: {
        Accept: 'application/json',
        apikey: supabaseServiceRoleKey,
        Authorization: `Bearer ${supabaseServiceRoleKey}`,
      },
      signal: AbortSignal.timeout(15000),
    });
    if (!sbResponse.ok) {
      const err = await sbResponse.text();
      console.error('match_results fetch error:', err);
      sendJson(response, 502, { error: 'Failed to fetch results from database.' });
      return;
    }
    const rows = await sbResponse.json();
    // Map snake_case DB columns back to camelCase for the client
    const results = rows.map((r) => ({
      matchId:         r.match_id,
      sportId:         r.sport_id,
      sportName:       r.sport_name,
      competitionId:   r.competition_id,
      competitionName: r.competition_name,
      homeTeam:        r.home_team,
      awayTeam:        r.away_team,
      fixtureName:     r.fixture_name,
      homeScore:       r.home_score,
      awayScore:       r.away_score,
      score:           r.score,
      statusLabel:     r.status_label,
      startTime:       r.start_time,
      confirmedAt:     r.confirmed_at,
    }));
    response.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
    sendJson(response, 200, { results, total: results.length });
  } catch (error) {
    console.error('handleResultsList error:', error);
    sendJson(response, 500, { error: 'Internal server error fetching results.' });
  }
}

async function handleVyroLeague(requestUrl, response) {
  const league = String(requestUrl.searchParams.get('league') || 'all').trim().toLowerCase();
  const leagueFilters = {
    all: (name) => /srl/i.test(name),
    premier: (name) => /premier league srl/i.test(name),
    laliga: (name) => /laliga srl/i.test(name),
    turkey: (name) => /turkey super lig srl/i.test(name),
    winter: (name) => /winter srl friendlies/i.test(name),
  };
  const filter = leagueFilters[league];
  if (!filter) {
    sendJson(response, 400, { error: 'Choose a supported Vyro League feed.' });
    return;
  }

  try {
    const result = await getAllSportsFixtures();
    const matches = result.matches.filter((match) => filter(String(match.competition_name || '')));
    const competitionIds = new Set(matches.map((match) => String(match.competition_id || '')));
    sendJson(response, 200, {
      status_code: 200,
      data: {
        matches,
        competition_count: competitionIds.size,
        fixture_day_count: result.fixtureDayCount,
        meta: { total: matches.length, source: 'Odibets SRL' },
      },
    });
  } catch (error) {
    console.error('Vyro League fixtures request failed:', error);
    sendJson(response, 502, { error: 'Unable to load the Vyro League SRL feed.' });
  }
}

async function handleBonusBet(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    sendJson(response, 405, { error: 'Method not allowed.' });
    return;
  }

  try {
    const user = await verifySupabaseUser(request);
    const body = await readJsonBody(request);
    const legs = body.p_bet_legs;
    const stake = Number(body.p_stake);
    if (!Array.isArray(legs) || legs.length < 5
      || new Set(legs.map((leg) => String(leg?.match_id || '').trim())).size < 5) {
      sendJson(response, 400, { error: 'A bonus bet needs at least five different sportsbook fixtures.' });
      return;
    }
    if (!Number.isFinite(stake) || stake <= 0) {
      sendJson(response, 400, { error: 'Enter a valid bonus stake.' });
      return;
    }

    const groups = new Map();
    for (const leg of legs) {
      const day = String(leg?.start_time || '').slice(0, 10);
      const sportId = String(leg?.sport_id || '').trim();
      const competitionId = String(leg?.competition_id || '').trim();
      if (leg?.category !== 'Sportsbook') {
        sendJson(response, 400, { error: 'Registration bonus is only valid on sportsbook bets.' });
        return;
      }
      if (leg?.market_subtype_id && !/^\d+$/.test(String(leg.market_subtype_id))) {
        sendJson(response, 400, { error: 'A selected market is invalid. Refresh your bet slip.' });
        return;
      }
      if (!isValidDay(day) || !/^\d+$/.test(sportId) || !/^\d+$/.test(competitionId)) {
        sendJson(response, 400, { error: 'A selected fixture is missing valid sportsbook details. Refresh your bet slip.' });
        return;
      }
      const key = `${day}:${sportId}:${competitionId}`;
      if (!groups.has(key)) groups.set(key, { day, sportId, competitionId });
    }

    const results = await mapWithConcurrency([...groups.values()], 6, (group) => (
      getProviderData({ ...group, perPage: 200 })
    ));
    const failedResult = results.find((result) => result?.error);
    if (failedResult) {
      console.error('Unable to verify registration bonus odds:', failedResult.error);
      const error = new Error('Unable to verify current sportsbook odds. Please try again.');
      error.statusCode = 502;
      throw error;
    }
    const fixtures = results.flatMap((result) => {
      if (!Array.isArray(result?.data?.matches)) {
        const error = new Error('Sports API returned invalid fixtures during bonus bet verification.');
        error.statusCode = 502;
        throw error;
      }
      return result.data.matches;
    });
    const legsToHydrate = legs.filter((leg) => {
      const subtypeId = String(leg.market_subtype_id || '');
      if (!subtypeId) return false;
      const fixture = fixtures.find((item) => String(item?.parent_match_id || item?.game_id || '') === String(leg.match_id));
      if (!fixture) return false;
      return !(Array.isArray(fixture.markets) ? fixture.markets : []).some((market) => (
        String(market.sub_type_id || '') === subtypeId
          && String(market.specifiers || '') === String(leg.market_specifiers || '')
          && (Array.isArray(market.outcomes) ? market.outcomes : []).some((outcome) => (
            String(outcome.outcome_id || outcome.outcome_key || outcome.outcome_name || '') === String(leg.outcome_id || '')
            && ((outcome.active ?? outcome.status) === 1 || (outcome.active ?? outcome.status) === '1' || (outcome.active ?? outcome.status) === true)
          ))
      ));
    });
    const additionalMarketResults = await mapWithConcurrency(legsToHydrate, 6, async (leg) => {
      const eventMarkets = await fetchProviderEventMarkets(String(leg.match_id), String(leg.market_subtype_id));
      const marketName = String(leg.market || '').trim();
      return {
        matchId: String(leg.match_id),
        markets: eventMarkets.data.markets.map((market) => ({
          ...market,
          odd_type: market.odd_type || marketName || `Market ${leg.market_subtype_id}`,
        })),
      };
    });
    const failedMarketResult = additionalMarketResults.find((result) => result?.error);
    if (failedMarketResult) {
      console.error('Unable to verify additional registration bonus markets:', failedMarketResult.error);
      const error = new Error('Unable to verify current sportsbook markets. Please try again.');
      error.statusCode = 502;
      throw error;
    }
    const verifiedFixtures = fixtures.map((fixture) => {
      const matchId = String(fixture?.parent_match_id || fixture?.game_id || '');
      const additionalMarkets = additionalMarketResults
        .filter((result) => result.matchId === matchId)
        .flatMap((result) => result.markets);
      return additionalMarkets.length
        ? { ...fixture, markets: [...(Array.isArray(fixture.markets) ? fixture.markets : []), ...additionalMarkets] }
        : fixture;
    });
    const verifiedLegs = validateRegistrationBonusProviderLegs(legs, verifiedFixtures);
    const market = verifiedLegs.map((leg) => `${leg.home_team} vs ${leg.away_team}`).join(' | ');
    const selection = verifiedLegs.map((leg) => `${leg.selection} @ ${leg.odds.toFixed(2)}`).join(' | ');
    const bet = await supabaseRpc('place_bonus_bet', {
      p_user_id: user.id,
      p_market: market,
      p_selection: selection,
      p_stake: stake,
      p_bet_legs: verifiedLegs,
    });
    sendJson(response, 200, { bet });
  } catch (error) {
    console.error('Registration bonus bet placement failed:', error);
    sendJson(response, error.statusCode || 502, {
      error: error.message || 'Unable to place the registration bonus bet.',
    });
  }
}

async function handlePayDeposit(request, response) {
    if (request.method !== 'POST') {
      response.setHeader('Allow', 'POST');
      sendJson(response, 405, { error: 'Method not allowed.' });
      return;
    }
    
    let transactionReference = null;
    
    try {
      const user = await verifySupabaseUser(request);
      const body = await readJsonBody(request);
      const amount = Number(body.amount);
      if (!Number.isFinite(amount) || amount < 1) {
        sendJson(response, 400, { error: 'Enter a valid deposit amount.' });
        return;
      }
      if (!safaricomCallbackToken) {
        sendJson(response, 503, { error: 'Safaricom callback security is not configured.' });
        return;
      }
      if (!safaricomPasskey) {
        sendJson(response, 503, { error: 'Safaricom passkey is not configured.' });
        return;
      }
      const phone = await getSupabaseProfilePhone(user.id);
      if (!phone) {
        sendJson(response, 400, { error: 'Register a valid Kenyan phone number before depositing.' });
        return;
      }
      
      console.log('[STK Push] Starting deposit request:', {
        amount: Math.round(amount),
        phone: phone.replace(/\d(?=\d{4})/g, '*'), // Mask phone for security
        userId: user.id,
      });
      
      const timestamp = getSafaricomTimestamp();
      const password = Buffer.from(`${safaricomShortcode}${safaricomPasskey}${timestamp}`).toString('base64');
      
      let token;
      try {
        token = await getSafaricomAccessToken();
        console.log('[STK Push] Successfully obtained Safaricom access token');
      } catch (tokenError) {
        console.error('[STK Push] Failed to get access token:', tokenError.message);
        sendJson(response, 502, { error: 'Unable to authenticate with Safaricom. Please try again.' });
        return;
      }
      
      const callbackUrl = getSafaricomCallbackUrl(safaricomCallbackUrl, '/api/pay/callback/c2b');
      transactionReference = randomUUID();
      await supabaseRpc('create_m_pesa_deposit_request', {
        p_user_id: user.id,
        p_amount: Math.round(amount),
        p_phone: phone,
        p_external_reference: transactionReference,
        p_method: 'M-Pesa STK Push',
      });
      
      console.log('[STK Push] Making request to Safaricom API');
      const stkResponse = await fetch(`${getSafaricomBaseUrl()}/mpesa/stkpush/v1/processrequest`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          BusinessShortCode: safaricomShortcode,
          Password: password,
          Timestamp: timestamp,
          TransactionType: 'CustomerPayBillOnline',
          Amount: Math.round(amount),
          PartyA: phone,
          PartyB: safaricomShortcode,
          PhoneNumber: phone,
          CallBackURL: callbackUrl,
          AccountReference: phone,
          TransactionDesc: 'Vyrobet deposit',
        }),
        signal: AbortSignal.timeout(15000),
      });
      
      console.log('[STK Push] Received response:', {
        status: stkResponse.status,
        statusText: stkResponse.statusText,
        headers: Object.fromEntries(stkResponse.headers.entries()),
      });
      
      // Check if response has content before parsing
      const responseText = await stkResponse.text();
      console.log('[STK Push] Response body:', responseText);
      
      if (!responseText || responseText.trim() === '') {
        await supabaseRpc('fail_m_pesa_deposit', {
          p_external_reference: transactionReference,
          p_reason: 'Safaricom API returned empty response',
        });
        throw new Error('Safaricom API returned empty response. Please try again.');
      }
      
      let stkPayload;
      try {
        stkPayload = JSON.parse(responseText);
      } catch (parseError) {
        console.error('Failed to parse Safaricom response:', responseText);
        await supabaseRpc('fail_m_pesa_deposit', {
          p_external_reference: transactionReference,
          p_reason: `Invalid Safaricom response: ${parseError.message}`,
        });
        throw new Error('Safaricom API returned invalid response. Please try again.');
      }
      
      if (!stkResponse.ok || !stkPayload.CheckoutRequestID) {
        if (!stkResponse.ok) {
          await supabaseRpc('fail_m_pesa_deposit', {
            p_external_reference: transactionReference,
            p_reason: stkPayload.errorMessage || stkPayload.error || 'Safaricom STK Push request failed.',
          });
        }
        throw new Error(stkPayload.errorMessage || stkPayload.error || 'Safaricom STK Push request failed.');
      }
      await supabaseRpc('update_m_pesa_deposit_reference', {
        p_external_reference: transactionReference,
        p_provider_reference: stkPayload.CheckoutRequestID,
      });
      sendJson(response, 200, {
        transactionReference,
        merchantRequestId: stkPayload.MerchantRequestID,
        message: 'STK Push sent. Enter your M-Pesa PIN to complete the deposit.',
      });
    } catch (error) {
      console.error('[STK Push] Error caught in deposit handler:', error);
      
      // Try to fail the transaction if we have a reference
      if (transactionReference) {
        try {
          await supabaseRpc('fail_m_pesa_deposit', {
            p_external_reference: transactionReference,
            p_reason: error.message || 'Deposit request failed',
          });
        } catch (failError) {
          console.error('[STK Push] Failed to mark transaction as failed:', failError);
        }
      }
      
      // Always send a JSON response
      const statusCode = error.statusCode || 502;
      const errorMessage = error.message || 'Unable to start the M-Pesa deposit. Please try again.';
      
      try {
        sendJson(response, statusCode, { error: errorMessage });
      } catch (sendError) {
        console.error('[STK Push] Failed to send error response:', sendError);
        // Last resort - try to send plain text
        response.writeHead(statusCode, { 'Content-Type': 'text/plain' });
        response.end(errorMessage);
      }
    }
}

async function handlePayWithdraw(request, response) {
    if (request.method !== 'POST') {
      response.setHeader('Allow', 'POST');
      sendJson(response, 405, { error: 'Method not allowed.' });
      return;
    }
    try {
      const user = await verifySupabaseUser(request);
      const body = await readJsonBody(request);
      const amount = Number(body.amount);
      if (!Number.isFinite(amount) || amount < 100 || amount > 50000) {
        sendJson(response, 400, { error: 'Withdraw between KSh 100 and KSh 50,000.' });
        return;
      }
      if (!safaricomCallbackToken) {
        sendJson(response, 503, { error: 'Safaricom callback security is not configured.' });
        return;
      }
      if (!safaricomB2cResultUrl || !safaricomB2cTimeoutUrl) {
        sendJson(response, 503, { error: 'Safaricom B2C callback URLs are not configured.' });
        return;
      }
      if (!safaricomInitiatorName || !safaricomSecurityCredential) {
        sendJson(response, 503, { error: 'Safaricom B2C credentials are not configured.' });
        return;
      }
      const phone = await getSupabaseProfilePhone(user.id);
      if (!phone) {
        sendJson(response, 400, { error: 'Register a valid Kenyan phone number before withdrawing.' });
        return;
      }
      const token = await getSafaricomAccessToken();
      const queueTimeOutUrl = getSafaricomCallbackUrl(safaricomB2cTimeoutUrl, '/api/pay/callback/b2c');
      const resultUrl = getSafaricomCallbackUrl(safaricomB2cResultUrl, '/api/pay/callback/b2c');
      const externalReference = randomUUID();
      await supabaseRpc('create_m_pesa_withdrawal_request', {
        p_user_id: user.id,
        p_amount: Math.round(amount),
        p_phone: phone,
        p_external_reference: externalReference,
      });
      const b2cResponse = await fetch(`${getSafaricomBaseUrl()}/mpesa/b2c/v1/paymentrequest`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          InitiatorName: safaricomInitiatorName,
          SecurityCredential: safaricomSecurityCredential,
          CommandID: 'BusinessPayment',
          Amount: Math.round(amount),
          PartyA: safaricomShortcode,
          PartyB: phone,
          Remarks: 'Vyrobet withdrawal',
          QueueTimeOutURL: queueTimeOutUrl,
          ResultURL: resultUrl,
          Occasion: externalReference,
        }),
        signal: AbortSignal.timeout(15000),
      });
      const b2cPayload = await b2cResponse.json();
      if (!b2cResponse.ok || b2cPayload.ResponseCode !== '0') {
        await supabaseRpc('fail_m_pesa_withdrawal', {
          p_external_reference: externalReference,
          p_reason: b2cPayload.errorMessage || b2cPayload.ResponseDescription || 'B2C request failed.',
        });
        throw new Error(b2cPayload.errorMessage || b2cPayload.ResponseDescription || 'Safaricom B2C request failed.');
      }
      if (!b2cPayload.ConversationID) {
        throw new Error('Safaricom accepted the withdrawal but did not return a conversation ID. The request remains pending.');
      }
      await supabaseRpc('update_m_pesa_withdrawal_reference', {
        p_external_reference: externalReference,
        p_conversation_id: b2cPayload.ConversationID,
      });
      sendJson(response, 200, {
        transactionReference: externalReference,
        message: 'Withdrawal submitted. Safaricom will confirm the payout.',
      });
    } catch (error) {
      console.error('M-Pesa withdrawal request failed:', error);
      sendJson(response, error.statusCode || 502, { error: error.message || 'Unable to start the M-Pesa withdrawal.' });
    }
}

async function handlePayCallback(request, response) {
    if (request.method !== 'POST') {
      response.setHeader('Allow', 'POST');
      sendJson(response, 405, { error: 'Method not allowed.' });
      return;
    }
    if (!safaricomCallbackToken) {
      sendJson(response, 503, { error: 'Safaricom callback security is not configured.' });
      return;
    }
    if (!isAuthorizedSafaricomCallback(request)) {
      sendJson(response, 401, { error: 'Invalid Safaricom callback token.' });
      return;
    }
    try {
      const payload = await readJsonBody(request);
      const callbackPath = new URL(request.url || '/', 'http://localhost').pathname;
      if (callbackPath.endsWith('/b2c')) {
        const result = payload?.Result || {};
        const conversationId = String(result.ConversationID || result.OriginatorConversationID || '');
        const resultCode = Number(result.ResultCode);
        if (!conversationId) {
          sendJson(response, 400, { error: 'Missing conversation ID.' });
          return;
        }
        if (resultCode === 0) {
          const receipt = result?.ResultParameters?.ResultParameter?.find((item) => item.Key === 'TransactionReceipt')?.Value;
          await supabaseRpc('record_m_pesa_provider_callback', {
            p_provider_reference: conversationId,
            p_transaction_kind: 'Withdrawal',
            p_succeeded: true,
            p_amount: null,
            p_phone: null,
            p_receipt: String(receipt || ''),
            p_failure_reason: null,
          });
        } else {
          await supabaseRpc('record_m_pesa_provider_callback', {
            p_provider_reference: conversationId,
            p_transaction_kind: 'Withdrawal',
            p_succeeded: false,
            p_amount: null,
            p_phone: null,
            p_receipt: null,
            p_failure_reason: String(result.ResultDesc || 'B2C withdrawal failed.'),
          });
        }
        sendJson(response, 200, { ResultCode: 0, ResultDesc: 'Accepted' });
        return;
      }

      const stkCallback = payload?.Body?.stkCallback;
      if (stkCallback) {
        const externalReference = String(stkCallback.CheckoutRequestID || '');
        if (!externalReference) {
          sendJson(response, 400, { error: 'Missing checkout request ID.' });
          return;
        }
        if (Number(stkCallback.ResultCode) === 0) {
          const metadata = stkCallback.CallbackMetadata?.Item || [];
          const getMetadata = (key) => metadata.find((item) => item.Name === key)?.Value;
          await supabaseRpc('record_m_pesa_provider_callback', {
            p_provider_reference: externalReference,
            p_transaction_kind: 'Deposit',
            p_succeeded: true,
            p_amount: Number(getMetadata('Amount') || 0),
            p_phone: normalizeKenyanPhone(getMetadata('PhoneNumber')),
            p_receipt: String(getMetadata('MpesaReceiptNumber') || ''),
            p_failure_reason: null,
          });
        } else {
          await supabaseRpc('record_m_pesa_provider_callback', {
            p_provider_reference: externalReference,
            p_transaction_kind: 'Deposit',
            p_succeeded: false,
            p_amount: null,
            p_phone: null,
            p_receipt: null,
            p_failure_reason: String(stkCallback.ResultDesc || 'STK Push failed.'),
          });
        }
        sendJson(response, 200, { ResultCode: 0, ResultDesc: 'Accepted' });
        return;
      }

      const receipt = String(payload.TransID || '');
      const amount = Number(payload.TransAmount || 0);
      const phone = normalizeKenyanPhone(payload.MSISDN);
      const accountReference = normalizeKenyanPhone(payload.BillRefNumber);
      if (!receipt || amount <= 0 || !phone || accountReference !== phone) {
        sendJson(response, 400, { error: 'Invalid C2B confirmation.' });
        return;
      }
      await supabaseRpc('complete_m_pesa_deposit', {
        p_external_reference: receipt,
        p_receipt: receipt,
        p_amount: amount,
        p_phone: phone,
      });
      sendJson(response, 200, { ResultCode: 0, ResultDesc: 'Accepted' });
    } catch (error) {
      console.error('M-Pesa callback failed:', error);
      sendJson(response, error.statusCode || 500, { error: error.message || 'Unable to process M-Pesa callback.' });
    }
}
async function handleEvents(requestUrl, response, request) {
  const requestedDay = String(requestUrl.searchParams.get('day') || '').trim();
  const day = requestedDay ? resolveDay(requestedDay) : null;
  const sportId = requestUrl.searchParams.get('sport_id');
  const competitionId = requestUrl.searchParams.get('competition_id');
  if (requestedDay && !day) {
    sendJson(response, 400, { error: 'Provide a valid day in YYYY-MM-DD format.' });
    return;
  }

  if (!sportsCatalog.some((sport) => sport.id === sportId) || (competitionId && !/^\d+$/.test(competitionId))) {
    sendJson(response, 400, { error: 'Choose a supported sport and valid competition.' });
    return;
  }
  const cacheKey = `events:${day || currentProviderDay()}:${sportId}:${competitionId || 'all'}`;
  const cached = getCachedApiResponse(cacheKey);
  if (cached) {
    sendJson(response, 200, cached);
    return;
  }

  try {
    if (competitionId && day) {
      const payload = await getProviderData({ day, sportId, competitionId, perPage: 200 });
      if (!Array.isArray(payload.data.matches)) {
        throw new Error('Sports API returned an invalid matches list.');
      }
      sendJson(response, 200, payload);
      return;
    }

    if (competitionId) {
      const days = await getAvailableFixtureDays(sportId);
      const results = await mapWithConcurrency(days, 6, async (fixtureDay) => {
        const payload = await getProviderData({
          day: fixtureDay,
          sportId,
          competitionId,
          perPage: 200,
        });
        if (!Array.isArray(payload.data.matches)) {
          throw new Error(`Sports API returned invalid fixtures for competition ${competitionId}.`);
        }
        return payload.data.matches;
      });
      const matches = [];
      const failures = [];
      const seenMatchIds = new Set();
      results.forEach((result, index) => {
        const fixtureDay = days[index];
        if (result.error) {
          failures.push({ id: fixtureDay, name: `${fixtureDay} fixtures` });
          console.error(`Failed to load competition ${competitionId} fixtures for ${fixtureDay}:`, result.error);
          return;
        }
        result.forEach((match) => {
          const matchId = String(match.parent_match_id || match.game_id || '');
          if (!matchId || seenMatchIds.has(matchId)) return;
          seenMatchIds.add(matchId);
          matches.push(match);
        });
      });
      matches.sort((left, right) => String(left.start_time || '').localeCompare(String(right.start_time || '')));
      const payload = {
        status_code: 200,
        data: {
          matches,
          failures,
          competition_count: matches.length ? 1 : 0,
          fixture_day_count: days.length,
          meta: { total: matches.length },
        },
      };
      if (failures.length === 0) cacheApiResponse(cacheKey, payload, FIXTURES_CACHE_TTL);
      sendJson(response, 200, payload);
      return;
    }

    const result = day
      ? { ...(await getAllSportFixtures(day, sportId)), fixtureDayCount: 1 }
      : await getAllFutureSportFixtures(sportId);
    const payload = {
      status_code: 200,
      data: {
        matches: result.matches,
        failures: result.failures,
        competition_count: result.competitionCount,
        fixture_day_count: result.fixtureDayCount,
        meta: { total: result.matches.length },
      },
    };
    if (result.failures.length === 0) cacheApiResponse(cacheKey, payload, FIXTURES_CACHE_TTL);
    sendJson(response, 200, payload);
  } catch (error) {
    console.error('Sports fixtures request failed:', error);
    sendJson(response, 502, { error: 'Unable to load fixtures from the sports data provider.' });
  }
}

const strippedApiPaths = new Set([
  '/catalog',
  '/events',
  '/events/all',
  '/live',
  '/vyro-league',
  '/results',
  '/event-markets',
]);

const server = createServer(async (request, response) => {
  try {
    const requestUrl = new URL(request.url || '/', 'http://localhost');
    if ((strippedApiPaths.has(requestUrl.pathname) || requestUrl.pathname.startsWith("/pay/") || requestUrl.pathname.startsWith("/casino/") || requestUrl.pathname.startsWith("/admin/casino/") || requestUrl.pathname.startsWith("/aviator/") || requestUrl.pathname.startsWith("/bonus-bet"))
      && (requestUrl.pathname !== '/live' || String(request.headers.accept || '').includes('application/json'))) {
      requestUrl.pathname = `/api${requestUrl.pathname}`;
    }
    if (requestUrl.pathname === '/api/casino/launch') {
      await handleCasinoLaunch(request, response);
      return;
    }
    if (requestUrl.pathname === '/api/admin/casino/status') {
      await handleCasinoAdminStatus(request, response);
      return;
    }
    const walletAction = {
      '/api/aviator/validate': 'validate',
      '/api/aviator/balance': 'balance',
      '/api/aviator/debit': 'debit',
      '/api/aviator/credit': 'credit',
    }[requestUrl.pathname];
    if (walletAction) {
      await handlePushVaultWallet(request, response, walletAction);
      return;
    }
    if (requestUrl.pathname === '/api/bonus-bet') {
      await handleBonusBet(request, response);
      return;
    }
    if (requestUrl.pathname === '/api/pay/deposit') {
      await handlePayDeposit(request, response);
      return;
    }
    if (requestUrl.pathname === '/api/pay/withdraw') {
      await handlePayWithdraw(request, response);
      return;
    }
    if (requestUrl.pathname === '/api/pay/callback/c2b' || requestUrl.pathname === '/api/pay/callback/b2c') {
      await handlePayCallback(request, response);
      return;
    }
    if (requestUrl.pathname === '/api/results/save') {
      await handleResultsSave(request, response);
      return;
    }
    if (requestUrl.pathname === '/api/results/list') {
      await handleResultsList(requestUrl, response);
      return;
    }
    if (requestUrl.pathname === '/api/cashout') {
      await handleCashout(request, response);
      return;
    }
    if (requestUrl.pathname === '/api/settle') {
      triggerSettlement();
      sendJson(response, 200, { triggered: true });
      return;
    }
    if (requestUrl.pathname === '/api/catalog' || requestUrl.pathname === '/api/events' || requestUrl.pathname === '/api/events/all' || requestUrl.pathname === '/api/vyro-league' || requestUrl.pathname === '/api/live' || requestUrl.pathname === '/api/casino/games' || requestUrl.pathname === '/api/results' || requestUrl.pathname === '/api/event-markets') {
      if (request.method !== 'GET') {
        response.setHeader('Allow', 'GET');
        sendJson(response, 405, { error: 'Method not allowed.' });
        return;
      }
      if (requestUrl.pathname === '/api/catalog') await handleCatalog(requestUrl, response);
      else if (requestUrl.pathname === '/api/event-markets') await handleEventMarkets(requestUrl, response);
      else if (requestUrl.pathname === '/api/casino/games') await handleCasinoGames(request, response);
      else if (requestUrl.pathname === '/api/live') await handleLive(requestUrl, response);
      else if (requestUrl.pathname === '/api/events/all') await handleAllEvents(requestUrl, response);
      else if (requestUrl.pathname === '/api/vyro-league') await handleVyroLeague(requestUrl, response);
      else if (requestUrl.pathname === '/api/results') await handleResults(requestUrl, response);
      else await handleEvents(requestUrl, response);
      return;
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD' });
      response.end();
      return;
    }
    let filePath;
    let contentType;
    const asset = staticFiles.get(requestUrl.pathname)
      || (/^\/sports\/[^/]+\/[^/]+$/.test(requestUrl.pathname)
        ? ['dist/index.html', 'text/html; charset=utf-8']
        : null);
    if (asset) {
      const [fileName, mappedContentType] = asset;
      filePath = join(root, fileName);
      contentType = mappedContentType;
    } else if (requestUrl.pathname.startsWith('/assets/')) {
      let relativePath;
      try {
        relativePath = decodeURIComponent(requestUrl.pathname.slice('/assets/'.length));
      } catch {
        response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
        response.end('Invalid asset path');
        return;
      }
      const assetsRoot = resolve(root, 'dist', 'assets');
      filePath = resolve(assetsRoot, relativePath);
      if (!filePath.startsWith(`${assetsRoot}${sep}`)) {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        response.end('Not found');
        return;
      }
      contentType = assetContentTypes.get(extname(filePath).toLowerCase()) || 'application/octet-stream';
    } else {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Not found');
      return;
    }

    const contents = await readFile(filePath);
    response.writeHead(200, {
      'Content-Type': contentType,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': requestUrl.pathname.startsWith('/assets/')
        ? 'public, max-age=31536000, immutable'
        : 'no-cache',
    });
    response.end(request.method === 'HEAD' ? undefined : contents);
  } catch (error) {
    console.error('Local server request failed:', error);
    if (!response.headersSent) sendJson(response, 500, { error: 'An internal server error occurred.' });
    else response.end();
  }
});

server.listen(port, '0.0.0.0', () => {
  console.log(`Vyrobet running at http://0.0.0.0:${port}`);
});

server.on('error', (error) => {
  console.error('Unable to start the local server:', error);
  process.exitCode = 1;
});
