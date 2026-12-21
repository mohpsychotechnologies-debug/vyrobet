const STORAGE_KEY = 'vyrobet-admin-demo';
const defaultState = {
  visibleSports: ['soccer', 'basketball', 'tennis', 'table-tennis', 'ice-hockey', 'volleyball', 'handball', 'rugby', 'baseball', 'cricket', 'american-football', 'boxing', 'futsal'],
  daily: { prize: '100000', bonus: '10', stake: '20', time: '', games: [] },
  weekly: { prize: '500000', bonus: '15', stake: '49', time: '', games: [] },
  vyroLeague: {
    name: 'Vyro League',
    source: 'Admin custom feed',
    status: 'Draft',
    matchMode: '50-second-virtual',
    rotationMode: 'auto',
    gamesByLeague: {},
  },
};

function normalizeVyroLeagueMatchMode(value) {
  return value === '50-second-virtual' ? value : defaultState.vyroLeague.matchMode;
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return {
      ...defaultState,
      ...saved,
      daily: { ...defaultState.daily, ...saved.daily },
      weekly: { ...defaultState.weekly, ...saved.weekly },
      vyroLeague: {
        ...defaultState.vyroLeague,
        ...saved.vyroLeague,
        matchMode: normalizeVyroLeagueMatchMode(saved.vyroLeague?.matchMode),
        gamesByLeague: {
          ...defaultState.vyroLeague.gamesByLeague,
          ...saved.vyroLeague?.gamesByLeague,
        },
      },
    };
  } catch {
    return defaultState;
  }
}

let state = loadState();
let toastTimer;
let fixtureCache = [];
let adminUser = null;
let adminReady = false;
let adminReadyPromise = Promise.resolve(false);
let adminEditVersion = 0;
let adminRecords = { profiles: [], transactions: [], bets: [] };
let selectedBetCategory = 'All';
const ADMIN_PAGE_SIZE = 20;
const adminPages = { users: 1, deposits: 1, withdrawals: 1, bets: 1 };
const supabaseConfig = window.VYROBET_SUPABASE_CONFIG;
const supabaseClient = window.supabase?.createClient(
  supabaseConfig?.url,
  supabaseConfig?.anonKey,
  { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } },
);

function showToast(message) {
  const toast = document.querySelector('#admin-toast');
  toast.textContent = message;
  toast.classList.add('is-visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 2600);
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

async function syncAdminData() {
  if (!supabaseClient || !adminReady || !adminUser) {
    showToast('Admin Supabase session is unavailable.');
    return false;
  }
  try {
    let sourceState = state;
    try {
      sourceState = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    } catch {
      sourceState = state;
    }
    const settings = [
      {
        key: 'jackpots',
        value: { daily: sourceState.daily, weekly: sourceState.weekly },
        updated_by: adminUser.id,
      },
      {
        key: 'vyro_league',
        value: {
          name: sourceState.vyroLeague.name,
          source: sourceState.vyroLeague.source,
          status: sourceState.vyroLeague.status,
          matchMode: sourceState.vyroLeague.matchMode,
          rotationMode: sourceState.vyroLeague.rotationMode,
        },
        updated_by: adminUser.id,
      },
    ];
    const settingsResult = await supabaseClient.from('admin_settings').upsert(settings);
    if (settingsResult.error) throw settingsResult.error;

    const deleteResult = await supabaseClient.from('vyro_league_games').delete().neq('id', 0);
    if (deleteResult.error) throw deleteResult.error;
    const rows = [];
    Object.entries(sourceState.vyroLeague.gamesByLeague).forEach(([leagueKey, games]) => {
      games.forEach((game, position) => {
        rows.push({
          league_key: leagueKey,
          position,
          fixture_data: game.fixture || {
            home_team: game.teams?.split(' vs ')[0] || 'Home team',
            away_team: game.teams?.split(' vs ')[1] || 'Away team',
            start_time: game.time || '',
          },
          published: sourceState.vyroLeague.status === 'Published',
        });
      });
    });
    if (rows.length) {
      const insertResult = await supabaseClient.from('vyro_league_games').insert(rows);
      if (insertResult.error) throw insertResult.error;
    }
    showToast('Admin changes published to Supabase.');
    return true;
  } catch (error) {
    console.error('Unable to sync admin data:', error);
    showToast(error.message || 'Unable to publish admin changes.');
    return false;
  }
}

function createAdminCell(text) {
  const cell = document.createElement('td');
  cell.textContent = text;
  return cell;
}

function formatAdminDate(value) {
  const date = new Date(value || '');
  return Number.isFinite(date.getTime())
    ? date.toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })
    : '—';
}

function formatAdminMoney(value) {
  return `KSh ${Number(value || 0).toLocaleString('en-KE', { maximumFractionDigits: 2 })}`;
}

function calculateGRARevenue(bets, transactions) {
  const settledStakes = bets
    .filter((bet) => bet.status === 'Won' || bet.status === 'Lost')
    .reduce((sum, bet) => sum + Number(bet.stake || 0), 0);
  const winningsPaid = transactions
    .filter((transaction) => transaction.type === 'Winnings' && transaction.status === 'Completed')
    .reduce((sum, transaction) => sum + Number(transaction.amount || 0), 0);
  return settledStakes - winningsPaid;
}

function renderGRARevenue() {
  document.querySelector('#gra-revenue').textContent = formatAdminMoney(
    calculateGRARevenue(adminRecords.bets, adminRecords.transactions),
  );
}

function renderEmptyTable(table, columnCount, message) {
  table.replaceChildren();
  const row = document.createElement('tr');
  const cell = createAdminCell(message);
  cell.colSpan = columnCount;
  cell.className = 'admin-table__empty';
  row.append(cell);
  table.append(row);
}

function getAdminPage(items, requestedPage) {
  const pageCount = Math.max(1, Math.ceil(items.length / ADMIN_PAGE_SIZE));
  const currentPage = Math.min(Math.max(1, requestedPage), pageCount);
  const start = (currentPage - 1) * ADMIN_PAGE_SIZE;
  return {
    items: items.slice(start, start + ADMIN_PAGE_SIZE),
    currentPage,
    pageCount,
  };
}

function renderAdminPagination(elementId, page, onPageChange) {
  const nav = document.querySelector(`#${elementId}`);
  nav.replaceChildren();
  nav.hidden = page.pageCount <= 1;
  if (nav.hidden) return;
  const previous = document.createElement('button');
  previous.type = 'button';
  previous.textContent = 'Previous';
  previous.disabled = page.currentPage <= 1;
  previous.addEventListener('click', () => onPageChange(page.currentPage - 1));
  const label = document.createElement('span');
  label.textContent = `Page ${page.currentPage} of ${page.pageCount}`;
  label.setAttribute('aria-live', 'polite');
  const next = document.createElement('button');
  next.type = 'button';
  next.textContent = 'Next';
  next.disabled = page.currentPage >= page.pageCount;
  next.addEventListener('click', () => onPageChange(page.currentPage + 1));
  nav.append(previous, label, next);
}

function renderUsers(search = '') {
  const table = document.querySelector('#users-table');
  const query = search.trim().toLowerCase();
  const profiles = adminRecords.profiles.filter((profile) => (
    !query
    || String(profile.email || '').toLowerCase().includes(query)
    || String(profile.full_name || '').toLowerCase().includes(query)
  ));
  document.querySelector('#users-count').textContent = `${profiles.length} users`;
  const page = getAdminPage(profiles, adminPages.users);
  adminPages.users = page.currentPage;
  renderAdminPagination('users-pagination', page, (nextPage) => {
    adminPages.users = nextPage;
    renderUsers(search);
  });
  table.replaceChildren();
  if (!profiles.length) {
    renderEmptyTable(table, 6, query ? 'No matching users.' : 'No registered users.');
    return;
  }
  page.items.forEach((profile) => {
    const row = document.createElement('tr');
    row.append(
      createAdminCell(profile.full_name || 'Unnamed user'),
      createAdminCell(profile.email || '—'),
      createAdminCell(profile.phone || '—'),
      createAdminCell(formatAdminMoney(profile.balance)),
      createAdminCell(profile.is_admin ? 'Admin' : 'User'),
      createAdminCell(formatAdminDate(profile.updated_at)),
    );
    table.append(row);
  });
}

function renderTransactions(type) {
  const isDeposit = type === 'Deposit';
  const table = document.querySelector(isDeposit ? '#deposits-table' : '#withdrawals-table');
  const transactions = adminRecords.transactions.filter((item) => item.type === type);
  const profileMap = new Map(adminRecords.profiles.map((profile) => [profile.user_id, profile]));
  const total = transactions.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const pageKey = isDeposit ? 'deposits' : 'withdrawals';
  const page = getAdminPage(transactions, adminPages[pageKey]);
  adminPages[pageKey] = page.currentPage;
  document.querySelector(isDeposit ? '#deposits-count' : '#withdrawals-count').textContent = String(transactions.length);
  document.querySelector(isDeposit ? '#deposits-total' : '#withdrawals-total').textContent = formatAdminMoney(total);
  renderAdminPagination(`${pageKey}-pagination`, page, (nextPage) => {
    adminPages[pageKey] = nextPage;
    renderTransactions(type);
  });
  table.replaceChildren();
  if (!transactions.length) {
    renderEmptyTable(table, isDeposit ? 6 : 7, `No ${type.toLowerCase()} records.`);
    return;
  }
  page.items.forEach((item) => {
    const profile = profileMap.get(item.user_id);
    const row = document.createElement('tr');
    row.append(
      createAdminCell(formatAdminDate(item.created_at)),
      createAdminCell(profile?.email || profile?.full_name || item.user_id),
      createAdminCell(item.method || '—'),
      createAdminCell(item.phone_number || '—'),
      createAdminCell(formatAdminMoney(item.amount)),
      createAdminCell(item.status || '—'),
    );
    if (!isDeposit) {
      const actionCell = createAdminCell('');
      actionCell.className = 'admin-table__actions';
      if (item.status === 'Pending') {
        const acceptButton = document.createElement('button');
        acceptButton.type = 'button';
        acceptButton.className = 'admin-button admin-button--primary admin-table__action';
        acceptButton.textContent = 'Accept';
        acceptButton.addEventListener('click', () => reviewWithdrawal(item.id, 'Completed', acceptButton));
        const rejectButton = document.createElement('button');
        rejectButton.type = 'button';
        rejectButton.className = 'admin-button admin-button--quiet admin-table__action';
        rejectButton.textContent = 'Reject';
        rejectButton.addEventListener('click', () => reviewWithdrawal(item.id, 'Rejected', rejectButton));
        actionCell.append(acceptButton, rejectButton);
      } else {
        actionCell.textContent = '—';
      }
      row.append(actionCell);
    }
    table.append(row);
  });
}

async function reviewWithdrawal(transactionId, status, button) {
  if (!supabaseClient || !adminReady || !adminUser) return;
  const actionCell = button.closest('td');
  actionCell.querySelectorAll('button').forEach((item) => { item.disabled = true; });
  try {
    const { error } = await supabaseClient.rpc('review_withdrawal', {
      p_transaction_id: transactionId,
      p_status: status,
    });
    if (error) throw error;
    showToast(status === 'Completed' ? 'Withdrawal accepted.' : 'Withdrawal rejected and refunded.');
    await loadAdminRecords();
  } catch (error) {
    console.error('Unable to review withdrawal:', error);
    showToast(error.message || 'Unable to review the withdrawal.');
    actionCell.querySelectorAll('button').forEach((item) => { item.disabled = false; });
  }
}

function renderBets() {
  const table = document.querySelector('#bets-table');
  const profileMap = new Map(adminRecords.profiles.map((profile) => [profile.user_id, profile]));
  const bets = adminRecords.bets.filter((bet) => (
    selectedBetCategory === 'All'
    || (bet.category || 'Sportsbook') === selectedBetCategory
  ));
  document.querySelector('#bets-count').textContent = String(bets.length);
  document.querySelector('#bets-stake').textContent = formatAdminMoney(
    bets.reduce((sum, bet) => sum + Number(bet.stake || 0), 0),
  );
  document.querySelector('#bets-table-title').textContent = selectedBetCategory === 'All'
    ? 'All bets'
    : `${selectedBetCategory} bets`;
  const page = getAdminPage(bets, adminPages.bets);
  adminPages.bets = page.currentPage;
  renderAdminPagination('bets-pagination', page, (nextPage) => {
    adminPages.bets = nextPage;
    renderBets();
  });
  table.replaceChildren();
  if (!bets.length) {
    renderEmptyTable(table, 7, `No ${selectedBetCategory === 'All' ? '' : `${selectedBetCategory} `}bets placed.`);
    return;
  }
  page.items.forEach((bet) => {
    const profile = profileMap.get(bet.user_id);
    const row = document.createElement('tr');
    row.append(
      createAdminCell(formatAdminDate(bet.created_at)),
      createAdminCell(profile?.email || profile?.full_name || bet.user_id),
      createAdminCell(bet.category || 'Sportsbook'),
      createAdminCell(bet.market || '—'),
      createAdminCell(bet.selection || '—'),
      createAdminCell(formatAdminMoney(bet.stake)),
      createAdminCell(bet.status || '—'),
    );
    table.append(row);
  });
}

async function loadAllAdminRows(tableName, sortColumn, uniqueColumn) {
  const pageSize = 1000;
  const rows = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabaseClient
      .from(tableName)
      .select('*')
      .order(sortColumn, { ascending: false })
      .order(uniqueColumn)
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < pageSize) return rows;
  }
}

async function loadAdminRecords() {
  if (!supabaseClient || !adminReady || !adminUser) return;
  document.querySelector('#gra-revenue').textContent = 'Loading…';
  try {
    const [profiles, transactions, bets] = await Promise.all([
      loadAllAdminRows('account_profiles', 'updated_at', 'user_id'),
      loadAllAdminRows('transactions', 'created_at', 'id'),
      loadAllAdminRows('bets', 'created_at', 'id'),
    ]);
    adminRecords = { profiles, transactions, bets };
    Object.keys(adminPages).forEach((key) => { adminPages[key] = 1; });
    renderGRARevenue();
    renderUsers(document.querySelector('#users-search').value);
    renderTransactions('Deposit');
    renderTransactions('Withdrawal');
    renderBets();
  } catch (error) {
    console.error('Unable to load admin records:', error);
    document.querySelector('#gra-revenue').textContent = 'Unavailable';
    showToast(error.message || 'Unable to load Supabase admin records.');
  }
}

async function loadSupabaseAdminData() {
  if (!supabaseClient || !adminReady) return;
  if (adminEditVersion > 0) return;
  const editVersion = adminEditVersion;
  try {
    const [settingsResult, gamesResult] = await Promise.all([
      supabaseClient.from('admin_settings').select('*').in('key', ['jackpots', 'vyro_league']),
      supabaseClient.from('vyro_league_games').select('*').order('position'),
    ]);
    const error = settingsResult.error || gamesResult.error;
    if (error) throw error;
    if (editVersion !== adminEditVersion) return;
    const settings = settingsResult.data || [];
    const jackpotSetting = settings.find((item) => item.key === 'jackpots');
    const leagueSetting = settings.find((item) => item.key === 'vyro_league');
    if (jackpotSetting?.value) {
      state.daily = { ...state.daily, ...jackpotSetting.value.daily };
      state.weekly = { ...state.weekly, ...jackpotSetting.value.weekly };
    }
    if (leagueSetting?.value) {
      state.vyroLeague = {
        ...state.vyroLeague,
        ...leagueSetting.value,
        matchMode: normalizeVyroLeagueMatchMode(leagueSetting.value.matchMode),
        gamesByLeague: {},
      };
    }
    (gamesResult.data || []).forEach((row) => {
      state.vyroLeague.gamesByLeague[row.league_key] ||= [];
      state.vyroLeague.gamesByLeague[row.league_key].push({
        teams: `${row.fixture_data?.home_team || 'Home team'} vs ${row.fixture_data?.away_team || 'Away team'}`,
        time: String(row.fixture_data?.start_time || '').replace(' ', 'T').slice(0, 16),
        fixture: row.fixture_data,
      });
    });
    applyState();
    renderVyroLeagueGames();
  } catch (error) {
    console.error('Unable to load Supabase admin data:', error);
    showToast(error.message || 'Unable to load Supabase admin data.');
  }
}

async function initializeAdmin() {
  if (!supabaseClient) {
    document.querySelector('#admin-auth-status').textContent = 'Supabase configuration unavailable.';
    return;
  }
  try {
    const { data: sessionData, error } = await supabaseClient.auth.getSession();
    if (error) throw error;
    if (!sessionData.session) {
      document.querySelector('#admin-auth-modal').showModal();
      return false;
    }
    await verifyAdmin(sessionData.session.user);
    return adminReady;
  } catch (error) {
    console.error('Unable to initialize admin session:', error);
    document.querySelector('#admin-auth-status').textContent = error.message || 'Unable to initialize Supabase.';
    document.querySelector('#admin-auth-modal').showModal();
    return false;
  }
}

async function verifyAdmin(user) {
  const { data, error } = await supabaseClient
    .from('account_profiles')
    .select('is_admin')
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) throw error;
  if (!data?.is_admin) {
    document.querySelector('#admin-auth-status').textContent = 'This account is not marked as admin.';
    document.querySelector('#admin-auth-modal').showModal();
    return false;
  }
  adminUser = user;
  adminReady = true;
  document.querySelector('#admin-auth-modal').close();
  await loadSupabaseAdminData();
  await loadAdminRecords();
  return true;
}

async function ensureAdminReady() {
  if (adminReady) return true;
  return adminReadyPromise;
}

document.querySelector('#admin-auth-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const status = document.querySelector('#admin-auth-status');
  status.textContent = 'Signing in…';
  try {
    const { data, error } = await supabaseClient.auth.signInWithPassword({
      email: document.querySelector('#admin-auth-email').value,
      password: document.querySelector('#admin-auth-password').value,
    });
    if (error) throw error;
    await verifyAdmin(data.user);
  } catch (error) {
    console.error('Admin sign-in failed:', error);
    status.textContent = error.message || 'Admin sign-in failed.';
  }
});

function setAdminSection(sectionId) {
  document.querySelectorAll('[data-admin-panel]').forEach((panel) => {
    panel.hidden = panel.dataset.adminPanel !== sectionId;
  });
  document.querySelectorAll('[data-admin-section]').forEach((button) => {
    const active = button.dataset.adminSection === sectionId;
    button.classList.toggle('is-active', active);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  const selected = document.querySelector(`[data-admin-section="${sectionId}"]`);
  document.querySelector('#admin-page-title').textContent = selected?.textContent.trim() || 'Overview';
  document.querySelector('.admin-sidebar').classList.remove('is-open');
  document.querySelector('.admin-menu').setAttribute('aria-expanded', 'false');
  if (['users', 'deposits', 'withdrawals', 'bets'].includes(sectionId)) {
    loadAdminRecords();
  }
}

document.querySelectorAll('[data-admin-section]').forEach((button) => {
  button.addEventListener('click', () => setAdminSection(button.dataset.adminSection));
});

document.querySelectorAll('[data-admin-go]').forEach((button) => {
  button.addEventListener('click', () => setAdminSection(button.dataset.adminGo));
});

document.querySelectorAll('[data-refresh-admin-data]').forEach((button) => {
  button.addEventListener('click', loadAdminRecords);
});

document.querySelector('#users-search').addEventListener('input', (event) => {
  adminPages.users = 1;
  renderUsers(event.currentTarget.value);
});

document.querySelectorAll('[data-bet-category]').forEach((button) => {
  button.addEventListener('click', () => {
    selectedBetCategory = button.dataset.betCategory;
    adminPages.bets = 1;
    document.querySelectorAll('[data-bet-category]').forEach((tab) => {
      tab.classList.toggle('is-active', tab === button);
    });
    renderBets();
  });
});

document.querySelector('.admin-menu').addEventListener('click', (event) => {
  const open = document.querySelector('.admin-sidebar').classList.toggle('is-open');
  event.currentTarget.setAttribute('aria-expanded', String(open));
});

document.querySelectorAll('[data-jackpot-tab]').forEach((button) => {
  button.addEventListener('click', () => {
    document.querySelectorAll('[data-jackpot-tab]').forEach((tab) => tab.classList.toggle('is-active', tab === button));
    document.querySelectorAll('[data-jackpot-panel]').forEach((panel) => {
      panel.hidden = panel.dataset.jackpotPanel !== button.dataset.jackpotTab;
    });
  });
});

function renderGames(type) {
  const container = document.querySelector(`#${type}-games`);
  container.replaceChildren();
  state[type].games.forEach((game, index) => {
    const row = document.createElement('div');
    row.className = 'admin-game';
    row.innerHTML = `<span class="admin-game__number">${index + 1}</span><input aria-label="Game ${index + 1} teams" value="${game.teams || ''}" placeholder="Team A vs Team B"><input aria-label="Game ${index + 1} kickoff" type="datetime-local" value="${game.time || ''}"><button type="button" aria-label="Remove game ${index + 1}">×</button>`;
    row.querySelector('button').addEventListener('click', () => {
      state[type].games.splice(index, 1);
      saveState();
      renderGames(type);
    });
    container.append(row);
  });
}

function fixtureLabel(match) {
  const competition = String(match.competition_name || 'Competition');
  const teams = `${match.home_team || 'Home team'} vs ${match.away_team || 'Away team'}`;
  const time = String(match.start_time || '').replace(' ', ' · ');
  return `${competition} — ${teams} — ${time}`;
}

function getVyroLeagueFixtureFilter(category) {
  const filters = {
    english: (match) => (
      String(match.sport_name || '').toLowerCase() === 'soccer'
      && String(match.country_name || '').toLowerCase() === 'england'
      && /^Premier League$/i.test(String(match.competition_name || ''))
    ),
    spanish: (match) => (
      String(match.sport_name || '').toLowerCase() === 'soccer'
      && String(match.country_name || '').toLowerCase() === 'spain'
      && /^LaLiga$/i.test(String(match.competition_name || ''))
    ),
    kenyan: (match) => (
      String(match.sport_name || '').toLowerCase() === 'soccer'
      && String(match.country_name || '').toLowerCase() === 'kenya'
      && /^Premier League$/i.test(String(match.competition_name || ''))
    ),
    italian: (match) => (
      String(match.sport_name || '').toLowerCase() === 'soccer'
      && String(match.country_name || '').toLowerCase() === 'italy'
      && /^Serie A$/i.test(String(match.competition_name || ''))
    ),
    champions: (match) => (
      String(match.sport_name || '').toLowerCase() === 'soccer'
      && /Champions League/i.test(String(match.competition_name || ''))
      && !/SRL/i.test(String(match.competition_name || ''))
    ),
  };
  return filters[category] || (() => true);
}

function getVyroLeaguePoolSize() {
  return 10;
}

function createCustomVyroFixture(teams = '', time = '') {
  const [homeTeam = 'Home team', awayTeam = 'Away team'] = teams.split(' vs ');
  return {
    is_custom: true,
    sport_id: 'soccer',
    sport_name: 'Soccer',
    competition_name: 'Custom Vyro League',
    home_team: homeTeam.trim() || 'Home team',
    away_team: awayTeam.trim() || 'Away team',
    start_time: time,
    status_desc: 'Not started',
    markets: [{
      sub_type_id: '1',
      odd_type: '1X2',
      status: 1,
      outcomes: [
        { outcome_id: '1', outcome_name: homeTeam.trim() || 'Home team', outcome_key: '1', odd_value: '2.00', active: 1 },
        { outcome_id: '2', outcome_name: 'draw', outcome_key: 'X', odd_value: '3.20', active: 1 },
        { outcome_id: '3', outcome_name: awayTeam.trim() || 'Away team', outcome_key: '2', odd_value: '3.00', active: 1 },
      ],
    }],
  };
}

function isSoccerFixture(match) {
  return String(match?.sport_name || '').toLowerCase() === 'soccer'
    || String(match?.sport_id || '').toLowerCase() === 'soccer'
    || String(match?.sport_id || '') === '1';
}

async function loadProviderFixtures(
  selectId,
  category = '',
  soccerOnly = false,
  poolSize = getVyroLeaguePoolSize(),
  day = '',
) {
  const select = document.querySelector(`#${selectId}`);
  select.disabled = true;
  select.innerHTML = '<option value="">Loading fixtures…</option>';
  try {
    const endpoint = day
      ? `/api/events/all?day=${encodeURIComponent(day)}`
      : '/api/events/all';
    const response = await fetch(endpoint);
    const payload = await response.json();
    if (!response.ok || payload.status_code !== 200 || !Array.isArray(payload.data?.matches)) {
      throw new Error(payload.error || 'The fixture request failed.');
    }
    const filter = soccerOnly
      ? isSoccerFixture
      : category
        ? getVyroLeagueFixtureFilter(category)
        : () => true;
    fixtureCache = payload.data.matches.filter(filter).slice(0, poolSize);
    select.replaceChildren(new Option('Choose a fixture', ''));
    fixtureCache.forEach((match, index) => {
      select.add(new Option(fixtureLabel(match), String(index)));
    });
    showToast(soccerOnly
      ? `${fixtureCache.length} soccer fixtures loaded from the provider.`
      : `${fixtureCache.length} fixtures loaded from the provider.`);
  } catch (error) {
    console.error('Unable to load admin fixtures:', error);
    select.innerHTML = '<option value="">Fixtures unavailable</option>';
    showToast('Unable to load provider fixtures.');
  } finally {
    select.disabled = false;
  }
}

function addFixtureTo(type, fixtureIndex) {
  const match = fixtureCache[Number(fixtureIndex)];
  if (!match) {
    showToast('Choose a fixture first.');
    return;
  }
  if ((type === 'daily' || type === 'weekly') && !isSoccerFixture(match)) {
    showToast('Jackpot games can only be selected from Soccer fixtures.');
    return;
  }
  const game = {
    teams: `${match.home_team || 'Home team'} vs ${match.away_team || 'Away team'}`,
    time: String(match.start_time || '').replace(' ', 'T').slice(0, 16),
    fixture: match,
  };
  state[type].games.push(game);
  saveState();
  renderGames(type);
  showToast('Fixture added to jackpot.');
}

document.querySelectorAll('[data-load-fixtures]').forEach((button) => {
  const jackpotType = button.dataset.loadFixtures;
  button.addEventListener('click', () => {
    const day = document.querySelector(`#${jackpotType}-fixture-date`).value;
    loadProviderFixtures(
      `${jackpotType}-fixture-select`,
      '',
      true,
      200,
      day,
    );
  });
});

document.querySelectorAll('[data-add-fixture]').forEach((button) => {
  button.addEventListener('click', () => {
    adminEditVersion += 1;
    const type = button.dataset.addFixture;
    addFixtureTo(type, document.querySelector(`#${type}-fixture-select`).value);
  });
});

document.querySelectorAll('[data-add-game]').forEach((button) => {
  button.addEventListener('click', () => {
    adminEditVersion += 1;
    const type = button.dataset.addGame;
    state[type].games.push({ teams: '', time: '' });
    renderGames(type);
  });
});

document.querySelectorAll('[data-save-jackpot]').forEach((button) => {
  button.addEventListener('click', async () => {
    const type = button.dataset.saveJackpot;
    const container = document.querySelector(`#${type}-games`);
    state[type].games = [...container.querySelectorAll('.admin-game')].map((row, index) => ({
      ...state[type].games[index],
      teams: row.querySelectorAll('input')[0].value.trim(),
      time: row.querySelectorAll('input')[1].value,
    }));
    state[type].prize = document.querySelector(`#${type}-prize`).value;
    state[type].bonus = document.querySelector(`#${type}-bonus`).value;
    state[type].stake = document.querySelector(`#${type}-stake`).value;
    state[type].time = document.querySelector(`#${type}-time`).value;
    saveState();
    if (!await ensureAdminReady()) return;
    const synced = await syncAdminData();
    if (synced) showToast(`${type === 'daily' ? 'Daily' : 'Weekly'} jackpot saved.`);
  });
});

document.querySelectorAll('[data-save-section]').forEach((button) => {
  button.addEventListener('click', async () => {
    adminEditVersion += 1;
    const section = button.dataset.saveSection;
    if (section === 'casino') {
      state.casino = {
        provider: document.querySelector('#casino-provider').value,
        endpoint: document.querySelector('#casino-endpoint').value,
        key: document.querySelector('#casino-key').value,
        environment: document.querySelector('#casino-environment').value,
      };
    }
    if (section === 'vyro-league') {
      state.vyroLeague.name = document.querySelector('#vyro-league-name').value;
      state.vyroLeague.source = document.querySelector('#vyro-league-source').value;
      state.vyroLeague.status = document.querySelector('#vyro-league-status').value;
      state.vyroLeague.matchMode = document.querySelector('#vyro-league-mode').value;
      state.vyroLeague.rotationMode = document.querySelector('#vyro-league-rotation').value;
      const category = document.querySelector('#vyro-league-category').value;
      state.vyroLeague.gamesByLeague[category] = [
        ...document.querySelectorAll('#vyro-league-games .admin-game'),
      ].map((row, index) => ({
        ...state.vyroLeague.gamesByLeague[category]?.[index],
        teams: row.querySelectorAll('input')[0].value.trim(),
        time: row.querySelectorAll('input')[1].value,
        fixture: row.dataset.custom === 'true'
          ? createCustomVyroFixture(
              row.querySelectorAll('input')[0].value.trim(),
              row.querySelectorAll('input')[1].value,
            )
          : state.vyroLeague.gamesByLeague[category]?.[index]?.fixture,
      }));
    }
    if (section === 'settings') {
      state.settings = {
        demo: document.querySelector('#setting-demo').checked,
        liveRefresh: document.querySelector('#setting-live-refresh').checked,
        persistence: document.querySelector('#setting-persistence').checked,
      };
    }
    saveState();
    if (!await ensureAdminReady()) return;
    const synced = await syncAdminData();
    if (synced) showToast(`${section.charAt(0).toUpperCase() + section.slice(1)} settings saved.`);
  });
});

document.querySelector('[data-save-all]').addEventListener('click', async () => {
  state.visibleSports = [...document.querySelectorAll('#visible-sports input:checked')].map((input) => input.value);
  saveState();
  if (!await ensureAdminReady()) return;
  const synced = await syncAdminData();
  if (synced) showToast('Admin changes saved.');
});

async function refreshSportsFeed() {
  const status = document.querySelector('#provider-status');
  status.textContent = 'Checking…';
  try {
    const response = await fetch('/api/catalog');
    if (!response.ok) throw new Error();
    const payload = await response.json();
    const sports = payload?.sports || [];
    const fixtureCount = sports.reduce((total, sport) => total + (sport.fixtureCount || 0), 0);
    document.querySelector('#provider-sports').textContent = String(sports.length);
    document.querySelector('#provider-fixtures').textContent = fixtureCount.toLocaleString();
    document.querySelector('#sports-feed-count').textContent = fixtureCount.toLocaleString();
    document.querySelector('#provider-last-check').textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    status.textContent = 'Connected';
    status.className = 'admin-pill';
    showToast('Sports feed refreshed.');
  } catch {
    status.textContent = 'Unavailable';
    status.className = 'admin-pill admin-pill--muted';
    showToast('Unable to reach the sports feed.');
  }
}

document.querySelector('#refresh-sports-feed').addEventListener('click', refreshSportsFeed);

function applyState() {
  document.querySelectorAll('#visible-sports input').forEach((input) => {
    input.checked = state.visibleSports.includes(input.value);
  });
  ['daily', 'weekly'].forEach((type) => {
    document.querySelector(`#${type}-prize`).value = state[type].prize;
    document.querySelector(`#${type}-bonus`).value = state[type].bonus;
    document.querySelector(`#${type}-stake`).value = state[type].stake;
    document.querySelector(`#${type}-time`).value = state[type].time;
    renderGames(type);
  });
  if (state.vyroLeague) {
    document.querySelector('#vyro-league-name').value = state.vyroLeague.name || 'Vyro League';
    document.querySelector('#vyro-league-source').value = state.vyroLeague.source || 'Admin custom feed';
    document.querySelector('#vyro-league-status').value = state.vyroLeague.status || 'Draft';
    document.querySelector('#vyro-league-mode').value = state.vyroLeague.matchMode || '50-second-virtual';
    document.querySelector('#vyro-league-rotation').value = state.vyroLeague.rotationMode || 'auto';
  }
  if (state.casino) {
    document.querySelector('#casino-provider').value = state.casino.provider || '';
    document.querySelector('#casino-endpoint').value = state.casino.endpoint || '';
    document.querySelector('#casino-key').value = state.casino.key || '';
    document.querySelector('#casino-environment').value = state.casino.environment || 'Sandbox';
  }
  if (state.settings) {
    document.querySelector('#setting-demo').checked = state.settings.demo;
    document.querySelector('#setting-live-refresh').checked = state.settings.liveRefresh;
    document.querySelector('#setting-persistence').checked = state.settings.persistence;
  }
}

function renderVyroLeagueGames() {
  const category = document.querySelector('#vyro-league-category').value;
  const container = document.querySelector('#vyro-league-games');
  container.replaceChildren();
  (state.vyroLeague.gamesByLeague[category] || []).slice(0, getVyroLeaguePoolSize()).forEach((game, index) => {
    const row = document.createElement('div');
    row.className = 'admin-game';
    row.dataset.custom = game.fixture?.is_custom ? 'true' : 'false';
    row.innerHTML = `<span class="admin-game__number">${index + 1}</span><input aria-label="League game ${index + 1} teams" value="${game.teams || ''}" placeholder="Team A vs Team B"><input aria-label="League game ${index + 1} kickoff" type="datetime-local" value="${game.time || ''}"><button type="button" aria-label="Remove league game ${index + 1}">×</button>`;
    row.querySelector('button').addEventListener('click', () => {
      state.vyroLeague.gamesByLeague[category].splice(index, 1);
      saveState();
      renderVyroLeagueGames();
    });
    container.append(row);
  });
}

document.querySelector('#vyro-league-category').addEventListener('change', () => {
  renderVyroLeagueGames();
  document.querySelector('#vyro-league-fixture').replaceChildren(
    new Option('Load fixtures for this league', ''),
  );
});

document.querySelector('#load-vyro-fixtures').addEventListener('click', () => {
  const category = document.querySelector('#vyro-league-category').value;
  loadProviderFixtures('vyro-league-fixture', category);
});

document.querySelector('#add-vyro-fixture').addEventListener('click', () => {
  adminEditVersion += 1;
  const fixtureIndex = document.querySelector('#vyro-league-fixture').value;
  const match = fixtureCache[Number(fixtureIndex)];
  if (!match) {
    showToast('Choose a fixture first.');
    return;
  }
  const category = document.querySelector('#vyro-league-category').value;
  state.vyroLeague.gamesByLeague[category] ||= [];
  if (state.vyroLeague.gamesByLeague[category].length >= getVyroLeaguePoolSize()) {
    showToast(`This league already has ${getVyroLeaguePoolSize()} fixtures.`);
    return;
  }
  state.vyroLeague.gamesByLeague[category].push({
    teams: `${match.home_team || 'Home team'} vs ${match.away_team || 'Away team'}`,
    time: String(match.start_time || '').replace(' ', 'T').slice(0, 16),
    fixture: match,
  });
  saveState();
  renderVyroLeagueGames();
  showToast('Fixture added to the selected Vyro League.');
});

document.querySelector('#add-vyro-custom-fixture').addEventListener('click', () => {
  adminEditVersion += 1;
  const category = document.querySelector('#vyro-league-category').value;
  state.vyroLeague.gamesByLeague[category] ||= [];
  if (state.vyroLeague.gamesByLeague[category].length >= getVyroLeaguePoolSize()) {
    showToast(`This league already has ${getVyroLeaguePoolSize()} fixtures.`);
    return;
  }
  const game = { teams: '', time: '', fixture: createCustomVyroFixture() };
  state.vyroLeague.gamesByLeague[category].push(game);
  saveState();
  renderVyroLeagueGames();
  showToast('Custom fixture added. Enter the teams and kickoff time.');
});

applyState();
renderVyroLeagueGames();
refreshSportsFeed();
adminReadyPromise = initializeAdmin();
