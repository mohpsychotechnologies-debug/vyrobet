import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import supabase from '../shared/supabase.js';
import { isSoccerFixture, isVirtualLeagueFixture } from '../shared/virtual-leagues.js';

const STORAGE_KEY = 'vyrobet-admin-demo';
const PAGE_SIZE = 20;
const DEFAULT_SPORTS = [
  ['soccer', 'Soccer'], ['basketball', 'Basketball'], ['tennis', 'Tennis'],
  ['table-tennis', 'Table Tennis'], ['ice-hockey', 'Ice Hockey'], ['volleyball', 'Volleyball'],
  ['handball', 'Handball'], ['rugby', 'Rugby'], ['baseball', 'Baseball'], ['cricket', 'Cricket'],
  ['american-football', 'American Football'], ['boxing', 'Boxing'], ['futsal', 'Futsal'],
];
const LEAGUES = [
  ['english', 'ENG', 'English League'], ['spanish', 'ESP', 'Spanish League'],
  ['kenyan', 'KEN', 'Kenyan League'], ['italian', 'ITA', 'Italian League'],
  ['champions', 'UCL', 'Champions League'],
];
const NAV_ITEMS = [
  ['settlements', '✓', 'Settlements'],
  ['overview', '⌂', 'Overview'], ['sports', '◉', 'Sports feed'], ['users', '♙', 'Users'],
  ['deposits', '↓', 'Deposits'], ['withdrawals', '↑', 'Withdrawals'], ['bets', '▤', 'Bets placed'],
  ['referrals', '♧', 'Referrals'], ['vyro-league', '◆', 'Vyro League'], ['jackpots', '★', 'Jackpots'], ['casino', '♠', 'Casino'],
  ['promotions', '◇', 'Promotions'], ['settings', '⚙', 'Settings'], ['branding', '◈', 'Sports branding'],
];
const BET_CATEGORIES = ['All', 'Sportsbook', 'Virtuals', 'SRL', 'Jackpots'];
let legacyCasinoCredentialsFound = false;
const initialState = {
  visibleSports: DEFAULT_SPORTS.map(([key]) => key),
  daily: { prize: '100000', bonus: '10', stake: '20', time: '', games: [] },
  weekly: { prize: '500000', bonus: '15', stake: '49', time: '', games: [] },
  promotions: [
    { published: true, title: 'Matchday spotlight', description: 'Follow featured fixtures, live scores, and markets from the sports feed.', button: 'Explore more' },
    { published: true, title: 'Casino launch zone', description: 'Preview the space reserved for games from a future casino provider API.', button: 'Explore more' },
  ],
  settings: { demo: true, liveRefresh: true, persistence: true },
  branding: { leagues: [], teams: [] },
  vyroLeague: {
    name: 'Vyro League', source: 'Admin custom feed', status: 'Draft',
    matchMode: '50-second-virtual', rotationMode: 'auto', gamesByLeague: {},
  },
};

function normalizeState(saved = {}) {
  const safeSaved = { ...saved };
  delete safeSaved.casino;
  const savedLeague = safeSaved.vyroLeague || {};
  return {
    ...initialState,
    ...safeSaved,
    visibleSports: Array.isArray(safeSaved.visibleSports) ? safeSaved.visibleSports : initialState.visibleSports,
    branding: { leagues: Array.isArray(safeSaved.branding?.leagues) ? safeSaved.branding.leagues : [], teams: Array.isArray(safeSaved.branding?.teams) ? safeSaved.branding.teams : [] },
    daily: { ...initialState.daily, ...(safeSaved.daily || {}), games: Array.isArray(safeSaved.daily?.games) ? safeSaved.daily.games : [] },
    weekly: { ...initialState.weekly, ...(safeSaved.weekly || {}), games: Array.isArray(safeSaved.weekly?.games) ? safeSaved.weekly.games : [] },
    vyroLeague: {
      ...initialState.vyroLeague,
      ...savedLeague,
      matchMode: savedLeague.matchMode === '50-second-virtual' ? savedLeague.matchMode : '50-second-virtual',
      gamesByLeague: savedLeague.gamesByLeague || {},
    },
  };
}

function readStoredState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    if (saved.casino) {
      legacyCasinoCredentialsFound = Boolean(saved.casino.key);
      const safeSaved = { ...saved };
      delete safeSaved.casino;
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(safeSaved)); }
      catch (error) { console.error('Unable to clear legacy browser-stored casino settings:', error); }
      return normalizeState(safeSaved);
    }
    return normalizeState(saved);
  }
  catch { return normalizeState(); }
}

function formatMoney(value) {
  return `KSh ${Number(value || 0).toLocaleString('en-KE', { maximumFractionDigits: 2 })}`;
}

function formatDate(value) {
  const date = new Date(value || '');
  return Number.isFinite(date.getTime())
    ? date.toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })
    : '—';
}

function formatReferralDate(value) {
  const date = new Date(value || '');
  return Number.isFinite(date.getTime())
    ? date.toLocaleString('en-KE', { timeZone: 'Africa/Nairobi', dateStyle: 'short', timeStyle: 'short' })
    : '—';
}

function getBetLegs(bet) {
  if (Array.isArray(bet.bet_legs) && bet.bet_legs.length) return bet.bet_legs;
  const markets = String(bet.market || '').split(' | ').map((item) => item.trim()).filter(Boolean);
  if (bet.category === 'Jackpots' && /^(daily|weekly) jackpot/i.test(markets[0] || '')) markets.shift();
  const selections = String(bet.selection || '').split(' | ').map((item) => item.trim()).filter(Boolean);
  const count = Math.max(markets.length, selections.length, 1);
  return Array.from({ length: count }, (_, index) => ({
    fixture: markets[index] || '',
    selection: selections[index] || '',
  }));
}

function adminResultId(item) {
  return String(item.matchId || item.match_id || item.parent_match_id || item.game_id || item.id || '').trim();
}

function adminResultScore(item) {
  if (item.score) return String(item.score);
  const home = item.homeScore ?? item.home_score ?? item.home_team_score ?? item.home;
  const away = item.awayScore ?? item.away_score ?? item.away_team_score ?? item.away;
  return home != null && away != null && home !== '' && away !== '' ? `${home}:${away}` : 'Score unavailable';
}

function adminResultStatus(item) {
  return item.statusLabel || item.status_label || item.status_desc || item.status || 'Unknown';
}

function pageOf(items, requested, pageSize = PAGE_SIZE) {
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const currentPage = Math.min(Math.max(1, requested), pageCount);
  return { items: items.slice((currentPage - 1) * pageSize, currentPage * pageSize), pageCount, currentPage };
}

function fixtureLabel(match) {
  return `${match.competition_name || 'Competition'} — ${match.home_team || 'Home team'} vs ${match.away_team || 'Away team'} — ${String(match.start_time || '').replace(' ', ' · ')}`;
}

function createCustomFixture(teams = '', time = '') {
  const [home = 'Home team', away = 'Away team'] = teams.split(' vs ');
  const homeTeam = home.trim() || 'Home team';
  const awayTeam = away.trim() || 'Away team';
  return {
    is_custom: true, sport_id: 'soccer', sport_name: 'Soccer',
    competition_name: 'Custom Vyro League', home_team: homeTeam, away_team: awayTeam,
    start_time: time, status_desc: 'Not started',
    markets: [{ sub_type_id: '1', odd_type: '1X2', status: 1, outcomes: [
      { outcome_id: '1', outcome_name: homeTeam, outcome_key: '1', odd_value: '2.00', active: 1 },
      { outcome_id: '2', outcome_name: 'draw', outcome_key: 'X', odd_value: '3.20', active: 1 },
      { outcome_id: '3', outcome_name: awayTeam, outcome_key: '2', odd_value: '3.00', active: 1 },
    ] }],
  };
}

function Pagination({ page, onChange, label }) {
  if (page.pageCount <= 1) return null;
  return <nav className="admin-pagination" aria-label={label}>
    <button type="button" disabled={page.currentPage <= 1} onClick={() => onChange(page.currentPage - 1)}>Previous</button>
    <span aria-live="polite">Page {page.currentPage} of {page.pageCount}</span>
    <button type="button" disabled={page.currentPage >= page.pageCount} onClick={() => onChange(page.currentPage + 1)}>Next</button>
  </nav>;
}

function Metric({ icon, label, value, detail }) {
  return <article className="admin-metric"><span className="admin-metric__icon">{icon}</span><div><small>{label}</small><strong>{value}</strong><p>{detail}</p></div></article>;
}

function SectionHeading({ eyebrow, title, detail, children }) {
  return <div className="admin-section-heading"><div><p className="admin-eyebrow">{eyebrow}</p><h2>{title}</h2><p>{detail}</p></div>{children}</div>;
}

function CardHeading({ eyebrow, title, children }) {
  return <div className="admin-card__heading"><div><p className="admin-eyebrow">{eyebrow}</p><h3>{title}</h3></div>{children}</div>;
}

function AdminGameList({ games, onChange, onRemove, label }) {
  return <div className="admin-games">
    {games.map((game, index) => <div className="admin-game" key={`${index}-${game.fixture?.is_custom ? 'custom' : 'fixture'}`}>
      <span className="admin-game__number">{index + 1}</span>
      <input aria-label={`${label} ${index + 1} teams`} value={game.teams || ''} placeholder="Team A vs Team B"
        onChange={(event) => onChange(index, { ...game, teams: event.target.value })} />
      <input aria-label={`${label} ${index + 1} kickoff`} type="datetime-local" value={game.time || ''}
        onChange={(event) => onChange(index, { ...game, time: event.target.value })} />
      <button type="button" aria-label={`Remove ${label.toLowerCase()} ${index + 1}`} onClick={() => onRemove(index)}>×</button>
    </div>)}
  </div>;
}

function DataTable({ headers, children, empty, columns, tableClassName = '' }) {
  const hasRows = Array.isArray(children) ? children.length > 0 : Boolean(children);
  return <div className="admin-table-wrap"><table className={`admin-table ${tableClassName}`.trim()}><thead><tr>{headers.map((header) => <th key={header}>{header}</th>)}</tr></thead>
    <tbody>{hasRows ? children : <tr><td className="admin-table__empty" colSpan={columns || headers.length}>{empty}</td></tr>}</tbody>
  </table></div>;
}

function PromoControls() {
  const [promos, setPromos] = useState({ leaderboard: null, referrals: null });
  const [editedPromos, setEditedPromos] = useState({ leaderboard: null, referrals: null });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState({});
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadPromoSettings = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError('');
    try {
      const { data, error } = await supabase
        .from('promo_settings')
        .select('*')
        .in('id', ['leaderboard', 'referrals']);
      
      if (error) throw error;
      
      const leaderboard = data?.find(p => p.id === 'leaderboard') || null;
      const referrals = data?.find(p => p.id === 'referrals') || null;
      
      setPromos({ leaderboard, referrals });
      setEditedPromos({ leaderboard, referrals });
    } catch (err) {
      console.error('Unable to load promo settings:', err);
      setError(err.message || 'Unable to load promo settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPromoSettings();
  }, [loadPromoSettings]);

  const togglePromo = async (promoId, enabled) => {
    if (!supabase) return;
    setSaving(prev => ({ ...prev, [promoId]: true }));
    setError('');
    setSuccess('');
    try {
      const { error } = await supabase
        .from('promo_settings')
        .update({ enabled, updated_at: new Date().toISOString() })
        .eq('id', promoId);

      if (error) throw error;

      await loadPromoSettings();
      setSuccess(`${promoId === 'leaderboard' ? 'Leaderboard' : 'Referral'} promo ${enabled ? 'activated' : 'paused'}.`);
    } catch (err) {
      console.error(`Unable to toggle ${promoId}:`, err);
      setError(err.message || 'Unable to toggle promo.');
    } finally {
      setSaving(prev => ({ ...prev, [promoId]: false }));
    }
  };

  const savePromoSettings = async (promoId) => {
    if (!supabase) return;
    setSaving(prev => ({ ...prev, [promoId]: true }));
    setError('');
    setSuccess('');
    try {
      const edited = editedPromos[promoId];
      if (!edited) throw new Error('No changes to save.');

      const { error } = await supabase
        .from('promo_settings')
        .update({ 
          settings: edited.settings,
          updated_at: new Date().toISOString()
        })
        .eq('id', promoId);

      if (error) throw error;

      await loadPromoSettings();
      setSuccess(`${promoId === 'leaderboard' ? 'Leaderboard' : 'Referral'} rewards updated successfully.`);
      
      // Clear success message after 3 seconds
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      console.error(`Unable to save ${promoId} settings:`, err);
      setError(err.message || 'Unable to save changes.');
    } finally {
      setSaving(prev => ({ ...prev, [promoId]: false }));
    }
  };

  const updateLeaderboardField = (field, value) => {
    setEditedPromos(prev => ({
      ...prev,
      leaderboard: {
        ...prev.leaderboard,
        settings: {
          ...prev.leaderboard?.settings,
          [field]: Number(value)
        }
      }
    }));
  };

  const updateLeaderboardPrize = (rank, amount) => {
    setEditedPromos(prev => {
      const prizes = [...(prev.leaderboard?.settings?.prizes || [])];
      const index = prizes.findIndex(p => p.rank === rank);
      if (index >= 0) {
        prizes[index] = { ...prizes[index], amount: Number(amount) };
      }
      return {
        ...prev,
        leaderboard: {
          ...prev.leaderboard,
          settings: {
            ...prev.leaderboard?.settings,
            prizes
          }
        }
      };
    });
  };

  const updateReferralField = (field, value) => {
    setEditedPromos(prev => ({
      ...prev,
      referrals: {
        ...prev.referrals,
        settings: {
          ...prev.referrals?.settings,
          [field]: Number(value)
        }
      }
    }));
  };

  const updateReferralPrize = (rank, amount) => {
    setEditedPromos(prev => {
      const prizes = [...(prev.referrals?.settings?.weekly_prizes || [])];
      const index = prizes.findIndex(p => p.rank === rank);
      if (index >= 0) {
        prizes[index] = { ...prizes[index], amount: Number(amount) };
      }
      return {
        ...prev,
        referrals: {
          ...prev.referrals,
          settings: {
            ...prev.referrals?.settings,
            weekly_prizes: prizes
          }
        }
      };
    });
  };

  if (loading) return <p>Loading promo settings...</p>;
  if (error && !promos.leaderboard && !promos.referrals) return <p className="admin-error">{error}</p>;

  return (
    <div className="admin-promo-controls">
      {success && <p className="admin-success" style={{ padding: '1rem', background: '#d4edda', color: '#155724', borderRadius: '4px', marginBottom: '1rem' }}>{success}</p>}
      {error && <p className="admin-error" style={{ padding: '1rem', background: '#f8d7da', color: '#721c24', borderRadius: '4px', marginBottom: '1rem' }}>{error}</p>}

      {/* Leaderboard Controls */}
      <article className="admin-card">
        <CardHeading eyebrow="WEEKLY LEADERBOARD" title="Leaderboard Promo">
          <label className="admin-toggle">
            <input
              type="checkbox"
              checked={promos.leaderboard?.enabled ?? false}
              disabled={saving.leaderboard}
              onChange={(e) => togglePromo('leaderboard', e.target.checked)}
            />
            <span /> {promos.leaderboard?.enabled ? 'Active' : 'Paused'}
          </label>
        </CardHeading>
        
        {editedPromos.leaderboard && (
          <div className="admin-form">
            <label>
              Weekly Prize Pool (KSh)
              <input
                type="number"
                value={editedPromos.leaderboard.settings?.weekly_pool || 10000}
                disabled={saving.leaderboard}
                onChange={(e) => updateLeaderboardField('weekly_pool', e.target.value)}
              />
            </label>

            <div style={{ marginTop: '1.5rem' }}>
              <strong>Top 10 Prize Distribution:</strong>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginTop: '1rem' }}>
                {(editedPromos.leaderboard.settings?.prizes || []).map((prize) => (
                  <label key={prize.rank}>
                    Rank {prize.rank} (KSh)
                    <input
                      type="number"
                      value={prize.amount}
                      disabled={saving.leaderboard}
                      onChange={(e) => updateLeaderboardPrize(prize.rank, e.target.value)}
                    />
                  </label>
                ))}
              </div>
            </div>

            <button 
              className="admin-button admin-button--primary" 
              type="button" 
              disabled={saving.leaderboard}
              onClick={() => savePromoSettings('leaderboard')}
              style={{ marginTop: '1.5rem' }}
            >
              {saving.leaderboard ? 'Saving...' : 'Save Leaderboard Rewards'}
            </button>
          </div>
        )}
      </article>

      {/* Referral Controls */}
      <article className="admin-card">
        <CardHeading eyebrow="REFERRAL PROGRAM" title="Referral Promo">
          <label className="admin-toggle">
            <input
              type="checkbox"
              checked={promos.referrals?.enabled ?? false}
              disabled={saving.referrals}
              onChange={(e) => togglePromo('referrals', e.target.checked)}
            />
            <span /> {promos.referrals?.enabled ? 'Active' : 'Paused'}
          </label>
        </CardHeading>

        {editedPromos.referrals && (
          <div className="admin-form">
            <label>
              Reward Per Verified Referral (KSh)
              <input
                type="number"
                value={editedPromos.referrals.settings?.per_referral_reward || 10}
                disabled={saving.referrals}
                onChange={(e) => updateReferralField('per_referral_reward', e.target.value)}
              />
            </label>

            <label>
              Weekly Prize Pool (KSh)
              <input
                type="number"
                value={editedPromos.referrals.settings?.weekly_pool || 1500}
                disabled={saving.referrals}
                onChange={(e) => updateReferralField('weekly_pool', e.target.value)}
              />
            </label>

            <div style={{ marginTop: '1.5rem' }}>
              <strong>Weekly Top 3 Prizes:</strong>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem', marginTop: '1rem' }}>
                {(editedPromos.referrals.settings?.weekly_prizes || []).map((prize) => (
                  <label key={prize.rank}>
                    {prize.rank === 1 ? '1st' : prize.rank === 2 ? '2nd' : '3rd'} Place (KSh)
                    <input
                      type="number"
                      value={prize.amount}
                      disabled={saving.referrals}
                      onChange={(e) => updateReferralPrize(prize.rank, e.target.value)}
                    />
                  </label>
                ))}
              </div>
            </div>

            <button 
              className="admin-button admin-button--primary" 
              type="button" 
              disabled={saving.referrals}
              onClick={() => savePromoSettings('referrals')}
              style={{ marginTop: '1.5rem' }}
            >
              {saving.referrals ? 'Saving...' : 'Save Referral Rewards'}
            </button>
          </div>
        )}
      </article>
    </div>
  );
}

function JackpotControls() {
  const [jackpots, setJackpots] = useState({ daily: null, weekly: null });
  const [editedJackpots, setEditedJackpots] = useState({ daily: null, weekly: null });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState({});
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadJackpotSettings = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError('');
    try {
      const { data, error } = await supabase
        .from('promo_settings')
        .select('*')
        .in('id', ['jackpot_daily', 'jackpot_weekly']);
      
      if (error) throw error;
      
      const daily = data?.find(p => p.id === 'jackpot_daily') || null;
      const weekly = data?.find(p => p.id === 'jackpot_weekly') || null;
      
      setJackpots({ daily, weekly });
      setEditedJackpots({ daily, weekly });
    } catch (err) {
      console.error('Unable to load jackpot settings:', err);
      setError(err.message || 'Unable to load jackpot settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadJackpotSettings();
  }, [loadJackpotSettings]);

  const saveJackpotSettings = async (jackpotId) => {
    if (!supabase) return;
    setSaving(prev => ({ ...prev, [jackpotId]: true }));
    setError('');
    setSuccess('');
    try {
      const edited = editedJackpots[jackpotId];
      if (!edited) throw new Error('No changes to save.');

      const { error } = await supabase
        .from('promo_settings')
        .update({ 
          settings: edited.settings,
          updated_at: new Date().toISOString()
        })
        .eq('id', `jackpot_${jackpotId}`);

      if (error) throw error;

      await loadJackpotSettings();
      setSuccess(`${jackpotId === 'daily' ? 'Daily' : 'Weekly'} jackpot rewards updated successfully.`);
      
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      console.error(`Unable to save ${jackpotId} jackpot settings:`, err);
      setError(err.message || 'Unable to save changes.');
    } finally {
      setSaving(prev => ({ ...prev, [jackpotId]: false }));
    }
  };

  const updateJackpotField = (jackpotType, field, value) => {
    setEditedJackpots(prev => ({
      ...prev,
      [jackpotType]: {
        ...prev[jackpotType],
        settings: {
          ...prev[jackpotType]?.settings,
          [field]: Number(value)
        }
      }
    }));
  };

  const updateJackpotTierPercentage = (jackpotType, correct, percentage) => {
    setEditedJackpots(prev => {
      const tiers = [...(prev[jackpotType]?.settings?.tiers || [])];
      const index = tiers.findIndex(t => t.correct === correct);
      if (index >= 0) {
        tiers[index] = { ...tiers[index], percentage: Number(percentage) };
      }
      return {
        ...prev,
        [jackpotType]: {
          ...prev[jackpotType],
          settings: {
            ...prev[jackpotType]?.settings,
            tiers
          }
        }
      };
    });
  };

  if (loading) return <p className="admin-status">Loading jackpot settings...</p>;
  if (error) return <p className="admin-error">{error}</p>;

  return (
    <div className="admin-grid admin-grid--two">
      {success && <p className="admin-success" style={{ gridColumn: '1 / -1' }}>{success}</p>}
      
      {/* Daily Jackpot */}
      <article className="admin-card">
        <CardHeading eyebrow="DAILY JACKPOT" title="Prize Configuration">
          <span className="admin-pill">13 games</span>
        </CardHeading>

        {editedJackpots.daily && (
          <div className="admin-form">
            <label>
              Total Prize Pool (KSh)
              <input
                type="number"
                value={editedJackpots.daily.settings?.total_prize || 100000}
                disabled={saving.daily}
                onChange={(e) => updateJackpotField('daily', 'total_prize', e.target.value)}
              />
            </label>

            <label>
              Stake Per Entry (KSh)
              <input
                type="number"
                value={editedJackpots.daily.settings?.stake_per_entry || 20}
                disabled={saving.daily}
                onChange={(e) => updateJackpotField('daily', 'stake_per_entry', e.target.value)}
              />
            </label>

            <div style={{ marginTop: '1.5rem' }}>
              <strong style={{ display: 'block', marginBottom: '0.5rem' }}>Prize Distribution Tiers</strong>
              <p style={{ fontSize: '0.875rem', marginBottom: '1rem', opacity: 0.7 }}>
                Winners share the percentage of total prize equally within their tier.
              </p>
              
              {(editedJackpots.daily.settings?.tiers || []).map((tier, index) => (
                <label key={tier.correct}>
                  {tier.label} - {tier.percentage}% of prize pool
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={tier.percentage}
                    disabled={saving.daily}
                    onChange={(e) => updateJackpotTierPercentage('daily', tier.correct, e.target.value)}
                  />
                </label>
              ))}
            </div>

            <button
              className="admin-button admin-button--primary"
              disabled={saving.daily}
              onClick={() => saveJackpotSettings('daily')}
              style={{ marginTop: '1.5rem' }}
            >
              {saving.daily ? 'Saving...' : 'Save Daily Jackpot'}
            </button>
          </div>
        )}
      </article>

      {/* Weekly Jackpot */}
      <article className="admin-card">
        <CardHeading eyebrow="WEEKLY JACKPOT" title="Prize Configuration">
          <span className="admin-pill">17 games</span>
        </CardHeading>

        {editedJackpots.weekly && (
          <div className="admin-form">
            <label>
              Total Prize Pool (KSh)
              <input
                type="number"
                value={editedJackpots.weekly.settings?.total_prize || 500000}
                disabled={saving.weekly}
                onChange={(e) => updateJackpotField('weekly', 'total_prize', e.target.value)}
              />
            </label>

            <label>
              Stake Per Entry (KSh)
              <input
                type="number"
                value={editedJackpots.weekly.settings?.stake_per_entry || 50}
                disabled={saving.weekly}
                onChange={(e) => updateJackpotField('weekly', 'stake_per_entry', e.target.value)}
              />
            </label>

            <div style={{ marginTop: '1.5rem' }}>
              <strong style={{ display: 'block', marginBottom: '0.5rem' }}>Prize Distribution Tiers</strong>
              <p style={{ fontSize: '0.875rem', marginBottom: '1rem', opacity: 0.7 }}>
                Winners share the percentage of total prize equally within their tier.
              </p>
              
              {(editedJackpots.weekly.settings?.tiers || []).map((tier, index) => (
                <label key={tier.correct}>
                  {tier.label} - {tier.percentage}% of prize pool
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={tier.percentage}
                    disabled={saving.weekly}
                    onChange={(e) => updateJackpotTierPercentage('weekly', tier.correct, e.target.value)}
                  />
                </label>
              ))}
            </div>

            <button
              className="admin-button admin-button--primary"
              disabled={saving.weekly}
              onClick={() => saveJackpotSettings('weekly')}
              style={{ marginTop: '1.5rem' }}
            >
              {saving.weekly ? 'Saving...' : 'Save Weekly Jackpot'}
            </button>
          </div>
        )}
      </article>
    </div>
  );
}

export default function AdminApp() {
  const [state, setState] = useState(readStoredState);
  const [section, setSection] = useState('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authStatus, setAuthStatus] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [adminReady, setAdminReady] = useState(false);
  const [adminUser, setAdminUser] = useState(null);
  const [toast, setToast] = useState('');
  const [records, setRecords] = useState({ profiles: [], transactions: [], bets: [], depositClaims: [] });
  const [recordsLoading, setRecordsLoading] = useState(false);
  const [referralRecords, setReferralRecords] = useState([]);
  const [referralAwards, setReferralAwards] = useState([]);
  const [referralDataLoading, setReferralDataLoading] = useState(false);
  const [referralDataError, setReferralDataError] = useState('');
  const [referralFilter, setReferralFilter] = useState('all');
  const [userSearch, setUserSearch] = useState('');
  const [pages, setPages] = useState({ users: 1, deposits: 1, depositReports: 1, withdrawals: 1, bets: 1, referrals: 1, referralAwards: 1, brandingLeagues: 1, brandingTeams: 1 });
  const [betCategory, setBetCategory] = useState('All');
  const [jackpotTab, setJackpotTab] = useState('daily');
  const [provider, setProvider] = useState({ status: 'Checking…', sports: '—', fixtures: '—', lastCheck: '—', count: '—' });
  const [visibleFixtureList, setVisibleFixtureList] = useState({ vyro: [], daily: [], weekly: [] });
  const [fixtureSelection, setFixtureSelection] = useState({ vyro: '', daily: '', weekly: '' });
  const [fixtureBusy, setFixtureBusy] = useState({});
  const [fixtureDates, setFixtureDates] = useState({ daily: '', weekly: '' });
  const [leagueCategory, setLeagueCategory] = useState('english');
  const [leagueFixtureStatus, setLeagueFixtureStatus] = useState('Load fixtures first');
  const [withdrawalBusy, setWithdrawalBusy] = useState({});
  const [depositReviewBusy, setDepositReviewBusy] = useState({});
  const [depositReviewValues, setDepositReviewValues] = useState({});
  const [userActionBusy, setUserActionBusy] = useState({});
  const [saveBusy, setSaveBusy] = useState(false);
  const [promotions, setPromotions] = useState(() => state.promotions || initialState.promotions);
  const [settings, setSettings] = useState(() => state.settings || initialState.settings);
  const [casinoIntegrationStatus, setCasinoIntegrationStatus] = useState(null);
  const [casinoStatusLoading, setCasinoStatusLoading] = useState(false);
  const [casinoStatusError, setCasinoStatusError] = useState('');
  const [resultLookupId, setResultLookupId] = useState('');
  const [resultLookup, setResultLookup] = useState(null);
  const [resultLookupStatus, setResultLookupStatus] = useState('');
  const [resultLookupBusy, setResultLookupBusy] = useState(false);
  const [legacyCasinoSettingsFound] = useState(legacyCasinoCredentialsFound);
  const authDialog = useRef(null);
  const authAttempt = useRef(null);
  const editVersion = useRef(0);
  const toastTimer = useRef(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const notify = useCallback((message) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 2600);
  }, []);

  const lookupResultByGameId = useCallback(async () => {
    const queryId = resultLookupId.trim();
    if (!queryId) { setResultLookupStatus('Enter a game ID first.'); setResultLookup(null); return; }
    setResultLookupBusy(true);
    setResultLookupStatus('Searching live feed and stored full-time results…');
    setResultLookup(null);
    try {
      const [liveResponse, storedResponse] = await Promise.all([
        fetch('/api/live', { headers: { Accept: 'application/json' } }),
        fetch('/api/results/list?limit=1000', { headers: { Accept: 'application/json' } }),
      ]);
      const livePayload = liveResponse.ok ? await liveResponse.json() : {};
      const storedPayload = storedResponse.ok ? await storedResponse.json() : {};
      const liveMatches = Array.isArray(livePayload.data?.matches) ? livePayload.data.matches : [];
      const storedResults = Array.isArray(storedPayload.results) ? storedPayload.results : [];
      const exact = (item) => adminResultId(item) === queryId;
      const live = liveMatches.find(exact);
      const stored = storedResults.find(exact);
      const match = live || stored;
      if (!match) {
        setResultLookupStatus(`No live or stored result matched game ID ${queryId}.`);
        return;
      }
      setResultLookup({ source: live ? 'Live feed' : 'Stored full-time results', match });
      setResultLookupStatus('Match found.');
    } catch (error) {
      setResultLookupStatus(error.message || 'Unable to search results.');
    } finally { setResultLookupBusy(false); }
  }, [resultLookupId]);

  const persist = useCallback((nextState = stateRef.current) => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState)); }
    catch (error) { notify(error.message || 'Unable to save dashboard changes in this browser.'); }
  }, [notify]);

  const loadAdminRows = useCallback(async (tableName, sortColumn, uniqueColumn) => {
    const result = [];
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await supabase.from(tableName).select('*')
        .order(sortColumn, { ascending: false }).order(uniqueColumn).range(offset, offset + 999);
      if (error) throw error;
      result.push(...(data || []));
      if (!data || data.length < 1000) return result;
    }
  }, [supabase]);

  const loadRecords = useCallback(async () => {
    if (!supabase || !adminReady || !adminUser) return;
    setRecordsLoading(true);
    try {
      const [profiles, transactions, bets, depositClaims] = await Promise.all([
        loadAdminRows('account_profiles', 'updated_at', 'user_id'),
        loadAdminRows('transactions', 'created_at', 'id'),
        loadAdminRows('bets', 'created_at', 'id'),
        loadAdminRows('deposit_reconciliation_claims', 'created_at', 'id'),
      ]);
      setRecords({ profiles, transactions, bets, depositClaims });
      setPages((current) => ({ ...current, users: 1, deposits: 1, depositReports: 1, withdrawals: 1, bets: 1 }));
    } catch (error) {
      console.error('Unable to load admin records:', error);
      notify(error.message || 'Unable to load Supabase admin records.');
    } finally { setRecordsLoading(false); }
  }, [supabase, adminReady, adminUser, loadAdminRows, notify]);

  const loadReferralData = useCallback(async () => {
    if (!supabase || !adminReady || !adminUser) return;
    setReferralDataLoading(true);
    setReferralDataError('');
    try {
      const [referrals, awards, profiles] = await Promise.all([
        loadAdminRows('referrals', 'created_at', 'id'),
        loadAdminRows('weekly_referral_awards', 'week_start', 'id'),
        loadAdminRows('account_profiles', 'updated_at', 'user_id'),
      ]);
      setReferralRecords(referrals);
      setReferralAwards(awards);
      setRecords((current) => ({ ...current, profiles }));
      setPages((current) => ({ ...current, referrals: 1, referralAwards: 1 }));
    } catch (error) {
      console.error('Unable to load admin referral report:', error);
      setReferralDataError(error.message || 'Unable to load referral reporting. Apply the latest referral migration and try again.');
    } finally { setReferralDataLoading(false); }
  }, [supabase, adminReady, adminUser, loadAdminRows]);

  const loadSupabaseSettings = useCallback(async () => {
    if (!supabase || !adminReady || editVersion.current > 0) return;
    const version = editVersion.current;
    try {
      const [settingsResult, gamesResult] = await Promise.all([
        supabase.from('admin_settings').select('*').in('key', ['jackpots', 'vyro_league', 'sports_branding']),
        supabase.from('vyro_league_games').select('*').order('position'),
      ]);
      const error = settingsResult.error || gamesResult.error;
      if (error) throw error;
      if (version !== editVersion.current) return;
      const saved = settingsResult.data || [];
      const jackpots = saved.find((item) => item.key === 'jackpots')?.value;
      const league = saved.find((item) => item.key === 'vyro_league')?.value;
      const branding = saved.find((item) => item.key === 'sports_branding')?.value;
      setState((current) => {
        const next = normalizeState(current);
        if (jackpots) {
          next.daily = { ...next.daily, ...(jackpots.daily || {}) };
          next.weekly = { ...next.weekly, ...(jackpots.weekly || {}) };
        }
        if (league) next.vyroLeague = { ...next.vyroLeague, ...league, matchMode: '50-second-virtual', gamesByLeague: {} };
        if (branding) next.branding = { leagues: Array.isArray(branding.leagues) ? branding.leagues : [], teams: Array.isArray(branding.teams) ? branding.teams : [] };
        (gamesResult.data || []).forEach((row) => {
          next.vyroLeague.gamesByLeague[row.league_key] ||= [];
          next.vyroLeague.gamesByLeague[row.league_key].push({
            teams: `${row.fixture_data?.home_team || 'Home team'} vs ${row.fixture_data?.away_team || 'Away team'}`,
            time: String(row.fixture_data?.start_time || '').replace(' ', 'T').slice(0, 16),
            fixture: row.fixture_data,
          });
        });
        return next;
      });
    } catch (error) {
      console.error('Unable to load Supabase admin data:', error);
      notify(error.message || 'Unable to load Supabase admin data.');
    }
  }, [supabase, adminReady, notify]);

  const loadCasinoIntegrationStatus = useCallback(async () => {
    if (!supabase || !adminReady) return;
    setCasinoStatusLoading(true);
    setCasinoStatusError('');
    try {
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;
      const accessToken = data.session?.access_token;
      if (!accessToken) throw new Error('Your admin session expired. Sign in again.');
      const response = await fetch('/api/admin/casino/status', {
        headers: { Accept: 'application/json', Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(15000),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Unable to load casino integration status.');
      setCasinoIntegrationStatus(payload);
    } catch (error) {
      console.error('Unable to load PushVault integration status:', error);
      setCasinoStatusError(error.message || 'Unable to load casino integration status.');
    } finally { setCasinoStatusLoading(false); }
  }, [supabase, adminReady]);

  const verifyAdmin = useCallback(async (user) => {
    const { data, error } = await supabase.from('account_profiles').select('is_admin').eq('user_id', user.id).maybeSingle();
    if (error) throw error;
    if (!data?.is_admin) {
      setAuthStatus('This account is not marked as admin.');
      setAuthOpen(true);
      return false;
    }
    setAdminUser(user);
    setAdminReady(true);
    setAuthOpen(false);
    return true;
  }, [supabase]);

  useEffect(() => {
    if (!authDialog.current) return;
    if (authOpen && !authDialog.current.open) authDialog.current.showModal();
    if (!authOpen && authDialog.current.open) authDialog.current.close();
  }, [authOpen]);

  useEffect(() => {
    if (!supabase) {
      setAuthStatus('Supabase configuration unavailable.');
      setAuthOpen(true);
      return;
    }
    let active = true;
    authAttempt.current = (async () => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (!active) return false;
        if (!data.session) { setAuthOpen(true); return false; }
        return await verifyAdmin(data.session.user);
      } catch (error) {
        console.error('Unable to initialize admin session:', error);
        if (active) {
          setAuthStatus(error.message || 'Unable to initialize Supabase.');
          setAuthOpen(true);
        }
        return false;
      }
    })();
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        setAdminReady(false);
        setAdminUser(null);
        setAuthOpen(true);
      }
    });
    return () => { active = false; subscription.subscription.unsubscribe(); };
  }, [supabase, verifyAdmin]);

  useEffect(() => {
    if (!adminReady) return;
    loadSupabaseSettings();
    loadRecords();
  }, [adminReady, loadSupabaseSettings, loadRecords]);

  useEffect(() => {
    if (section === 'casino' && adminReady) loadCasinoIntegrationStatus();
  }, [section, adminReady, loadCasinoIntegrationStatus]);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const signIn = async (event) => {
    event.preventDefault();
    if (!supabase || authBusy) return;
    setAuthBusy(true);
    setAuthStatus('Signing in…');
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email: authEmail, password: authPassword });
      if (error) throw error;
      const ok = await verifyAdmin(data.user);
      if (ok) setAuthStatus('');
    } catch (error) {
      console.error('Admin sign-in failed:', error);
      setAuthStatus(error.message || 'Admin sign-in failed.');
    } finally { setAuthBusy(false); }
  };

  const publishChanges = async (nextState = stateRef.current, message = 'Admin changes saved.') => {
    if (!supabase || !adminReady || !adminUser) {
      notify('Admin Supabase session is unavailable.');
      return false;
    }
    setSaveBusy(true);
    try {
      // Archive the current round before overwriting it, if the games have changed.
      try {
        const { data: currentRow } = await supabase.from('admin_settings').select('value').eq('key', 'jackpots').maybeSingle();
        const { data: historyRow } = await supabase.from('admin_settings').select('value').eq('key', 'jackpot_history').maybeSingle();
        const existing = currentRow?.value || {};
        const history = Array.isArray(historyRow?.value) ? historyRow.value : [];
        for (const type of ['daily', 'weekly']) {
          const prev = existing[type];
          const next = nextState[type];
          if (!prev || !Array.isArray(prev.games) || !prev.games.length) continue;
          const prevIds = prev.games.map((g) => String(g.fixture?.parent_match_id || g.fixture?.game_id || g.match_id || '')).filter(Boolean).join(',');
          const nextIds = (next?.games || []).map((g) => String(g.fixture?.parent_match_id || g.fixture?.game_id || g.match_id || '')).filter(Boolean).join(',');
          if (prevIds && prevIds !== nextIds) {
            const roundDate = prev.games[0]?.fixture?.start_time || prev.games[0]?.time || '';
            const dateStr = String(roundDate).slice(0, 10) || new Date().toISOString().slice(0, 10);
            const alreadyArchived = history.some((h) => h.type === type && h.date === dateStr && h.games?.length === prev.games.length);
            if (!alreadyArchived) {
              history.unshift({ type, date: dateStr, prize: prev.prize, bonus: prev.bonus, stake: prev.stake, games: prev.games });
              if (history.length > 60) history.length = 60;
            }
          }
        }
        if (history.length) {
          await supabase.from('admin_settings').upsert([{ key: 'jackpot_history', value: history, updated_by: adminUser.id }]);
        }
      } catch (archiveError) {
        console.warn('Unable to archive jackpot history:', archiveError);
      }

      const settingsRows = [
        { key: 'jackpots', value: { daily: nextState.daily, weekly: nextState.weekly }, updated_by: adminUser.id },
        { key: 'sports_branding', value: nextState.branding || { leagues: [], teams: [] }, updated_by: adminUser.id },
        { key: 'vyro_league', value: {
          name: nextState.vyroLeague.name, source: nextState.vyroLeague.source,
          status: nextState.vyroLeague.status, matchMode: nextState.vyroLeague.matchMode,
          rotationMode: nextState.vyroLeague.rotationMode,
        }, updated_by: adminUser.id },
      ];
      const saved = await supabase.from('admin_settings').upsert(settingsRows);
      if (saved.error) throw saved.error;
      const deleted = await supabase.from('vyro_league_games').delete().neq('id', 0);
      if (deleted.error) throw deleted.error;
      const rows = [];
      Object.entries(nextState.vyroLeague.gamesByLeague || {}).forEach(([leagueKey, games]) => {
        (games || []).forEach((game, position) => rows.push({
          league_key: leagueKey, position,
          fixture_data: game.fixture || {
            home_team: game.teams?.split(' vs ')[0] || 'Home team',
            away_team: game.teams?.split(' vs ')[1] || 'Away team',
            start_time: game.time || '',
          },
          published: nextState.vyroLeague.status === 'Published',
        }));
      });
      if (rows.length) {
        const inserted = await supabase.from('vyro_league_games').insert(rows);
        if (inserted.error) throw inserted.error;
      }
      notify(message);
      return true;
    } catch (error) {
      console.error('Unable to sync admin data:', error);
      notify(error.message || 'Unable to publish admin changes.');
      return false;
    } finally { setSaveBusy(false); }
  };

  const saveSection = async (message, nextState = stateRef.current) => {
    editVersion.current += 1;
    persist(nextState);
    if (!adminReady) {
      if (!await authAttempt.current) return;
    }
    await publishChanges(nextState, message);
  };

  const setPart = (sectionName, key, value) => {
    editVersion.current += 1;
    setState((current) => ({ ...current, [sectionName]: { ...current[sectionName], [key]: value } }));
  };

  const setLeagueField = (key, value) => {
    editVersion.current += 1;
    setState((current) => ({ ...current, vyroLeague: { ...current.vyroLeague, [key]: value } }));
  };

  const setBrandingItem = (kind, index, key, value) => {
    editVersion.current += 1;
    setState((current) => ({
      ...current,
      branding: {
        ...current.branding,
        [kind]: (current.branding?.[kind] || []).map((item, itemIndex) => itemIndex === index ? { ...item, [key]: value } : item),
      },
    }));
  };
  const addBrandingItem = (kind) => {
    editVersion.current += 1;
    const blank = kind === 'teams' ? { provider_id: '', name: '', logo_url: '' } : { provider_id: '', name: '', logo_url: '' };
    setState((current) => ({ ...current, branding: { ...current.branding, [kind]: [...(current.branding?.[kind] || []), blank] } }));
  };
  const removeBrandingItem = (kind, index) => {
    editVersion.current += 1;
    setState((current) => ({ ...current, branding: { ...current.branding, [kind]: (current.branding?.[kind] || []).filter((_, itemIndex) => itemIndex !== index) } }));
  };

  const setGame = (type, index, game) => {
    editVersion.current += 1;
    setState((current) => ({
      ...current, [type]: { ...current[type], games: current[type].games.map((item, i) => i === index ? game : item) },
    }));
  };
  const removeGame = (type, index) => {
    editVersion.current += 1;
    const current = stateRef.current;
    const next = { ...current, [type]: { ...current[type], games: current[type].games.filter((_, i) => i !== index) } };
    setState(next);
    persist(next);
  };
  const setLeagueGame = (index, game) => {
    editVersion.current += 1;
    setState((current) => {
      const games = [...(current.vyroLeague.gamesByLeague[leagueCategory] || [])];
      games[index] = game.fixture?.is_custom
        ? { ...game, fixture: createCustomFixture(game.teams, game.time) }
        : game;
      return { ...current, vyroLeague: { ...current.vyroLeague, gamesByLeague: { ...current.vyroLeague.gamesByLeague, [leagueCategory]: games } } };
    });
  };
  const removeLeagueGame = (index) => {
    editVersion.current += 1;
    const current = stateRef.current;
    const gamesByLeague = { ...current.vyroLeague.gamesByLeague };
    gamesByLeague[leagueCategory] = (gamesByLeague[leagueCategory] || []).filter((_, i) => i !== index);
    const next = { ...current, vyroLeague: { ...current.vyroLeague, gamesByLeague } };
    setState(next);
    persist(next);
  };

  const loadFixtures = async (target, category = '', soccerOnly = false, day = '') => {
    setFixtureBusy((current) => ({ ...current, [target]: true }));
    setFixtureSelection((current) => ({ ...current, [target]: '' }));
    try {
      const endpoint = day ? `/api/events/all?day=${encodeURIComponent(day)}` : '/api/events/all';
      const response = await fetch(endpoint);
      const payload = await response.json();
      if (!response.ok || payload.status_code !== 200 || !Array.isArray(payload.data?.matches)) {
        throw new Error(payload.error || 'The fixture request failed.');
      }
      const filter = soccerOnly
        ? isSoccerFixture
        : category
          ? (match) => isVirtualLeagueFixture(category, match)
          : () => true;
      const matches = payload.data.matches.filter(filter).slice(0, soccerOnly ? 200 : 10);
      setVisibleFixtureList((current) => ({ ...current, [target]: matches }));
      if (target === 'vyro') setLeagueFixtureStatus('Choose a fixture');
      notify(`${matches.length} ${soccerOnly ? 'soccer ' : ''}fixtures loaded from the provider.`);
    } catch (error) {
      console.error('Unable to load admin fixtures:', error);
      setVisibleFixtureList((current) => ({ ...current, [target]: [] }));
      if (target === 'vyro') setLeagueFixtureStatus('Fixtures unavailable');
      notify('Unable to load provider fixtures.');
    } finally { setFixtureBusy((current) => ({ ...current, [target]: false })); }
  };

  const addJackpotFixture = (type) => {
    const match = visibleFixtureList[type][Number(fixtureSelection[type])];
    if (!match) { notify('Choose a fixture first.'); return; }
    if (!isSoccerFixture(match)) { notify('Jackpot games can only be selected from Soccer fixtures.'); return; }
    const game = {
      teams: `${match.home_team || 'Home team'} vs ${match.away_team || 'Away team'}`,
      time: String(match.start_time || '').replace(' ', 'T').slice(0, 16), fixture: match,
    };
    editVersion.current += 1;
    const next = { ...stateRef.current, [type]: { ...stateRef.current[type], games: [...stateRef.current[type].games, game] } };
    setState(next);
    persist(next);
    notify('Fixture added to jackpot.');
  };

  const addLeagueFixture = (custom = false) => {
    const currentGames = stateRef.current.vyroLeague.gamesByLeague[leagueCategory] || [];
    if (currentGames.length >= 10) { notify('This league already has 10 fixtures.'); return; }
    let game;
    if (custom) game = { teams: '', time: '', fixture: createCustomFixture() };
    else {
      const match = visibleFixtureList.vyro[Number(fixtureSelection.vyro)];
      if (!match) { notify('Choose a fixture first.'); return; }
      game = {
        teams: `${match.home_team || 'Home team'} vs ${match.away_team || 'Away team'}`,
        time: String(match.start_time || '').replace(' ', 'T').slice(0, 16), fixture: match,
      };
    }
    editVersion.current += 1;
    const current = stateRef.current;
    const gamesByLeague = { ...current.vyroLeague.gamesByLeague, [leagueCategory]: [...(current.vyroLeague.gamesByLeague[leagueCategory] || []), game] };
    const next = { ...current, vyroLeague: { ...current.vyroLeague, gamesByLeague } };
    setState(next);
    persist(next);
    notify(custom ? 'Custom fixture added. Enter the teams and kickoff time.' : 'Fixture added to the selected Vyro League.');
  };

  const reviewWithdrawal = async (transactionId, status) => {
    if (!supabase || !adminReady || !adminUser) return;
    setWithdrawalBusy((current) => ({ ...current, [transactionId]: true }));
    try {
      const { error } = await supabase.rpc('review_withdrawal', { p_transaction_id: transactionId, p_status: status });
      if (error) throw error;
      notify(status === 'Completed' ? 'Withdrawal accepted.' : 'Withdrawal rejected and refunded.');
      await loadRecords();
    } catch (error) {
      console.error('Unable to review withdrawal:', error);
      notify(error.message || 'Unable to review the withdrawal.');
    } finally { setWithdrawalBusy((current) => ({ ...current, [transactionId]: false })); }
  };

  const reviewDepositClaim = async (claim, decision) => {
    if (!supabase || !adminReady || !adminUser) return;
    const values = depositReviewValues[claim.id] || {};
    const verifiedAmount = Number(values.amount);
    if (decision === 'Credit') {
      if (!Number.isFinite(verifiedAmount) || verifiedAmount <= 0) {
        notify('Enter the amount verified in M-Pesa before crediting.');
        return;
      }
      if (!window.confirm(`Confirm you verified receipt ${claim.receipt_code} and will credit ${formatMoney(verifiedAmount)} to ${profileMap.get(claim.user_id)?.email || claim.user_id}?`)) return;
    } else if (!window.confirm(`Reject deposit report ${claim.receipt_code}?`)) return;

    setDepositReviewBusy((current) => ({ ...current, [claim.id]: true }));
    try {
      const { error } = await supabase.rpc('review_deposit_reconciliation_claim', {
        p_claim_id: claim.id,
        p_decision: decision,
        p_verified_amount: decision === 'Credit' ? verifiedAmount : null,
        p_admin_note: values.note || null,
      });
      if (error) throw error;
      notify(decision === 'Credit' ? 'Verified deposit credited.' : 'Deposit report rejected.');
      await loadRecords();
    } catch (error) {
      console.error('Unable to review deposit report:', error);
      notify(error.message || 'Unable to review the deposit report.');
    } finally { setDepositReviewBusy((current) => ({ ...current, [claim.id]: false })); }
  };

  const settleBet = async (betId, status) => {
    if (!supabase || !adminReady || !adminUser) {
      console.log('Settlement blocked:', { supabase: !!supabase, adminReady, adminUser: !!adminUser });
      return;
    }
    if (!window.confirm(`Mark this bet as ${status}?`)) return;

    console.log('Settling bet:', { betId, status });
    try {
      const { data, error } = await supabase.rpc('admin_settle_bet', {
        p_bet_id: betId,
        p_status: status,
      });
      console.log('Settlement result:', { data, error });
      if (error) throw error;
      notify(`Bet marked as ${status}.`);
      await loadRecords();
    } catch (error) {
      console.error('Unable to settle bet:', error);
      console.error('Error details:', JSON.stringify(error, null, 2));
      notify(error.message || 'Unable to settle the bet.');
    }
  };

  const settleBetLeg = async (betId, legIndex, status) => {
    if (!supabase || !adminReady || !adminUser) return;
    if (!['Pending', 'Won', 'Lost'].includes(status)) return;
    if (!window.confirm(`Mark selection ${legIndex + 1} as ${status}?`)) return;
    try {
      const { error } = await supabase.rpc('admin_settle_bet_leg', {
        p_bet_id: betId,
        p_leg_index: legIndex,
        p_status: status,
        p_auto_finalize: false,  // Allow settling all legs for record-keeping
      });
      if (error) throw error;
      notify(`Selection ${legIndex + 1} updated to ${status}.`);
      await loadRecords();
    } catch (error) {
      console.error('Unable to settle bet leg:', error);
      notify(error.message || 'Unable to update the bet selection.');
    }
  };

  const manageUserAccount = async (profile, action) => {
    if (!supabase || !adminReady || !adminUser) return;
    if (action === 'delete' && Number(profile.balance) > 0) {
      notify('Resolve the remaining wallet balance before deleting this account.');
      return;
    }
    const identity = profile.full_name || profile.email || profile.user_id;
    const confirmation = action === 'delete'
      ? `Permanently delete ${identity}?\n\nThis also deletes their wallet balance, bets, transactions, and Jackpot records. This cannot be undone.`
      : action === 'deactivate'
        ? `Deactivate ${identity}?\n\nThey will be blocked from signing in and account actions. Their profile and history will be kept, and the account can be reactivated later.`
        : `Reactivate ${identity} and allow them to sign in again?`;
    if (!window.confirm(confirmation)) return;

    setUserActionBusy((current) => ({ ...current, [profile.user_id]: true }));
    try {
      const { data, error } = await supabase.functions.invoke('admin-manage-user-account', {
        body: { action, userId: profile.user_id },
      });
      if (error) {
        let message = error.message || 'Unable to manage user account.';
        if (error.context instanceof Response) {
          const payload = await error.context.clone().json().catch(() => null);
          if (payload?.error) message = payload.error;
        }
        throw new Error(message);
      }
      if (!data?.success) throw new Error(data?.error || 'Account management returned an invalid response.');
      notify(action === 'delete' ? 'User account and related history deleted.' : action === 'deactivate' ? 'User account deactivated.' : 'User account reactivated.');
      await loadRecords();
    } catch (error) {
      console.error(`Unable to ${action} user account:`, error);
      notify(error.message || 'Unable to manage user account.');
    } finally { setUserActionBusy((current) => ({ ...current, [profile.user_id]: false })); }
  };

  const refreshSportsFeed = async () => {
    setProvider((current) => ({ ...current, status: 'Checking…' }));
    try {
      const response = await fetch('/api/catalog');
      if (!response.ok) throw new Error('Feed unavailable');
      const payload = await response.json();
      const sports = payload?.sports || [];
      const count = sports.reduce((total, sport) => total + (sport.fixtureCount || 0), 0);
      setProvider({ status: 'Connected', sports: String(sports.length), fixtures: count.toLocaleString(), count: count.toLocaleString(), lastCheck: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) });
      notify('Sports feed refreshed.');
    } catch {
      setProvider((current) => ({ ...current, status: 'Unavailable' }));
      notify('Unable to reach the sports feed.');
    }
  };

  useEffect(() => { refreshSportsFeed(); }, []);

  const changeSection = (nextSection) => {
    setSection(nextSection);
    setSidebarOpen(false);
    if (['users', 'deposits', 'withdrawals', 'bets', 'settlements'].includes(nextSection)) loadRecords();
    if (nextSection === 'referrals') loadReferralData();
  };

  const saveJackpot = async (type) => {
    editVersion.current += 1;
    const title = type === 'daily' ? 'Daily jackpot saved.' : 'Weekly jackpot saved.';
    persist();
    if (!adminReady) {
      try {
        const ready = await authAttempt.current;
        if (!ready) return;
      } catch { return; }
    }
    await publishChanges(stateRef.current, title);
  };

  const saveAll = async () => {
    persist();
    if (!adminReady) {
      try {
        const ready = await authAttempt.current;
        if (!ready) return;
      } catch { return; }
    }
    await publishChanges(stateRef.current, 'Admin changes saved.');
  };

  const revenue = useMemo(() => {
    const stakes = records.bets.filter((bet) => bet.status === 'Won' || bet.status === 'Lost')
      .reduce((sum, bet) => sum + Number(bet.stake || 0), 0);
    const winnings = records.transactions.filter((item) => item.type === 'Winnings' && item.status === 'Completed')
      .reduce((sum, item) => sum + Number(item.amount || 0), 0);
    return formatMoney(stakes - winnings);
  }, [records]);

  const matchingUsers = useMemo(() => {
    const query = userSearch.trim().toLowerCase();
    return records.profiles.filter((profile) => !query
      || String(profile.email || '').toLowerCase().includes(query)
      || String(profile.full_name || '').toLowerCase().includes(query));
  }, [records.profiles, userSearch]);
  const userPage = pageOf(matchingUsers, pages.users);
  const deposits = records.transactions.filter((item) => item.type === 'Deposit');
  const depositReportPage = pageOf(records.depositClaims, pages.depositReports);
  const withdrawals = records.transactions.filter((item) => item.type === 'Withdrawal');
  const depositPage = pageOf(deposits, pages.deposits);
  const withdrawalPage = pageOf(withdrawals, pages.withdrawals);
  const matchingBets = records.bets.filter((bet) => betCategory === 'All' || (bet.category || 'Sportsbook') === betCategory);
  const betsPage = pageOf(matchingBets, pages.bets);
  const matchingReferralRecords = referralRecords.filter((referral) => referralFilter === 'all'
    || (referralFilter === 'ineligible' ? Boolean(referral.eligibility_reason) : referral.status === referralFilter));
  const referralPage = pageOf(matchingReferralRecords, pages.referrals);
  const referralAwardPage = pageOf(referralAwards, pages.referralAwards);
  const brandingLeaguePage = pageOf(state.branding?.leagues || [], pages.brandingLeagues);
  const brandingTeamPage = pageOf(state.branding?.teams || [], pages.brandingTeams);
  const profileMap = useMemo(() => new Map(records.profiles.map((profile) => [profile.user_id, profile])), [records.profiles]);
  const userManagementSchemaReady = records.profiles.every((profile) => typeof profile.is_active === 'boolean');
  const totalAmount = (items) => items.reduce((sum, item) => sum + Number(item.amount || 0), 0);

  const userRows = userPage.items.map((profile) => <tr key={profile.user_id}>
    <td>{profile.full_name || 'Unnamed user'}</td><td>{profile.email || '—'}</td><td>{profile.phone || '—'}</td>
    <td>{formatMoney(profile.balance)}</td><td>{profile.is_admin ? 'Admin' : 'User'}</td>
    <td><span className={`admin-table__status${profile.is_active === false ? ' is-inactive' : profile.is_active === true ? ' is-active' : ''}`}>{profile.is_active === false ? 'Deactivated' : profile.is_active === true ? 'Active' : 'Setup required'}</span></td>
    <td>{formatDate(profile.updated_at)}</td>
    <td className="admin-table__actions">
      {(() => {
        const protectedUser = profile.is_admin || profile.user_id === adminUser?.id;
        const busy = Boolean(userActionBusy[profile.user_id]);
        const hasBalance = Number(profile.balance) > 0;
        const setupMissing = typeof profile.is_active !== 'boolean';
        return <>
          <button className="admin-button admin-button--quiet admin-table__action" type="button" disabled={busy || protectedUser || setupMissing} title={setupMissing ? 'Apply the account-management SQL migration first.' : protectedUser ? 'Admin accounts are protected.' : ''} onClick={() => manageUserAccount(profile, profile.is_active === false ? 'reactivate' : 'deactivate')}>{busy ? 'Working…' : profile.is_active === false ? 'Reactivate' : 'Deactivate'}</button>{' '}
          <button className="admin-button admin-button--danger admin-table__action" type="button" disabled={busy || protectedUser || setupMissing || hasBalance} title={setupMissing ? 'Apply the account-management SQL migration first.' : hasBalance ? 'Resolve the remaining balance before deleting.' : protectedUser ? 'Admin accounts are protected.' : 'Permanently delete the account and related history.'} onClick={() => manageUserAccount(profile, 'delete')}>Delete</button>
        </>;
      })()}
    </td>
  </tr>);
  const transactionRows = (items, isDeposit) => pageOf(items, pages[isDeposit ? 'deposits' : 'withdrawals']).items.map((item) => {
    const profile = profileMap.get(item.user_id);
    return <tr key={item.id}>
      <td>{formatDate(item.created_at)}</td><td>{profile?.email || profile?.full_name || item.user_id}</td>
      <td>{item.method || '—'}</td><td>{item.phone_number || '—'}</td><td>{formatMoney(item.amount)}</td>
      <td><span className="admin-table__status">{item.status || '—'}</span></td>
      {!isDeposit && <td className="admin-table__actions">{item.status === 'Pending'
        ? <><button className="admin-button admin-button--primary admin-table__action" type="button" disabled={withdrawalBusy[item.id]} onClick={() => reviewWithdrawal(item.id, 'Completed')}>Accept</button>{' '}
          <button className="admin-button admin-button--quiet admin-table__action" type="button" disabled={withdrawalBusy[item.id]} onClick={() => reviewWithdrawal(item.id, 'Rejected')}>Reject</button></>
        : '—'}</td>}
    </tr>;
  });
  const depositReportRows = depositReportPage.items.map((claim) => {
    const profile = profileMap.get(claim.user_id);
    const reviewValues = depositReviewValues[claim.id] || {};
    const busy = Boolean(depositReviewBusy[claim.id]);
    return <tr key={claim.id}>
      <td>{formatDate(claim.created_at)}</td>
      <td>{profile?.email || profile?.full_name || claim.user_id}<small>{profile?.phone || claim.phone_number}</small></td>
      <td><strong className="admin-receipt-code">{claim.receipt_code}</strong></td>
      <td>{claim.phone_number || '—'}</td>
      <td>{formatMoney(claim.amount)}</td>
      <td>{claim.transaction_id ? `Request #${claim.transaction_id}` : 'Offline / no request'}</td>
      <td><span className={`admin-table__status${claim.status === 'Credited' ? ' is-active' : claim.status === 'Rejected' ? ' is-inactive' : ''}`}>{claim.status}</span>
        {claim.verified_amount != null && <small>Verified: {formatMoney(claim.verified_amount)}</small>}
        {claim.admin_note && <small>{claim.admin_note}</small>}
      </td>
      <td className="admin-table__actions">{claim.status === 'Pending review' ? <>
        <label className="admin-deposit-review-field">Verified amount (KSh)
          <input className="admin-deposit-amount" type="number" min="0.01" step="0.01" required value={reviewValues.amount ?? ''} onChange={(event) => setDepositReviewValues((current) => ({ ...current, [claim.id]: { ...current[claim.id], amount: event.target.value } }))} />
        </label>
        <label className="admin-deposit-review-field">Review note
          <input className="admin-deposit-note" type="text" maxLength="1000" value={reviewValues.note ?? ''} onChange={(event) => setDepositReviewValues((current) => ({ ...current, [claim.id]: { ...current[claim.id], note: event.target.value } }))} />
        </label>
        <button className="admin-button admin-button--primary admin-table__action" type="button" disabled={busy} onClick={() => reviewDepositClaim(claim, 'Credit')}>{busy ? 'Working…' : 'Verify & credit'}</button>{' '}
        <button className="admin-button admin-button--danger admin-table__action" type="button" disabled={busy} onClick={() => reviewDepositClaim(claim, 'Reject')}>Reject</button>
      </> : '—'}</td>
    </tr>;
  });
  const betRows = betsPage.items.map((bet) => {
    const profile = profileMap.get(bet.user_id);
    const legs = getBetLegs(bet);
    const wonLegs = legs.filter((leg) => leg.status === 'Won').length;
    const lostLegs = legs.filter((leg) => leg.status === 'Lost').length;
    const resolvedLegs = wonLegs + lostLegs;
    const legProgress = legs.length > 1 ? `${wonLegs}/${legs.length} won${lostLegs ? ` · ${lostLegs} lost` : ''}` : '';
    const firstLeg = legs[0] || {};
    const firstFixture = firstLeg.home_team && firstLeg.away_team
      ? `${firstLeg.home_team} vs ${firstLeg.away_team}`
      : firstLeg.fixture || firstLeg.match || bet.market || '—';
    const firstSelection = firstLeg.selection || firstLeg.outcome_name || bet.selection || '—';
    const remaining = legs.length - 1;
    return <tr key={bet.id}><td>#{bet.id}</td><td>{formatDate(bet.created_at)}</td><td>{profile?.email || profile?.full_name || bet.user_id}</td>
      <td>{bet.category || 'Sportsbook'}</td>
      <td className="admin-bet-market"><span className="admin-bet-summary" title={String(bet.market || '')}>{firstFixture}{remaining > 0 ? ` + ${remaining} more` : ''}</span>
        <details className="admin-bet-details"><summary>View {legs.length === 1 ? 'details' : `${legs.length} picks`}</summary><div className="admin-bet-details__list">
          {legs.map((leg, index) => {
            const fixture = leg.home_team && leg.away_team ? `${leg.home_team} vs ${leg.away_team}` : leg.fixture || leg.match || `Selection ${index + 1}`;
            const selection = leg.selection || leg.outcome_name || 'Selection unavailable';
            const odds = Number(leg.odds);
            const legStatus = ['Pending', 'Won', 'Lost'].includes(leg.status) ? leg.status : 'Pending';
            return <article className={`admin-bet-leg admin-bet-leg--${legStatus.toLowerCase()}`} key={`${bet.id}:${index}`}>
              <span className="admin-bet-leg__number">{index + 1}</span>
              <div className="admin-bet-leg__fixture"><strong>{fixture}</strong><span>{leg.market || 'Market'}{leg.market_specifiers ? ` · ${leg.market_specifiers}` : ''}</span><small className="admin-bet-leg__diagnostic">Match ID: {leg.match_id || leg.matchId || leg.parent_match_id || leg.game_id || 'missing'} · Sport: {leg.sport_id || leg.sportId || 'missing'}</small></div>
              <div className="admin-bet-leg__outcome"><strong className="admin-bet-leg__selection">{selection}{Number.isFinite(odds) && odds > 0 ? ` @ ${odds.toFixed(2)}` : ''}</strong><select value={legStatus} disabled={bet.status !== 'Pending'} aria-label={`Selection ${index + 1} status`} onChange={(event) => settleBetLeg(bet.id, index, event.target.value)}><option value="Pending">Pending</option><option value="Won">Won</option><option value="Lost">Lost</option></select></div>
            </article>;
          })}
        </div></details>
      </td><td className="admin-bet-selection"><span className="admin-bet-summary" title={String(bet.selection || '')}>{firstSelection}{remaining > 0 ? ` + ${remaining} more` : ''}</span>{legProgress && <small className={`admin-bet-progress${resolvedLegs === legs.length ? ' is-complete' : ''}`}>{legProgress}</small>}</td>
      <td>{formatMoney(bet.stake)}{Number(bet.bonus_stake) > 0 && <small className="admin-bet-bonus">Bonus-funded {formatMoney(bet.bonus_stake)}</small>}</td><td><span className="admin-table__status">{bet.status || '—'}</span></td><td className="admin-table__actions">{bet.status === 'Pending' && legs.length === 1 && <><button className="admin-button admin-button--small admin-button--success" type="button" onClick={() => settleBet(bet.id, 'Won')}>Mark Won</button><button className="admin-button admin-button--small admin-button--danger" type="button" onClick={() => settleBet(bet.id, 'Lost')}>Mark Lost</button></>}{bet.status === 'Pending' && legs.length > 1 && <small className="admin-settlement-hint">Settle each pick above</small>}</td></tr>;
  });
  const referralRows = referralPage.items.map((referral) => {
    const referrer = profileMap.get(referral.referrer_id);
    const referred = profileMap.get(referral.referred_user_id);
    const ineligible = Boolean(referral.eligibility_reason);
    const status = ineligible ? 'Ineligible' : referral.status === 'verified' ? 'Verified' : 'Pending';
    const statusClass = ineligible ? 'is-inactive' : referral.status === 'verified' ? 'is-active' : '';
    const reason = referral.eligibility_reason === 'duplicate_phone'
      ? 'Phone already registered'
      : referral.eligibility_reason === 'invalid_phone' ? 'Invalid or missing phone' : '—';
    return <tr key={referral.id}>
      <td>{formatReferralDate(referral.created_at)}</td>
      <td>{referrer?.full_name || referrer?.email || referral.referrer_id}<small>{referrer?.email || ''}</small></td>
      <td>{referred?.full_name || referred?.email || referral.referred_user_id}<small>{referred?.email || ''}</small></td>
      <td>{referral.referral_code}</td>
      <td><span className={`admin-table__status ${statusClass}`.trim()}>{status}</span><small>{reason}</small></td>
      <td>{referral.verified_at ? formatReferralDate(referral.verified_at) : '—'}</td>
      <td>{ineligible ? '—' : formatMoney(referral.reward_amount)}</td>
    </tr>;
  });
  const referralAwardRows = referralAwardPage.items.map((award) => {
    const winner = profileMap.get(award.user_id);
    return <tr key={award.id}>
      <td>{award.week_start} EAT</td>
      <td>#{award.rank}</td>
      <td>{winner?.full_name || winner?.email || award.user_id}<small>{winner?.email || ''}</small></td>
      <td>{award.referral_count}</td>
      <td>{formatMoney(award.prize_amount)}</td>
      <td>{formatReferralDate(award.awarded_at)}</td>
    </tr>;
  });

  const renderJackpot = (type) => {
    const item = state[type];
    return <article className="admin-card jackpot-editor" hidden={jackpotTab !== type} key={type}>
      <CardHeading eyebrow={`${type.toUpperCase()} JACKPOT ROUND`} title={`${type === 'daily' ? 'Daily' : 'Weekly'} jackpot`}>
        <span className="admin-pill">{type === 'daily' ? 'KSh 100,000' : 'KSh 500,000'}</span>
      </CardHeading>
      <div className="admin-form admin-form--inline">
        <label>Winning amount<input value={item.prize} onChange={(e) => setPart(type, 'prize', e.target.value)} /></label>
        <label>Bonus starts at<input type="number" min="1" value={item.bonus} onChange={(e) => setPart(type, 'bonus', e.target.value)} /></label>
        <label>Stake per entry<input value={item.stake} onChange={(e) => setPart(type, 'stake', e.target.value)} /></label>
        <label>First game time<input type="datetime-local" value={item.time} onChange={(e) => setPart(type, 'time', e.target.value)} /></label>
      </div>
      <div className="admin-fixture-picker">
        <label htmlFor={`${type}-fixture-select`}>Add Soccer fixtures from a selected date</label>
        <input type="date" aria-label={`${type} jackpot fixture date`} value={fixtureDates[type]} onChange={(e) => setFixtureDates((current) => ({ ...current, [type]: e.target.value }))} />
        <select id={`${type}-fixture-select`} value={fixtureSelection[type]} disabled={fixtureBusy[type]} onChange={(e) => setFixtureSelection((current) => ({ ...current, [type]: e.target.value }))}>
          <option value="">{fixtureBusy[type] ? 'Loading fixtures…' : visibleFixtureList[type].length ? 'Choose a fixture' : 'Load Soccer fixtures first'}</option>
          {visibleFixtureList[type].map((match, index) => <option key={`${match.id || index}`} value={index}>{fixtureLabel(match)}</option>)}
        </select>
        <button className="admin-button admin-button--quiet" type="button" disabled={fixtureBusy[type]} onClick={() => loadFixtures(type, '', true, fixtureDates[type])}>Load Soccer fixtures</button>
        <button className="admin-button admin-button--primary" type="button" onClick={() => addJackpotFixture(type)}>Add selected fixture</button>
      </div>
      <div className="admin-games-heading"><strong>Selected games</strong><button className="admin-button admin-button--quiet" type="button" onClick={() => {
        editVersion.current += 1; setState((current) => ({ ...current, [type]: { ...current[type], games: [...current[type].games, { teams: '', time: '' }] } }));
      }}>+ Add game</button></div>
      <AdminGameList games={item.games} label="Game" onChange={(index, game) => setGame(type, index, game)} onRemove={(index) => removeGame(type, index)} />
      <button className="admin-button admin-button--primary" type="button" disabled={saveBusy} onClick={() => saveJackpot(type)}>Save {type} jackpot</button>
    </article>;
  };

  return <>
    <dialog className="admin-auth-modal" ref={authDialog} aria-labelledby="admin-auth-title" onCancel={(event) => event.preventDefault()}>
      <form className="admin-auth-card" onSubmit={signIn}>
        <img className="admin-brand__logo admin-brand__logo--auth" src="/vyrobet-logo.png" alt="Vyrobet" />
        <span className="admin-eyebrow">SUPABASE ADMIN</span><h2 id="admin-auth-title">Admin sign in</h2>
        <p>Sign in with an account marked as admin in Supabase.</p>
        <label htmlFor="admin-auth-email">Email address</label>
        <input id="admin-auth-email" type="email" autoComplete="email" required value={authEmail} onChange={(e) => setAuthEmail(e.target.value)} />
        <label htmlFor="admin-auth-password">Password</label>
        <input id="admin-auth-password" type="password" autoComplete="current-password" required value={authPassword} onChange={(e) => setAuthPassword(e.target.value)} />
        <button className="admin-button admin-button--primary" type="submit" disabled={authBusy}>{authBusy ? 'Signing in…' : 'Sign in to admin'}</button>
        <span id="admin-auth-status" role="status" aria-live="polite">{authStatus}</span>
      </form>
    </dialog>

    <aside className={`admin-sidebar${sidebarOpen ? ' is-open' : ''}`}>
      <a className="admin-brand" href="/admin" aria-label="Vyrobet admin home"><img className="admin-brand__logo" src="/vyrobet-logo.png" alt="" /><span className="admin-brand__label">ADMIN</span></a>
      <nav className="admin-nav" aria-label="Admin navigation">
        {NAV_ITEMS.map(([id, icon, title]) => <button key={id} className={`admin-nav__item${section === id ? ' is-active' : ''}`} type="button" aria-current={section === id ? 'page' : undefined} onClick={() => changeSection(id)}><span>{icon}</span>{title}</button>)}
      </nav>
      <div className="admin-sidebar__footer"><span className="status-dot" /><div><strong>Supabase admin</strong><small>{adminReady ? 'Connected to project data' : 'Admin session required'}</small></div></div>
    </aside>

    <main className="admin-main">
      <header className="admin-header">
        <button className="admin-menu" type="button" aria-label="Open admin navigation" aria-expanded={sidebarOpen} onClick={() => setSidebarOpen((open) => !open)}>☰</button>
        <div><p className="admin-eyebrow">VYROBET CONTROL PANEL</p><h1>{NAV_ITEMS.find(([id]) => id === section)?.[2] || 'Overview'}</h1></div>
        <div className="admin-header__actions"><a className="admin-button admin-button--quiet" href="/" target="_blank" rel="noopener">View site ↗</a>
          <button className="admin-button admin-button--primary" type="button" disabled={saveBusy} onClick={saveAll}>{saveBusy ? 'Saving…' : 'Save changes'}</button></div>
      </header>

      {section === 'overview' && <section className="admin-section">
        <div className="admin-welcome"><div><p className="admin-eyebrow">SYSTEM STATUS</p><h2>Welcome back, Admin</h2><p>Manage feeds, fixtures, jackpots, and public-site content from one place.</p></div><span className="admin-status"><span className="status-dot" /> All systems operational</span></div>
        <div className="admin-metrics">
          <Metric icon="◉" label="Sports feed" value={provider.count} detail="Upcoming fixtures" />
          <Metric icon="★" label="Jackpot rounds" value="2" detail="Daily and weekly" />
          <Metric icon="◆" label="Vyro leagues" value="5" detail="Custom feed slots" />
          <Metric icon="♠" label="Casino providers" value="0" detail="Integration pending" />
          <Metric icon="K" label="GRA revenue" value={revenue} detail="All time · settled stakes less winnings" />
        </div>
        <div className="admin-grid">
          <article className="admin-card"><CardHeading eyebrow="QUICK ACTIONS" title="Common admin tasks" /><div className="admin-actions-grid">
            {[['sports', '↻', 'Refresh sports feed', 'Check the live provider catalog'], ['jackpots', '★', 'Edit jackpot games', 'Select the next round fixtures'], ['vyro-league', '◆', 'Update Vyro League', 'Manage custom league content'], ['promotions', '◇', 'Manage promotions', 'Edit public promotion cards']].map(([target, icon, title, detail]) =>
              <button key={target} type="button" onClick={() => changeSection(target)}><span>{icon}</span><strong>{title}</strong><small>{detail}</small></button>)}
          </div></article>
          <article className="admin-card"><CardHeading eyebrow="ACTIVITY" title="Recent changes" /><div className="admin-activity">
            <p><span>◆</span><strong>Vyro League feed</strong><small>Custom feed is ready for admin content</small></p>
            <p><span>★</span><strong>Jackpot details</strong><small>Daily and weekly rules configured</small></p>
            <p><span>◉</span><strong>Sports provider</strong><small>Odibets fixture feed connected</small></p>
          </div></article>
        </div>
      </section>}

      {section === 'referrals' && <section className="admin-section">
        <SectionHeading eyebrow="REWARDS OVERSIGHT" title="Referral report" detail="Read-only view of referral eligibility and settled weekly prizes. Invitee contact details are limited to this admin view.">
          <button className="admin-button admin-button--quiet" type="button" disabled={referralDataLoading} onClick={loadReferralData}>{referralDataLoading ? 'Refreshing…' : 'Refresh report'}</button>
        </SectionHeading>
        <div className="admin-metrics">
          <Metric icon="♧" label="Referral records" value={referralRecords.length.toLocaleString()} detail="All recorded invites" />
          <Metric icon="✓" label="Verified" value={referralRecords.filter((item) => item.status === 'verified' && !item.eligibility_reason).length.toLocaleString()} detail="Eligible signups" />
          <Metric icon="!" label="Not eligible" value={referralRecords.filter((item) => Boolean(item.eligibility_reason)).length.toLocaleString()} detail="Includes duplicate phones" />
          <Metric icon="K" label="Weekly prizes" value={formatMoney(referralAwards.reduce((sum, item) => sum + Number(item.prize_amount || 0), 0))} detail={`${referralAwards.length} awards recorded`} />
        </div>
        {referralDataError && <p className="admin-error" role="alert">{referralDataError}</p>}
        <div className="admin-card">
          <CardHeading eyebrow="REFERRAL ELIGIBILITY" title={`${matchingReferralRecords.length.toLocaleString()} referrals`}>
            <select className="admin-search" aria-label="Filter referrals by status" value={referralFilter} onChange={(event) => { setReferralFilter(event.target.value); setPages((current) => ({ ...current, referrals: 1 })); }}>
              <option value="all">All statuses</option><option value="pending">Pending</option><option value="verified">Verified</option><option value="ineligible">Ineligible</option>
            </select>
          </CardHeading>
          <DataTable tableClassName="admin-table--referrals" headers={['Joined', 'Referrer', 'Referred account', 'Code', 'Eligibility', 'Verified', 'Reward']} empty={referralDataLoading ? 'Loading referral records…' : referralDataError ? 'Referral report is unavailable.' : 'No referral records.'}>{referralRows}</DataTable>
          <Pagination page={referralPage} label="Referral report pages" onChange={(referrals) => setPages((current) => ({ ...current, referrals }))} />
        </div>
        <div className="admin-card">
          <CardHeading eyebrow="WEEKLY SETTLEMENT HISTORY" title="Top-three prize awards" />
          <DataTable headers={['Week starting', 'Rank', 'Winner', 'Verified referrals', 'Prize', 'Awarded']} empty={referralDataLoading ? 'Loading weekly awards…' : referralDataError ? 'Weekly award report is unavailable.' : 'No weekly prizes have been awarded yet.'}>{referralAwardRows}</DataTable>
          <Pagination page={referralAwardPage} label="Weekly prize pages" onChange={(referralAwardsPage) => setPages((current) => ({ ...current, referralAwards: referralAwardsPage }))} />
        </div>
      </section>}

      {section === 'users' && <section className="admin-section">
        <SectionHeading eyebrow="CUSTOMER DATABASE" title="Users" detail={userManagementSchemaReady ? 'Manage user access and deletion requests. Permanent deletion also removes wallet and bet history.' : 'Apply the account-management SQL migration and deploy its Edge Function before using account controls.'}><button className="admin-button admin-button--primary" type="button" disabled={recordsLoading} onClick={loadRecords}>Refresh users</button></SectionHeading>
        <div className="admin-card"><CardHeading eyebrow="REGISTERED USERS" title={`${matchingUsers.length} users`}><input className="admin-search" type="search" placeholder="Search email or name" aria-label="Search users" value={userSearch} onChange={(e) => { setUserSearch(e.target.value); setPages((p) => ({ ...p, users: 1 })); }} /></CardHeading>
          <DataTable headers={['User', 'Email', 'Phone', 'Balance', 'Role', 'Status', 'Updated', 'Actions']} empty={recordsLoading ? 'Loading users…' : userSearch ? 'No matching users.' : 'No registered users.'}>{userRows}</DataTable>
          <Pagination page={userPage} label="User pages" onChange={(users) => setPages((p) => ({ ...p, users }))} /></div>
      </section>}

      {section === 'deposits' && <section className="admin-section">
        <SectionHeading eyebrow="MONEY MOVEMENT" title="Deposits" detail="Verify customer-submitted M-Pesa receipts in Safaricom before manually crediting a wallet."><button className="admin-button admin-button--primary" type="button" disabled={recordsLoading} onClick={loadRecords}>Refresh deposits</button></SectionHeading>
        <div className="admin-metrics admin-metrics--compact"><Metric icon="↓" label="Total deposits" value={formatMoney(totalAmount(deposits.filter((item) => item.status === 'Completed')))} detail="Completed deposits" /><Metric icon="#" label="Deposit records" value={deposits.length} detail="All deposit entries" /></div>
        <div className="admin-card"><CardHeading eyebrow="MANUAL RECONCILIATION" title={`${records.depositClaims.filter((claim) => claim.status === 'Pending review').length} reports awaiting review`} /><DataTable tableClassName="admin-table--deposit-reports" headers={['Submitted', 'User', 'M-Pesa code', 'Phone', 'Claimed amount', 'Deposit request', 'Review status', 'Admin action']} empty={recordsLoading ? 'Loading receipt reports…' : 'No receipt reports submitted.'}>{depositReportRows}</DataTable><Pagination page={depositReportPage} label="Deposit report pages" onChange={(depositReports) => setPages((p) => ({ ...p, depositReports }))} /></div>
        <div className="admin-card"><CardHeading eyebrow="DEPOSIT HISTORY" title="All deposits" /><DataTable headers={['Date', 'User', 'Method', 'Phone', 'Amount', 'Status']} empty={recordsLoading ? 'Loading deposits…' : 'No deposit records.'}>{transactionRows(deposits, true)}</DataTable><Pagination page={depositPage} label="Deposit pages" onChange={(depositsPage) => setPages((p) => ({ ...p, deposits: depositsPage }))} /></div>
      </section>}

      {section === 'withdrawals' && <section className="admin-section">
        <SectionHeading eyebrow="MONEY MOVEMENT" title="Withdrawals" detail="Withdrawal requests recorded in Supabase."><button className="admin-button admin-button--primary" type="button" disabled={recordsLoading} onClick={loadRecords}>Refresh withdrawals</button></SectionHeading>
        <div className="admin-metrics admin-metrics--compact"><Metric icon="↑" label="Total withdrawals" value={formatMoney(totalAmount(withdrawals))} detail="Recorded requests" /><Metric icon="#" label="Withdrawal records" value={withdrawals.length} detail="All withdrawal entries" /></div>
        <div className="admin-card"><CardHeading eyebrow="WITHDRAWAL HISTORY" title="All withdrawals" /><DataTable headers={['Date', 'User', 'Method', 'Phone', 'Amount', 'Status', 'Action']} columns={7} empty={recordsLoading ? 'Loading withdrawals…' : 'No withdrawal records.'}>{transactionRows(withdrawals, false)}</DataTable><Pagination page={withdrawalPage} label="Withdrawal pages" onChange={(withdrawalsPage) => setPages((p) => ({ ...p, withdrawals: withdrawalsPage }))} /></div>
      </section>}

      {section === 'bets' && <section className="admin-section">
        <SectionHeading eyebrow="BETTING ACTIVITY" title="Bets placed" detail="Review bets by sportsbook, virtuals, SRL, and jackpot category."><button className="admin-button admin-button--primary" type="button" disabled={recordsLoading} onClick={loadRecords}>Refresh bets</button></SectionHeading>
        <div className="admin-tabs" role="tablist">{BET_CATEGORIES.map((category) => <button key={category} className={betCategory === category ? 'is-active' : ''} type="button" role="tab" aria-selected={betCategory === category} onClick={() => { setBetCategory(category); setPages((p) => ({ ...p, bets: 1 })); }}>{category === 'All' ? 'All bets' : category}</button>)}</div>
        <div className="admin-metrics admin-metrics--compact"><Metric icon="▤" label="Matching bets" value={matchingBets.length} detail="Current category" /><Metric icon="K" label="Total stake" value={formatMoney(matchingBets.reduce((sum, bet) => sum + Number(bet.stake || 0), 0))} detail="Filtered bets" /></div>
        <div className="admin-card"><CardHeading eyebrow="PLACED BETS" title={betCategory === 'All' ? 'All bets' : `${betCategory} bets`} /><DataTable tableClassName="admin-table--bets" headers={['Bet ID', 'Date', 'User', 'Category', 'Market', 'Selection', 'Stake', 'Status', 'Actions']} empty={recordsLoading ? 'Loading bets…' : `No ${betCategory === 'All' ? '' : `${betCategory} `}bets placed.`}>{betRows}</DataTable><Pagination page={betsPage} label="Bet pages" onChange={(bets) => setPages((p) => ({ ...p, bets }))} /></div>
      </section>}

      {section === 'settlements' && <section className="admin-section">
        {(() => {
          const pending = records.bets.filter((bet) => bet.status === 'Pending');
          const won = records.bets.filter((bet) => bet.status === 'Won');
          const lost = records.bets.filter((bet) => bet.status === 'Lost');
          const recent = [...records.bets].sort((a, b) => new Date(b.settled_at || b.created_at || 0) - new Date(a.settled_at || a.created_at || 0)).slice(0, 20);
          return <><SectionHeading eyebrow="SETTLEMENT OPERATIONS" title="Settlement dashboard" detail="Monitor open bets and recently settled outcomes. Refresh before investigating a delayed result."><button className="admin-button admin-button--primary" type="button" disabled={recordsLoading} onClick={loadRecords}>Refresh settlements</button></SectionHeading>
            <div className="admin-metrics"><Metric icon="…" label="Pending" value={pending.length} detail="Awaiting settlement" /><Metric icon="✓" label="Won" value={won.length} detail="Settled winners" /><Metric icon="×" label="Lost" value={lost.length} detail="Settled losers" /><Metric icon="!" label="Needs review" value={pending.filter((bet) => new Date(bet.created_at || 0) < new Date(Date.now() - 24 * 60 * 60 * 1000)).length} detail="Pending over 24 hours" /></div>
            <div className="admin-card"><CardHeading eyebrow="RECENT SETTLEMENTS" title="Latest bet statuses" /><DataTable headers={['Bet ID', 'Created', 'Category', 'Stake', 'Status', 'Settled']} empty={recordsLoading ? 'Loading settlement data…' : 'No bets found.'}>{recent.map((bet) => <tr key={bet.id}><td>#{bet.id}</td><td>{formatDate(bet.created_at)}</td><td>{bet.category || 'Sportsbook'}</td><td>{formatMoney(bet.stake)}</td><td><span className={`admin-pill admin-pill--${String(bet.status || '').toLowerCase()}`}>{bet.status || 'Unknown'}</span></td><td>{formatDate(bet.settled_at)}</td></tr>)}</DataTable></div>
          </>;
        })()}
      </section>}

      {section === 'sports' && <section className="admin-section">
        <SectionHeading eyebrow="FIXTURE DATA" title="Sports feed" detail="Monitor the Odibets feed and choose which sports appear in the public sports list."><button className="admin-button admin-button--primary" type="button" onClick={refreshSportsFeed}>Refresh feed</button></SectionHeading>
        <article className="admin-card admin-result-lookup">
          <CardHeading eyebrow="RESULT DIAGNOSTICS" title="Search by game ID" />
          <p className="admin-card__intro">Check the live provider feed and the stored full-time result archive for one exact match ID.</p>
          <form className="admin-result-lookup__form" onSubmit={(event) => { event.preventDefault(); lookupResultByGameId(); }}>
            <input className="admin-search" type="search" inputMode="numeric" placeholder="Enter game ID" aria-label="Game ID" value={resultLookupId} onChange={(event) => setResultLookupId(event.target.value)} />
            <button className="admin-button admin-button--primary" type="submit" disabled={resultLookupBusy}>{resultLookupBusy ? 'Searching…' : 'Search result'}</button>
          </form>
          <p className="admin-result-lookup__status" role="status" aria-live="polite">{resultLookupStatus}</p>
          {resultLookup && <div className="admin-result-lookup__result">
            <div><span>Source</span><strong>{resultLookup.source}</strong></div>
            <div><span>Fixture</span><strong>{resultLookup.match.fixtureName || `${resultLookup.match.home_team || resultLookup.match.homeTeam || 'Home'} vs ${resultLookup.match.away_team || resultLookup.match.awayTeam || 'Away'}`}</strong></div>
            <div><span>Score</span><strong>{adminResultScore(resultLookup.match)}</strong></div>
            <div><span>Status</span><strong>{adminResultStatus(resultLookup.match)}</strong></div>
            <div><span>Game ID</span><strong>{adminResultId(resultLookup.match)}</strong></div>
            <div><span>Sport ID</span><strong>{resultLookup.match.sport_id || resultLookup.match.sportId || '—'}</strong></div>
            <div><span>Start time</span><strong>{formatDate(resultLookup.match.start_time || resultLookup.match.startTime)}</strong></div>
          </div>}
        </article>
        <div className="admin-grid admin-grid--two">
          <article className="admin-card"><CardHeading eyebrow="PROVIDER" title="Odibets API"><span className={`admin-pill${provider.status === 'Unavailable' ? ' admin-pill--muted' : ''}`}>{provider.status}</span></CardHeading>
            <dl className="admin-detail-list"><div><dt>Endpoint</dt><dd>/api/catalog</dd></div><div><dt>Sports available</dt><dd>{provider.sports}</dd></div><div><dt>Upcoming fixtures</dt><dd>{provider.fixtures}</dd></div><div><dt>Last check</dt><dd>{provider.lastCheck}</dd></div></dl>
          </article>
          <article className="admin-card"><CardHeading eyebrow="PUBLIC MENU" title="Visible sports" /><div className="admin-check-grid">
            {DEFAULT_SPORTS.map(([key, title]) => <label key={key}><input type="checkbox" checked={state.visibleSports.includes(key)} onChange={(event) => setState((current) => ({ ...current, visibleSports: event.target.checked ? [...current.visibleSports, key] : current.visibleSports.filter((sport) => sport !== key) }))} /><span>{title}</span></label>)}
          </div></article>
        </div>
      </section>}

      {section === 'branding' && <section className="admin-section">
        <SectionHeading eyebrow="SPORTS CATALOGUE" title="League and team branding" detail="Save provider IDs, display names, and logo URLs used on public fixture cards. Use the exact IDs returned by the sports feed."><button className="admin-button admin-button--primary" type="button" disabled={saveBusy} onClick={() => saveSection('Sports branding saved.')}>Save branding</button></SectionHeading>
        <div className="admin-grid admin-grid--two">
          <article className="admin-card">
            <CardHeading eyebrow="TOP LEAGUES" title="League logos"><button className="admin-button admin-button--quiet" type="button" onClick={() => addBrandingItem('leagues')}>+ Add league</button></CardHeading>
            <p className="admin-card__intro">The league ID should match the provider competition/league ID.</p>
            {brandingLeaguePage.items.map((item, index) => { const absoluteIndex = (brandingLeaguePage.currentPage - 1) * PAGE_SIZE + index; return <div className="admin-branding-row" key={`league-${absoluteIndex}`}>
              <input aria-label={`League ${absoluteIndex + 1} provider ID`} placeholder="Provider league ID" value={item.provider_id || ''} onChange={(event) => setBrandingItem('leagues', absoluteIndex, 'provider_id', event.target.value)} />
              <input aria-label={`League ${absoluteIndex + 1} name`} placeholder="League name" value={item.name || ''} onChange={(event) => setBrandingItem('leagues', absoluteIndex, 'name', event.target.value)} />
              <input aria-label={`League ${absoluteIndex + 1} logo URL`} type="url" placeholder="https://…/league-logo.png" value={item.logo_url || ''} onChange={(event) => setBrandingItem('leagues', absoluteIndex, 'logo_url', event.target.value)} />
              <button type="button" className="admin-button admin-button--danger admin-button--small" onClick={() => removeBrandingItem('leagues', absoluteIndex)}>Remove</button>
            </div>; })}
            {!state.branding?.leagues?.length && <p className="admin-card__intro">No league branding saved yet.</p>}
            <Pagination page={brandingLeaguePage} onChange={(value) => setPages((current) => ({ ...current, brandingLeagues: value }))} label="League branding pages" />
          </article>
          <article className="admin-card">
            <CardHeading eyebrow="TEAM BADGES" title="Team logos"><button className="admin-button admin-button--quiet" type="button" onClick={() => addBrandingItem('teams')}>+ Add team</button></CardHeading>
            <p className="admin-card__intro">Use the exact team ID where available. Name matching is used as a fallback.</p>
            {brandingTeamPage.items.map((item, index) => { const absoluteIndex = (brandingTeamPage.currentPage - 1) * PAGE_SIZE + index; return <div className="admin-branding-row" key={`team-${absoluteIndex}`}>
              <input aria-label={`Team ${absoluteIndex + 1} provider ID`} placeholder="Provider team ID" value={item.provider_id || ''} onChange={(event) => setBrandingItem('teams', absoluteIndex, 'provider_id', event.target.value)} />
              <input aria-label={`Team ${absoluteIndex + 1} name`} placeholder="Team name" value={item.name || ''} onChange={(event) => setBrandingItem('teams', absoluteIndex, 'name', event.target.value)} />
              <input aria-label={`Team ${absoluteIndex + 1} logo URL`} type="url" placeholder="https://…/team-logo.png" value={item.logo_url || ''} onChange={(event) => setBrandingItem('teams', absoluteIndex, 'logo_url', event.target.value)} />
              <button type="button" className="admin-button admin-button--danger admin-button--small" onClick={() => removeBrandingItem('teams', absoluteIndex)}>Remove</button>
            </div>; })}
            {!state.branding?.teams?.length && <p className="admin-card__intro">No team branding saved yet.</p>}
            <Pagination page={brandingTeamPage} onChange={(value) => setPages((current) => ({ ...current, brandingTeams: value }))} label="Team branding pages" />
          </article>
        </div>
      </section>}

      {section === 'vyro-league' && <section className="admin-section">
        <SectionHeading eyebrow="CUSTOM CONTENT" title="Vyro League" detail="Prepare custom league feeds and fixtures for the public Vyro League area." />
        <div className="admin-grid admin-grid--two">
          <article className="admin-card"><CardHeading eyebrow="FEED SETTINGS" title="League configuration" />
            <div className="admin-form">
              <label htmlFor="vyro-league-name">Feed name</label><input id="vyro-league-name" value={state.vyroLeague.name} onChange={(e) => setLeagueField('name', e.target.value)} />
              <label htmlFor="vyro-league-source">Feed source</label><select id="vyro-league-source" value={state.vyroLeague.source} onChange={(e) => setLeagueField('source', e.target.value)}><option>Admin custom feed</option><option>External API (later)</option></select>
              <label htmlFor="vyro-league-status">Publish status</label><select id="vyro-league-status" value={state.vyroLeague.status} onChange={(e) => setLeagueField('status', e.target.value)}><option>Draft</option><option>Published</option></select>
              <label htmlFor="vyro-league-mode">Match mode</label><select id="vyro-league-mode" value={state.vyroLeague.matchMode} onChange={(e) => setLeagueField('matchMode', e.target.value)}><option value="50-second-virtual">50-second virtual match (25 seconds per half)</option></select>
              <label htmlFor="vyro-league-rotation">Fixture rotation</label><select id="vyro-league-rotation" value={state.vyroLeague.rotationMode} onChange={(e) => setLeagueField('rotationMode', e.target.value)}><option value="auto">Repeat this league’s queue after it finishes</option><option value="fixed">Stop after this league’s fixture queue</option></select>
              <label htmlFor="vyro-league-category">League to edit</label><select id="vyro-league-category" value={leagueCategory} onChange={(e) => { setLeagueCategory(e.target.value); setLeagueFixtureStatus('Load fixtures for this league'); setFixtureSelection((current) => ({ ...current, vyro: '' })); }}>
                {LEAGUES.map(([key, , title]) => <option key={key} value={key}>{title}</option>)}</select>
              <label htmlFor="vyro-league-fixture">Fixture from provider (up to 10 per league)</label>
              <select id="vyro-league-fixture" value={fixtureSelection.vyro} disabled={fixtureBusy.vyro} onChange={(e) => setFixtureSelection((current) => ({ ...current, vyro: e.target.value }))}>
                <option value="">{fixtureBusy.vyro ? 'Loading fixtures…' : visibleFixtureList.vyro.length ? leagueFixtureStatus : 'Load fixtures first'}</option>
                {visibleFixtureList.vyro.map((match, index) => <option key={`${match.id || index}`} value={index}>{fixtureLabel(match)}</option>)}
              </select>
              <div className="admin-inline-actions"><button className="admin-button admin-button--quiet" type="button" disabled={fixtureBusy.vyro} onClick={() => loadFixtures('vyro', leagueCategory)}>Load fixtures</button><button className="admin-button admin-button--primary" type="button" onClick={() => addLeagueFixture(false)}>Add selected fixture</button></div>
              <button className="admin-button admin-button--primary" type="button" disabled={saveBusy} onClick={() => saveSection('Vyro League settings saved.')}>Save league settings</button>
            </div>
          </article>
          <article className="admin-card"><CardHeading eyebrow="AVAILABLE LEAGUES" title="Public league slots" />
            <div className="admin-list">{LEAGUES.map(([, code, title]) => <p key={code}><span>{code}</span><strong>{title}</strong><small>Custom feed slot</small></p>)}</div>
            <div className="admin-games-heading"><strong>Selected league games (up to 10)</strong><button className="admin-button admin-button--quiet" type="button" onClick={() => addLeagueFixture(true)}>+ Add custom fixture</button></div>
            <AdminGameList games={(state.vyroLeague.gamesByLeague[leagueCategory] || []).slice(0, 10)} label="League game" onChange={setLeagueGame} onRemove={removeLeagueGame} />
          </article>
        </div>
      </section>}

      {section === 'jackpots' && <section className="admin-section">
        <SectionHeading eyebrow="ROUND EDITOR" title="Jackpots" detail="Configure daily and weekly jackpot rules, schedule, and admin-selected games." />
        <div className="admin-tabs" role="tablist">{[['daily', 'Daily jackpot'], ['weekly', 'Weekly jackpot']].map(([key, title]) => <button key={key} className={jackpotTab === key ? 'is-active' : ''} type="button" role="tab" aria-selected={jackpotTab === key} onClick={() => setJackpotTab(key)}>{title}</button>)}</div>
        {renderJackpot('daily')}{renderJackpot('weekly')}
      </section>}

      {section === 'casino' && <section className="admin-section">
        <SectionHeading eyebrow="PUSHVAULT INTEGRATION" title="Casino" detail="Server-side provider readiness and wallet callback configuration.">
          <button className="admin-button admin-button--quiet" type="button" disabled={casinoStatusLoading} onClick={loadCasinoIntegrationStatus}>{casinoStatusLoading ? 'Checking…' : 'Refresh status'}</button>
        </SectionHeading>
        {legacyCasinoSettingsFound && <p className="admin-error" role="status">The old browser-only casino settings were removed. If you entered a real API key there, rotate it and configure the replacement as a server deployment secret.</p>}
        {casinoStatusError && <p className="admin-error" role="alert">{casinoStatusError}</p>}
        <div className="admin-grid admin-grid--two">
          <article className="admin-card">
            <CardHeading eyebrow="CONNECTION STATUS" title={casinoIntegrationStatus?.provider || 'PushVault'} />
            <dl className="admin-detail-list">
              <div><dt>Catalogue credentials</dt><dd><span className={`admin-pill${casinoIntegrationStatus?.catalogueReady ? '' : ' admin-pill--muted'}`}>{casinoIntegrationStatus?.catalogueReady ? 'Configured' : 'Missing'}</span></dd></div>
              <div><dt>Launch and wallet callbacks</dt><dd><span className={`admin-pill${casinoIntegrationStatus?.launchReady && casinoIntegrationStatus?.walletCallbacksReady ? '' : ' admin-pill--muted'}`}>{casinoIntegrationStatus?.launchReady && casinoIntegrationStatus?.walletCallbacksReady ? 'Configured' : 'Incomplete'}</span></dd></div>
              <div><dt>Real-money launches</dt><dd><span className={`admin-pill${casinoIntegrationStatus?.realMoneyEnabled ? '' : ' admin-pill--muted'}`}>{casinoIntegrationStatus?.realMoneyEnabled ? 'Enabled' : 'Disabled'}</span></dd></div>
            </dl>
            {!casinoIntegrationStatus && casinoStatusLoading && <p className="admin-status" role="status">Checking server-side PushVault configuration…</p>}
          </article>
          <article className="admin-card">
            <CardHeading eyebrow="SECURE SERVER SETUP" title="Credentials and callbacks" />
            <p className="admin-integration-copy">Set these in the hosting provider’s server environment; never enter API secrets in this dashboard or browser storage.</p>
            <div className="admin-list">
              <p><span>KEY</span><strong>PUSHVAULT_API_KEY + PUSHVAULT_API_SECRET</strong><small>Catalogue and signed launch requests</small></p>
              <p><span>CODE</span><strong>PUSHVAULT_PARTNER_CODE</strong><small>Partner identity and callback verification</small></p>
              <p><span>WALLET</span><strong>SUPABASE_SERVICE_ROLE_KEY</strong><small>Secure wallet and one-time launch-token operations</small></p>
              <p><span>LIVE</span><strong>PUSHVAULT_REAL_MONEY_ENABLED=true</strong><small>Enable only after sandbox checks and provider certification</small></p>
            </div>
            <dl className="admin-detail-list">
              <div><dt>Wallet callback base URL</dt><dd><code>{window.location.origin}{casinoIntegrationStatus?.walletBasePath || '/api/aviator'}</code></dd></div>
              <div><dt>Callback paths</dt><dd><code>/validate · /balance · /debit · /credit</code></dd></div>
            </dl>
          </article>
        </div>
      </section>}

      {section === 'promotions' && <section className="admin-section">
        <SectionHeading eyebrow="PUBLIC CONTENT" title="Promotions" detail="Edit the promotion cards shown on the public Promotions tab." />
        <div className="admin-promotions">{promotions.map((promo, index) => <article className="admin-card" key={index}>
          <div className="admin-card__heading"><div><p className="admin-eyebrow">PROMOTION {index + 1}</p><h3>{promo.title || `Promotion ${index + 1}`}</h3></div>
            <label className="admin-toggle"><input type="checkbox" checked={promo.published} onChange={(e) => setPromotions((items) => items.map((item, i) => i === index ? { ...item, published: e.target.checked } : item))} /><span /> Published</label></div>
          <div className="admin-form"><label>Title<input value={promo.title} onChange={(e) => setPromotions((items) => items.map((item, i) => i === index ? { ...item, title: e.target.value } : item))} /></label>
            <label>Description<textarea rows="3" value={promo.description} onChange={(e) => setPromotions((items) => items.map((item, i) => i === index ? { ...item, description: e.target.value } : item))} /></label>
            <label>Button label<input value={promo.button} onChange={(e) => setPromotions((items) => items.map((item, i) => i === index ? { ...item, button: e.target.value } : item))} /></label></div>
        </article>)}</div>
        <button className="admin-button admin-button--primary" type="button" onClick={() => {
          const next = { ...stateRef.current, promotions };
          setState(next);
          persist(next);
          notify('Promotions saved in this browser.');
        }}>Save promotions</button>

        <div style={{ marginTop: '3rem' }}></div>
        <SectionHeading eyebrow="PROMO CAMPAIGNS" title="Leaderboard & Referral Controls" detail="Pause/resume promotional campaigns and update reward amounts." />
        <PromoControls />
        
        <div style={{ marginTop: '3rem' }}></div>
        <SectionHeading eyebrow="JACKPOT PRIZES" title="Jackpot Reward Configuration" detail="Update total prize pools and tiered prize distribution percentages." />
        <JackpotControls />
      </section>}

      {section === 'settings' && <section className="admin-section">
        <SectionHeading eyebrow="SYSTEM" title="Settings" detail="Configure preview behavior and dashboard preferences." />
        <article className="admin-card"><CardHeading eyebrow="GENERAL" title="Site settings" />
          <div className="admin-settings">{[
            ['demo', 'Preview mode', 'Keep the public site in preview mode.'],
            ['liveRefresh', 'Live fixture refresh', 'Automatically refresh live fixture counts.'],
            ['persistence', 'Admin data persistence', 'Store dashboard changes in this browser.'],
          ].map(([key, title, detail]) => <label key={key}><div><strong>{title}</strong><small>{detail}</small></div><span className="admin-toggle"><input type="checkbox" checked={settings[key]} onChange={(e) => setSettings((current) => ({ ...current, [key]: e.target.checked }))} /><span /></span></label>)}</div>
          <button className="admin-button admin-button--primary" type="button" onClick={() => {
            const next = { ...stateRef.current, settings };
            setState(next);
            persist(next);
            notify('Settings saved in this browser.');
          }}>Save settings</button>
        </article>
      </section>}
    </main>
    <div className={`admin-toast${toast ? ' is-visible' : ''}`} role="status" aria-live="polite">{toast}</div>
  </>;
}
