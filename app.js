const pageButtons = document.querySelectorAll('[data-page]');
const sportsPage = document.querySelector('#sports-page');
const liveResultsShortcutRow = document.querySelector('#live-results-shortcut-row');
const liveResultsShortcut = document.querySelector('#live-results-shortcut');
const liveResultsShortcutCount = document.querySelector('#live-results-shortcut-count');
const liveResultsModal = document.querySelector('#live-results-modal');
const liveResultsList = document.querySelector('#live-results-list');
const liveResultsPagination = document.querySelector('#live-results-pagination');
const liveResultsStatus = document.querySelector('#live-results-status');
const liveResultsCount = document.querySelector('#live-results-count');
const liveResultsDay = document.querySelector('#live-results-day');
const liveResultsRefresh = document.querySelector('#live-results-refresh');
const casinoPage = document.querySelector('#casino-page');
const casinoGamesContainer = document.querySelector('#casino-games');
const casinoCategoryStatus = document.querySelector('#casino-category-status');
const casinoApiStatus = document.querySelector('#casino-api-status');
const casinoRetryButton = document.querySelector('#casino-retry-button');
const casinoGameCount = document.querySelector('#casino-game-count');
const casinoLaunchIndicator = document.querySelector('#casino-launch-indicator');
const vyroLeaguePage = document.querySelector('#vyro-league-page');
const vyroLeagueStatus = document.querySelector('#vyro-league-status');
const vyroLeagueFeed = document.querySelector('#vyro-league-feed');
const jackpotPage = document.querySelector('#jackpots-page');
const jackpotWeeklyDetails = document.querySelector('#jackpot-weekly-details');
const jackpotDailyDetails = document.querySelector('#jackpot-daily-details');
const promotionsPage = document.querySelector('#promotions-page');
const appInstallPage = document.querySelector('#app-install-page');
const installAppButton = document.querySelector('#install-app-button');
const installAppStatus = document.querySelector('#install-app-status');
const accountPage = document.querySelector('#account-page');
const policyModal = document.querySelector('#policy-modal');
const policyModalTitle = document.querySelector('#policy-modal-title');
const policyModalKicker = document.querySelector('#policy-modal-kicker');
const policyModalBody = document.querySelector('#policy-modal-body');
const heroPage = document.querySelector('.hero');
const heroSlides = [...document.querySelectorAll('[data-hero-slide]')];
const heroSlideDots = [...document.querySelectorAll('[data-hero-slide-to]')];
const heroPreviousButton = document.querySelector('[data-hero-previous]');
const heroNextButton = document.querySelector('[data-hero-next]');
const heroControls = document.querySelector('.hero__controls');
const heroAutoplayButton = document.querySelector('[data-hero-autoplay]');
const heroAnnouncement = document.querySelector('.hero__announcement');
const navLinks = document.querySelectorAll('.nav-link[data-page]');
const mobileNavItems = document.querySelectorAll('.mobile-bottom-nav [data-page]');
const toast = document.querySelector('#toast');
const eventsContainer = document.querySelector('#events');
const feedStatus = document.querySelector('#feed-status');
const mobileSlipBar = document.querySelector('#mobile-slip-bar');
const mobileSlipCount = document.querySelector('#mobile-slip-count');
const mobileSlipReturn = document.querySelector('#mobile-slip-return');
const liveCount = document.querySelector('#live-count');
const topLiveCount = document.querySelector('#top-live-count');
const dayInput = document.querySelector('#event-day');
const refreshButton = document.querySelector('#refresh-events');
const sportsList = document.querySelector('#sports-list');
const sportsSidebar = document.querySelector('#sports-sidebar');
const sportsSidebarBackdrop = document.querySelector('#sports-sidebar-backdrop');
const sportsSidebarClose = document.querySelector('#sports-sidebar-close');
const sportsMenuToggle = document.querySelector('#sports-menu-toggle');
const sportsMenuMedia = window.matchMedia('(max-width: 720px)');
const liveSportFilters = document.querySelector('#live-sport-filters');
const competitionSelect = document.querySelector('#competition-select');
const competitionTitle = document.querySelector('#competition-title');
const fixtureCount = document.querySelector('#fixture-count');
let toastTimer;
let accountTransactionInProgress = false;
let settlementSyncInProgress = false;
let selectedBetHistoryFilter = 'All';
const deletingBetIds = new Set();
const PLAYER_PAGE_SIZE = 20;
const FIXTURE_BATCH_SIZE = 20;
let visibleFixtureCount = FIXTURE_BATCH_SIZE;
let sportsbookResultsPage = 1;
let accountTransactionsPage = 1;
let betHistoryPage = 1;
let casinoGamesCache = [];
let casinoGamesLoaded = false;
let casinoGamesLoading = false;
let selectedCasinoCategory = 'all';
const transactionsPagination = document.querySelector('#transactions-pagination');
const betHistoryPagination = document.querySelector('#bet-history-pagination');

const policyContent = {
  terms: {
    kicker: 'TERMS & CONDITIONS',
    title: 'Terms & Conditions',
    sections: [
      {
        title: 'Sportsbook betting',
        paragraphs: [
          'Sportsbook bets are placed using funds in your available account balance. Supported markets are settled automatically when final results are available from the sports results provider.',
          'Virtual leagues, jackpots, promotions, and casino preview links may be simulated or unavailable for real-money play.',
        ],
      },
      {
        title: 'Account use',
        paragraphs: [
          'You must be 18 or older and must provide accurate account and contact details. Keep your login details secure and notify customer care if you believe your account has been accessed without permission.',
        ],
      },
      {
        title: 'Fair use',
        paragraphs: [
          'Do not misuse the platform, attempt unauthorized access, interfere with service operation, or use automated tools that disrupt the experience.',
        ],
      },
      {
        title: 'Responsible play',
        paragraphs: [
          'Use the platform responsibly. Set limits, take breaks, and stop if play no longer feels fun. Responsible-play support is available through customer care.',
        ],
      },
    ],
  },
  privacy: {
    kicker: 'PRIVACY POLICY',
    title: 'Privacy Policy',
    sections: [
      {
        title: 'Information we use',
        paragraphs: [
          'Vyrobet may process account details such as your name, email address, phone number, profile settings, authentication records, wallet transactions, and bet history.',
        ],
      },
      {
        title: 'How information is used',
        paragraphs: [
          'Information is used to operate account features, record wallet and betting activity, provide customer care, protect the platform, and improve reliability.',
        ],
      },
      {
        title: 'Storage and providers',
        paragraphs: [
          'Account and activity data may be stored through Supabase. Browser storage may remember session or preference information. Sports and casino provider feeds may receive technical requests needed to display their data.',
        ],
      },
      {
        title: 'Sharing and choices',
        paragraphs: [
          'Personal information is not sold. It may be shared only with service providers needed to operate the platform or when required by law. Contact customer care to ask about account information or correction requests.',
        ],
      },
    ],
  },
  cookies: {
    kicker: 'COOKIE POLICY',
    title: 'Cookie Policy',
    sections: [
      {
        title: 'Essential browser storage',
        paragraphs: [
          'Vyrobet uses essential browser storage to keep authentication sessions, preferences, and preview activity available between visits.',
        ],
      },
      {
        title: 'No advertising cookies',
        paragraphs: [
          'The current platform does not intentionally use advertising cookies or marketing trackers. Third-party services used by the site may apply their own storage or cookie practices.',
        ],
      },
      {
        title: 'Managing storage',
        paragraphs: [
          'You can clear browser storage through your browser settings. Clearing essential storage may sign you out or reset locally saved preferences.',
        ],
      },
    ],
  },
  responsible: {
    kicker: 'RESPONSIBLE PLAY',
    title: 'Responsible Play',
    sections: [
      {
        title: 'Keep play fun',
        paragraphs: [
          'Set limits, take breaks, and stop if gambling or preview play no longer feels fun. Do not chase losses or use money needed for essentials.',
        ],
      },
      {
        title: 'Age and access',
        paragraphs: [
          'Vyrobet is intended for adults aged 18 or older. Keep account details secure and do not allow minors to access your account.',
        ],
      },
      {
        title: 'Get support',
        paragraphs: [
          'If play is causing stress or affecting daily life, pause and seek support from a qualified professional or a local responsible-gambling support service.',
        ],
      },
    ],
  },
  'customer-care': {
    kicker: 'CUSTOMER CARE',
    title: 'Customer Care',
    sections: [
      {
        title: 'Contact Vyrobet',
        paragraphs: [
          'For account, transaction, platform, or policy questions, contact customer care using the details below.',
        ],
        links: [
          { label: '0112-800-325', href: 'tel:+254112800325' },
          { label: 'admin@vyrosocial.com', href: 'mailto:admin@vyrosocial.com' },
        ],
      },
      {
        title: 'When contacting support',
        paragraphs: [
          'Include your account email and a short description of the issue. Do not send passwords or other sensitive authentication details.',
        ],
      },
    ],
  },
};

function getPageSlice(items, requestedPage, pageSize = PLAYER_PAGE_SIZE) {
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const currentPage = Math.min(Math.max(1, requestedPage), pageCount);
  const start = (currentPage - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    currentPage,
    pageCount,
  };
}

function renderPaginationControls(container, page, pageCount, onPageChange) {
  container.replaceChildren();
  container.hidden = pageCount <= 1;
  if (container.hidden) return;
  const previous = createElement('button', '', 'Previous');
  previous.type = 'button';
  previous.disabled = page <= 1;
  previous.addEventListener('click', () => onPageChange(page - 1));
  const label = createElement('span', '', `Page ${page} of ${pageCount}`);
  label.setAttribute('aria-live', 'polite');
  const next = createElement('button', '', 'Next');
  next.type = 'button';
  next.disabled = page >= pageCount;
  next.addEventListener('click', () => onPageChange(page + 1));
  container.append(previous, label, next);
}
function formatKes(value) {
  const amount = Number(value);
  return `KSh ${(Number.isFinite(amount) ? amount : 0).toLocaleString('en-KE', { maximumFractionDigits: 2 })}`;
}

const supabaseConfig = window.VYROBET_SUPABASE_CONFIG;
const supabaseClient = window.supabase?.createClient(
  supabaseConfig?.url,
  supabaseConfig?.anonKey,
  { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } },
);
let accountBetsLoaded = !supabaseClient;
let currentAccount = {
  signedIn: false,
  balance: 0,
  transactions: [],
  bets: [],
  name: '',
  email: '',
  phone: '',
};
let selectedPicks = [];
let betSubmissionInProgress = false;
let selectedStatus = 'All';
let selectedSportId = '';
let selectedCompetitionId = 'all';
const expandedBetHistoryIds = new Set();
let sportsCatalog = [];
let catalogRequestId = 0;
let fixturesRequestId = 0;
let liveRefreshTimer = 0;
let liveRefreshInProgress = false;
let liveCountTimer = 0;
let sportsbookResultsRequestId = 0;
let vyroLeagueRequestId = 0;
let vyroLeagueLoaded = false;
const adminStateKey = 'vyrobet-admin-state';
const sportsbookResultsKey = 'vyrobet-sportsbook-results';
const sportsbookResultsApiUrl = 'https://api.pushvault.shop/api/v1/sports/results';
const BET_HISTORY_LIVE_CACHE_TTL = 30000;
const BET_HISTORY_RESULTS_CACHE_TTL = 60000;
const betHistoryLiveCache = new Map();
const betHistoryLiveRequests = new Map();
const betHistoryResultsCache = new Map();
const betHistoryResultsRequests = new Map();
const sportsbookResultSportIds = {
  soccer: '1',
  esoccer: '137',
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
let supabaseAdminState = {};
let supabaseVyroLeagueGames = {};
let currentJackpotPredictions = { daily: {}, weekly: {} };
const jackpotActionBusyTypes = new Set();
const jackpotResultsRequestIds = { daily: 0, weekly: 0 };
let selectedJackpotBetFilter = 'All';
let jackpotMyBetsPage = 1;
const jackpotMyBetsModal = document.querySelector('#jackpot-my-bets-modal');
const jackpotMyBetsPagination = document.querySelector('#jackpot-my-bets-pagination');
let settlingVirtualBetIds = new Set();
let pendingRegistration = null;
const sportFixturesCache = new Map();
const LIVE_REFRESH_INTERVAL = 30000;
const VIRTUAL_FIRST_HALF_DURATION = 25000;
const VIRTUAL_MATCH_DURATION = 50000;
const VIRTUAL_RESULT_RETENTION = 24 * 60 * 60 * 1000;
const VIRTUAL_RESULT_REVIEW_DELAY = 10000;
const virtualSessions = new Map();
let virtualMatchTimer = 0;
let virtualLeagueRotationTimer = 0;
const virtualLeagueCycles = new Map();
let activeVirtualLeagueCategory = '';
let deferredInstallPrompt = null;
const allSportsView = { id: 'all', name: 'All sports', competitions: [] };

const emptySlip = document.querySelector('#empty-slip');
const slipContent = document.querySelector('#slip-content');
const slipPicksList = document.querySelector('#slip-picks');
const betCount = document.querySelector('#bet-count');
const stakeInput = document.querySelector('#stake');
const betSlipAside = document.querySelector('.bet-slip');
const openBetSlipButton = document.querySelector('#open-bet-slip');
const modalEmptySlip = document.querySelector('#modal-empty-slip');
const modalSlipContent = document.querySelector('#modal-slip-content');
const modalSlipPicksList = document.querySelector('#modal-slip-picks');
const modalStakeInput = document.querySelector('#modal-stake');
const betSlipModal = document.querySelector('#bet-slip-modal');

sportsPage.append(betSlipAside);

function showToast(message) {
  toast.textContent = message;
  toast.classList.add('is-visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 2600);
}

async function loadSupabaseAdminState() {
  if (!supabaseClient) return;
  try {
    const [settingsResult, gamesResult] = await Promise.all([
      supabaseClient.from('admin_settings').select('*').in('key', ['jackpots', 'vyro_league']),
      supabaseClient.from('vyro_league_games').select('*').order('position'),
    ]);
    const error = settingsResult.error || gamesResult.error;
    if (error) throw error;
    const settings = settingsResult.data || [];
    const jackpots = settings.find((item) => item.key === 'jackpots')?.value || {};
    const vyroLeague = settings.find((item) => item.key === 'vyro_league')?.value || {};
    supabaseAdminState = {
      daily: jackpots.daily || {},
      weekly: jackpots.weekly || {},
      vyroLeague,
    };
    supabaseVyroLeagueGames = {};
    (gamesResult.data || []).forEach((row) => {
      supabaseVyroLeagueGames[row.league_key] ||= [];
      supabaseVyroLeagueGames[row.league_key].push({
        fixture: row.fixture_data,
        teams: `${row.fixture_data?.home_team || 'Home team'} vs ${row.fixture_data?.away_team || 'Away team'}`,
        time: String(row.fixture_data?.start_time || '').replace(' ', 'T').slice(0, 16),
      });
    });
  } catch (error) {
    console.error('Unable to load Supabase admin state:', error);
    showToast(error.message || 'Unable to load published admin content.');
  }
}

function getAdminState() {
  if (supabaseAdminState.daily || supabaseAdminState.vyroLeague) return supabaseAdminState;
  try {
    return JSON.parse(localStorage.getItem(adminStateKey) || '{}');
  } catch {
    return {};
  }
}

function setPage(page) {
  if (page === 'account' && !getAccountState().signedIn) {
    openAuthModal('sign-in-modal');
    return;
  }
  const showSportsBook = page === 'sports' || page === 'live' || page === 'vyro-league';
  document.body.classList.toggle('mobile-sports-scroll', page === 'sports');
  document.body.classList.toggle('mobile-live-scroll', page === 'live');
  if (page === 'vyro-league') {
    vyroLeaguePage.insertBefore(betSlipAside, vyroLeaguePage.querySelector('.vyro-results'));
  } else {
    sportsPage.append(betSlipAside);
  }

  sportsPage.hidden = page !== 'sports' && page !== 'live';
  liveResultsShortcutRow.hidden = page !== 'live';
  if (page !== 'live' && liveResultsModal.open) liveResultsModal.close();
  betSlipAside.hidden = !showSportsBook;
  openBetSlipButton.hidden = !showSportsBook;
  liveSportFilters.hidden = page !== 'live';
  betSlipModal.classList.toggle('bet-slip-modal--league', page === 'vyro-league');
  document.querySelector('#bet-slip-title').textContent = page === 'vyro-league'
    ? 'Vyro League slip'
    : 'Bet slip';
  document.querySelector('#bet-slip-modal-kicker').textContent = page === 'vyro-league'
    ? 'VYRO LEAGUE / SRL PICKS'
    : 'YOUR PICKS';
  document.querySelector('#bet-slip-modal-title').textContent = page === 'vyro-league'
    ? 'League bet slip'
    : 'Bet slip';
  casinoPage.hidden = page !== 'casino';
  if (page === 'casino') loadCasinoGames();
  vyroLeaguePage.hidden = page !== 'vyro-league';
  jackpotPage.hidden = page !== 'jackpots';
  promotionsPage.hidden = page !== 'promotions';
  appInstallPage.hidden = page !== 'app';
  accountPage.hidden = page !== 'account';
  heroPage.hidden = page !== 'sports' && page !== 'home';
  navLinks.forEach((link) => {
    const active = link.dataset.page === page;
    link.classList.toggle('is-active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  mobileNavItems.forEach((item) => {
    const active = item.dataset.page === page;
    item.classList.toggle('is-active', active);
    if (active) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  });
  document.querySelector('.main-nav').classList.remove('is-open');
  document.querySelector('.menu-toggle').setAttribute('aria-expanded', 'false');
  document.querySelector('.menu-toggle').setAttribute('aria-label', 'Open navigation');
  setSportsMenuOpen(false);
  if (page === 'vyro-league' && !vyroLeagueLoaded) loadVyroLeagueFixtures();
  if (page === 'jackpots') {
    loadSupabaseAdminState().then(() => {
      applyAdminJackpotState('weekly');
      applyAdminJackpotState('daily');
      refreshJackpotHistoricalResults('weekly');
      refreshJackpotHistoricalResults('daily');
    });
  }
  if (page === 'live') activateEventFilter('Live');
  if (page === 'live') {
    renderLiveSportFilters();
    renderSportsbookResults();
  }
  if (page === 'sports') {
    selectedStatus = 'All';
    document.querySelectorAll('.filter-chip[data-filter]').forEach((chip) => {
      chip.classList.toggle('is-active', chip.dataset.filter === 'All');
    });
    selectedSportId = 'soccer';
    renderSports();
    populateCompetitionSelect();
    selectSport('soccer');
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

document.body.classList.add('mobile-sports-scroll');

function updateCasinoApiStatus(message) {
  const dot = casinoApiStatus.querySelector('.casino-api-status__dot') || createElement('span', 'casino-api-status__dot');
  casinoApiStatus.replaceChildren(dot, document.createTextNode(message));
}

function getSafeCasinoUrl(value, base = 'https://api.pushvault.shop') {
  if (typeof value !== 'string' || !value.trim()) return '';
  try {
    const url = new URL(value, base);
    return url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}

function renderCasinoGame(game) {
  const card = createElement('article', 'casino-game-card');
  const imageUrl = getSafeCasinoUrl(game.thumbnail);
  if (imageUrl) {
    const image = createElement('img', 'casino-game-card__image');
    image.src = imageUrl;
    image.alt = `${game.title} game artwork`;
    image.loading = 'lazy';
    image.referrerPolicy = 'no-referrer';
    image.addEventListener('error', () => {
      image.replaceWith(createElement('div', 'casino-game-card__art', game.title.slice(0, 1)));
    }, { once: true });
    card.append(image);
  } else {
    card.append(createElement('div', 'casino-game-card__art', game.title.slice(0, 1)));
  }

  const details = createElement('div', 'casino-game-card__details');
  const provider = createElement('small', 'casino-game-card__provider', game.provider);
  const title = createElement('h4', '', game.title);
  const category = createElement('span', 'casino-game-card__category', game.category.replace(/[-_]/g, ' '));
  details.append(provider, title, category);
  if (game.isNew) details.append(createElement('span', 'casino-game-card__badge', 'New'));

  const demoUrl = getSafeCasinoUrl(game.demoUrl);
  if (demoUrl) {
    const playLink = createElement('a', 'casino-game-action', 'Play preview ↗');
    playLink.href = demoUrl;
    playLink.target = '_blank';
    playLink.rel = 'noopener noreferrer';
    playLink.setAttribute('aria-label', `Open ${game.title} preview in a new tab`);
    playLink.addEventListener('click', () => {
      casinoLaunchIndicator.textContent = 'Opening provider preview';
    });
    details.append(playLink);
  } else {
    const unavailable = createElement('button', 'casino-game-action casino-game-action--disabled', 'Launch unavailable');
    unavailable.type = 'button';
    unavailable.disabled = true;
    unavailable.title = 'This title requires the provider game-launch API.';
    details.append(unavailable);
  }

  card.append(details);
  return card;
}

function renderCasinoGames() {
  const filteredGames = casinoGamesCache.filter((game) => {
    const categories = new Set([game.category, ...(game.categories || [])].map((category) => String(category).toLowerCase()));
    if (selectedCasinoCategory === 'all') return true;
    if (selectedCasinoCategory === 'casino') return categories.has('casino') || categories.has('slots');
    if (selectedCasinoCategory === 'featured') return game.isFeatured || game.isHot;
    return categories.has(selectedCasinoCategory);
  });
  casinoGameCount.textContent = `${filteredGames.length} games`;
  casinoCategoryStatus.textContent = filteredGames.length
    ? `Showing ${filteredGames.length} of ${casinoGamesCache.length} active casino games. Preview links open on the provider site.`
    : 'No games are available in this category.';
  casinoGamesContainer.replaceChildren(
    ...(filteredGames.length
      ? filteredGames.map(renderCasinoGame)
      : [createElement('p', 'casino-games-empty', 'No games match this category.')]),
  );
}

async function loadCasinoGames() {
  if (casinoGamesLoaded || casinoGamesLoading) return;
  casinoGamesLoading = true;
  updateCasinoApiStatus('Loading catalogue…');
  casinoGameCount.textContent = 'Loading…';
  casinoCategoryStatus.textContent = 'Loading active casino games from PushVault…';
  casinoRetryButton.hidden = true;
  casinoGamesContainer.setAttribute('aria-busy', 'true');
  casinoGamesContainer.replaceChildren(...Array.from({ length: 6 }, () => {
    const skeleton = createElement('div', 'casino-game-skeleton');
    skeleton.setAttribute('aria-hidden', 'true');
    return skeleton;
  }));
  try {
    const response = await fetch('/api/casino/games', {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(15000),
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || 'Unable to load casino games.');
    if (!Array.isArray(payload.games)) throw new Error('Casino games API returned an invalid game list.');
    casinoGamesCache = payload.games;
    casinoGamesLoaded = true;
    updateCasinoApiStatus(payload.source === 'catalog' ? 'Catalog API connected' : 'Legacy catalogue active');
    casinoLaunchIndicator.textContent = `${casinoGamesCache.filter((game) => game.demoUrl).length} preview links available`;
    renderCasinoGames();
  } catch (error) {
    console.error('Unable to load casino games:', error);
    updateCasinoApiStatus('Catalogue unavailable');
    casinoGameCount.textContent = 'Unavailable';
    casinoCategoryStatus.textContent = 'Could not load the game catalogue. Retry the request or reopen Casino.';
    casinoGamesContainer.replaceChildren();
    casinoRetryButton.hidden = false;
    showToast(error.message || 'Unable to load casino games.');
  } finally {
    casinoGamesLoading = false;
    casinoGamesContainer.setAttribute('aria-busy', 'false');
  }
}

casinoRetryButton.addEventListener('click', loadCasinoGames);

pageButtons.forEach((button) => {
  button.addEventListener('click', () => setPage(button.dataset.page));
});

let activeHeroSlideIndex = 0;
function setHeroSlide(index, announce = true) {
  activeHeroSlideIndex = (index + heroSlides.length) % heroSlides.length;
  heroSlides.forEach((slide, slideIndex) => {
    const active = slideIndex === activeHeroSlideIndex;
    slide.hidden = !active;
    slide.classList.toggle('is-active', active);
    slide.setAttribute('aria-hidden', String(!active));
  });
  heroSlideDots.forEach((dot, dotIndex) => {
    dot.setAttribute('aria-current', String(dotIndex === activeHeroSlideIndex));
  });
  if (announce) heroAnnouncement.textContent = heroSlides[activeHeroSlideIndex].dataset.heroTitle;
}

heroPreviousButton.addEventListener('click', () => setHeroSlide(activeHeroSlideIndex - 1));
heroNextButton.addEventListener('click', () => setHeroSlide(activeHeroSlideIndex + 1));
heroSlideDots.forEach((dot) => {
  dot.addEventListener('click', () => setHeroSlide(Number(dot.dataset.heroSlideTo)));
});
heroControls.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowLeft') {
    event.preventDefault();
    setHeroSlide(activeHeroSlideIndex - 1);
  } else if (event.key === 'ArrowRight') {
    event.preventDefault();
    setHeroSlide(activeHeroSlideIndex + 1);
  }
});

const reducedMotionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
heroAutoplayButton.hidden = reducedMotionPreference.matches;
let heroAutoplayPaused = false;
heroAutoplayButton.addEventListener('click', () => {
  heroAutoplayPaused = !heroAutoplayPaused;
  heroAutoplayButton.setAttribute('aria-pressed', String(heroAutoplayPaused));
  heroAutoplayButton.setAttribute('aria-label', heroAutoplayPaused ? 'Play slider' : 'Pause slider');
  heroAutoplayButton.textContent = heroAutoplayPaused ? '▶' : 'Ⅱ';
});
if (!reducedMotionPreference.matches) {
  window.setInterval(() => {
    if (
      heroAutoplayPaused
      || document.hidden
      || heroPage.hidden
      || heroPage.matches(':hover')
      || (heroPage.contains(document.activeElement) && document.activeElement !== heroAutoplayButton)
    ) return;
    setHeroSlide(activeHeroSlideIndex + 1, false);
  }, 7000);
}

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  installAppButton.hidden = false;
  installAppStatus.textContent = 'Vyrobet can be installed on this device.';
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  installAppButton.hidden = true;
  installAppStatus.textContent = 'Vyrobet has been added to your home screen.';
});

installAppButton.addEventListener('click', async () => {
  if (!deferredInstallPrompt) {
    installAppStatus.textContent = 'Use your browser’s install option to add Vyrobet to your home screen.';
    return;
  }
  const installPrompt = deferredInstallPrompt;
  deferredInstallPrompt = null;
  installAppButton.disabled = true;
  try {
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    installAppStatus.textContent = choice.outcome === 'accepted'
      ? 'Vyrobet is being installed.'
      : 'Installation was cancelled. You can try again from your browser menu.';
  } catch (error) {
    console.error('Unable to open the Vyrobet install prompt:', error);
    installAppStatus.textContent = 'The install prompt could not be opened. Try your browser’s install option.';
  } finally {
    installAppButton.disabled = false;
    installAppButton.hidden = true;
  }
});

liveResultsShortcut.addEventListener('click', () => {
  if (!liveResultsDay.value) {
    liveResultsDay.value = dayInput.value || getProviderDay();
  }
  liveResultsModal.showModal();
  loadSportsbookResults();
});

liveResultsRefresh.addEventListener('click', loadSportsbookResults);

document.querySelector('[data-close-live-results]').addEventListener('click', () => {
  liveResultsModal.close();
});
liveResultsModal.addEventListener('cancel', (event) => {
  event.preventDefault();
  liveResultsModal.close();
});
liveResultsModal.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  event.preventDefault();
  liveResultsModal.close();
});
liveResultsModal.addEventListener('click', (event) => {
  if (event.target === liveResultsModal) liveResultsModal.close();
});

const mainNav = document.querySelector('.main-nav');
const mainNavToggle = document.querySelector('.menu-toggle');
const mainNavClose = document.querySelector('.main-nav__close');

function setMainNavOpen(open, restoreFocus = false) {
  mainNav.classList.toggle('is-open', open);
  mainNavToggle.setAttribute('aria-expanded', String(open));
  mainNavToggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
  if (open) mainNavClose.focus();
  else if (restoreFocus) mainNavToggle.focus();
}

mainNavToggle.addEventListener('click', () => {
  setMainNavOpen(!mainNav.classList.contains('is-open'));
});
mainNavClose.addEventListener('click', () => setMainNavOpen(false, true));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && mainNav.classList.contains('is-open')) {
    setMainNavOpen(false, true);
  }
});

function setSportsMenuOpen(open, restoreFocus = false) {
  const isOpen = Boolean(open && sportsMenuMedia.matches);
  sportsSidebar.classList.toggle('is-open', isOpen);
  sportsSidebarBackdrop.hidden = !isOpen;
  sportsMenuToggle.setAttribute('aria-expanded', String(isOpen));
  sportsMenuToggle.setAttribute('aria-label', isOpen ? 'Close sports menu' : 'Open sports menu');
  sportsSidebar.setAttribute('aria-hidden', String(sportsMenuMedia.matches && !isOpen));
  document.body.classList.toggle('sports-menu-open', isOpen);
  if (isOpen) sportsSidebarClose.focus();
  else if (restoreFocus && sportsMenuMedia.matches && !sportsPage.hidden) sportsMenuToggle.focus();
}

setSportsMenuOpen(false);
sportsMenuToggle.addEventListener('click', () => {
  setSportsMenuOpen(!sportsSidebar.classList.contains('is-open'));
});
sportsSidebarClose.addEventListener('click', () => setSportsMenuOpen(false, true));
sportsSidebarBackdrop.addEventListener('click', () => setSportsMenuOpen(false, true));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && sportsSidebar.classList.contains('is-open')) {
    setSportsMenuOpen(false, true);
  }
});
window.addEventListener('resize', () => setSportsMenuOpen(false));

function applyEventFilters() {
  const cards = [...eventsContainer.querySelectorAll('.event-card')];
  const matchingCards = cards.filter((card) => (
    (selectedStatus === 'All' || card.dataset.status === selectedStatus)
    && (selectedCompetitionId === 'all' || card.dataset.competitionId === selectedCompetitionId)
  ));
  cards.forEach((card) => { card.hidden = true; });
  const visibleCount = sportsMenuMedia.matches ? visibleFixtureCount : matchingCards.length;
  matchingCards.slice(0, visibleCount).forEach((card) => { card.hidden = false; });
  return matchingCards.length;
}

eventsContainer.addEventListener('scroll', () => {
  if (!sportsMenuMedia.matches) return;
  document.body.classList.toggle('mobile-fixtures-scrolled', eventsContainer.scrollTop > 8);
  const remaining = eventsContainer.scrollHeight - eventsContainer.scrollTop - eventsContainer.clientHeight;
  if (remaining > 180) return;
  const matchingCards = [...eventsContainer.querySelectorAll('.event-card')].filter((card) => (
    (selectedStatus === 'All' || card.dataset.status === selectedStatus)
    && (selectedCompetitionId === 'all' || card.dataset.competitionId === selectedCompetitionId)
  ));
  if (visibleFixtureCount >= matchingCards.length) return;
  visibleFixtureCount += FIXTURE_BATCH_SIZE;
  applyEventFilters();
});

function updateFilterStatus(sport, visibleCount, failureCount = 0) {
  const competition = sport.competitions.find((item) => item.id === selectedCompetitionId);
  const scope = selectedCompetitionId === 'all'
    ? `for ${sport.name}`
    : `from ${competition?.name || 'the selected league'}`;
  let message;
  if (selectedStatus === 'All') {
    message = selectedCompetitionId === 'all'
      ? `Showing all ${visibleCount} ${sport.name} fixtures.`
      : `Showing ${visibleCount} fixtures from ${competition?.name || 'the selected league'}.`;
  } else {
    const status = selectedStatus.toLowerCase();
    message = visibleCount
      ? `Showing ${visibleCount} ${status} fixtures ${scope}.`
      : `No ${status} fixtures are currently available ${scope}.`;
  }
  if (failureCount) {
    const failedType = sport.id === 'all'
      ? (failureCount === 1 ? 'sport' : 'sports')
      : (failureCount === 1 ? 'league' : 'leagues');
    message += ` ${failureCount} ${failedType} could not be loaded.`;
  }
  if (selectedStatus === 'Live') message += ' Updates every 30 seconds.';
  feedStatus.textContent = message;
}

function setLiveCount(count) {
  liveCount.textContent = String(count);
  liveCount.setAttribute('aria-label', `${count} live games`);
  liveCount.title = `${count} live games`;
  topLiveCount.textContent = String(count);
  topLiveCount.setAttribute('aria-label', `${count} live games`);
  topLiveCount.title = `${count} live games`;
}

async function refreshLiveCount() {
  if (document.visibilityState !== 'visible' || (selectedStatus === 'Live' && !selectedSportId)) return;
  try {
    const response = await fetch('/api/live', {
      headers: { Accept: 'application/json' },
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || 'The live count request failed.');
    if (payload.status_code !== 200 || !Array.isArray(payload.data?.matches)) {
      throw new Error('The live count response was invalid.');
    }
    setLiveCount(payload.data.matches.length);
  } catch (error) {
    console.error('Unable to refresh live game count:', error);
    liveCount.title = 'Live game count is temporarily unavailable.';
  }
}

function startLiveCountRefresh() {
  if (liveCountTimer) return;
  refreshLiveCount();
  liveCountTimer = window.setInterval(refreshLiveCount, 60000);
}

function activateEventFilter(filter) {
  selectedStatus = filter;
  visibleFixtureCount = FIXTURE_BATCH_SIZE;
  document.querySelectorAll('.filter-chip[data-filter]').forEach((chip) => {
    chip.classList.toggle('is-active', chip.dataset.filter === filter);
  });
  if (selectedStatus === 'Live') {
    selectedSportId = '';
    renderSports();
    populateCompetitionSelect();
    loadSportFixtures(allSportsView);
    return;
  }
  const sport = sportsCatalog.find((item) => item.id === selectedSportId);
  if (sport) loadSportFixtures(sport);
  else resetFixtures('Choose a sport to load its fixtures.');
}

document.querySelectorAll('.filter-chip[data-filter]').forEach((button) => {
  button.addEventListener('click', () => activateEventFilter(button.dataset.filter));
});

function setupCategoryGroup(selector, onSelect) {
  const buttons = document.querySelectorAll(selector);
  buttons.forEach((button) => {
    button.addEventListener('click', () => {
      buttons.forEach((category) => {
        const active = category === button;
        category.classList.toggle('is-active', active);
        category.setAttribute('aria-pressed', String(active));
      });
      onSelect(button);
    });
  });
}

function getVirtualLeagueCycle(category, games) {
  if (virtualLeagueCycles.has(category)) return virtualLeagueCycles.get(category);

  const storageKey = `vyrobet-virtual-cycle:${category}`;
  let cycle = 0;
  try {
    const savedCycle = sessionStorage.getItem(storageKey);
    if (savedCycle !== null && Number.isInteger(Number(savedCycle)) && Number(savedCycle) >= 0) {
      cycle = Number(savedCycle);
    } else {
      const fixtureIds = new Set(games.map((game, index) => {
        const fixture = game.fixture || {};
        return String(fixture.parent_match_id || fixture.game_id || `virtual-${index}`);
      }));
      let highestStoredCycle = -1;
      for (let index = 0; index < sessionStorage.length; index += 1) {
        const key = sessionStorage.key(index);
        if (!key || !key.startsWith('vyrobet-virtual:')) continue;
        const session = JSON.parse(sessionStorage.getItem(key));
        const sessionKey = String(session?.key || '');
        const separator = sessionKey.indexOf(':');
        const matchId = String(session?.matchId || (separator < 0 ? '' : sessionKey.slice(separator + 1)));
        if (
          separator < 0
          || !fixtureIds.has(matchId)
          || (session?.category && session.category !== category)
        ) continue;
        const storedCycle = Number(session?.cycle ?? sessionKey.slice(0, separator));
        if (Number.isInteger(storedCycle) && storedCycle > highestStoredCycle) {
          highestStoredCycle = storedCycle;
        }
      }
      if (highestStoredCycle >= 0) cycle = highestStoredCycle + 1;
    }
    sessionStorage.setItem(storageKey, String(cycle));
  } catch {
    // Session storage may be unavailable; the in-memory cycle still works.
  }
  virtualLeagueCycles.set(category, cycle);
  return cycle;
}

function getVyroLeagueGames(category) {
  const vyroLeague = getAdminState().vyroLeague || {};
  return supabaseVyroLeagueGames[category] || vyroLeague.gamesByLeague?.[category] || [];
}

function saveVirtualLeagueCycle(category, cycle) {
  virtualLeagueCycles.set(category, cycle);
  try {
    sessionStorage.setItem(`vyrobet-virtual-cycle:${category}`, String(cycle));
  } catch {
    // Session storage may be unavailable; the in-memory cycle still works.
  }
}

function renderAdminVyroLeague(category) {
  const adminState = getAdminState();
  const vyroLeague = adminState.vyroLeague || {};
  const games = getVyroLeagueGames(category);
  activeVirtualLeagueCategory = category;
  const seenFixtureIds = new Set();
  const uniqueGames = games.filter((game) => {
    const fixture = game.fixture || {};
    const fixtureId = String(fixture.parent_match_id || fixture.game_id || game.teams || '');
    if (!fixtureId || seenFixtureIds.has(fixtureId)) return false;
    seenFixtureIds.add(fixtureId);
    return true;
  }).slice(0, 10);
  const cycle = getVirtualLeagueCycle(category, uniqueGames);
  const offset = uniqueGames.length > 1 ? cycle % uniqueGames.length : 0;
  const rotatedGames = uniqueGames.length > 1
    ? [...uniqueGames.slice(offset), ...uniqueGames.slice(0, offset)]
    : uniqueGames;
  const matches = rotatedGames.map((game) => game.fixture).filter(Boolean);
  vyroLeagueFeed.replaceChildren(...matches.map((match, index) => (
    renderMatch(match, index, allSportsView, {
      virtual: true,
      virtualCycle: cycle,
      category: 'Virtuals',
      virtualLeagueCategory: category,
    })
  )));
  vyroLeagueStatus.hidden = matches.length > 0;
  vyroLeagueStatus.querySelector('strong').textContent = matches.length
    ? 'League fixtures loaded'
    : 'No fixtures added yet';
  vyroLeagueStatus.querySelector('p').textContent = matches.length
    ? `${vyroLeague.name || 'Vyro League'} fixtures selected by admin.`
    : `No admin-selected fixtures are published for ${document.querySelector('#vyro-league-selected').textContent}.`;
  document.querySelector('#vyro-feed-label').textContent = vyroLeague.status === 'Published'
    ? `Auto virtual feed · ${matches.length} fixtures`
    : 'Admin feed · Draft';
  updateSlip();
  renderVirtualResults();
  startVirtualMatchTimer();
}

function rotateVirtualLeagueFixtures() {
  const vyroLeague = getAdminState().vyroLeague || {};
  if (vyroLeague.rotationMode === 'fixed') return;
  const localGamesByLeague = vyroLeague.gamesByLeague || {};
  const gamesByLeague = { ...localGamesByLeague, ...supabaseVyroLeagueGames };
  const categories = Object.keys(gamesByLeague);
  categories.forEach((category) => {
    const games = gamesByLeague[category] || [];
    if (games.length > 1) {
      saveVirtualLeagueCycle(category, getVirtualLeagueCycle(category, games) + 1);
    }

  });
  if (activeVirtualLeagueCategory) {
    renderAdminVyroLeague(activeVirtualLeagueCategory);
  }
}

function scheduleVirtualLeagueRotation() {
  if (virtualLeagueRotationTimer) return;
  virtualLeagueRotationTimer = window.setTimeout(() => {
    virtualLeagueRotationTimer = 0;
    rotateVirtualLeagueFixtures();
  }, VIRTUAL_RESULT_REVIEW_DELAY);
}

function applyAdminJackpotState(type) {
  const adminState = getAdminState();
  const jackpot = adminState[type] || {};
  const container = document.querySelector(`#${type}-jackpot-games`);
  const games = Array.isArray(jackpot.games) ? jackpot.games : [];
  const predictions = currentJackpotPredictions[type] || {};
  const bettingClosed = games.some((game) => isJackpotGamePast(game));
  if (games.length) {
    container.replaceChildren(...games.map((game, index) => {
      const fixture = game.fixture || {};
      const row = createElement('div', 'jackpot-game-row');
      const label = createElement('span', 'jackpot-game-row__number', String(index + 1));
      const details = createElement('div', 'jackpot-game-row__details');
      details.append(
        createElement('strong', '', game.teams || `${fixture.home_team || 'Home team'} vs ${fixture.away_team || 'Away team'}`),
        createElement('span', '', formatStartTime(game.time || fixture.start_time)),
      );
      const picks = createElement('div', 'jackpot-picks');
      const home = fixture.home_team || 'Home';
      const away = fixture.away_team || 'Away';
      const oneXTwoMarket = Array.isArray(fixture.markets)
        ? fixture.markets.find((market) => /1\s*x\s*2|match\s*odds/i.test(String(market?.odd_type || '')))
        : null;
      const oddsByOutcome = {};
      if (oneXTwoMarket && Array.isArray(oneXTwoMarket.outcomes)) {
        oneXTwoMarket.outcomes.forEach((outcome) => {
          const key = String(outcome.outcome_key || '');
          const odds = Number(outcome.odd_value);
          if (['1', 'X', '2'].includes(key) && Number.isFinite(odds) && odds > 0) {
            oddsByOutcome[key] = odds;
          }
        });
      }
      ['1', 'X', '2'].forEach((outcome) => {
        const pick = createElement('button', 'jackpot-pick');
        pick.type = 'button';
        pick.dataset.outcome = outcome;
        pick.dataset.gameIndex = String(index);
        pick.dataset.jackpotType = type;
        pick.setAttribute('aria-pressed', String(predictions[index] === outcome));
        pick.disabled = bettingClosed;
        const odds = oddsByOutcome[outcome];
        pick.setAttribute('aria-label', `${outcome === '1' ? home : outcome === '2' ? away : 'Draw'}, outcome ${outcome}${odds ? `, odds ${odds.toFixed(2)}` : ''}`);
        pick.append(
          createElement('span', '', outcome),
          createElement('small', '', outcome === '1' ? home : outcome === '2' ? away : 'Draw'),
          createElement('strong', '', odds ? odds.toFixed(2) : '--'),
        );
        pick.addEventListener('click', () => saveJackpotPrediction(type, index, outcome));
        picks.append(pick);
      });
      row.append(label, details, picks);
      return row;
    }));
  } else {
    container.replaceChildren(createElement(
      'p',
      'jackpot-empty-state',
      'No jackpot games have been published yet. Prediction controls will be available when the round is ready.',
    ));
  }
  const selectedCount = Object.keys(predictions).length;
  const countLabel = document.querySelector(`[data-prediction-count="${type}"]`);
  const submitButton = document.querySelector(`[data-submit-jackpot="${type}"]`);
  const autoButton = document.querySelector(`[data-auto-jackpot="${type}"]`);
  const clearButton = document.querySelector(`[data-clear-jackpot="${type}"]`);
  const busy = jackpotActionBusyTypes.has(type);
  if (countLabel) {
    countLabel.textContent = bettingClosed
      ? 'Betting closed — games have started'
      : games.length
        ? `${selectedCount} / ${games.length} predictions selected`
        : 'Waiting for jackpot games';
  }
  if (submitButton) submitButton.disabled = busy || bettingClosed || games.length === 0 || selectedCount !== games.length;
  if (autoButton) autoButton.disabled = busy || bettingClosed || games.length === 0;
  if (clearButton) clearButton.disabled = busy || selectedCount === 0;
  const countdown = document.querySelector(`[data-jackpot-countdown][aria-label="${type === 'daily' ? 'Daily' : 'Weekly'} Jackpot countdown"]`);
  if (countdown) countdown.dataset.firstGameTime = jackpot.time || games[0]?.time || '';
  const details = document.querySelector(`#jackpot-${type}-details`);
  if (details) {
    const metrics = details.querySelectorAll('.jackpot-metric dd');
    if (metrics[0]) metrics[0].textContent = `KSh ${Number(jackpot.prize || 0).toLocaleString()}`;
    if (metrics[1]) metrics[1].innerHTML = `${games.length}<small>Selected by admin</small>`;
    if (metrics[2]) metrics[2].innerHTML = `${jackpot.bonus || (type === 'daily' ? 10 : 15)} / ${games.length}<small>Correct predictions</small>`;
    if (metrics[3]) metrics[3].textContent = `KSh ${jackpot.stake || (type === 'daily' ? 20 : 49)}`;
  }
  renderJackpotSettlement(type);
}

function getJackpotGameMatchId(game) {
  const fixture = game?.fixture || {};
  return String(fixture.parent_match_id || fixture.game_id || game?.match_id || game?.matchId || '');
}

function getJackpotGameSportId(game) {
  const fixture = game?.fixture || {};
  return String(fixture.sport_id || game?.sport_id || game?.sportId || '');
}

function getJackpotOutcomeFromScore(score) {
  const parts = String(score || '').split(':').map(Number);
  if (parts.length !== 2 || parts.some((value) => !Number.isFinite(value))) return '';
  if (parts[0] > parts[1]) return '1';
  if (parts[0] < parts[1]) return '2';
  return 'X';
}

function renderJackpotSettlement(type) {
  const panel = document.querySelector(`[data-jackpot-results="${type}"]`);
  if (!panel) return;
  const games = getAdminState()[type]?.games || [];
  panel.replaceChildren();
  panel.classList.add('is-settled');
  if (!games.length) {
    panel.classList.remove('is-settled');
    panel.textContent = 'Winning combination results will appear here when published.';
    return;
  }

  const storedResults = getStoredSportsbookResults();
  const outcomes = games.map((game) => {
    const matchId = getJackpotGameMatchId(game);
    const sportId = getJackpotGameSportId(game);
    const result = storedResults.find((item) => (
      String(item.matchId) === matchId
      && (!sportId || !item.sportId || String(item.sportId) === sportId)
    ));
    return result ? getJackpotOutcomeFromScore(result.score) : '';
  });
  const resolvedCount = outcomes.filter(Boolean).length;
  const pastGames = games.filter((game) => isJackpotGamePast(game));
  const status = createElement('strong', 'jackpot-results__status');
  const combination = createElement('div', 'jackpot-results__combination');
  outcomes.forEach((outcome, index) => {
    const item = createElement('span', 'jackpot-results__outcome', outcome || '?');
    item.setAttribute('aria-label', outcome ? `Game ${index + 1}: ${outcome}` : `Game ${index + 1}: result pending`);
    combination.append(item);
  });
  const summary = createElement('span', 'jackpot-results__summary');

  if (resolvedCount < games.length) {
    const missingCount = games.length - resolvedCount;
    const allPast = pastGames.length === games.length;
    status.textContent = allPast
      ? `Provider results unavailable · ${resolvedCount}/${games.length}`
      : `Waiting for final results · ${resolvedCount}/${games.length}`;
    status.classList.add('is-pending');
    summary.textContent = allPast
      ? `The sportsbook result provider has not published scores for ${missingCount} past game${missingCount === 1 ? '' : 's'}.`
      : 'The winning combination updates as sportsbook fixtures finish.';
  } else {
    const predictions = currentJackpotPredictions[type] || {};
    const predictionCount = Object.keys(predictions).length;
    const correctCount = games.reduce((count, _, index) => (
      count + (predictions[index] === outcomes[index] ? 1 : 0)
    ), 0);
    const bonusThreshold = Number(getAdminState()[type]?.bonus || (type === 'daily' ? 10 : 15));
    if (!predictionCount) {
      status.textContent = 'Winning combination complete · No entry submitted';
      status.classList.add('is-pending');
      summary.textContent = 'Submit predictions to compare your entry with this combination.';
    } else if (predictionCount < games.length) {
      status.textContent = `Winning combination complete · Incomplete entry`;
      status.classList.add('is-pending');
      summary.textContent = `${correctCount}/${games.length} predictions match the final results.`;
    } else if (correctCount === games.length) {
      status.textContent = 'Jackpot entry won';
      status.classList.add('is-won');
      summary.textContent = `All ${games.length} predictions matched the final results.`;
    } else if (correctCount >= bonusThreshold) {
      status.textContent = 'Bonus qualification reached';
      status.classList.add('is-won');
      summary.textContent = `${correctCount}/${games.length} predictions matched; the bonus threshold is ${bonusThreshold}.`;
    } else {
      status.textContent = 'Jackpot entry lost';
      status.classList.add('is-lost');
      summary.textContent = `${correctCount}/${games.length} predictions matched the final results.`;
    }
  }
  panel.append(status, combination, summary);
}

function renderJackpotSettlements() {
  renderJackpotSettlement('weekly');
  renderJackpotSettlement('daily');
}

function getJackpotGameDate(game) {
  const value = String(game?.fixture?.start_time || game?.time || game?.startTime || '');
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(value);
  return match ? match[1] : '';
}

function isJackpotGamePast(game, now = Date.now()) {
  const value = String(game?.fixture?.start_time || game?.time || game?.startTime || '');
  const startTime = new Date(value.replace(' ', 'T'));
  return Number.isFinite(startTime.getTime()) && startTime.getTime() <= now;
}

async function refreshJackpotHistoricalResults(type) {
  const requestId = ++jackpotResultsRequestIds[type];
  const games = getAdminState()[type]?.games || [];
  const dates = [...new Set(games.map(getJackpotGameDate).filter(Boolean))];
  if (!dates.length) return;

  try {
    const resultsByDate = await Promise.all(dates.map(loadBetHistoryFullTimeResults));
    if (requestId !== jackpotResultsRequestIds[type]) return;
    const providerResults = resultsByDate.flat();
    const matches = games.flatMap((game) => {
      const matchId = getJackpotGameMatchId(game);
      const sportId = getJackpotGameSportId(game);
      const result = providerResults.find((item) => (
        String(item.matchId) === matchId
        && (!sportId || !item.sportId || String(item.sportId) === sportId)
      ));
      if (!result) return [];
      return [{
        parent_match_id: matchId,
        sport_id: sportId,
        sport_name: result.sportName,
        competition_id: '',
        competition_name: result.competitionName,
        home_team: result.homeTeam,
        away_team: result.awayTeam,
        start_time: result.startTime,
        status_desc: 'Finished',
        result: result.score,
      }];
    });
    if (matches.length) {
      saveProviderFinalResults(matches, { id: 'all', name: 'All sports' }, false);
    } else {
      renderJackpotSettlement(type);
    }
  } catch (error) {
    console.error(`Unable to load historical jackpot results for ${type}:`, error);
    if (requestId === jackpotResultsRequestIds[type]) {
      renderJackpotSettlement(type);
    }
  }
}

function requireJackpotAccount() {
  if (currentAccount.signedIn && currentAccount.userId) return true;
  openAuthModal('sign-in-modal');
  showToast('Sign in to manage jackpot predictions.');
  return false;
}

function setJackpotActionBusy(type, busy) {
  if (busy) jackpotActionBusyTypes.add(type);
  else jackpotActionBusyTypes.delete(type);
  applyAdminJackpotState(type);
}

async function autoSelectJackpotPredictions(type) {
  if (!requireJackpotAccount()) return;
  const games = getAdminState()[type]?.games || [];
  if (!games.length) return;
  if (games.some((game) => isJackpotGamePast(game))) {
    showToast('Betting closed because a jackpot game has started.');
    return;
  }
  const outcomes = ['1', 'X', '2'];
  const rows = games.map((_, gameIndex) => ({
    user_id: currentAccount.userId,
    jackpot_type: type,
    game_index: gameIndex,
    outcome: outcomes[Math.floor(Math.random() * outcomes.length)],
  }));
  setJackpotActionBusy(type, true);
  try {
    const { error } = await supabaseClient.from('jackpot_predictions').upsert(rows);
    if (error) throw error;
    currentJackpotPredictions[type] = Object.fromEntries(rows.map((row) => [row.game_index, row.outcome]));
    applyAdminJackpotState(type);
    showToast(`Auto selected predictions for all ${games.length} ${type} jackpot games.`);
  } catch (error) {
    console.error('Unable to auto-select jackpot predictions:', error);
    showToast(error.message || 'Unable to auto-select jackpot predictions.');
  } finally {
    setJackpotActionBusy(type, false);
  }
}

async function clearJackpotPredictions(type) {
  if (!requireJackpotAccount()) return;
  setJackpotActionBusy(type, true);
  try {
    const { error } = await supabaseClient
      .from('jackpot_predictions')
      .delete()
      .eq('user_id', currentAccount.userId)
      .eq('jackpot_type', type);
    if (error) throw error;
    currentJackpotPredictions[type] = {};
    applyAdminJackpotState(type);
    showToast('Cleared all jackpot predictions.');
  } catch (error) {
    console.error('Unable to clear jackpot predictions:', error);
    showToast(error.message || 'Unable to clear jackpot predictions.');
  } finally {
    setJackpotActionBusy(type, false);
  }
}

document.querySelectorAll('[data-auto-jackpot]').forEach((button) => {
  button.addEventListener('click', () => autoSelectJackpotPredictions(button.dataset.autoJackpot));
});

document.querySelectorAll('[data-clear-jackpot]').forEach((button) => {
  button.addEventListener('click', () => clearJackpotPredictions(button.dataset.clearJackpot));
});

async function saveJackpotPrediction(type, gameIndex, outcome) {
  if (!currentAccount.signedIn || !currentAccount.userId) {
    openAuthModal('sign-in-modal');
    showToast('Sign in to save jackpot predictions.');
    return;
  }
  if ((getAdminState()[type]?.games || []).some((game) => isJackpotGamePast(game))) {
    showToast('Betting closed because a jackpot game has started.');
    return;
  }
  try {
    const existing = currentJackpotPredictions[type]?.[gameIndex];
    if (existing === outcome) {
      const { error } = await supabaseClient
        .from('jackpot_predictions')
        .delete()
        .eq('user_id', currentAccount.userId)
        .eq('jackpot_type', type)
        .eq('game_index', gameIndex);
      if (error) throw error;
      delete currentJackpotPredictions[type][gameIndex];
    } else {
      const { error } = await supabaseClient
        .from('jackpot_predictions')
        .upsert({
          user_id: currentAccount.userId,
          jackpot_type: type,
          game_index: gameIndex,
          outcome,
        });
      if (error) throw error;
      currentJackpotPredictions[type][gameIndex] = outcome;
    }
    applyAdminJackpotState(type);
    showToast('Jackpot prediction saved to Supabase.');
  } catch (error) {
    console.error('Unable to save jackpot prediction:', error);
    showToast(error.message || 'Unable to save the jackpot prediction.');
  }
}

async function placeJackpotEntry(type) {
  if (!requireJackpotAccount() || !requireSupabase()) return;
  if (jackpotActionBusyTypes.has(type)) return;

  const jackpot = getAdminState()[type] || {};
  const games = Array.isArray(jackpot.games) ? jackpot.games : [];
  if (games.some((game) => isJackpotGamePast(game))) {
    showToast('Betting closed because a jackpot game has started.');
    return;
  }
  const predictions = currentJackpotPredictions[type] || {};
  if (!games.length || Object.keys(predictions).length !== games.length) {
    showToast('Select 1, X, or 2 for every game before submitting.');
    return;
  }

  const stake = Number(jackpot.stake || (type === 'daily' ? 20 : 49));
  if (!Number.isFinite(stake) || stake <= 0) {
    showToast('The jackpot stake is invalid.');
    return;
  }
  if (stake > Number(currentAccount.balance || 0)) {
    showToast('Insufficient balance for this jackpot entry.');
    return;
  }

  const matchIds = games.map(getJackpotGameMatchId).filter(Boolean);
  if (matchIds.length !== games.length) {
    showToast('Every jackpot game needs a valid match ID.');
    return;
  }
  const existingEntry = currentAccount.bets.some((bet) => (
    bet.category === 'Jackpots'
    && bet.status === 'Pending'
    && Array.isArray(bet.virtual_match_keys)
    && bet.virtual_match_keys.length === matchIds.length
    && bet.virtual_match_keys.every((matchId, index) => String(matchId) === matchIds[index])
  ));
  if (existingEntry) {
    showToast('A pending jackpot entry already exists for this round.');
    return;
  }

  const betLegs = games.map((game, index) => {
    const fixture = game.fixture || {};
    const outcome = predictions[index];
    const market = Array.isArray(fixture.markets)
      ? fixture.markets.find((item) => /1\s*x\s*2|match\s*odds/i.test(String(item?.odd_type || '')))
      : null;
    const outcomeData = Array.isArray(market?.outcomes)
      ? market.outcomes.find((item) => String(item?.outcome_key || '') === outcome)
      : null;
    const odds = Number(outcomeData?.odd_value);
    const homeTeam = String(fixture.home_team || game.teams?.split(' vs ')[0] || 'Home team');
    const awayTeam = String(fixture.away_team || game.teams?.split(' vs ')[1] || 'Away team');
    const selection = outcome === '1'
      ? homeTeam
      : outcome === '2'
        ? awayTeam
        : 'Draw';
    return {
      match_id: getJackpotGameMatchId(game),
      home_team: homeTeam,
      away_team: awayTeam,
      sport_id: getJackpotGameSportId(game),
      sport_name: String(fixture.sport_name || 'Soccer'),
      competition_id: String(fixture.competition_id || ''),
      competition_name: String(fixture.competition_name || ''),
      start_time: String(fixture.start_time || game.time || ''),
      market: '1X2',
      market_specifiers: '',
      outcome_id: String(outcomeData?.outcome_id || outcome),
      outcome_key: outcome,
      selection,
      odds: Number.isFinite(odds) && odds > 0 ? odds : 1,
      category: 'Jackpots',
    };
  });
  const jackpotLabel = type === 'daily' ? 'Daily Jackpot' : 'Weekly Jackpot';
  const market = `${jackpotLabel} | ${games.map((game) => (
    game.teams || `${game.fixture?.home_team || 'Home team'} vs ${game.fixture?.away_team || 'Away team'}`
  )).join(' | ')}`;
  const selection = betLegs.map((leg) => `${leg.selection} @ ${leg.odds.toFixed(2)}`).join(' | ');

  setJackpotActionBusy(type, true);
  try {
    const { error } = await supabaseClient.rpc('place_demo_bet', {
      p_market: market,
      p_selection: selection,
      p_category: 'Jackpots',
      p_stake: stake,
      p_virtual_match_keys: matchIds,
      p_predictions: games.map((_, index) => predictions[index]),
      p_bet_legs: betLegs,
    });
    if (error) throw error;
    const { data: sessionData } = await supabaseClient.auth.getSession();
    await loadSupabaseAccount(sessionData.session?.user);
    showToast(`${type === 'daily' ? 'Daily' : 'Weekly'} jackpot entry placed.`);
  } catch (error) {
    console.error('Unable to place jackpot entry:', error);
    showToast(error.message || 'Unable to place the jackpot entry.');
  } finally {
    setJackpotActionBusy(type, false);
  }
}

document.querySelectorAll('[data-submit-jackpot]').forEach((button) => {
  button.addEventListener('click', () => placeJackpotEntry(button.dataset.submitJackpot));
});

function getJackpotBetType(bet) {
  const market = String(bet.market || '');
  if (/^Daily Jackpot\b/i.test(market)) return 'daily';
  if (/^Weekly Jackpot\b/i.test(market)) return 'weekly';
  const legCount = Array.isArray(bet.bet_legs) ? bet.bet_legs.length : 0;
  return legCount === 13 ? 'daily' : legCount === 17 ? 'weekly' : '';
}

function renderJackpotBets() {
  const list = document.querySelector('#jackpot-my-bets-list');
  const count = document.querySelector('#jackpot-my-bets-count');
  const triggerCount = document.querySelector('#jackpot-my-bets-trigger-count');
  if (!list || !count) return;

  const jackpotBets = currentAccount.bets.filter((bet) => bet.category === 'Jackpots');
  const filteredBets = selectedJackpotBetFilter === 'All'
    ? jackpotBets
    : jackpotBets.filter((bet) => getJackpotBetType(bet) === selectedJackpotBetFilter);
  const page = getPageSlice(filteredBets, jackpotMyBetsPage);
  jackpotMyBetsPage = page.currentPage;
  renderPaginationControls(jackpotMyBetsPagination, page.currentPage, page.pageCount, (nextPage) => {
    jackpotMyBetsPage = nextPage;
    renderJackpotBets();
  });
  count.textContent = `${filteredBets.length} bet${filteredBets.length === 1 ? '' : 's'}`;
  if (triggerCount) triggerCount.textContent = String(jackpotBets.length);
  list.replaceChildren();

  if (!currentAccount.signedIn) {
    list.append(createElement('p', 'jackpot-my-bets__empty', 'Sign in to view your Jackpot entries.'));
    return;
  }
  if (!filteredBets.length) {
    const message = selectedJackpotBetFilter === 'All'
      ? 'No Jackpot entries yet.'
      : `No ${selectedJackpotBetFilter} Jackpot entries yet.`;
    list.append(createElement('p', 'jackpot-my-bets__empty', message));
    return;
  }

  page.items.forEach((bet) => {
    const type = getJackpotBetType(bet);
    const card = createElement('article', 'jackpot-my-bet');
    const top = createElement('div', 'jackpot-my-bet__top');
    top.append(
      createElement('span', 'jackpot-my-bet__type', type === 'daily' ? 'Daily Jackpot' : type === 'weekly' ? 'Weekly Jackpot' : 'Jackpot'),
      createElement('span', 'jackpot-my-bet__date', String(bet.date || 'Date unavailable')),
    );
    const stake = createElement('strong', 'jackpot-my-bet__stake', formatKes(bet.stake));
    const status = createElement(
      'span',
      `jackpot-my-bet__status ${bet.status === 'Won' ? 'is-won' : bet.status === 'Lost' ? 'is-lost' : ''}`.trim(),
      bet.status || 'Pending',
    );
    const predictions = createElement('div', 'jackpot-my-bet__predictions');
    const outcomes = Array.isArray(bet.predictions) ? bet.predictions : [];
    outcomes.forEach((outcome, index) => {
      const item = createElement('span', 'jackpot-my-bet__prediction', String(outcome || '?'));
      item.setAttribute('aria-label', `Game ${index + 1}: ${outcome || 'pending'}`);
      predictions.append(item);
    });
    card.append(top, stake, status, predictions);
    list.append(card);
  });
}

document.querySelectorAll('[data-jackpot-bet-filter]').forEach((button) => {
  button.addEventListener('click', () => {
    selectedJackpotBetFilter = button.dataset.jackpotBetFilter;
    jackpotMyBetsPage = 1;
    document.querySelectorAll('[data-jackpot-bet-filter]').forEach((item) => {
      const active = item === button;
      item.classList.toggle('is-active', active);
      item.setAttribute('aria-pressed', String(active));
    });
    renderJackpotBets();
  });
});

document.querySelector('#open-jackpot-my-bets').addEventListener('click', () => {
  renderJackpotBets();
  jackpotMyBetsModal.showModal();
});
document.querySelector('[data-close-jackpot-my-bets]').addEventListener('click', () => {
  jackpotMyBetsModal.close();
});
jackpotMyBetsModal.addEventListener('click', (event) => {
  if (event.target === jackpotMyBetsModal) jackpotMyBetsModal.close();
});
jackpotMyBetsModal.addEventListener('cancel', (event) => {
  event.preventDefault();
  jackpotMyBetsModal.close();
});

async function loadVyroLeagueFixtures() {
  const requestId = ++vyroLeagueRequestId;
  vyroLeagueFeed.replaceChildren();
  vyroLeagueStatus.hidden = false;
  vyroLeagueStatus.querySelector('strong').textContent = 'Loading SRL fixtures…';
  vyroLeagueStatus.querySelector('p').textContent = 'Upcoming simulated reality league games and odds are loading from the sports feed.';
  document.querySelector('#vyro-feed-label').textContent = 'Odibets SRL feed';
  try {
    const response = await fetch('/api/vyro-league', {
      headers: { Accept: 'application/json' },
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || 'The Vyro League feed request failed.');
    if (payload.status_code !== 200 || !Array.isArray(payload.data?.matches)) {
      throw new Error('The Vyro League feed returned an unexpected response.');
    }

    if (requestId !== vyroLeagueRequestId) return;
    const matches = payload.data.matches;
    vyroLeagueFeed.replaceChildren(...matches.map((match, index) => renderMatch(match, index, allSportsView)));
    vyroLeagueStatus.hidden = matches.length > 0;
    if (!matches.length) {
      vyroLeagueStatus.querySelector('strong').textContent = 'No SRL fixtures available';
      vyroLeagueStatus.querySelector('p').textContent = 'The sports provider has no upcoming SRL games at this time.';
    }
    document.querySelector('#vyro-feed-label').textContent = `Odibets SRL · ${matches.length} fixtures`;
    updateSlip();
    vyroLeagueLoaded = true;
  } catch (error) {
    console.error('Unable to load Vyro League SRL fixtures:', error);
    if (requestId === vyroLeagueRequestId) {
      vyroLeagueStatus.querySelector('strong').textContent = 'SRL feed unavailable';
      vyroLeagueStatus.querySelector('p').textContent = 'Check the server connection and try again.';
      document.querySelector('#vyro-feed-label').textContent = 'Feed unavailable';
    }
  }
}

setupCategoryGroup('.category-option[data-casino-category]', (button) => {
  selectedCasinoCategory = button.dataset.casinoCategory;
  renderCasinoGames();
});

setupCategoryGroup('.category-option[data-league-category]', (button) => {
  const leagueName = button.textContent.trim();
  document.querySelector('#vyro-league-selected').textContent = leagueName;
  if (button.dataset.leagueCategory === 'srl') {
    activeVirtualLeagueCategory = '';
    loadVyroLeagueFixtures();
  } else {
    vyroLeagueRequestId += 1;
    renderAdminVyroLeague(button.dataset.leagueCategory);
  }
});

setupCategoryGroup('.category-option[data-jackpot-category]', (button) => {
  const jackpotName = button.textContent.trim();
  const isDaily = button.dataset.jackpotCategory === 'daily';
  document.querySelector('#jackpot-selected').textContent = jackpotName;
  jackpotWeeklyDetails.hidden = isDaily;
  jackpotDailyDetails.hidden = !isDaily;
});

function updateJackpotCountdowns() {
  document.querySelectorAll('[data-jackpot-countdown]').forEach((countdown) => {
    const value = countdown.querySelector('[data-countdown-value]');
    const hint = countdown.querySelector('[data-countdown-hint]');
    const firstGameTime = countdown.dataset.firstGameTime;
    if (!firstGameTime) {
      value.textContent = '--d --:--:--';
      hint.textContent = 'Waiting for the first admin-selected game start time.';
      return;
    }

    const startsAt = Date.parse(firstGameTime);
    if (!Number.isFinite(startsAt)) {
      value.textContent = 'Unavailable';
      hint.textContent = 'Countdown unavailable: invalid first-game start time.';
      return;
    }

    const remaining = startsAt - Date.now();
    if (remaining <= 0) {
      value.textContent = 'Started';
      hint.textContent = 'The first admin-selected game has started.';
      return;
    }

    const days = Math.floor(remaining / 86400000);
    const hours = Math.floor((remaining % 86400000) / 3600000);
    const minutes = Math.floor((remaining % 3600000) / 60000);
    const seconds = Math.floor((remaining % 60000) / 1000);
    value.textContent = `${days}d ${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    hint.textContent = 'Counting down to the first admin-selected game.';
  });
}

updateJackpotCountdowns();
window.setInterval(updateJackpotCountdowns, 1000);

document.querySelectorAll('.filter-chip[data-game-filter]').forEach((button) => {
  button.addEventListener('click', () => {
    document.querySelectorAll('.filter-chip[data-game-filter]').forEach((chip) => chip.classList.toggle('is-active', chip === button));
    document.querySelectorAll('.game-card').forEach((card) => {
      card.hidden = button.dataset.gameFilter !== 'All' && card.dataset.gameType !== button.dataset.gameFilter;
    });
  });
});

function updateSlip() {
  const hasPicks = selectedPicks.length > 0;
  const isSportsbookSlip = hasPicks && selectedPicks.every((pick) => pick.category === 'Sportsbook');
  mobileSlipBar.hidden = !hasPicks;
  document.body.classList.toggle('has-mobile-slip', hasPicks);
  mobileSlipCount.textContent = `${selectedPicks.length} ${selectedPicks.length === 1 ? 'selection' : 'selections'}`;
  emptySlip.hidden = hasPicks;
  slipContent.hidden = !hasPicks;
  modalEmptySlip.hidden = hasPicks;
  modalSlipContent.hidden = !hasPicks;
  document.querySelectorAll('.place-button').forEach((button) => {
    button.textContent = isSportsbookSlip ? 'Place bet' : 'Place preview bet';
  });
  document.querySelectorAll('.slip-note').forEach((note) => {
    note.textContent = isSportsbookSlip
      ? 'Stake is deducted from your account balance. Supported markets are settled automatically when final results are available.'
      : 'Preview accumulator. One pick per fixture; another outcome on the same fixture replaces it.';
  });
  betCount.textContent = String(selectedPicks.length);
  document.querySelectorAll('[data-clear-bet-slip]').forEach((button) => {
    button.disabled = !hasPicks;
  });
  document.querySelector('#modal-pick-count').textContent = `${selectedPicks.length} ${selectedPicks.length === 1 ? 'pick' : 'picks'}`;
  document.querySelector('#open-bet-slip-count').textContent = String(selectedPicks.length);
  document.querySelectorAll('.odd-button').forEach((button) => {
    const active = selectedPicks.some((pick) => (
      button.dataset.matchId === pick.matchId
      && button.dataset.marketId === pick.marketId
      && button.dataset.outcomeId === pick.outcomeId
    ));
    button.classList.toggle('is-selected', active);
    button.setAttribute('aria-pressed', String(active));
  });
  const createSlipPickRow = (pick) => {
    const row = createElement('div', 'slip-pick');
    const details = createElement('div', 'slip-pick__details');
    details.append(
      createElement('span', 'slip-pick__event', pick.match),
      createElement('span', 'slip-pick__market', pick.marketName),
      createElement('strong', '', pick.pick),
    );
    const odds = createElement('span', 'slip-pick__odds', pick.odds.toFixed(2));
    const removeButton = createElement('button', 'remove-pick', '×');
    removeButton.type = 'button';
    removeButton.dataset.matchId = pick.matchId;
    removeButton.setAttribute('aria-label', `Remove ${pick.pick} from bet slip`);
    row.append(details, odds, removeButton);
    return row;
  };
  slipPicksList.replaceChildren(...selectedPicks.map(createSlipPickRow));
  modalSlipPicksList.replaceChildren(...selectedPicks.map(createSlipPickRow));
  const combinedOdds = selectedPicks.reduce((product, pick) => product * pick.odds, 1);
  document.querySelector('#combined-odds').textContent = Number.isFinite(combinedOdds)
    ? combinedOdds.toFixed(2)
    : 'Unavailable';
  document.querySelector('#modal-combined-odds').textContent = Number.isFinite(combinedOdds)
    ? combinedOdds.toFixed(2)
    : 'Unavailable';
  if (!hasPicks) {
    const emptyReturn = formatKes(0);
    document.querySelector('#potential-return').textContent = emptyReturn;
    document.querySelector('#modal-potential-return').textContent = emptyReturn;
    mobileSlipReturn.textContent = emptyReturn;
    return;
  }
  const stake = Number(stakeInput.value);
  const potentialReturn = stake * combinedOdds;
  const formattedReturn = Number.isFinite(stake)
    && stake > 0
    && Number.isFinite(potentialReturn)
    ? formatKes(potentialReturn)
    : formatKes(0);
  document.querySelector('#potential-return').textContent = formattedReturn;
  document.querySelector('#modal-potential-return').textContent = formattedReturn;
  mobileSlipReturn.textContent = formattedReturn;
}

function handleOddSelection(event) {
  const button = event.target.closest('.odd-button');
  if (!button) return;
  const existingIndex = selectedPicks.findIndex((pick) => pick.matchId === button.dataset.matchId);
  const existingPick = selectedPicks[existingIndex];
  const isSamePick = existingPick
    && existingPick.marketId === button.dataset.marketId
    && existingPick.outcomeId === button.dataset.outcomeId;
  const newPick = {
    matchId: button.dataset.matchId,
    marketId: button.dataset.marketId,
    outcomeId: button.dataset.outcomeId,
    match: button.dataset.match,
    homeTeam: button.dataset.homeTeam,
    awayTeam: button.dataset.awayTeam,
    sportId: button.dataset.sportId,
    sportName: button.dataset.sportName,
    competitionId: button.dataset.competitionId,
    competitionName: button.dataset.competitionName,
    startTime: button.dataset.startTime,
    marketName: button.dataset.marketName,
    marketSpecifiers: button.dataset.marketSpecifiers,
    pick: button.dataset.pick,
    odds: Number(button.dataset.odds),
    category: button.dataset.category || 'Sportsbook',
    virtualKey: button.dataset.virtualKey || '',
    prediction: button.dataset.prediction || '',
    outcomeKey: button.dataset.prediction || '',
  };
  if (existingIndex === -1) selectedPicks.push(newPick);
  else if (isSamePick) selectedPicks.splice(existingIndex, 1);
  else selectedPicks[existingIndex] = newPick;
  updateSlip();
}

eventsContainer.addEventListener('click', handleOddSelection);
vyroLeagueFeed.addEventListener('click', handleOddSelection);

stakeInput.addEventListener('input', updateSlip);
modalStakeInput.addEventListener('input', () => {
  stakeInput.value = modalStakeInput.value;
  updateSlip();
});
stakeInput.addEventListener('input', () => {
  modalStakeInput.value = stakeInput.value;
});
slipPicksList.addEventListener('click', (event) => {
  const button = event.target.closest('.remove-pick');
  if (!button) return;
  selectedPicks = selectedPicks.filter((pick) => pick.matchId !== button.dataset.matchId);
  updateSlip();
});
modalSlipPicksList.addEventListener('click', (event) => {
  const button = event.target.closest('.remove-pick');
  if (!button) return;
  selectedPicks = selectedPicks.filter((pick) => pick.matchId !== button.dataset.matchId);
  updateSlip();
});
document.querySelectorAll('[data-clear-bet-slip]').forEach((button) => {
  button.addEventListener('click', () => {
    selectedPicks = [];
    updateSlip();
  });
});

async function placeBet() {
  if (betSubmissionInProgress) return;
  const isSportsbookSlip = selectedPicks.length > 0
    && selectedPicks.every((pick) => pick.category === 'Sportsbook');
  if (!currentAccount.signedIn || !currentAccount.userId) {
    openAuthModal('sign-in-modal');
    showToast(isSportsbookSlip ? 'Sign in to place a bet.' : 'Sign in to place a preview bet.');
    return;
  }
  const stake = Number(stakeInput.value);
  if (!Number.isFinite(stake) || stake <= 0) {
    showToast('Enter a valid stake.');
    return;
  }
  if (!selectedPicks.length) {
    showToast('Choose at least one outcome first.');
    return;
  }
  if (stake > Number(currentAccount.balance || 0)) {
    showToast('Insufficient balance for this bet.');
    return;
  }
  if (!requireSupabase()) return;

  const placeButtons = [
    document.querySelector('#place-bet-button'),
    document.querySelector('#modal-place-bet-button'),
  ];
  betSubmissionInProgress = true;
  placeButtons.forEach((button) => { button.disabled = true; });
  try {
    const category = selectedPicks.some((pick) => pick.category === 'Virtuals')
      ? 'Virtuals'
      : selectedPicks.some((pick) => pick.category === 'SRL')
        ? 'SRL'
        : 'Sportsbook';
    const market = selectedPicks.map((pick) => pick.match).join(' | ');
    const selection = selectedPicks.map((pick) => `${pick.pick} @ ${pick.odds.toFixed(2)}`).join(' | ');
    const virtualPicks = selectedPicks.filter((pick) => pick.category === 'Virtuals');
    const virtualMatchKeys = virtualPicks.map((pick) => pick.virtualKey).filter(Boolean);
    const predictions = virtualPicks.map((pick) => pick.prediction).filter(Boolean);
    const betLegs = selectedPicks.map((pick) => ({
      match_id: pick.matchId,
      home_team: pick.homeTeam,
      away_team: pick.awayTeam,
      sport_id: pick.sportId,
      sport_name: pick.sportName,
      competition_id: pick.competitionId,
      competition_name: pick.competitionName,
      start_time: pick.startTime,
      market: pick.marketName,
      market_specifiers: pick.marketSpecifiers,
      outcome_id: pick.outcomeId,
      outcome_key: pick.outcomeKey,
      selection: pick.pick,
      odds: pick.odds,
      category: pick.category,
    }));
    const { error } = await supabaseClient.rpc('place_demo_bet', {
      p_market: market,
      p_selection: selection,
      p_category: category,
      p_stake: stake,
      p_virtual_match_keys: virtualMatchKeys,
      p_predictions: predictions,
      p_bet_legs: betLegs,
    });
    if (error) throw error;
    const { data: sessionData } = await supabaseClient.auth.getSession();
    await loadSupabaseAccount(sessionData.session?.user);
    showToast(category === 'Sportsbook'
      ? 'Bet placed. Stake deducted from your account balance.'
      : 'Preview bet placed. Simulated stake deducted from your balance.');
    if (betSlipModal.open) betSlipModal.close();
  } catch (error) {
    console.error('Unable to place bet:', error);
    showToast(error.message || 'Unable to place the bet.');
  } finally {
    betSubmissionInProgress = false;
    placeButtons.forEach((button) => { button.disabled = false; });
  }
}

document.querySelector('#place-bet-button').addEventListener('click', placeBet);
document.querySelector('#modal-place-bet-button').addEventListener('click', placeBet);

document.querySelector('#open-bet-slip').addEventListener('click', () => {
  betSlipModal.showModal();
});
mobileSlipBar.addEventListener('click', () => betSlipModal.showModal());
document.querySelector('[data-close-bet-slip]').addEventListener('click', () => {
  betSlipModal.close();
});
betSlipModal.addEventListener('click', (event) => {
  if (event.target === betSlipModal) betSlipModal.close();
});

document.querySelectorAll('.play-preview').forEach((button) => {
  button.addEventListener('click', () => showToast('This game preview is illustrative only; no game is available to play.'));
});

const authModals = document.querySelectorAll('.auth-modal');
const walletModals = document.querySelectorAll('.wallet-modal');

function openPolicyModal(type) {
  const content = policyContent[type];
  if (!content) return;
  policyModalTitle.textContent = content.title;
  policyModalKicker.textContent = content.kicker;
  policyModalBody.replaceChildren();
  content.sections.forEach((sectionContent) => {
    const section = createElement('section', 'policy-modal__section');
    section.append(createElement('h3', '', sectionContent.title));
    sectionContent.paragraphs.forEach((paragraph) => {
      section.append(createElement('p', '', paragraph));
    });
    if (Array.isArray(sectionContent.links) && sectionContent.links.length) {
      const links = createElement('div', 'policy-modal__links');
      sectionContent.links.forEach((linkContent) => {
        const link = createElement('a', '', linkContent.label);
        link.href = linkContent.href;
        links.append(link);
      });
      section.append(links);
    }
    policyModalBody.append(section);
  });
  authModals.forEach((openModal) => {
    if (openModal.open) openModal.close();
  });
  walletModals.forEach((openModal) => {
    if (openModal.open) openModal.close();
  });
  policyModal.showModal();
}

document.querySelectorAll('[data-policy-target]').forEach((button) => {
  button.addEventListener('click', () => openPolicyModal(button.dataset.policyTarget));
});

document.querySelector('[data-close-policy]').addEventListener('click', () => policyModal.close());
policyModal.addEventListener('click', (event) => {
  if (event.target === policyModal) policyModal.close();
});
policyModal.addEventListener('cancel', (event) => {
  event.preventDefault();
  policyModal.close();
});

function getAccountState() {
  return currentAccount;
}

function requireSupabase() {
  if (!supabaseClient) {
    showToast('Supabase is unavailable. Check the project configuration.');
    return false;
  }
  return true;
}

async function loadSupabaseAccount(user) {
  if (!user) {
    currentAccount = { signedIn: false, balance: 0, transactions: [], bets: [], name: '', email: '', phone: '' };
    currentJackpotPredictions = { daily: {}, weekly: {} };
    accountBetsLoaded = true;
    cleanupExpiredVirtualResults();
    applyAccountSession();
    return;
  }
  accountBetsLoaded = false;
  const [profileResult, transactionsResult, betsResult, predictionsResult] = await Promise.all([
    supabaseClient.from('account_profiles').select('*').eq('user_id', user.id).maybeSingle(),
    supabaseClient.from('transactions').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
    supabaseClient.from('bets').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
    supabaseClient.from('jackpot_predictions').select('*').eq('user_id', user.id),
  ]);
  const error = profileResult.error || transactionsResult.error || betsResult.error || predictionsResult.error;
  if (error) throw error;
  const profile = profileResult.data || {};
  currentJackpotPredictions = { daily: {}, weekly: {} };
  (predictionsResult.data || []).forEach((prediction) => {
    currentJackpotPredictions[prediction.jackpot_type][prediction.game_index] = prediction.outcome;
  });
  currentAccount = {
    signedIn: true,
    userId: user.id,
    email: profile.email || user.email || '',
    name: profile.full_name || user.user_metadata?.full_name || '',
    phone: profile.phone || '',
    balance: Number(profile.balance) || 0,
    transactions: (transactionsResult.data || []).map((item) => ({
      id: item.id,
      createdAt: item.created_at,
      date: new Date(item.created_at).toLocaleDateString(),
      type: item.type,
      method: item.method,
      phoneNumber: item.phone_number || '',
      amount: Number(item.amount),
      status: item.status,
    })),
    bets: (betsResult.data || []).map((item) => ({
      id: item.id,
      date: new Date(item.created_at).toLocaleDateString(),
      market: item.market,
      selection: item.selection,
      category: item.category || 'Sportsbook',
      virtual_match_keys: Array.isArray(item.virtual_match_keys) ? item.virtual_match_keys : [],
      predictions: Array.isArray(item.predictions) ? item.predictions : [],
      bet_legs: Array.isArray(item.bet_legs) ? item.bet_legs : [],
      result: item.result || '',
      settled_at: item.settled_at || '',
      stake: Number(item.stake),
      status: item.status,
    })),
  };
  accountBetsLoaded = true;
  cleanupExpiredVirtualResults();
  applyAccountSession();
}

function applyAccountSession() {
  const signedIn = currentAccount.signedIn === true;
  const headerBalance = document.querySelector('#header-account-balance');
  headerBalance.hidden = !signedIn;
  document.querySelectorAll('[data-wallet-modal-target]').forEach((button) => {
    button.hidden = !signedIn;
  });
  headerBalance.querySelector('strong').textContent = formatKes(currentAccount.balance);
  document.querySelector('#wallet-actions-balance').textContent = formatKes(currentAccount.balance);
  document.querySelector('#modal-account-balance').textContent = formatKes(currentAccount.balance);
  document.querySelector('#account-nav-link').hidden = !signedIn;
  document.querySelector('#account-header-button').hidden = !signedIn;
  document.querySelectorAll('.header-actions [data-modal-target]').forEach((button) => {
    button.hidden = signedIn;
  });
  document.querySelectorAll('.main-nav [data-modal-target]').forEach((button) => {
    button.hidden = signedIn;
  });
  if (signedIn) {
    renderAccount();
    renderVirtualResults();
    settleVirtualBets();
  }
}

async function refreshSettledSportsbookBets() {
  if (
    settlementSyncInProgress
    || !currentAccount.signedIn
    || !currentAccount.userId
    || !supabaseClient
    || accountTransactionInProgress
    || betSubmissionInProgress
  ) return;
  const pendingIds = currentAccount.bets
    .filter((bet) => bet.category === 'Sportsbook' && bet.status === 'Pending')
    .map((bet) => bet.id);
  if (!pendingIds.length) return;

  const userId = currentAccount.userId;
  settlementSyncInProgress = true;
  try {
    const latestTransactionCreatedAt = currentAccount.transactions[0]?.createdAt;
    let transactionsQuery = supabaseClient
      .from('transactions')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    if (latestTransactionCreatedAt) {
      transactionsQuery = transactionsQuery.gte('created_at', latestTransactionCreatedAt);
    }
    const [profileResult, betsResult, transactionsResult] = await Promise.all([
      supabaseClient.from('account_profiles').select('balance').eq('user_id', userId).maybeSingle(),
      supabaseClient.from('bets').select('id,status,result,settled_at').in('id', pendingIds),
      transactionsQuery,
    ]);
    const error = profileResult.error || betsResult.error || transactionsResult.error;
    if (error) throw error;
    if (currentAccount.userId !== userId) return;
    if (!profileResult.data || !Number.isFinite(Number(profileResult.data.balance))) {
      throw new Error('The account balance could not be refreshed.');
    }

    currentAccount.balance = Number(profileResult.data.balance);
    (betsResult.data || []).forEach((updatedBet) => {
      const bet = currentAccount.bets.find((item) => String(item.id) === String(updatedBet.id));
      if (!bet) return;
      bet.status = updatedBet.status;
      bet.result = updatedBet.result || '';
      bet.settled_at = updatedBet.settled_at || '';
    });
    const updatedTransactions = (transactionsResult.data || []).map((item) => ({
      id: item.id,
      createdAt: item.created_at,
      date: new Date(item.created_at).toLocaleDateString(),
      type: item.type,
      method: item.method,
      phoneNumber: item.phone_number || '',
      amount: Number(item.amount),
      status: item.status,
    }));
    const transactionsById = new Map(currentAccount.transactions.map((item) => [String(item.id), item]));
    updatedTransactions.forEach((item) => transactionsById.set(String(item.id), item));
    currentAccount.transactions = [...transactionsById.values()]
      .sort((left, right) => String(right.createdAt).localeCompare(String(left.createdAt)));
    renderAccount({ preserveProfileFields: true });
  } catch (error) {
    console.error('Unable to refresh sportsbook settlement status:', error);
  } finally {
    settlementSyncInProgress = false;
  }
}

window.setInterval(() => {
  if (!document.hidden) refreshSettledSportsbookBets();
}, 30000);

async function completeSupabaseAuth(mode, email, password, name = '', phone = '') {
  if (!requireSupabase()) return;
  if (mode === 'signup') pendingRegistration = { email, password, name, phone };
  try {
    const authResult = mode === 'signup'
      ? await supabaseClient.auth.signInWithOtp({
          email,
          options: {
            shouldCreateUser: true,
            data: {
              full_name: name,
              phone,
            },
          },
        })
      : await supabaseClient.auth.signInWithPassword({ email, password });
    if (authResult.error) throw authResult.error;
    if (mode === 'signup') {
      openAuthModal('email-confirmation-modal');
      document.querySelector('#email-confirmation-status').textContent = '';
      showToast('An eight-digit confirmation code was sent to your email.');
      return;
    }
    await loadSupabaseAccount(authResult.data.user);
    setPage('account');
    showToast(mode === 'signup'
      ? 'Supabase registration complete. Your account area is ready.'
      : 'Signed in with Supabase. Your account area is ready.');
  } catch (error) {
    console.error('Supabase authentication failed:', error);
    const waitMatch = String(error.message || '').match(/after\s+(\d+)\s+seconds/i);
    if (mode === 'signup' && waitMatch) {
      openAuthModal('email-confirmation-modal');
      startEmailOtpCooldown(Number(waitMatch[1]));
      showToast(`A confirmation code was requested recently. Resend in ${waitMatch[1]} seconds.`);
      return;
    }
    if (/Error sending confirmation email/i.test(String(error.message || ''))) {
      if (mode === 'signup') openAuthModal('email-confirmation-modal');
      document.querySelector('#email-confirmation-status').textContent =
        'Email delivery failed. Configure Supabase custom SMTP, then resend the code.';
      showToast('Email delivery failed. Configure Supabase custom SMTP, then resend the code.');
      return;
    }
    document.querySelector('#email-confirmation-status').textContent =
      error.message || 'Unable to request confirmation.';
    showToast(error.message || 'Supabase authentication failed.');
  }
}

function openAuthModal(modalId) {
  const modal = document.querySelector(`#${modalId}`);
  if (!modal) return;
  updateWithdrawalAvailability();
  const confirmationModal = document.querySelector('#email-confirmation-modal');
  if (pendingRegistration && confirmationModal.open && modalId !== 'email-confirmation-modal') {
    return;
  }
  authModals.forEach((openModal) => {
    if (openModal.open) openModal.close();
  });
  document.querySelector('.main-nav').classList.remove('is-open');
  document.querySelector('.menu-toggle').setAttribute('aria-expanded', 'false');
  modal.showModal();
}

function openWalletModal(modalId) {
  if (!currentAccount.signedIn) {
    openAuthModal('sign-in-modal');
    showToast('Sign in to manage your balance.');
    return;
  }
  const modal = document.querySelector(`#${modalId}`);
  if (!modal) return;
  const registeredPhone = normalizeKenyanPhoneNumber(currentAccount.phone);
  const phoneDisplay = modal.querySelector('[data-registered-phone]');
  if (phoneDisplay) {
    phoneDisplay.textContent = registeredPhone || 'Update your number in My account → Profile';
  }
  const paybillAccount = modal.querySelector('[data-paybill-account]');
  if (paybillAccount) paybillAccount.textContent = registeredPhone || 'Update your number in My account → Profile';
  walletModals.forEach((openModal) => {
    if (openModal.open) openModal.close();
  });
  document.querySelector('.main-nav').classList.remove('is-open');
  document.querySelector('.menu-toggle').setAttribute('aria-expanded', 'false');
  modal.showModal();
}

document.querySelectorAll('[data-modal-target]').forEach((button) => {
  button.addEventListener('click', () => openAuthModal(button.dataset.modalTarget));
});

document.querySelectorAll('[data-wallet-modal-target]').forEach((button) => {
  button.addEventListener('click', () => openWalletModal(button.dataset.walletModalTarget));
});

document.querySelector('#header-account-balance').addEventListener('click', () => {
  openWalletModal('wallet-actions-modal');
});

document.querySelector('#mobile-wallet-button').addEventListener('click', () => {
  openWalletModal('wallet-actions-modal');
});

document.querySelectorAll('[data-close-wallet-modal]').forEach((button) => {
  button.addEventListener('click', () => button.closest('dialog').close());
});

walletModals.forEach((modal) => {
  modal.addEventListener('click', (event) => {
    if (event.target === modal) modal.close();
  });
});

document.querySelectorAll('[data-close-modal]').forEach((button) => {
  button.addEventListener('click', () => button.closest('dialog').close());
});

authModals.forEach((modal) => {
  modal.addEventListener('click', (event) => {
    if (event.target === modal && modal.id !== 'email-confirmation-modal') modal.close();
  });
  modal.addEventListener('cancel', (event) => {
    if (modal.id === 'email-confirmation-modal') event.preventDefault();
  });
  modal.addEventListener('close', () => {
    const form = modal.querySelector('form');
    form.reset();
    form.querySelectorAll('input').forEach((field) => {
      field.setCustomValidity('');
      field.removeAttribute('aria-invalid');
    });
  });
});

document.querySelector('#sign-in-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.reportValidity()) return;
  const email = form.querySelector('#sign-in-email').value;
  const password = form.querySelector('#sign-in-password').value;
  form.closest('dialog').close();
  await completeSupabaseAuth('signin', email, password);
});

const joinForm = document.querySelector('#join-now-form');
const joinPassword = joinForm.querySelector('#join-password');
const joinPasswordConfirm = joinForm.querySelector('#join-password-confirm');
const joinMobile = joinForm.querySelector('#join-mobile');

joinPasswordConfirm.addEventListener('input', () => {
  joinPasswordConfirm.setCustomValidity(
    joinPasswordConfirm.value === joinPassword.value ? '' : 'Passwords do not match.',
  );
});

joinMobile.addEventListener('input', () => {
  joinMobile.setCustomValidity('');
});

joinForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  joinPasswordConfirm.setCustomValidity(
    joinPasswordConfirm.value === joinPassword.value ? '' : 'Passwords do not match.',
  );
  const phone = normalizeKenyanPhoneNumber(joinMobile.value);
  joinMobile.setCustomValidity(phone ? '' : 'Enter a valid Kenyan mobile number, e.g. 0712 345 678.');
  if (!joinForm.reportValidity()) return;
  const email = joinForm.querySelector('#join-email').value;
  const password = joinForm.querySelector('#join-password').value;
  const name = joinForm.querySelector('#join-name').value;
  joinForm.closest('dialog').close();
  await completeSupabaseAuth('signup', email, password, name, phone);
});

document.querySelector('#email-confirmation-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  if (!pendingRegistration || !form.reportValidity()) return;
  const code = form.querySelector('#email-confirmation-code').value.trim();
  try {
    const { data, error } = await supabaseClient.auth.verifyOtp({
      email: pendingRegistration.email,
      token: code,
      type: 'email',
    });
    if (error) throw error;
    const { error: updateError } = await supabaseClient.auth.updateUser({
      password: pendingRegistration.password,
      data: {
        full_name: pendingRegistration.name,
        phone: pendingRegistration.phone,
      },
    });
    if (updateError) throw updateError;
    const { error: profileError } = await supabaseClient
      .from('account_profiles')
      .update({
        email: pendingRegistration.email,
        full_name: pendingRegistration.name,
        phone: pendingRegistration.phone,
      })
      .eq('user_id', data.user.id);
    if (profileError) throw profileError;
    await loadSupabaseAccount(data.user);
    form.closest('dialog').close();
    pendingRegistration = null;
    setPage('account');
    showToast('Email confirmed. Your account has been created.');
  } catch (error) {
    console.error('Email confirmation failed:', error);
    document.querySelector('#email-confirmation-status').classList.remove('is-success');
    document.querySelector('#email-confirmation-status').textContent =
      error.message || 'Unable to confirm the email code.';
    showToast(error.message || 'Unable to confirm the email code.');
  }
});

function startEmailOtpCooldown(seconds) {
  const button = document.querySelector('#resend-email-otp');
  let secondsLeft = Math.max(1, Number(seconds) || 60);
  button.disabled = true;
  button.textContent = `Resend in ${secondsLeft}s`;
  const cooldownTimer = window.setInterval(() => {
    secondsLeft -= 1;
    if (secondsLeft <= 0) {
      window.clearInterval(cooldownTimer);
      button.disabled = false;
      button.textContent = 'Resend confirmation code';
      return;
    }
    button.textContent = `Resend in ${secondsLeft}s`;
  }, 1000);
  window.setTimeout(() => {
    window.clearInterval(cooldownTimer);
    button.disabled = false;
    button.textContent = 'Resend confirmation code';
  }, secondsLeft * 1000);
}

document.querySelector('#resend-email-otp').addEventListener('click', async (event) => {
  if (!pendingRegistration) {
    showToast('Start registration again before requesting a new code.');
    return;
  }
  const button = event.currentTarget;
  button.disabled = true;
  button.textContent = 'Sending…';
  let cooldownSeconds = 60;
  try {
    const { error } = await supabaseClient.auth.signInWithOtp({
      email: pendingRegistration.email,
      options: { shouldCreateUser: true },
    });
    if (error) throw error;
    document.querySelector('#email-confirmation-status').classList.add('is-success');
    document.querySelector('#email-confirmation-status').textContent =
      'A new confirmation code was sent to your email.';
    showToast('A new confirmation code was sent to your email.');
  } catch (error) {
    console.error('Unable to resend email OTP:', error);
    const message = String(error.message || '');
    document.querySelector('#email-confirmation-status').classList.remove('is-success');
    document.querySelector('#email-confirmation-status').textContent = /Error sending confirmation email/i.test(message)
      ? 'Email delivery failed. Configure Supabase custom SMTP, then retry.'
      : message || 'Unable to resend the confirmation code.';
    showToast(document.querySelector('#email-confirmation-status').textContent);
    const waitMatch = String(error.message || '').match(/after\s+(\d+)\s+seconds/i);
    cooldownSeconds = waitMatch ? Number(waitMatch[1]) : 60;
  } finally {
    startEmailOtpCooldown(cooldownSeconds);
  }
});

function getBetHistorySelections(bet) {
  const legs = Array.isArray(bet.bet_legs) ? bet.bet_legs : [];
  if (legs.length) return legs;
  return String(bet.selection || 'Selection details unavailable')
    .split('|')
    .map((value) => {
      const selection = value.trim();
      const oddsMatch = /^(.*?)\s*@\s*(\d+(?:\.\d+)?)$/.exec(selection);
      return oddsMatch
        ? { selection: oddsMatch[1].trim(), odds: Number(oddsMatch[2]) }
        : { selection };
    });
}

function getBetHistoryTotalOdds(selections) {
  if (!selections.length) return null;
  let totalOdds = 1;
  for (const selection of selections) {
    const odds = Number(selection?.odds);
    if (!Number.isFinite(odds) || odds <= 0) return null;
    totalOdds *= odds;
    if (!Number.isFinite(totalOdds)) return null;
  }
  return totalOdds;
}

function getVirtualHistorySession(bet, legIndex) {
  const legs = Array.isArray(bet.bet_legs) ? bet.bet_legs : [];
  const leg = legs[legIndex];
  if (leg?.category !== 'Virtuals') return null;
  const virtualLegIndex = legs.slice(0, legIndex + 1)
    .filter((item) => item?.category === 'Virtuals').length - 1;
  const key = Array.isArray(bet.virtual_match_keys) ? bet.virtual_match_keys[virtualLegIndex] : '';
  if (!key) return null;
  if (virtualSessions.has(key)) return virtualSessions.get(key);
  try {
    const session = JSON.parse(sessionStorage.getItem(`vyrobet-virtual:${key}`) || 'null');
    return session
      && Number.isFinite(session.startedAt)
      && Number.isFinite(session.duration)
      && Number.isFinite(session.finalHome)
      && Number.isFinite(session.finalAway)
      ? session
      : null;
  } catch {
    return null;
  }
}

function getBetHistoryStoredResult(bet, selection, index) {
  if (selection?.category === 'Virtuals' || bet.category === 'Virtuals') return '';
  const storedResult = String(bet.result || '').split(' | ')[index] || '';
  if (storedResult) return storedResult;
  const matchId = String(selection?.match_id || '');
  const sportId = String(selection?.sport_id || '');
  const cachedResult = getStoredSportsbookResults().find((result) => (
    String(result.matchId) === matchId
    && (!sportId || !result.sportId || String(result.sportId) === sportId)
  ));
  if (!cachedResult) return '';
  return `${cachedResult.statusLabel === 'AP' ? 'After penalties' : 'Full time'} · ${cachedResult.score}`;
}

function getBetHistoryInitialStatus(bet, selection, index) {
  const virtualSession = getVirtualHistorySession(bet, index);
  if (virtualSession) {
    const state = getVirtualMatchState(virtualSession);
    const score = `${state.homeScore}:${state.awayScore}`;
    return state.status === 'Finished'
      ? `Full time · ${score}`
      : `${state.phase} · ${formatVirtualTime(state.remaining)} · ${score}`;
  }
  if (selection?.category === 'Virtuals') {
    const virtualLegIndex = (bet.bet_legs || []).slice(0, index + 1)
      .filter((item) => item?.category === 'Virtuals').length - 1;
    const virtualResult = String(bet.result || '').split(' | ')[virtualLegIndex] || '';
    if (virtualResult) return `Full time · Result ${virtualResult}`;
  }
  const storedResult = getBetHistoryStoredResult(bet, selection, index);
  if (storedResult) return storedResult;
  if (bet.status !== 'Pending') return `${bet.status || 'Settled'} · Result unavailable`;
  if (!selection?.match_id && selection?.category !== 'Virtuals') return 'Match details unavailable';
  const startTime = new Date(String(selection.start_time || '').replace(' ', 'T')).getTime();
  return Number.isFinite(startTime) && startTime > Date.now()
    ? 'Scheduled'
    : 'Checking live/full-time result…';
}

async function loadBetHistoryLiveFixtures(sportId) {
  const cached = betHistoryLiveCache.get(sportId);
  if (cached && cached.expiresAt > Date.now()) return cached.matches;
  if (betHistoryLiveRequests.has(sportId)) return betHistoryLiveRequests.get(sportId);

  const request = (async () => {
    const response = await fetch(`/api/live?sport_id=${encodeURIComponent(sportId)}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(20000),
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || `Live fixtures request failed (HTTP ${response.status}).`);
    if (payload.status_code !== 200 || !Array.isArray(payload.data?.matches)) {
      throw new Error('The live fixtures response was invalid.');
    }
    betHistoryLiveCache.set(sportId, {
      matches: payload.data.matches,
      expiresAt: Date.now() + BET_HISTORY_LIVE_CACHE_TTL,
    });
    return payload.data.matches;
  })();
  betHistoryLiveRequests.set(sportId, request);
  try {
    return await request;
  } finally {
    if (betHistoryLiveRequests.get(sportId) === request) {
      betHistoryLiveRequests.delete(sportId);
    }
  }
}

async function loadBetHistoryFullTimeResults(date) {
  const cached = betHistoryResultsCache.get(date);
  if (cached && cached.expiresAt > Date.now()) return cached.results;
  if (betHistoryResultsRequests.has(date)) return betHistoryResultsRequests.get(date);

  const request = (async () => {
    const response = await fetch(`${sportsbookResultsApiUrl}?date=${encodeURIComponent(date)}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(20000),
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || `Full-time results request failed (HTTP ${response.status}).`);
    const results = getProviderResults(payload);
    betHistoryResultsCache.set(date, {
      results,
      expiresAt: Date.now() + BET_HISTORY_RESULTS_CACHE_TTL,
    });
    return results;
  })();
  betHistoryResultsRequests.set(date, request);
  try {
    return await request;
  } finally {
    if (betHistoryResultsRequests.get(date) === request) {
      betHistoryResultsRequests.delete(date);
    }
  }
}

async function refreshBetHistoryMatchStatuses(bet, detailsRow) {
  const selections = Array.isArray(bet.bet_legs) ? bet.bet_legs : [];
  const sportsLegs = selections
    .map((leg, index) => ({ leg, index }))
    .filter(({ leg }) => leg && leg.category !== 'Virtuals');
  const liveLegs = sportsLegs.filter(({ leg, index }) => (
    bet.status === 'Pending' && !getBetHistoryStoredResult(bet, leg, index)
  ));
  const fullTimeLegs = sportsLegs.filter(({ leg, index }) => !getBetHistoryStoredResult(bet, leg, index));
  const sportIds = [...new Set(liveLegs.map(({ leg }) => String(leg.sport_id || '')).filter(Boolean))];
  const today = getProviderDay();
  const resultDates = [...new Set(fullTimeLegs.flatMap(({ leg }) => {
    const date = /^(\d{4}-\d{2}-\d{2})/.exec(String(leg.start_time || ''))?.[1];
    if (!date || date > today) return [];
    const parsedDate = new Date(`${date}T00:00:00.000Z`);
    return Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date ? [] : [date];
  }))];
  const errors = [];
  const [liveResults, fullTimeResults] = await Promise.all([
    Promise.all(sportIds.map(async (sportId) => {
      try {
        return await loadBetHistoryLiveFixtures(sportId);
      } catch (error) {
        console.error(`Unable to refresh live bet fixtures for sport ${sportId}:`, error);
        errors.push(error);
        return [];
      }
    })),
    Promise.all(resultDates.map(async (date) => {
      try {
        return await loadBetHistoryFullTimeResults(date);
      } catch (error) {
        console.error(`Unable to refresh bet results for ${date}:`, error);
        errors.push(error);
        return [];
      }
    })),
  ]);
  if (!detailsRow.isConnected || !expandedBetHistoryIds.has(String(bet.id))) return;
  const liveMatches = liveResults.flat();
  const fetchedResults = fullTimeResults.flat();
  selections.forEach((selection, index) => {
    const status = detailsRow.querySelector(`[data-bet-leg-status="${index}"]`);
    if (!status) return;
    if (selection?.category === 'Virtuals') {
      const virtualSession = getVirtualHistorySession(bet, index);
      if (virtualSession) {
        const state = getVirtualMatchState(virtualSession);
        status.textContent = state.status === 'Finished'
          ? `Full time · ${state.homeScore}:${state.awayScore}`
          : `${state.phase} · ${formatVirtualTime(state.remaining)} · ${state.homeScore}:${state.awayScore}`;
      }
      return;
    }
    const storedResult = getBetHistoryStoredResult(bet, selection || {}, index);
    if (storedResult) {
      status.textContent = storedResult.startsWith('After penalties') || storedResult.startsWith('Full time')
        ? storedResult
        : `Full time · ${storedResult}`;
      return;
    }
    const matchId = String(selection?.match_id || '');
    const sportId = String(selection?.sport_id || '');
    const finalResult = fetchedResults.find((result) => (
      result.matchId === matchId
      && (!sportId || !result.sportId || result.sportId === sportId)
    ));
    if (finalResult) {
      status.textContent = `${finalResult.statusLabel === 'AP' ? 'After penalties' : 'Full time'} · ${finalResult.score}`;
      return;
    }
    const liveMatch = liveMatches.find((match) => (
      String(match.parent_match_id || match.game_id || '') === matchId
      && (!sportId || String(match.sport_id || '') === sportId)
    ));
    if (liveMatch) {
      const matchStatus = getMatchStatus(liveMatch);
      const score = getFinalScore(liveMatch);
      if (matchStatus === 'Finished' && score) {
        status.textContent = `Full time · ${score.home}:${score.away}`;
      } else if (matchStatus === 'Live') {
        const scoreText = score ? ` · ${score.home}:${score.away}` : '';
        const timeText = String(liveMatch.periodic_time || '').trim();
        status.textContent = `LIVE${scoreText}${timeText ? ` · ${timeText}` : ''}`;
      } else {
        status.textContent = 'Scheduled';
      }
      return;
    }
    const startTime = new Date(String(selection?.start_time || '').replace(' ', 'T')).getTime();
    status.textContent = Number.isFinite(startTime) && startTime > Date.now()
      ? 'Scheduled'
      : 'Live/full-time score unavailable';
  });
  if (errors.length) {
    const warning = detailsRow.querySelector('[data-bet-history-refresh-warning]');
    if (warning) {
      warning.hidden = false;
      warning.textContent = 'Some match results could not be refreshed. Saved results are still shown where available.';
    }
  }
}

function renderBetHistory(bets) {
  const table = document.querySelector('#bet-history-table');
  const normalBets = bets.filter((bet) => bet.category !== 'Jackpots');
  const filteredBets = selectedBetHistoryFilter === 'All'
    ? normalBets
    : normalBets.filter((bet) => bet.status === selectedBetHistoryFilter);
  const page = getPageSlice(filteredBets, betHistoryPage);
  betHistoryPage = page.currentPage;
  renderPaginationControls(betHistoryPagination, page.currentPage, page.pageCount, (nextPage) => {
    betHistoryPage = nextPage;
    renderBetHistory(currentAccount.bets);
  });
  const filter = document.querySelector('#bet-history-filter');
  filter.value = selectedBetHistoryFilter;
  document.querySelector('#bet-history-count').textContent = selectedBetHistoryFilter === 'All'
    ? `${normalBets.length} bets`
    : `${filteredBets.length} of ${normalBets.length} bets`;
  table.replaceChildren();
  if (!filteredBets.length) {
    const row = createElement('tr');
    const cell = createElement('td', '', normalBets.length ? `No ${selectedBetHistoryFilter.toLowerCase()} bets.` : 'No bets yet.');
    cell.colSpan = 6;
    row.append(cell);
    table.append(row);
    return;
  }

  const statusClasses = {
    Pending: 'is-pending',
    Won: 'is-won',
    Lost: 'is-lost',
    Cancelled: 'is-cancelled',
  };
  page.items.forEach((bet) => {
    const selections = getBetHistorySelections(bet);
    const betId = String(bet.id);
    const expanded = expandedBetHistoryIds.has(betId);
    const detailsId = `bet-selection-details-${betId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
    const row = createElement('tr');
    [
      ['Date', bet.date],
      ['Market', bet.market],
      ['Selections', `${selections.length} selection${selections.length === 1 ? '' : 's'}`],
      ['Stake', formatKes(bet.stake)],
    ].forEach(([label, value]) => {
      const cell = createElement('td', '', value);
      cell.dataset.label = label;
      row.append(cell);
    });
    const selectionsCell = row.children[2];
    const expandButton = createElement('button', 'bet-history-expand', expanded ? 'Hide' : 'View');
    expandButton.type = 'button';
    expandButton.dataset.expandBetId = betId;
    expandButton.setAttribute('aria-expanded', String(expanded));
    expandButton.setAttribute('aria-controls', detailsId);
    expandButton.setAttribute('aria-label', `${expanded ? 'Hide' : 'View'} selections for bet ${betId}`);
    selectionsCell.replaceChildren(
      createElement('span', '', `${selections.length} selection${selections.length === 1 ? '' : 's'}`),
      expandButton,
    );
    const statusCell = createElement('td');
    statusCell.dataset.label = 'Status';
    statusCell.append(createElement(
      'span',
      `bet-history-status ${statusClasses[bet.status] || ''}`.trim(),
      bet.status || 'Unknown',
    ));
    row.append(statusCell);

    const actionCell = createElement('td');
    actionCell.dataset.label = 'Action';
    if (bet.status === 'Pending') {
      const deleteButton = createElement('button', 'bet-history-delete', 'Delete');
      deleteButton.type = 'button';
      deleteButton.dataset.deleteBetId = String(bet.id);
      deleteButton.setAttribute('aria-label', `Delete pending bet and refund ${formatKes(bet.stake)}`);
      actionCell.append(deleteButton);
    } else {
      actionCell.textContent = '—';
    }
    row.append(actionCell);

    const detailsRow = createElement('tr', 'bet-history-details-row');
    detailsRow.id = detailsId;
    detailsRow.hidden = !expanded;
    detailsRow.dataset.betId = betId;
    const detailsCell = createElement('td', 'bet-history-details-cell');
    detailsCell.colSpan = 6;
    const summary = createElement('div', 'bet-history-summary');
    const totalOdds = getBetHistoryTotalOdds(selections);
    [
      ['Total odds', totalOdds === null ? 'Unavailable' : totalOdds.toFixed(2)],
      ['Total stake', formatKes(bet.stake)],
    ].forEach(([label, value]) => {
      const item = createElement('div', 'bet-history-summary__item');
      item.append(createElement('span', '', label), createElement('strong', '', value));
      summary.append(item);
    });
    const detailsList = createElement('div', 'bet-history-selections');
    selections.forEach((value, index) => {
      const selection = value && typeof value === 'object'
        ? value
        : { selection: String(value || '') };
      const item = createElement('div', 'bet-history-selection');
      const fixture = [selection.home_team, selection.away_team].filter(Boolean).join(' vs ');
      if (fixture) item.append(createElement('strong', 'bet-history-selection__fixture', fixture));
      if (selection.market) {
        item.append(createElement('span', 'bet-history-selection__market', String(selection.market)));
      }
      const pick = String(selection.selection || selection.outcome_key || 'Selection unavailable');
      const odds = Number(selection.odds);
      const pickLabel = selection.odds !== undefined && selection.odds !== null && Number.isFinite(odds) && odds > 0
        ? `${pick} @ ${odds.toFixed(2)}`
        : pick;
      item.append(createElement('span', 'bet-history-selection__pick', pickLabel));
      const matchInfo = createElement('div', 'bet-history-selection__meta');
      matchInfo.append(createElement(
        'span',
        'bet-history-selection__time',
        `Kickoff · ${formatStartTime(selection.start_time)}`,
      ));
      const matchStatus = createElement(
        'span',
        'bet-history-selection__status',
        getBetHistoryInitialStatus(bet, selection, index),
      );
      matchStatus.dataset.betLegStatus = String(index);
      matchStatus.setAttribute('aria-live', 'polite');
      matchInfo.append(matchStatus);
      item.append(matchInfo);
      detailsList.append(item);
    });
    const refreshWarning = createElement('p', 'bet-history-refresh-warning');
    refreshWarning.dataset.betHistoryRefreshWarning = '';
    refreshWarning.setAttribute('aria-live', 'polite');
    refreshWarning.hidden = true;
    detailsCell.append(summary, detailsList, refreshWarning);
    detailsRow.append(detailsCell);
    table.append(row, detailsRow);
    if (expanded) {
      refreshBetHistoryMatchStatuses(bet, detailsRow);
    }
  });
}

function renderAccountTransactions(transactions) {
  const table = document.querySelector('#transactions-table');
  const page = getPageSlice(transactions, accountTransactionsPage);
  accountTransactionsPage = page.currentPage;
  renderPaginationControls(transactionsPagination, page.currentPage, page.pageCount, (nextPage) => {
    accountTransactionsPage = nextPage;
    renderAccountTransactions(getAccountState().transactions || []);
  });
  table.replaceChildren();
  if (!transactions.length) {
    const row = createElement('tr');
    const cell = createElement('td', '', 'No transactions yet.');
    cell.colSpan = 6;
    row.append(cell);
    table.append(row);
    return;
  }
  page.items.forEach((item) => {
    const row = createElement('tr');
    [
      ['Date', item.date],
      ['Type', item.type],
      ['Method', item.method],
      ['Phone', item.phoneNumber || '—'],
      ['Amount', formatKes(item.amount)],
      ['Status', item.status],
    ].forEach(([label, value]) => {
      const cell = createElement('td', '', String(value || '—'));
      cell.dataset.label = label;
      row.append(cell);
    });
    table.append(row);
  });
}

function renderAccount({ preserveProfileFields = false } = {}) {
  const account = getAccountState();
  const balance = Number(account.balance) || 0;
  const transactions = Array.isArray(account.transactions) ? account.transactions : [];
  const bets = Array.isArray(account.bets) ? account.bets : [];
  const depositTotal = transactions
    .filter((item) => item.type === 'Deposit')
    .reduce((total, item) => total + Number(item.amount), 0);
  document.querySelector('#account-balance').textContent = formatKes(balance);
  document.querySelector('#header-account-balance strong').textContent = formatKes(balance);
  document.querySelector('#wallet-actions-balance').textContent = formatKes(balance);
  document.querySelector('#modal-account-balance').textContent = formatKes(balance);
  document.querySelector('#overview-balance').textContent = formatKes(balance);
  document.querySelector('#overview-deposits').textContent = formatKes(depositTotal);
  document.querySelector('#overview-bets').textContent = String(bets.length);
  document.querySelector('#overview-transactions').textContent = String(transactions.length);
  if (!preserveProfileFields) {
    document.querySelector('#profile-name').value = account.name || '';
    document.querySelector('#profile-email').value = account.email || '';
    document.querySelector('#profile-phone').value = account.phone || '';
  }
  document.querySelector('#transaction-count').textContent = `${transactions.length} records`;
  renderAccountTransactions(transactions);
  renderBetHistory(bets);
  renderJackpotBets();
  updateWithdrawalAvailability();
  document.querySelector('#account-recent-list').innerHTML = transactions.length
    ? transactions.slice(0, 4).map((item) => `<p><strong>${item.type}</strong><span>${item.method} · ${item.date}</span><b>${formatKes(item.amount)}</b></p>`).join('')
    : '<p>No activity yet.</p>';
}

document.querySelectorAll('[data-account-tab]').forEach((button) => {
  button.addEventListener('click', () => {
    document.querySelectorAll('[data-account-tab]').forEach((tab) => tab.classList.toggle('is-active', tab === button));
    document.querySelectorAll('[data-account-panel]').forEach((panel) => {
      panel.hidden = panel.dataset.accountPanel !== button.dataset.accountTab;
    });
  });
});

document.querySelector('#bet-history-filter').addEventListener('change', (event) => {
  selectedBetHistoryFilter = event.currentTarget.value;
  betHistoryPage = 1;
  renderAccount();
});

async function deletePendingBet(betId, button) {
  if (!requireSupabase() || !currentAccount.signedIn) return;
  const bet = currentAccount.bets.find((item) => String(item.id) === String(betId));
  if (!bet || bet.status !== 'Pending') {
    showToast('Only pending bets can be deleted.');
    return;
  }
  if (deletingBetIds.has(String(betId))) return;
  if (!window.confirm(`Delete this pending bet and return ${formatKes(bet.stake)} to your wallet?`)) return;

  deletingBetIds.add(String(betId));
  button.disabled = true;
  try {
    const { data, error } = await supabaseClient.rpc('delete_pending_bet', {
      p_bet_id: bet.id,
    });
    if (error) throw error;
    if (!data?.deleted || !Number.isFinite(Number(data.balance))) {
      throw new Error('Bet deletion returned an invalid response.');
    }

    currentAccount.balance = Number(data.balance);
    currentAccount.bets = currentAccount.bets.filter((item) => String(item.id) !== String(betId));
    if (data.transaction) {
      currentAccount.transactions.unshift({
        id: data.transaction.id,
        createdAt: data.transaction.created_at,
        date: new Date(data.transaction.created_at).toLocaleDateString(),
        type: data.transaction.type,
        method: data.transaction.method,
        amount: Number(data.transaction.amount),
        status: data.transaction.status,
      });
    }
    settlingVirtualBetIds.delete(bet.id);
    renderAccount();
    showToast(`Pending bet deleted; ${formatKes(bet.stake)} returned to your wallet.`);
  } catch (error) {
    console.error('Unable to delete pending bet:', error);
    showToast(error.message || 'Unable to delete the pending bet.');
  } finally {
    deletingBetIds.delete(String(betId));
    button.disabled = false;
  }
}

document.querySelector('#bet-history-table').addEventListener('click', (event) => {
  const expandButton = event.target.closest('[data-expand-bet-id]');
  if (expandButton) {
    const expanded = expandButton.getAttribute('aria-expanded') === 'true';
    const detailsRow = document.getElementById(expandButton.getAttribute('aria-controls'));
    if (expanded) {
      expandedBetHistoryIds.delete(expandButton.dataset.expandBetId);
    } else {
      expandedBetHistoryIds.add(expandButton.dataset.expandBetId);
    }
    expandButton.setAttribute('aria-expanded', String(!expanded));
    expandButton.setAttribute('aria-label', `${expanded ? 'View' : 'Hide'} selections for bet ${expandButton.dataset.expandBetId}`);
    expandButton.textContent = expanded ? 'View' : 'Hide';
    if (detailsRow) detailsRow.hidden = expanded;
    if (!expanded && detailsRow) {
      const bet = currentAccount.bets.find((item) => String(item.id) === expandButton.dataset.expandBetId);
      if (bet) refreshBetHistoryMatchStatuses(bet, detailsRow);
    }
    return;
  }
  const deleteButton = event.target.closest('[data-delete-bet-id]');
  if (deleteButton) deletePendingBet(deleteButton.dataset.deleteBetId, deleteButton);
});

function normalizeKenyanPhoneNumber(value) {
  const phone = String(value || '').trim().replace(/[\s()-]/g, '');
  if (/^0[17]\d{8}$/.test(phone)) return `+254${phone.slice(1)}`;
  if (/^254[17]\d{8}$/.test(phone)) return `+${phone}`;
  if (/^\+254[17]\d{8}$/.test(phone)) return phone;
  return '';
}

function getKenyanDateKey(value = new Date()) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Nairobi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function getWithdrawalEligibility(amount) {
  const today = getKenyanDateKey();
  const withdrawnToday = currentAccount.transactions
    .filter((item) => item.type === 'Withdrawal' && getKenyanDateKey(item.createdAt) === today)
    .reduce((total, item) => total + Number(item.amount || 0), 0);
  if (!Number.isFinite(amount) || amount < 100 || amount > 50000) {
    return { valid: false, message: 'Withdraw between KSh 100 and KSh 50,000.' };
  }
  if (withdrawnToday + amount > 50000) {
    const remaining = Math.max(0, 50000 - withdrawnToday);
    return { valid: false, message: `Daily withdrawal limit reached. KSh ${remaining.toLocaleString()} remains today.` };
  }
  const winningsAvailable = getWithdrawalAvailability().available;
  if (amount > winningsAvailable) {
    return {
      valid: false,
      message: `Only ${formatKes(winningsAvailable)} of winnings is available to withdraw.`,
    };
  }
  return { valid: true, message: '' };
}

function getWithdrawalAvailability() {
  const balance = Number(currentAccount.balance || 0);
  const winningsTotal = currentAccount.transactions
    .filter((item) => item.type === 'Winnings')
    .reduce((total, item) => total + Number(item.amount || 0), 0);
  const today = getKenyanDateKey();
  const withdrawnToday = currentAccount.transactions
    .filter((item) => item.type === 'Withdrawal' && getKenyanDateKey(item.createdAt) === today)
    .reduce((total, item) => total + Number(item.amount || 0), 0);
  const dailyRemaining = Math.max(0, 50000 - withdrawnToday);
  const available = Math.max(0, Math.min(winningsTotal - withdrawnToday, balance, dailyRemaining));
  return {
    available,
    winningsTotal,
    dailyRemaining,
  };
}

function updateWithdrawalAvailability() {
  const amountElement = document.querySelector('#withdrawable-amount');
  const dailyLimit = document.querySelector('#withdrawal-daily-limit');
  const withdrawInput = document.querySelector('#withdraw-amount');
  const withdrawSubmit = document.querySelector('#withdraw-form button[type="submit"]');
  if (!amountElement || !dailyLimit) return;

  const availability = getWithdrawalAvailability();
  amountElement.textContent = formatKes(availability.available);
  dailyLimit.textContent = `${formatKes(availability.dailyRemaining)} remains for today`;
  if (withdrawInput) {
    withdrawInput.max = String(Math.min(50000, availability.available));
    withdrawInput.placeholder = availability.available >= 100
      ? String(Math.min(500, Math.floor(availability.available)))
      : 'Unavailable';
  }
  if (withdrawSubmit) withdrawSubmit.disabled = availability.available < 100;
}

function setWalletFormStatus(type, message, state = '') {
  const statusElement = document.querySelector(type === 'Deposit' ? '#deposit-status' : '#withdraw-status');
  if (!statusElement) return;
  statusElement.textContent = message;
  statusElement.classList.toggle('is-error', state === 'error');
  statusElement.classList.toggle('is-success', state === 'success');
}

async function addAccountTransaction(type, amount, method, phoneNumber) {
  if (!requireSupabase() || !currentAccount.signedIn) {
    showToast('Sign in before making a transaction.');
    return false;
  }
  if (accountTransactionInProgress) {
    showToast('A wallet transaction is already being processed.');
    return false;
  }
  accountTransactionInProgress = true;
  const formId = type === 'Deposit' ? '#deposit-form' : '#withdraw-form';
  const submitButton = document.querySelector(`${formId} button[type="submit"]`);
  const originalButtonText = submitButton.textContent;
  setWalletFormStatus(type, '');
  submitButton.disabled = true;
  submitButton.textContent = type === 'Deposit' ? 'Sending STK Push…' : 'Submitting…';
  try {
    const { data: sessionData } = await supabaseClient.auth.getSession();
    const accessToken = sessionData.session?.access_token;
    if (!accessToken) throw new Error('Authentication required.');
    const response = await fetch(type === 'Deposit' ? '/api/pay/deposit' : '/api/pay/withdraw', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ amount, method, phoneNumber }),
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || 'Unable to process the M-Pesa request.');
    const reference = payload.transactionReference;
    if (reference) {
      setWalletFormStatus(
        type,
        type === 'Deposit'
          ? 'STK prompt sent. Check your phone and enter your M-Pesa PIN.'
          : 'Withdrawal request sent. Waiting for Safaricom confirmation.',
        'success',
      );
      const completed = await waitForMpesaStatus(reference);
      if (!completed) {
        setWalletFormStatus(type, 'Request is pending. It will update when Safaricom confirms.');
      }
    }
    await loadSupabaseAccount(sessionData.session?.user);
    return true;
  } catch (error) {
    console.error('Supabase transaction failed:', error);
    setWalletFormStatus(type, error.message || 'Unable to record the transaction.', 'error');
    return false;
  } finally {
    accountTransactionInProgress = false;
    submitButton.disabled = false;
    submitButton.textContent = originalButtonText;
  }

  async function waitForMpesaStatus(reference, timeoutMs = 90000) {
    const startedAt = Date.now();
    while (Date.now() - startedAt < timeoutMs) {
      const { data, error } = await supabaseClient
        .from('transactions')
        .select('status')
        .eq('external_reference', reference)
        .maybeSingle();
      if (error) throw error;
      if (data?.status === 'Completed') return true;
      if (data?.status === 'Failed') throw new Error('M-Pesa request failed. Please try again.');
      await new Promise((resolve) => window.setTimeout(resolve, 3000));
    }
    return false;
  }
}

document.querySelector('#deposit-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  setWalletFormStatus('Deposit', '');
  const amount = Number(document.querySelector('#deposit-amount').value);
  const phoneNumber = normalizeKenyanPhoneNumber(currentAccount.phone);
  if (!Number.isFinite(amount) || amount <= 0) {
    setWalletFormStatus('Deposit', 'Enter a valid deposit amount in KSh.', 'error');
    return;
  }
  if (!phoneNumber) {
    setWalletFormStatus('Deposit', 'Update your registered Kenyan mobile number in My account → Profile first.', 'error');
    return;
  }
  if (!await addAccountTransaction('Deposit', amount, document.querySelector('#deposit-method').value, phoneNumber)) return;
  form.reset();
  form.closest('dialog').close();
  showToast('STK Push sent. Enter your M-Pesa PIN to complete the deposit.');
});

document.querySelector('#withdraw-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  setWalletFormStatus('Withdrawal', '');
  const amount = Number(document.querySelector('#withdraw-amount').value);
  const phoneNumber = normalizeKenyanPhoneNumber(currentAccount.phone);
  const balance = Number(currentAccount.balance) || 0;
  if (!Number.isFinite(amount) || amount > balance) {
    setWalletFormStatus('Withdrawal', 'Enter an amount within your available balance.', 'error');
    return;
  }
  const eligibility = getWithdrawalEligibility(amount);
  if (!eligibility.valid) {
    setWalletFormStatus('Withdrawal', eligibility.message, 'error');
    return;
  }
  if (!phoneNumber) {
    setWalletFormStatus('Withdrawal', 'Update your registered Kenyan mobile number in My account → Profile first.', 'error');
    return;
  }
  if (!await addAccountTransaction('Withdrawal', amount, document.querySelector('#withdraw-method').value, phoneNumber)) return;
  form.reset();
  form.closest('dialog').close();
  showToast('Withdrawal submitted. Safaricom will confirm the payout.');
});

document.querySelector('#profile-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const registeredPhone = normalizeKenyanPhoneNumber(document.querySelector('#profile-phone').value);
  if (!registeredPhone) {
    showToast('Enter a valid Kenyan mobile number, e.g. 0712 345 678.');
    return;
  }
  try {
    const { error } = await supabaseClient
      .from('account_profiles')
      .update({
        email: document.querySelector('#profile-email').value,
        full_name: document.querySelector('#profile-name').value,
        phone: registeredPhone,
      })
      .eq('user_id', currentAccount.userId);
    if (error) throw error;
    const { data: sessionData } = await supabaseClient.auth.getSession();
    await loadSupabaseAccount(sessionData.session?.user);
    showToast('Supabase profile saved.');
  } catch (error) {
    console.error('Supabase profile update failed:', error);
    showToast(error.message || 'Unable to save the profile.');
  }
});

document.querySelector('#sign-out-button').addEventListener('click', async () => {
  if (!requireSupabase()) return;
  const { error } = await supabaseClient.auth.signOut();
  if (error) {
    console.error('Supabase sign-out failed:', error);
    showToast(error.message || 'Unable to sign out.');
    return;
  }
  currentAccount = { signedIn: false, balance: 0, transactions: [], bets: [], name: '', email: '', phone: '' };
  applyAccountSession();
  setPage('sports');
  showToast('Signed out of Supabase.');
});

async function initializeSupabaseAccount() {
  if (!requireSupabase()) return;
  try {
    const { data: sessionData, error } = await supabaseClient.auth.getSession();
    if (error) throw error;
    await loadSupabaseAccount(sessionData.session?.user);
    await loadSupabaseAdminState();
  } catch (error) {
    console.error('Unable to initialize Supabase account:', error);
    showToast(error.message || 'Unable to load the Supabase account.');
  }
}

if (supabaseClient) {
  supabaseClient.auth.onAuthStateChange((_event, session) => {
    loadSupabaseAccount(session?.user).catch((error) => {
      console.error('Unable to refresh Supabase account:', error);
      showToast(error.message || 'Unable to refresh the account.');
    });
  });
}
initializeSupabaseAccount();

function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function isActive(value) {
  return value === 1 || value === '1' || value === true;
}

function resetFixtures(message) {
  fixturesRequestId += 1;
  visibleFixtureCount = FIXTURE_BATCH_SIZE;
  eventsContainer.replaceChildren();
  updateSlip();
  fixtureCount.hidden = true;
  feedStatus.textContent = message;
}

function renderSports() {
  const icons = {
    soccer: '⚽',
    basketball: '◉',
    tennis: '⌁',
    'table-tennis': '◈',
    'ice-hockey': '⌑',
    volleyball: '◈',
    handball: '◉',
    rugby: '◈',
    baseball: '⚾',
    cricket: '◈',
    'american-football': '◉',
    boxing: '◈',
    futsal: '⚽',
  };
  const buttons = [];
  const getFixtureCount = (sport) => (sport.competitions || [])
    .reduce((total, competition) => total + (Number(competition.matchCount) || 0), 0);
  const allFixtureCount = sportsCatalog.reduce((total, sport) => total + getFixtureCount(sport), 0);
  const allSportsButton = createElement('button', `sport-item${selectedSportId ? '' : ' is-selected'}`);
  allSportsButton.type = 'button';
  allSportsButton.dataset.sportId = '';
  allSportsButton.append(
    createElement('span', '', '◈'),
    createElement('span', '', 'All sports'),
    createElement('span', 'sport-count', String(allFixtureCount)),
  );
  allSportsButton.addEventListener('click', () => selectSport(''));
  buttons.push(allSportsButton);

  sportsCatalog.forEach((sport) => {
    const button = createElement('button', `sport-item${selectedSportId === sport.id ? ' is-selected' : ''}`);
    button.type = 'button';
    button.dataset.sportId = sport.id;
    button.append(
      createElement('span', '', icons[sport.id] || '◈'),
      createElement('span', '', sport.name),
      createElement('span', 'sport-count', String(getFixtureCount(sport))),
    );
    button.addEventListener('click', () => selectSport(sport.id));
    buttons.push(button);
  });
  sportsList.replaceChildren(...buttons);
}

function renderLiveSportFilters() {
  const allButton = createElement('button', `live-sport-filter${selectedSportId ? '' : ' is-active'}`);
  allButton.type = 'button';
  allButton.dataset.liveSport = '';
  allButton.setAttribute('aria-pressed', String(!selectedSportId));
  allButton.textContent = 'All';
  allButton.addEventListener('click', () => selectSport(''));
  const sportButtons = sportsCatalog.map((sport) => {
    const button = createElement('button', `live-sport-filter${selectedSportId === sport.id ? ' is-active' : ''}`);
    button.type = 'button';
    button.dataset.liveSport = sport.id;
    button.setAttribute('aria-pressed', String(selectedSportId === sport.id));
    button.textContent = sport.name;
    button.addEventListener('click', () => selectSport(sport.id));
    return button;
  });
  liveSportFilters.replaceChildren(allButton, ...sportButtons);
}

function populateCompetitionSelect() {
  const sport = sportsCatalog.find((item) => item.id === selectedSportId);
  const defaultOption = createElement('option', '', sport
    ? `All ${sport.name} leagues (${sport.competitions.length})`
    : 'Choose a sport first');
  defaultOption.value = 'all';
  const options = sport
    ? sport.competitions.map((competition) => {
      const option = createElement('option', '', `${competition.name}${competition.country ? ` · ${competition.country}` : ''} (${competition.matchCount})`);
      option.value = competition.id;
      option.dataset.competitionName = competition.name;
      return option;
    })
    : [];
  competitionSelect.replaceChildren(defaultOption, ...options);
  competitionSelect.disabled = !sport || options.length === 0;
  selectedCompetitionId = 'all';
  return options.length;
}

function selectSport(sportId) {
  selectedSportId = sportId;
  renderSports();
  setSportsMenuOpen(false, true);
  renderLiveSportFilters();
  const sport = sportsCatalog.find((item) => item.id === sportId);
  competitionTitle.textContent = sport ? sport.name : 'All sports';
  populateCompetitionSelect();
  if (!sport) {
    return loadSportFixtures(allSportsView);
  } else {
    return loadSportFixtures(sport);
  }
}

function getMatchStatus(match) {
  const statusDescription = String(match.status_desc || '');
  const status = String(match.status || '').trim().toLowerCase();
  const providerStatus = `${status} ${statusDescription} ${String(match.status_short || '')}`;
  if (/\b(?:ft|full\s*time|finished|final|ended)\b/i.test(providerStatus)) return 'Finished';
  if (/not\s*started|scheduled|upcoming/i.test(statusDescription)) return 'Upcoming';
  const isLive = (
    status === '1'
    || /live|in.?play|in progress|started/i.test(statusDescription)
  );
  return isLive ? 'Live' : 'Upcoming';
}

function getFinalScore(match) {
  const score = /^(\d+)\s*[:\-]\s*(\d+)$/.exec(String(match.result || '').trim());
  if (!score) return null;
  return { home: Number(score[1]), away: Number(score[2]) };
}

function getStoredSportsbookResults() {
  try {
    const storedResults = JSON.parse(localStorage.getItem(sportsbookResultsKey) || '[]');
    return Array.isArray(storedResults) ? storedResults : [];
  } catch (error) {
    console.error('Unable to read saved sportsbook results:', error);
    return [];
  }
}

function getProviderDay() {
  const dateParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Nairobi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const parts = Object.fromEntries(dateParts.map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function getProviderResults(payload) {
  if (payload?.success !== true || !Array.isArray(payload.data)) {
    throw new Error('The results provider returned an unexpected response.');
  }
  return payload.data.flatMap((sportGroup) => (
    Array.isArray(sportGroup?.l)
      ? sportGroup.l.flatMap((competition) => (
        Array.isArray(competition?.e)
          ? competition.e.flatMap((event) => {
            if (!event || typeof event !== 'object') return [];
            const period = String(event.resultPeriod || '').trim();
            const statusLabel = /^(?:nt|ended)$/i.test(period)
              ? 'FT'
              : /^ap$/i.test(period)
                ? 'AP'
                : '';
            if (!statusLabel || !event.i) return [];
            const fixtureName = String(event.n || 'Fixture');
            const separator = fixtureName.lastIndexOf(' - ');
            const sportName = String(sportGroup.n || '');
            return [{
              matchId: String(event.i),
              fixtureName,
              homeTeam: separator < 0 ? fixtureName : fixtureName.slice(0, separator).trim(),
              awayTeam: separator < 0 ? '' : fixtureName.slice(separator + 3).trim(),
              sportId: sportsbookResultSportIds[sportName.toLowerCase()] || '',
              sportName,
              competitionName: String(competition.n || ''),
              score: String(event.s || ''),
              startTime: String(event.st || ''),
              statusLabel,
            }];
          })
          : []
      ))
      : []
  ));
}

function formatResultTime(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? String(value || '')
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

async function loadSportsbookResults() {
  const requestId = ++sportsbookResultsRequestId;
  const date = liveResultsDay.value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    sportsbookResultsPage = 1;
    liveResultsRefresh.disabled = false;
    liveResultsStatus.textContent = 'Choose a valid date to load full-time results.';
    liveResultsList.replaceChildren(createElement('p', 'live-results__empty', 'Choose a results date.'));
    liveResultsCount.textContent = '0 results';
    liveResultsShortcutCount.textContent = '0';
    renderPaginationControls(liveResultsPagination, 1, 1, () => {});
    return;
  }

  sportsbookResultsPage = 1;
  liveResultsRefresh.disabled = true;
  liveResultsStatus.textContent = `Loading provider results for ${date}…`;
  liveResultsList.replaceChildren(createElement('p', 'live-results__empty', 'Loading results…'));
  renderPaginationControls(liveResultsPagination, 1, 1, () => {});
  try {
    const response = await fetch(`${sportsbookResultsApiUrl}?date=${encodeURIComponent(date)}`, {
      headers: { Accept: 'application/json' },
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || `The results request failed (HTTP ${response.status}).`);
    const results = getProviderResults(payload)
      .sort((left, right) => String(right.startTime).localeCompare(String(left.startTime)));
    if (requestId !== sportsbookResultsRequestId) return;
    const fullTimeCount = results.filter((result) => result.statusLabel === 'FT').length;
    const penaltyCount = results.length - fullTimeCount;
    const finalMatches = results
      .filter((result) => result.statusLabel === 'FT')
      .map((result) => ({
        parent_match_id: result.matchId,
        sport_id: result.sportId,
        sport_name: result.sportName,
        competition_name: result.competitionName,
        home_team: result.homeTeam,
        away_team: result.awayTeam,
        start_time: result.startTime,
        status_desc: 'Finished',
        result: result.score,
      }));
    const cached = saveProviderFinalResults(finalMatches, { id: 'all', name: 'All sports' }, false);
    let summary = penaltyCount
      ? `Loaded ${fullTimeCount} full-time results and ${penaltyCount} after-penalty results for ${date}.`
      : `Loaded ${fullTimeCount} full-time results for ${date}.`;
    summary += cached
      ? ' Full-time scores are cached in this browser; after-penalty scores are display-only.'
      : ' Results are displayed, but could not be cached in this browser.';
    renderSportsbookResults(results, summary, `No completed results are available for ${date}.`);
  } catch (error) {
    console.error('Unable to load provider full-time results:', error);
    if (requestId !== sportsbookResultsRequestId) return;
    liveResultsCount.textContent = '0 results';
    liveResultsShortcutCount.textContent = '0';
    liveResultsStatus.textContent = `Could not load full-time results for ${date}. ${error.message || 'Check your connection and try again.'}`;
    liveResultsList.replaceChildren(createElement('p', 'live-results__empty', 'Results could not be loaded. Try again.'));
    renderPaginationControls(liveResultsPagination, 1, 1, () => {});
  } finally {
    if (requestId === sportsbookResultsRequestId) liveResultsRefresh.disabled = false;
  }
}

function renderSportsbookResults(
  results = getStoredSportsbookResults(),
  statusMessage = '',
  emptyMessage = 'Open full-time results to load provider scores for a date.',
) {
  results = results
    .sort((left, right) => String(right.confirmedAt || right.startTime).localeCompare(String(left.confirmedAt || left.startTime)));
  liveResultsCount.textContent = `${results.length} ${results.length === 1 ? 'result' : 'results'}`;
  liveResultsShortcutCount.textContent = String(results.length);
  liveResultsShortcut.setAttribute('aria-label', `Jump to full-time results, ${results.length} ${results.length === 1 ? 'result' : 'results'}`);
  liveResultsStatus.textContent = statusMessage || (results.length
    ? 'Provider-confirmed scores are available. Choose a date and load results to refresh this list.'
    : 'Choose a date and load provider-confirmed full-time results.');
  if (!results.length) {
    liveResultsList.replaceChildren(createElement('p', 'live-results__empty', emptyMessage));
    renderPaginationControls(liveResultsPagination, 1, 1, () => {});
    return;
  }
  const page = getPageSlice(results, sportsbookResultsPage);
  sportsbookResultsPage = page.currentPage;
  renderPaginationControls(liveResultsPagination, page.currentPage, page.pageCount, (nextPage) => {
    sportsbookResultsPage = nextPage;
    renderSportsbookResults(results, statusMessage, emptyMessage);
  });
  liveResultsList.replaceChildren(...page.items.map((result) => {
    const row = createElement('article', 'live-result');
    const fixture = createElement('div', 'live-result__fixture');
    fixture.append(
      createElement('strong', 'live-result__teams', result.fixtureName || `${result.homeTeam} vs ${result.awayTeam}`),
      createElement('span', 'live-result__meta', [
        result.sportName,
        result.competitionName,
        formatResultTime(result.startTime),
      ].filter(Boolean).join(' · ')),
    );
    row.append(
      fixture,
      createElement('strong', 'live-result__score', result.score || 'Score unavailable'),
      createElement(
        'span',
        `live-result__status${result.statusLabel === 'AP' ? ' is-after-penalties' : ''}`,
        result.statusLabel || 'FT',
      ),
    );
    return row;
  }));
}

function saveProviderFinalResults(matches, sport, shouldRender = true) {
  const finishedResults = matches.flatMap((match) => {
    if (getMatchStatus(match) !== 'Finished') return [];
    const matchId = String(match.parent_match_id || match.game_id || '');
    if (!matchId) return [];
    const score = getFinalScore(match);
    if (!score) return [];
    return [{
      matchId,
      sportId: String(match.sport_id || (sport.id === 'all' ? '' : sport.id)),
      sportName: String(match.sport_name || sport.name),
      competitionId: String(match.competition_id || ''),
      competitionName: String(match.competition_name || ''),
      homeTeam: String(match.home_team || 'Home team'),
      awayTeam: String(match.away_team || 'Away team'),
      homeScore: score.home,
      awayScore: score.away,
      score: `${score.home}:${score.away}`,
      startTime: String(match.start_time || ''),
      confirmedAt: new Date().toISOString(),
    }];
  });
  if (!finishedResults.length) return true;

  const remainingPicks = selectedPicks.filter((pick) => (
    !finishedResults.some((result) => (
      result.matchId === String(pick.matchId)
      && (!result.sportId || !pick.sportId || result.sportId === String(pick.sportId))
    ))
  ));
  if (remainingPicks.length !== selectedPicks.length) {
    selectedPicks = remainingPicks;
    updateSlip();
    showToast('A completed fixture was removed from your bet slip.');
  }

  const resultsById = new Map(getStoredSportsbookResults().map((result) => [
    `${result.sportId}:${result.matchId}`,
    result,
  ]));
  finishedResults.forEach((result) => {
    resultsById.set(`${result.sportId}:${result.matchId}`, result);
  });
  const results = [...resultsById.values()]
    .sort((left, right) => String(right.confirmedAt).localeCompare(String(left.confirmedAt)))
    .slice(0, 1000);
  try {
    localStorage.setItem(sportsbookResultsKey, JSON.stringify(results));
  } catch (error) {
    console.error('Unable to save provider-confirmed sportsbook results:', error);
    liveResultsStatus.textContent = 'Could not save final results in this browser.';
    return false;
  }
  renderJackpotSettlements();
  if (shouldRender) renderSportsbookResults();
  return true;
}

function formatStartTime(value) {
  const startTime = String(value || '');
  const separator = startTime.indexOf(' ');
  if (separator < 0) return startTime || 'Time TBA';
  return `${startTime.slice(0, separator)} · ${startTime.slice(separator + 1, separator + 6)}`;
}

function createOddsButton(match, market, outcome, category = 'Sportsbook') {
  const button = createElement('button', 'odd-button');
  const key = String(outcome.outcome_key || outcome.outcome_name || '');
  const marketName = String(market.odd_type || 'Match odds');
  const marketId = `${String(market.sub_type_id || marketName)}:${String(market.specifiers || '')}:${marketName}`;
  const odds = Number(outcome.odd_value);
  button.type = 'button';
  button.dataset.matchId = String(match.parent_match_id || match.game_id || '');
  button.dataset.marketId = marketId;
  button.dataset.outcomeId = String(outcome.outcome_id || key);
  button.dataset.match = `${match.home_team} vs ${match.away_team}`;
  button.dataset.homeTeam = String(match.home_team || '');
  button.dataset.awayTeam = String(match.away_team || '');
  button.dataset.sportId = String(match.sport_id || '');
  button.dataset.sportName = String(match.sport_name || '');
  button.dataset.competitionId = String(match.competition_id || '');
  button.dataset.competitionName = String(match.competition_name || '');
  button.dataset.startTime = String(match.start_time || '');
  button.dataset.pick = String(outcome.outcome_name || key);
  button.dataset.marketName = marketName;
  button.dataset.marketSpecifiers = String(market.specifiers || '');
  button.dataset.odds = String(odds);
  button.dataset.category = category;
  button.dataset.virtualKey = match.virtual_key || '';
  button.dataset.prediction = key;
  button.setAttribute('aria-pressed', 'false');
  button.setAttribute('aria-label', `${marketName}: ${outcome.outcome_name || key}, odds ${odds.toFixed(2)}`);
  button.append(createElement('span', '', key), createElement('strong', '', odds.toFixed(2)));
  return button;
}

function renderMarketGroup(match, matchId, entry, category = 'Sportsbook') {
  const { market, outcomes } = entry;
  const marketGroup = createElement('section', 'market-group');
  const marketName = String(market.odd_type || 'Match odds');
  const marketLabel = market.specifiers
    ? `${marketName} · ${String(market.specifiers).replace(/=/g, ' ')}`
    : marketName;
  const isOneXTwo = /1\s*x\s*2|match\s*odds/i.test(marketName);
  const odds = createElement('div', `odds${isOneXTwo && outcomes.length === 3 ? ' odds--three-way' : ''}`);
  odds.setAttribute('aria-label', `Available ${marketName} odds`);
  marketGroup.append(createElement('h3', 'odds-label', marketLabel));
  outcomes.forEach((outcome) => {
    odds.append(createOddsButton({ ...match, parent_match_id: matchId }, market, outcome, category));
  });
  marketGroup.append(odds);
  return marketGroup;
}

function hashVirtualMatch(value) {
  let hash = 2166136261;
  for (const character of String(value)) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function getVirtualSession(match, index, cycle = 0, leagueCategory = '') {
  const matchKey = String(match.parent_match_id || match.game_id || `virtual-${index}`);
  const key = `${leagueCategory}:${cycle}:${matchKey}`;
  if (virtualSessions.has(key)) return virtualSessions.get(key);
  const storageKey = `vyrobet-virtual:${key}`;
  let session;
  try {
    session = JSON.parse(sessionStorage.getItem(storageKey) || 'null');
  } catch {
    session = null;
  }
  if (
    session
    && Number.isFinite(session.startedAt)
    && Number.isFinite(session.duration)
    && Date.now() - session.startedAt < session.duration
    && session.duration !== VIRTUAL_MATCH_DURATION
  ) {
    try {
      sessionStorage.removeItem(storageKey);
    } catch {
      // Session storage may be unavailable; the in-memory session still works.
    }
    session = null;
  }
  if (
    !session
    || !Number.isFinite(session.startedAt)
    || !Number.isFinite(session.duration)
    || !session.homeTeam
    || !session.awayTeam
  ) {
    const hash = hashVirtualMatch(key);
    const outcome = hash % 3;
    let finalHome;
    let finalAway;
    if (outcome === 0) {
      finalHome = 1 + (hash % 3);
      finalAway = hash % 2;
    } else if (outcome === 1) {
      finalHome = 1 + (hash % 2);
      finalAway = finalHome;
    } else {
      finalAway = 1 + (hash % 3);
      finalHome = hash % 2;
    }
    session = {
      key,
      category: leagueCategory,
      cycle,
      matchId: matchKey,
      startedAt: Date.now(),
      halfDuration: VIRTUAL_FIRST_HALF_DURATION,
      duration: VIRTUAL_MATCH_DURATION,
      homeTeam: String(match.home_team || 'Home team'),
      awayTeam: String(match.away_team || 'Away team'),
      finalHome,
      finalAway,
      finalOutcome: outcome === 0 ? '1' : outcome === 1 ? 'X' : '2',
    };
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(session));
    } catch {
      // Session storage may be unavailable; the in-memory session still works.
    }
  }
  virtualSessions.set(key, session);
  return session;
}

function getVirtualMatchState(session) {
  const duration = Number.isFinite(session.duration) && session.duration > 0
    ? session.duration
    : VIRTUAL_MATCH_DURATION;
  const halfDuration = Number.isFinite(session.halfDuration) && session.halfDuration > 0
    ? Math.min(session.halfDuration, duration)
    : Math.floor(duration / 2);
  const elapsed = Math.max(0, Date.now() - session.startedAt);
  const finished = elapsed >= duration;
  const firstHalf = !finished && elapsed < halfDuration;
  const remaining = finished ? 0 : firstHalf ? halfDuration - elapsed : duration - elapsed;
  const firstHalfHomeScore = Math.floor(session.finalHome / 2);
  const firstHalfAwayScore = Math.floor(session.finalAway / 2);
  const secondHalfProgress = Math.min(1, Math.max(0, elapsed - halfDuration) / Math.max(1, duration - halfDuration));
  return {
    status: finished ? 'Finished' : 'Live',
    phase: finished ? 'Full time' : firstHalf ? 'First half' : 'Second half',
    remaining,
    homeScore: finished
      ? session.finalHome
      : firstHalf
        ? Math.floor(firstHalfHomeScore * elapsed / halfDuration)
        : firstHalfHomeScore + Math.floor((session.finalHome - firstHalfHomeScore) * secondHalfProgress),
    awayScore: finished
      ? session.finalAway
      : firstHalf
        ? Math.floor(firstHalfAwayScore * elapsed / halfDuration)
        : firstHalfAwayScore + Math.floor((session.finalAway - firstHalfAwayScore) * secondHalfProgress),
    outcome: session.finalOutcome,
  };
}

function formatVirtualTime(milliseconds) {
  const totalSeconds = Math.ceil(milliseconds / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function updateVirtualMatchCard(card) {
  const session = virtualSessions.get(card.dataset.virtualKey);
  if (!session) return;
  const state = getVirtualMatchState(session);
  card.dataset.status = state.status;
  const label = card.querySelector('[data-virtual-label]');
  const time = card.querySelector('[data-virtual-time]');
  const score = card.querySelector('.score');
  if (label) label.textContent = state.status === 'Live'
    ? state.phase.toUpperCase()
    : `FULL TIME · ${state.outcome}`;
  if (time) time.textContent = state.status === 'Live'
    ? `${state.phase} · ${formatVirtualTime(state.remaining)}`
    : `Full time · ${state.outcome}`;
  if (score) {
    score.replaceChildren(
      document.createTextNode(String(state.homeScore)),
      createElement('span', '', ' : '),
      document.createTextNode(String(state.awayScore)),
    );
  }
}

function getStoredVirtualSessions() {
  cleanupExpiredVirtualResults();
  const sessions = [];
  for (let index = 0; index < sessionStorage.length; index += 1) {
    const storageKey = sessionStorage.key(index);
    if (!storageKey?.startsWith('vyrobet-virtual:')) continue;
    try {
      const session = JSON.parse(sessionStorage.getItem(storageKey));
      if (
        session?.key
        && Number.isFinite(session.startedAt)
        && Number.isFinite(session.duration)
        && !isVirtualResultExpired(session)
      ) sessions.push(session);
    } catch {
      // Ignore invalid session-storage entries.
    }
  }
  return sessions;
}

function isVirtualResultExpired(session, now = Date.now()) {
  return Number.isFinite(session?.startedAt)
    && Number.isFinite(session?.duration)
    && now >= session.startedAt + session.duration + VIRTUAL_RESULT_RETENTION;
}

function cleanupExpiredVirtualResults(now = Date.now()) {
  if (!accountBetsLoaded) return;
  const pendingMatchKeys = new Set(currentAccount.bets
    .filter((bet) => bet.category === 'Virtuals' && bet.status === 'Pending')
    .flatMap((bet) => bet.virtual_match_keys));

  for (let index = sessionStorage.length - 1; index >= 0; index -= 1) {
    const storageKey = sessionStorage.key(index);
    if (!storageKey?.startsWith('vyrobet-virtual:')) continue;
    try {
      const session = JSON.parse(sessionStorage.getItem(storageKey));
      if (!isVirtualResultExpired(session, now)) continue;
      const sessionKey = String(session.key || storageKey.slice('vyrobet-virtual:'.length));
      if (pendingMatchKeys.has(sessionKey)) continue;
      sessionStorage.removeItem(storageKey);
      virtualSessions.delete(sessionKey);
    } catch {
      // Ignore invalid session-storage entries.
    }
  }
}

function getVirtualBetStatus(bet, session) {
  if (!bet || bet.status === 'Pending') return 'Pending';
  if (bet.status === 'Won') return 'Won';
  if (bet.status === 'Lost') return 'Lost';
  if (['Cancelled', 'Canceled', 'Void'].includes(bet.status)) return 'Cancelled';
  return 'Final';
}

function renderVirtualResults() {
  const container = document.querySelector('#vyro-results-list');
  if (!container) return;
  const openRoundKeys = new Set(
    [...container.querySelectorAll('.vyro-result-round[open]')]
      .map((details) => details.dataset.roundKey)
      .filter(Boolean),
  );
  const category = activeVirtualLeagueCategory;
  const leagueGames = category ? getVyroLeagueGames(category) : [];
  const fixtureIds = new Set(leagueGames.flatMap((game) => {
    const fixture = game.fixture;
    const matchId = fixture?.parent_match_id || fixture?.game_id;
    return matchId ? [String(matchId)] : [];
  }));
  const finishedSessions = getStoredVirtualSessions()
    .filter((session) => {
      if (session.category) return session.category === category;
      const sessionKey = String(session.key || '');
      const separator = sessionKey.indexOf(':');
      const matchId = String(session.matchId || (separator < 0 ? '' : sessionKey.slice(separator + 1)));
      return fixtureIds.has(matchId);
    })
    .map((session) => ({ session, state: getVirtualMatchState(session) }))
    .filter(({ state }) => state.status === 'Finished')
    .sort((left, right) => (
      (right.session.startedAt + right.session.duration)
      - (left.session.startedAt + left.session.duration)
    ));
  container.replaceChildren();
  if (!finishedSessions.length) {
    const empty = createElement('p', 'vyro-results__empty', 'Completed virtual matches will appear here.');
    container.append(empty);
    return;
  }
  const rounds = new Map();
  finishedSessions.forEach((entry) => {
    const sessionKey = String(entry.session.key || '');
    const keyCycle = sessionKey.includes(':') ? sessionKey.split(':')[0] : '0';
    const cycle = Number(entry.session.cycle ?? keyCycle);
    const roundKey = Number.isInteger(cycle) ? String(cycle) : '0';
    if (!rounds.has(roundKey)) rounds.set(roundKey, []);
    rounds.get(roundKey).push(entry);
  });
  const orderedRounds = [...rounds.entries()]
    .sort(([left], [right]) => Number(right) - Number(left))
    .slice(0, 5);
  orderedRounds.forEach(([roundKey, entries]) => {
      const details = createElement('details', 'vyro-result-round');
      details.dataset.roundKey = roundKey;
      details.open = openRoundKeys.has(roundKey);
      const summary = createElement('summary', 'vyro-result-round__summary');
      const roundTitle = createElement('div', 'vyro-result-round__title');
      const roundNumber = Number(roundKey) + 1;
      roundTitle.append(
        createElement('strong', '', `Round ${roundNumber}`),
        createElement('span', '', `${entries.length} completed match${entries.length === 1 ? '' : 'es'}`),
      );
      const latestTime = entries.reduce((latest, entry) => (
        Math.max(latest, entry.session.startedAt + entry.session.duration)
      ), 0);
      const expandLabel = createElement('span', 'vyro-result-round__expand');
      expandLabel.setAttribute('aria-hidden', 'true');
      summary.append(
        roundTitle,
        createElement('span', 'vyro-result-round__date', new Date(latestTime).toLocaleString([], {
          dateStyle: 'short',
          timeStyle: 'short',
        })),
        expandLabel,
      );
      details.append(summary);
      const roundResults = createElement('div', 'vyro-result-round__results');
      entries.forEach(({ session, state }) => {
    const bet = currentAccount.bets.find((item) => (
      item.category === 'Virtuals'
      && item.virtual_match_keys.includes(session.key)
    ));
    const status = getVirtualBetStatus(bet, session);
    const row = createElement('div', 'vyro-result-row');
    const teams = createElement('div', 'vyro-result-row__teams');
    teams.append(
      createElement('strong', '', `${session.homeTeam || 'Home team'} vs ${session.awayTeam || 'Away team'}`),
      createElement('span', '', `Final outcome · ${state.outcome}`),
    );
    const score = createElement('strong', 'vyro-result-row__score', `${state.homeScore} : ${state.awayScore}`);
    const resultStatus = createElement(
      'span',
      `vyro-result-row__status${status === 'Won' ? ' is-won' : status === 'Lost' ? ' is-lost' : status === 'Cancelled' ? ' is-cancelled' : ''}`,
      bet ? status : 'Final',
    );
    row.append(teams, score, resultStatus);
        roundResults.append(row);
  });
      details.append(roundResults);
      container.append(details);
    });
}

async function settleBetInWallet(bet, status, result) {
  const { data, error } = await supabaseClient.rpc('settle_demo_bet', {
    p_bet_id: bet.id,
    p_status: status,
    p_result: result,
  });
  if (error) throw error;
  if (!data || !['Won', 'Lost', 'Cancelled'].includes(data.status)
    || !Number.isFinite(Number(data.balance))) {
    throw new Error('Bet settlement returned an invalid response.');
  }
  bet.status = data.status;
  bet.result = data.result;
  bet.settled_at = data.settled_at;
  currentAccount.balance = Number(data.balance);
  if (data.transaction) {
    currentAccount.transactions.unshift({
      id: data.transaction.id,
      createdAt: data.transaction.created_at,
      date: new Date(data.transaction.created_at).toLocaleDateString(),
      type: data.transaction.type,
      method: data.transaction.method,
      amount: Number(data.transaction.amount),
      status: data.transaction.status,
    });
  }
  renderAccount();
}

async function settleVirtualBets() {
  if (!currentAccount.signedIn || !currentAccount.userId || !supabaseClient) return;
  const pendingBets = currentAccount.bets.filter((bet) => (
    bet.category === 'Virtuals'
    && bet.status === 'Pending'
    && bet.virtual_match_keys.length
    && !settlingVirtualBetIds.has(bet.id)
  ));
  for (const bet of pendingBets) {
    const sessions = bet.virtual_match_keys
      .map((key) => {
        try {
          return JSON.parse(sessionStorage.getItem(`vyrobet-virtual:${key}`));
        } catch {
          return null;
        }
      })
      .filter(Boolean);
    if (sessions.length !== bet.virtual_match_keys.length) continue;
    const states = sessions.map(getVirtualMatchState);
    if (states.some((state) => state.status !== 'Finished')) continue;
    settlingVirtualBetIds.add(bet.id);
    const won = bet.predictions.every((prediction, index) => (
      prediction === states[index].outcome
    ));
    const result = states.map((state) => state.outcome).join(' | ');
    try {
      await settleBetInWallet(bet, won ? 'Won' : 'Lost', result);
      renderVirtualResults();
    } catch (error) {
      console.error('Unable to settle virtual bet:', error);
      settlingVirtualBetIds.delete(bet.id);
    }
  }
}

function updateVirtualMatches() {
  document.querySelectorAll('.virtual-match').forEach(updateVirtualMatchCard);
  const activeLeagueMatches = [...vyroLeagueFeed.querySelectorAll('.virtual-match')];
  if (
    activeVirtualLeagueCategory
    && activeLeagueMatches.length > 1
    && getAdminState().vyroLeague?.rotationMode !== 'fixed'
    && activeLeagueMatches.every((card) => card.dataset.status === 'Finished')
  ) {
    scheduleVirtualLeagueRotation();
  }
  renderVirtualResults();
  settleVirtualBets();
}

function startVirtualMatchTimer() {
  if (virtualMatchTimer) return;
  updateVirtualMatches();
  virtualMatchTimer = window.setInterval(updateVirtualMatches, 1000);
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) updateVirtualMatches();
});

function renderMatch(match, index, sport, options = {}) {
  const matchId = String(match.parent_match_id || match.game_id || `match-${index}`);
  const isAllSportsView = sport.id === 'all';
  const sportName = isAllSportsView ? String(match.sport_name || 'Sport') : sport.name;
  const home = String(match.home_team || 'Home team');
  const away = String(match.away_team || 'Away team');
  const markets = Array.isArray(match.markets) ? match.markets : [];
  const validOutcomes = (market) => (
    market && (market.status === undefined || isActive(market.status)) && Array.isArray(market.outcomes)
      ? market.outcomes.filter((outcome) => (
        isActive(outcome.active)
        && Number.isFinite(Number(outcome.odd_value))
        && Number(outcome.odd_value) > 0
      ))
      : []
  );
  const activeMarkets = markets
    .map((market) => ({ market, outcomes: validOutcomes(market) }))
    .filter((entry) => entry.outcomes.length > 0);
  const virtualSession = options.virtual
    ? getVirtualSession(match, index, options.virtualCycle, options.virtualLeagueCategory)
    : null;
  const virtualState = virtualSession ? getVirtualMatchState(virtualSession) : null;
  const marketMatch = {
    ...match,
    sport_id: match.sport_id || sport.id,
    sport_name: sportName,
    virtual_key: virtualSession?.key || '',
  };
  const status = virtualState?.status || getMatchStatus(match);
  const card = createElement('article', 'event-card');
  card.dataset.matchId = matchId;
  card.dataset.status = status;
  card.dataset.sportName = sportName;
  card.dataset.sportId = isAllSportsView ? String(match.sport_id || '') : sport.id;
  card.dataset.competitionId = String(match.competition_id || '');
  card.dataset.category = options.category || (
    sport.id === 'all' && /srl/i.test(String(match.competition_name || ''))
      ? 'SRL'
      : 'Sportsbook'
  );
  if (virtualSession) {
    card.classList.add('virtual-match');
    card.dataset.virtualKey = virtualSession.key;
  }

  const meta = createElement('div', 'event-meta');
  if (isAllSportsView) {
    meta.append(createElement('span', 'event-sport-label', sportName));
    if (match.competition_name) {
      meta.append(createElement('span', 'event-meta__muted', String(match.competition_name)));
    }
  }
  if (virtualState) {
    meta.append(
      createElement('span', 'live-label', virtualState.status === 'Live'
        ? virtualState.phase.toUpperCase()
        : `FULL TIME · ${virtualState.outcome}`),
      createElement('span', 'event-time', virtualState.status === 'Live'
        ? `${virtualState.phase} · ${formatVirtualTime(virtualState.remaining)}`
        : `Full time · ${virtualState.outcome}`),
    );
    meta.querySelector('.live-label').dataset.virtualLabel = '';
    meta.querySelector('.event-time').dataset.virtualTime = '';
  } else if (status === 'Finished') {
    meta.append(
      createElement('span', 'live-result__status', 'FT'),
      createElement('span', 'event-meta__muted', String(match.status_desc || 'Full time')),
    );
  } else if (status === 'Live') {
    const liveMinute = String(match.periodic_time || '').trim();
    const liveTime = /^\d+(?:\+\d+)?$/.test(liveMinute) ? `${liveMinute}'` : '';
    const liveDetails = [match.status_desc, liveTime].filter(Boolean).join(' · ');
    meta.append(
      createElement('span', 'live-label'),
      createElement('span', 'event-meta__muted', liveDetails || 'In play'),
    );
    const liveLabel = meta.querySelector('.live-label');
    liveLabel.append(createElement('span', 'live-dot'), document.createTextNode(' LIVE'));
  } else {
    meta.append(createElement('span', 'event-time', formatStartTime(match.start_time)));
    if (match.status_desc) meta.append(createElement('span', 'event-meta__muted', String(match.status_desc)));
  }
  card.append(meta);

  const matchRow = createElement('div', 'match');
  const teams = createElement('div', 'teams');
  const homeTeam = createElement('div', 'team');
  homeTeam.append(createElement('span', 'team-badge team-badge--red', [...home][0].toUpperCase()), document.createTextNode(home));
  const awayTeam = createElement('div', 'team');
  awayTeam.append(createElement('span', 'team-badge team-badge--blue', [...away][0].toUpperCase()), document.createTextNode(away));
  teams.append(homeTeam, awayTeam);

  const scoreText = String(match.result || '');
  const score = createElement('div', `score${status === 'Upcoming' ? ' score--upcoming' : ''}`);
  if (virtualState) {
    score.append(
      document.createTextNode(String(virtualState.homeScore)),
      createElement('span', '', ' : '),
      document.createTextNode(String(virtualState.awayScore)),
    );
  } else if (status === 'Live' && /^\d+:\d+$/.test(scoreText)) {
    const [homeScore, awayScore] = scoreText.split(':');
    score.append(document.createTextNode(homeScore), createElement('span', '', ' : '), document.createTextNode(awayScore));
  } else if (status === 'Finished' && getFinalScore(match)) {
    const finalScore = getFinalScore(match);
    score.append(
      document.createTextNode(String(finalScore.home)),
      createElement('span', '', ' : '),
      document.createTextNode(String(finalScore.away)),
    );
  } else {
    score.textContent = status === 'Live' ? 'LIVE' : 'VS';
  }

  const marketList = createElement('div', 'market-list');
  if (status === 'Finished') {
    marketList.append(createElement('span', 'odds-unavailable', 'Market closed'));
  } else if (activeMarkets.length) {
    const primaryIndex = activeMarkets.findIndex(({ market }) => (
      /1\s*x\s*2|match\s*odds/i.test(String(market.odd_type || ''))
    ));
    const visibleIndex = primaryIndex >= 0 ? primaryIndex : 0;
    marketList.append(renderMarketGroup(marketMatch, matchId, activeMarkets[visibleIndex], options.category));
    const otherMarkets = activeMarkets.filter((_, marketIndex) => marketIndex !== visibleIndex);
    if (otherMarkets.length) {
      const details = createElement('details', 'more-markets');
      details.append(createElement('summary', 'more-markets__summary', `Other markets (${otherMarkets.length})`));
      const marketGroups = createElement('div', 'more-markets__list');
      otherMarkets.forEach((entry) => {
        marketGroups.append(renderMarketGroup(marketMatch, matchId, entry, options.category));
      });
      details.append(marketGroups);
      marketList.append(details);
    }
  } else {
    marketList.append(createElement('span', 'odds-unavailable', 'Odds unavailable'));
  }
  matchRow.append(teams, score);
  card.append(matchRow, marketList);
  return card;
}

function renderMatches(matches, sport, competitionCount, failures = [], fixtureDayCount = 1) {
  saveProviderFinalResults(matches, sport);
  eventsContainer.scrollTop = 0;
  document.body.classList.remove('mobile-fixtures-scrolled');
  eventsContainer.replaceChildren(...matches.map((match, index) => renderMatch(match, index, sport)));
  fixtureCount.textContent = `${matches.length} fixture${matches.length === 1 ? '' : 's'}`;
  fixtureCount.hidden = false;
  competitionTitle.textContent = selectedStatus === 'Live'
    ? `${sport.name} · Live fixtures`
    : `${sport.name} · All fixtures`;
  updateSlip();
  const visibleCount = applyEventFilters();
  if (selectedStatus !== 'All') {
    updateFilterStatus(sport, visibleCount, failures.length);
    return;
  }
  const dateScope = dayInput.value
    ? `on ${dayInput.value}`
    : ` across ${fixtureDayCount} upcoming dates`;
  if (!matches.length && !failures.length) {
    feedStatus.textContent = `No fixtures are available for ${sport.name}${dateScope}.`;
  } else if (failures.length) {
    const failedNames = failures.slice(0, 3).map((failure) => failure.name).join(', ');
    const remaining = failures.length > 3 ? ` and ${failures.length - 3} more` : '';
    feedStatus.textContent = `Loaded ${matches.length} fixtures from ${competitionCount} leagues ${dateScope}; could not load ${failures.length}: ${failedNames}${remaining}.`;
  } else {
    feedStatus.textContent = `Loaded ${matches.length} fixtures from ${competitionCount} leagues ${dateScope}.`;
  }
}

function stopLiveRefresh() {
  window.clearInterval(liveRefreshTimer);
  liveRefreshTimer = 0;
}

async function refreshLiveFixtures(sport) {
  const isAllSports = sport.id === 'all';
  const isCurrentScope = () => isAllSports ? !selectedSportId : selectedSportId === sport.id;
  if (
    liveRefreshInProgress
    || selectedStatus !== 'Live'
    || !isCurrentScope()
    || sportsPage.hidden
    || document.visibilityState !== 'visible'
  ) return;

  liveRefreshInProgress = true;
  try {
    const params = new URLSearchParams();
    if (!isAllSports) params.set('sport_id', sport.id);
    const query = params.toString();
    const response = await fetch(`/api/live${query ? `?${query}` : ''}`, {
      headers: { Accept: 'application/json' },
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || 'The live sports data request failed.');
    if (payload.status_code !== 200 || !Array.isArray(payload.data?.matches)) {
      throw new Error('The live sports API returned an unexpected response.');
    }
    if (selectedStatus !== 'Live' || !isCurrentScope()) return;

    const matches = payload.data.matches;
    renderMatches(
      matches,
      sport,
      Number(payload.data.competition_count) || sport.competitions.length,
      Array.isArray(payload.data.failures) ? payload.data.failures : [],
      Number(payload.data.fixture_day_count) || 0,
    );
    if (isAllSports) setLiveCount(matches.length);
  } catch (error) {
    console.error('Unable to refresh live fixtures:', error);
    if (selectedStatus === 'Live' && isCurrentScope()) {
      feedStatus.textContent = 'Live updates are temporarily unavailable; showing the last received scores.';
    }
  } finally {
    liveRefreshInProgress = false;
  }
}

function startLiveRefresh(sport) {
  stopLiveRefresh();
  liveRefreshTimer = window.setInterval(() => refreshLiveFixtures(sport), LIVE_REFRESH_INTERVAL);
}

function createEventLoadingSkeleton() {
  const skeleton = createElement('div', 'event-card-skeleton');
  skeleton.setAttribute('aria-hidden', 'true');
  skeleton.append(
    createElement('span', 'event-card-skeleton__line'),
    createElement('span', 'event-card-skeleton__line'),
    createElement('span', 'event-card-skeleton__line'),
  );
  return skeleton;
}

async function loadSportFixtures(sport) {
  stopLiveRefresh();
  const requestId = ++fixturesRequestId;
  visibleFixtureCount = FIXTURE_BATCH_SIZE;
  const liveMode = selectedStatus === 'Live';
  const allSportsMode = sport.id === 'all';
  const allSportsLiveMode = liveMode && allSportsMode;
  const day = dayInput.value;
  const cacheKey = liveMode ? `live|${sport.id}` : `${day || 'upcoming'}|${sport.id}`;
  const cached = sportFixturesCache.get(cacheKey);
  selectedCompetitionId = 'all';
  competitionSelect.value = 'all';
  if (!liveMode && cached) {
    eventsContainer.setAttribute('aria-busy', 'false');
    renderMatches(cached.matches, sport, cached.competitionCount, cached.failures, cached.fixtureDayCount);
    return;
  }
  eventsContainer.setAttribute('aria-busy', 'true');
  eventsContainer.replaceChildren(...Array.from({ length: 3 }, createEventLoadingSkeleton));
  fixtureCount.textContent = 'Loading…';
  fixtureCount.hidden = false;
  updateSlip();
  sportsList.querySelectorAll('button').forEach((button) => { button.disabled = true; });
  competitionSelect.disabled = true;
  dayInput.disabled = true;
  refreshButton.disabled = true;
  competitionTitle.textContent = liveMode ? `${sport.name} · Live fixtures` : `${sport.name} · All fixtures`;
  feedStatus.textContent = liveMode
    ? `Loading live ${sport.name} fixtures…`
    : allSportsMode
      ? day
        ? `Loading all sports fixtures for ${day}…`
        : `Loading all available upcoming fixtures across ${sportsCatalog.length} sports…`
    : day
      ? `Loading all ${sport.name} fixtures for ${day} across ${sport.competitions.length} leagues…`
      : `Loading all available upcoming ${sport.name} fixtures across ${sport.fixtureDays?.length || 'available'} dates…`;
  try {
    const params = new URLSearchParams();
    if (!allSportsMode) params.set('sport_id', sport.id);
    if (day && !liveMode) params.set('day', day);
    const endpoint = liveMode ? '/api/live' : allSportsMode ? '/api/events/all' : '/api/events';
    const query = params.toString();
    const response = await fetch(`${endpoint}${query ? `?${query}` : ''}`, {
      headers: { Accept: 'application/json' },
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || 'The sports data request failed.');
    if (payload.status_code !== 200 || !Array.isArray(payload.data?.matches)) {
      throw new Error('The sports API returned an unexpected response.');
    }
    if (requestId === fixturesRequestId) {
      const result = {
        matches: payload.data.matches,
        failures: Array.isArray(payload.data.failures) ? payload.data.failures : [],
        competitionCount: Number(payload.data.competition_count) || sport.competitions.length,
        fixtureDayCount: Number(payload.data.fixture_day_count) || (day ? 1 : 0),
      };
      if (!liveMode && result.failures.length === 0) sportFixturesCache.set(cacheKey, result);
      renderMatches(result.matches, sport, result.competitionCount, result.failures, result.fixtureDayCount);
      if (allSportsLiveMode) setLiveCount(result.matches.length);
    }
  } catch (error) {
    console.error('Unable to load sportsbook events:', error);
    if (requestId === fixturesRequestId) {
      eventsContainer.replaceChildren();
      fixtureCount.hidden = true;
      feedStatus.textContent = `Could not load ${sport.name} fixtures. Check the server connection, then tap Reload to retry.`;
    }
  } finally {
    if (requestId === fixturesRequestId) {
      eventsContainer.setAttribute('aria-busy', 'false');
      sportsList.querySelectorAll('button').forEach((button) => { button.disabled = false; });
      competitionSelect.disabled = sport.competitions.length === 0;
      dayInput.disabled = false;
      refreshButton.disabled = false;
      if (liveMode) startLiveRefresh(sport);
    }
  }
}

async function loadCatalog() {
  stopLiveRefresh();
  const requestId = ++catalogRequestId;
  fixturesRequestId += 1;
  sportFixturesCache.clear();
  const day = dayInput.value;
  if (day && !/^\d{4}-\d{2}-\d{2}$/.test(day)) {
    feedStatus.textContent = 'Choose a valid date to load sports and leagues.';
    return;
  }
  selectedSportId = 'soccer';
  selectedCompetitionId = 'all';
  dayInput.disabled = false;
  refreshButton.disabled = true;
  competitionSelect.disabled = true;
  sportsList.replaceChildren(createElement('p', 'sports-loading', 'Loading sports…'));
  competitionTitle.textContent = 'All sports';
  resetFixtures('Loading available sports and leagues…');
  try {
    const catalogUrl = day ? `/api/catalog?day=${encodeURIComponent(day)}` : '/api/catalog';
    const response = await fetch(catalogUrl, { headers: { Accept: 'application/json' } });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || 'The sports catalog request failed.');
    if (!Array.isArray(payload.sports) || !/^\d{4}-\d{2}-\d{2}$/.test(payload.day || '')) {
      throw new Error('The sports API returned an unexpected catalog.');
    }
    if (requestId !== catalogRequestId) return;
    sportsCatalog = payload.sports;
    renderSports();
    populateCompetitionSelect();
    renderLiveSportFilters();
    const competitionCount = sportsCatalog.reduce((count, sport) => count + sport.competitions.length, 0);
    const fixtureDays = Array.isArray(payload.fixture_days) ? payload.fixture_days.length : 1;
    feedStatus.textContent = competitionCount
      ? day
        ? `Loaded ${sportsCatalog.length} sports and ${competitionCount} leagues for ${day}. Choose All sports or a sport to load fixtures.`
        : `Loaded ${sportsCatalog.length} sports and ${competitionCount} leagues across ${fixtureDays} upcoming dates. Choose All sports or a sport to load fixtures.`
      : 'No sports or leagues have fixtures available on the selected dates.';
    await selectSport(selectedStatus === 'Live' ? '' : 'soccer');
    const unavailableSports = Array.isArray(payload.failures) ? payload.failures.length : 0;
    if (unavailableSports) {
      feedStatus.textContent += ` League data is temporarily unavailable for ${unavailableSports} sports.`;
    }
  } catch (error) {
    console.error('Unable to load sports catalog:', error);
    if (requestId === catalogRequestId) {
      if (selectedStatus !== 'Live') {
        const fallbackSport = { id: 'soccer', name: 'Soccer', competitions: [], fixtureDays: [] };
        if (!sportsCatalog.some((sport) => sport.id === 'soccer')) sportsCatalog.push(fallbackSport);
        selectedSportId = 'soccer';
        renderSports();
        renderLiveSportFilters();
        const soccer = sportsCatalog.find((sport) => sport.id === 'soccer') || fallbackSport;
        if (soccer.competitions.length) {
          populateCompetitionSelect();
        } else {
          competitionSelect.replaceChildren(createElement('option', '', 'League list unavailable'));
          competitionSelect.disabled = true;
        }
        feedStatus.textContent = 'Sports and leagues are temporarily unavailable. Trying to load Soccer fixtures…';
        await selectSport('soccer');
        feedStatus.textContent += ' League filters could not be refreshed.';
      } else {
        sportsList.replaceChildren(createElement('p', 'sports-loading', 'Sports list unavailable.'));
        competitionSelect.replaceChildren(createElement('option', '', 'League list unavailable'));
        competitionSelect.disabled = true;
        feedStatus.textContent = window.location.protocol === 'file:'
          ? 'Start the local server with npm start, then open http://localhost:3000 to load sports.'
          : 'Could not load the sports catalog. Check the server connection and try again.';
        await selectSport('');
      }
    }
  } finally {
    if (requestId === catalogRequestId) {
      refreshButton.disabled = false;
      startLiveCountRefresh();
    }
  }
}

competitionSelect.addEventListener('change', () => {
  const option = competitionSelect.selectedOptions[0];
  if (!option || !option.value) return;
  selectedCompetitionId = option.value;
  visibleFixtureCount = FIXTURE_BATCH_SIZE;
  const sport = sportsCatalog.find((item) => item.id === selectedSportId);
  if (!sport) return;
  const competition = sport.competitions.find((item) => item.id === selectedCompetitionId);
  competitionTitle.textContent = selectedCompetitionId === 'all'
    ? `${sport.name} · All fixtures`
    : `${sport.name} · ${competition?.name || 'Selected league'}`;
  const visibleCount = applyEventFilters();
  updateFilterStatus(sport, visibleCount);
});

refreshButton.addEventListener('click', loadCatalog);
dayInput.addEventListener('change', loadCatalog);

updateSlip();
loadCatalog();
