/**
 * VirtualMatchViewer — animated football pitch with player figures.
 * Pure canvas, no external dependencies.
 * Props:
 *   match        — the fixture object (home_team, away_team, etc.)
 *   virtualState — live state object recomputed every tick by parent:
 *                  { status, phase, remaining, homeScore, awayScore, goal, outcome }
 *   onClose      — close handler
 */
import { useEffect, useRef } from 'react';

// ─── pitch dimensions ─────────────────────────────────────────────────────────
const W = 700;
const H = 460;
const CX = W / 2;
const CY = H / 2;
const P = {
  left: 40, right: W - 40, top: 30, bottom: H - 30,
  get w() { return this.right - this.left; },
  get h() { return this.bottom - this.top; },
};
const GOAL_W  = 60;
const GOAL_D  = 14;
const PEN_W   = 180;
const PEN_H   = 90;
const CIRCLE_R = 55;
const PR      = 11;   // player radius
const BR      = 7;    // ball radius
const SPEED   = 1.6;
const FRICTION = 0.985;

// 4-4-2 formation (x: 0=own goal → 1=opp goal, y: 0=top → 1=bottom)
const FORMATION = [
  { x: 0.04, y: 0.50 },                                           // GK
  { x: 0.22, y: 0.18 }, { x: 0.22, y: 0.40 },                   // CB pair
  { x: 0.22, y: 0.60 }, { x: 0.22, y: 0.82 },                   // FB pair
  { x: 0.52, y: 0.18 }, { x: 0.52, y: 0.38 },                   // CM pair
  { x: 0.52, y: 0.62 }, { x: 0.52, y: 0.82 },                   // wide mid
  { x: 0.76, y: 0.35 }, { x: 0.76, y: 0.65 },                   // strikers
];

// ─── helpers ──────────────────────────────────────────────────────────────────
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function seededRng(seed) {
  let s = (seed | 0) || 1;
  return () => { s = (s * 1664525 + 1013904223) & 0xffffffff; return (s >>> 0) / 0x100000000; };
}

function hashCode(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) & 0xffffffff;
  return h >>> 0;
}

function teamColour(name, light = 52) {
  const h = hashCode(name) % 360;
  return { main: `hsl(${h},70%,${light}%)`, dark: `hsl(${h},70%,${light - 18}%)` };
}

function buildTeam(name, side, rng) {
  const { main, dark } = teamColour(name);
  const numOffset = Math.floor(rng() * 50);
  return FORMATION.map((pos, i) => {
    const baseX = side === 'home'
      ? P.left + pos.x * (P.w / 2)
      : P.right - pos.x * (P.w / 2);
    const baseY = P.top + pos.y * P.h;
    return {
      id: i, side, main, dark,
      number: (numOffset + i) % 99 + 1,
      x: baseX, y: baseY,
      baseX, baseY,
      vx: 0, vy: 0,
      runPhase: rng() * Math.PI * 2,
      hasBall: false,
      isGK: i === 0,
    };
  });
}

// ─── draw: pitch ──────────────────────────────────────────────────────────────
function drawPitch(ctx) {
  // grass gradient with stripes
  const grad = ctx.createLinearGradient(P.left, P.top, P.left, P.bottom);
  grad.addColorStop(0,   '#1a7a2a');
  grad.addColorStop(0.5, '#1e9030');
  grad.addColorStop(1,   '#1a7a2a');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.roundRect(P.left, P.top, P.w, P.h, 6); ctx.fill();

  ctx.save(); ctx.beginPath(); ctx.roundRect(P.left, P.top, P.w, P.h, 6); ctx.clip();
  ctx.fillStyle = 'rgba(0,0,0,0.045)';
  for (let i = 0; i < 10; i += 2) ctx.fillRect(P.left + i * P.w / 10, P.top, P.w / 10, P.h);
  ctx.restore();

  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.5;
  ctx.strokeRect(P.left, P.top, P.w, P.h);
  ctx.beginPath(); ctx.moveTo(CX, P.top); ctx.lineTo(CX, P.bottom); ctx.stroke();
  ctx.beginPath(); ctx.arc(CX, CY, CIRCLE_R, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(CX, CY, 2, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fill();

  for (const side of ['left', 'right']) {
    const ax = side === 'left' ? P.left : P.right - PEN_W;
    ctx.strokeRect(ax, CY - PEN_H / 2, PEN_W, PEN_H);
    const sx = side === 'left' ? P.left : P.right - 60;
    ctx.strokeRect(sx, CY - 30, 60, 60);
    const px = side === 'left' ? P.left + 55 : P.right - 55;
    ctx.beginPath(); ctx.arc(px, CY, 2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fill();
  }

  ctx.lineWidth = 2;
  ctx.strokeRect(P.left - GOAL_D, CY - GOAL_W / 2, GOAL_D, GOAL_W);
  ctx.strokeRect(P.right,         CY - GOAL_W / 2, GOAL_D, GOAL_W);

  ctx.lineWidth = 1;
  for (const [cx2, cy2, a0, a1] of [
    [P.left, P.top, 0, Math.PI/2], [P.right, P.top, Math.PI/2, Math.PI],
    [P.right, P.bottom, Math.PI, Math.PI*1.5], [P.left, P.bottom, Math.PI*1.5, Math.PI*2],
  ]) {
    ctx.beginPath(); ctx.arc(cx2, cy2, 8, a0, a1);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.stroke();
  }
}

// ─── draw: player ─────────────────────────────────────────────────────────────
function drawPlayer(ctx, p, hasBall, t) {
  const moving = Math.hypot(p.vx, p.vy) > 0.3;
  const bob    = Math.sin(p.runPhase + t * 0.012) * (moving ? 1.5 : 0.3);

  ctx.save();
  ctx.translate(p.x, p.y + bob);

  // shadow
  ctx.beginPath(); ctx.ellipse(0, PR + 2, PR * 0.8, 3, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fill();

  // jersey body
  ctx.beginPath(); ctx.ellipse(0, 0, PR, PR * 1.1, 0, 0, Math.PI * 2);
  ctx.fillStyle = p.main; ctx.fill();
  ctx.strokeStyle = p.dark; ctx.lineWidth = 1.5; ctx.stroke();

  // jersey stripe
  ctx.beginPath(); ctx.moveTo(-PR * 0.3, -PR * 0.9); ctx.lineTo(-PR * 0.3, PR * 0.9);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = PR * 0.3; ctx.stroke();

  // head
  ctx.beginPath(); ctx.arc(0, -PR * 0.65, PR * 0.52, 0, Math.PI * 2);
  ctx.fillStyle = '#f0c8a0'; ctx.fill();
  ctx.strokeStyle = '#c8966a'; ctx.lineWidth = 1; ctx.stroke();

  // hair
  ctx.beginPath(); ctx.arc(0, -PR * 0.65, PR * 0.52, Math.PI, Math.PI * 2);
  ctx.fillStyle = p.dark; ctx.fill();

  // number
  ctx.fillStyle = '#fff'; ctx.font = `bold ${PR * 0.65}px Arial`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(p.number, 0, PR * 0.1);

  // legs when running
  if (moving) {
    const swing = Math.sin(p.runPhase + t * 0.025) * 5;
    ctx.strokeStyle = p.dark; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-3, PR * 0.7); ctx.lineTo(-3 + swing,  PR * 1.4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo( 3, PR * 0.7); ctx.lineTo( 3 - swing,  PR * 1.4); ctx.stroke();
  }

  // ball-carrier ring
  if (hasBall) {
    ctx.beginPath(); ctx.arc(0, 0, PR + 3, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,220,0,0.9)'; ctx.lineWidth = 2; ctx.stroke();
  }

  ctx.restore();
}

// ─── draw: ball ───────────────────────────────────────────────────────────────
function drawBall(ctx, ball, t) {
  ctx.save(); ctx.translate(ball.x, ball.y);
  ctx.beginPath(); ctx.ellipse(2, BR + 1, BR * 0.8, 2.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, BR, 0, Math.PI * 2);
  ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#222'; ctx.lineWidth = 1; ctx.stroke();
  const spin = t * 0.03;
  for (let i = 0; i < 5; i++) {
    const a = spin + (i / 5) * Math.PI * 2;
    ctx.beginPath(); ctx.arc(Math.cos(a) * BR * 0.5, Math.sin(a) * BR * 0.5, BR * 0.28, 0, Math.PI * 2);
    ctx.fillStyle = i % 2 === 0 ? '#222' : '#555'; ctx.fill();
    ctx.strokeStyle = '#111'; ctx.lineWidth = 0.6; ctx.stroke();
  }
  ctx.restore();
}

// ─── draw: HUD ────────────────────────────────────────────────────────────────
function drawHUD(ctx, home, away, hCol, aCol, hScore, aScore, timeStr, isLive) {
  // top bar
  ctx.fillStyle = 'rgba(0,0,0,0.7)';
  ctx.beginPath(); ctx.roundRect(P.left, 2, P.w, 24, 4); ctx.fill();

  ctx.font = 'bold 11px Arial'; ctx.textBaseline = 'middle';
  ctx.fillStyle = hCol; ctx.textAlign = 'left';
  ctx.fillText(home.slice(0, 20), P.left + 8, 14);

  ctx.fillStyle = '#fff'; ctx.font = 'bold 14px Arial'; ctx.textAlign = 'center';
  ctx.fillText(`${hScore}  –  ${aScore}`, CX, 14);

  ctx.fillStyle = aCol; ctx.font = 'bold 11px Arial'; ctx.textAlign = 'right';
  ctx.fillText(away.slice(0, 20), P.right - 8, 14);

  // timer badge
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.beginPath(); ctx.roundRect(CX - 40, P.bottom + 4, 80, 20, 4); ctx.fill();
  ctx.fillStyle = isLive ? '#4ade80' : '#fff';
  ctx.font = `bold 11px Arial`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(timeStr, CX, P.bottom + 14);
}

// ─── draw: goal flash ─────────────────────────────────────────────────────────
function drawGoalFlash(ctx, side, alpha) {
  ctx.save(); ctx.globalAlpha = alpha;
  const gx  = side === 'home' ? P.left - GOAL_D : P.right;
  const gcx = gx + GOAL_D / 2;
  const grad = ctx.createRadialGradient(gcx, CY, 0, gcx, CY, 90);
  grad.addColorStop(0, 'rgba(255,220,0,0.95)');
  grad.addColorStop(1, 'rgba(255,100,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(gx - 50, CY - GOAL_W, GOAL_D + 100, GOAL_W * 2);
  ctx.restore();
}

// ─── draw: pre-match / full-time overlays ─────────────────────────────────────
function drawOverlay(ctx, label, sub) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(P.left, P.top, P.w, P.h);
  ctx.font = 'bold 28px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.fillText(label, CX, CY - 14);
  ctx.font = '14px Arial'; ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.fillText(sub, CX, CY + 18);
}

// ─── draw: goal banner ────────────────────────────────────────────────────────
function drawGoalBanner(ctx, team, alpha) {
  ctx.save(); ctx.globalAlpha = alpha;
  const bh = 44;
  ctx.fillStyle = 'rgba(255,180,0,0.92)';
  ctx.beginPath(); ctx.roundRect(CX - 120, CY - bh / 2, 240, bh, 8); ctx.fill();
  ctx.font = 'bold 20px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#111'; ctx.fillText(`⚽ GOAL! — ${team}`, CX, CY);
  ctx.restore();
}

// ─── main component ───────────────────────────────────────────────────────────
export default function VirtualMatchViewer({ match, virtualState, onClose }) {
  const canvasRef   = useRef(null);
  const simRef      = useRef(null);    // simulation state
  const vsRef       = useRef(null);    // latest virtualState (updated each render)

  const homeTeam = String(match?.home_team || 'Home');
  const awayTeam = String(match?.away_team || 'Away');

  // Keep vsRef current on every render so the animation loop sees live data
  vsRef.current = virtualState;

  // Build simulation once per match
  if (!simRef.current) {
    const rng = seededRng(hashCode(homeTeam + awayTeam));
    simRef.current = {
      home: buildTeam(homeTeam, 'home', rng),
      away: buildTeam(awayTeam, 'away', rng),
      ball: { x: CX, y: CY, vx: 0, vy: 0 },
      t: 0, phaseTimer: 0,
      possession: 'home',
      ballOwner: null,
      phase: 'kickoff',
      goalFlash: 0, goalSide: null,
      goalBannerAlpha: 0, goalBannerTeam: '',
      lastGoalScore: '0:0',
      rng,
    };
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx    = canvas.getContext('2d');
    const hCol   = teamColour(homeTeam).main;
    const aCol   = teamColour(awayTeam).main;
    let animId;
    let alive = true;

    function tick() {
      if (!alive) return;
      const vs = vsRef.current;
      const s  = simRef.current;
      const status = vs?.status || 'Upcoming';

      s.t++;
      s.phaseTimer++;

      // ── Detect new goal from live virtualState ──
      const liveScore = `${vs?.homeScore ?? 0}:${vs?.awayScore ?? 0}`;
      if (status === 'Live' && liveScore !== s.lastGoalScore) {
        const prevParts = s.lastGoalScore.split(':').map(Number);
        const newParts  = liveScore.split(':').map(Number);
        const goalSide  = newParts[0] > prevParts[0] ? 'home' : 'away';
        const scorerTeam = goalSide === 'home' ? homeTeam : awayTeam;
        s.lastGoalScore = liveScore;
        s.goalFlash       = 90;
        s.goalSide        = goalSide;
        s.goalBannerAlpha = 1;
        s.goalBannerTeam  = scorerTeam;
        s.phase           = 'goal';
        s.phaseTimer      = 0;
        if (s.ballOwner) { s.ballOwner.hasBall = false; s.ballOwner = null; }
        s.ball.x = goalSide === 'home' ? P.right + GOAL_D / 2 : P.left - GOAL_D / 2;
        s.ball.y = CY + (s.rng() - 0.5) * 20;
        s.ball.vx = 0; s.ball.vy = 0;
      }

      // Fade goal banner
      if (s.goalBannerAlpha > 0) s.goalBannerAlpha = Math.max(0, s.goalBannerAlpha - 0.008);

      // ── Simulate only when Live ──
      if (status === 'Live') updateSim(s);

      // ── Draw ──
      ctx.clearRect(0, 0, W, H);
      drawPitch(ctx);

      if (s.goalFlash > 0) {
        drawGoalFlash(ctx, s.goalSide, Math.min(s.goalFlash / 40, 0.9));
        s.goalFlash--;
      }

      for (const p of [...s.home, ...s.away]) drawPlayer(ctx, p, s.ballOwner === p, s.t);
      drawBall(ctx, s.ball, s.t);

      // HUD — use REAL live data from virtualState
      const hScore  = vs?.homeScore ?? 0;
      const aScore  = vs?.awayScore ?? 0;
      const remaining = vs?.remaining ?? 0;
      const phase   = vs?.phase || '';
      let timeStr;
      if (status === 'Finished') {
        timeStr = 'FT';
      } else if (status === 'Live') {
        // Convert remaining ms to elapsed minutes
        const half        = phase === 'First half' ? 25000 : 50000;
        const halfStart   = phase === 'First half' ? 0 : 25000;
        const halfElapsed = (phase === 'First half' ? 25000 : 25000) - remaining;
        const mins        = Math.max(1, Math.ceil((halfStart + halfElapsed) / 1000 / 60 * 90 / 50));
        timeStr = `${Math.min(mins, phase === 'First half' ? 45 : 90)}'`;
        if (phase === 'Second half') timeStr = `${clamp(Math.ceil(halfElapsed / 1000 / 60 * 45) + 45, 46, 90)}'`;
      } else {
        const secsLeft = Math.ceil(remaining / 1000);
        timeStr = `KO in ${secsLeft}s`;
      }

      drawHUD(ctx, homeTeam, awayTeam, hCol, aCol, hScore, aScore, timeStr, status === 'Live');

      // Overlays
      if (status === 'Upcoming') drawOverlay(ctx, 'Pre-match', `Kick-off in ${Math.ceil((vs?.remaining ?? 0) / 1000)}s`);
      if (status === 'Finished') drawOverlay(ctx, `${hScore} – ${aScore}`, 'Full Time');

      // Goal banner
      if (s.goalBannerAlpha > 0) drawGoalBanner(ctx, s.goalBannerTeam, s.goalBannerAlpha);

      animId = requestAnimationFrame(tick);
    }

    animId = requestAnimationFrame(tick);
    return () => { alive = false; cancelAnimationFrame(animId); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [homeTeam, awayTeam]);

  // ─── simulation (runs only when Live) ────────────────────────────────────────
  function updateSim(s) {
    const { home, away, ball, rng } = s;
    const all = [...home, ...away];

    if (s.phase === 'kickoff') {
      if (s.phaseTimer > 50) {
        s.phase = 'play'; s.phaseTimer = 0;
        const kicker = s.possession === 'home' ? home[6] : away[6];
        s.ballOwner = kicker; kicker.hasBall = true;
        ball.x = kicker.x; ball.y = kicker.y;
      }
      return;
    }

    if (s.phase === 'goal') {
      if (s.phaseTimer > 100) {
        s.phase = 'kickoff'; s.phaseTimer = 0;
        for (const p of all) { p.x = p.baseX; p.y = p.baseY; p.vx = 0; p.vy = 0; p.hasBall = false; }
        s.ballOwner = null; ball.x = CX; ball.y = CY; ball.vx = 0; ball.vy = 0;
        s.possession = s.goalSide === 'home' ? 'away' : 'home';
      } else {
        // celebrate
        const scorer = (s.goalSide === 'home' ? home : away)[rng() < 0.5 ? 9 : 10];
        for (const p of (s.goalSide === 'home' ? home : away)) {
          if (p !== scorer) moveToward(p, scorer.x + (rng() - 0.5) * 25, scorer.y + (rng() - 0.5) * 25, SPEED * 0.6);
        }
      }
      return;
    }

    // random possession change
    if (rng() < 0.004) {
      s.possession = s.possession === 'home' ? 'away' : 'home';
      if (s.ballOwner) { s.ballOwner.hasBall = false; s.ballOwner = null; }
    }

    const attackers = s.possession === 'home' ? home : away;
    const defenders = s.possession === 'home' ? away : home;

    if (s.ballOwner) {
      const owner  = s.ballOwner;
      ball.x = owner.x; ball.y = owner.y; ball.vx = 0; ball.vy = 0;
      const goalX  = s.possession === 'home' ? P.right : P.left;
      moveToward(owner, goalX, CY + Math.sin(s.t * 0.07) * 18, SPEED * 1.1);

      if (rng() < 0.018) {
        if (Math.abs(owner.x - goalX) < P.w * 0.32) shoot(s, owner, goalX);
        else {
          const ahead = attackers.filter((p) => p !== owner && isAhead(p, owner, s.possession));
          if (ahead.length) passTo(s, owner, ahead[Math.floor(rng() * ahead.length)]);
        }
      }
      for (const def of defenders) {
        if (Math.hypot(def.x - owner.x, def.y - owner.y) < PR * 2.5 && rng() < 0.06) {
          owner.hasBall = false; s.ballOwner = null;
          ball.vx = (rng() - 0.5) * 4; ball.vy = (rng() - 0.5) * 4;
          s.possession = s.possession === 'home' ? 'away' : 'home';
          break;
        }
      }
    } else {
      let nearest = null, nearDist = Infinity;
      for (const p of attackers) {
        const d = Math.hypot(p.x - ball.x, p.y - ball.y);
        if (d < nearDist) { nearDist = d; nearest = p; }
      }
      if (nearest) {
        moveToward(nearest, ball.x, ball.y, SPEED * 1.3);
        if (nearDist < PR + BR + 2) { s.ballOwner = nearest; nearest.hasBall = true; }
      }
      ball.x += ball.vx; ball.y += ball.vy;
      ball.vx *= FRICTION; ball.vy *= FRICTION;
      clampBall(ball);
    }

    // off-ball movement
    for (const p of all) {
      if (p === s.ballOwner) continue;
      const attacking = (s.possession === 'home') === (p.side === 'home');
      let tx = p.baseX, ty = p.baseY;
      if (p.isGK) {
        ty = clamp(ball.y, CY - GOAL_W / 2 + 8, CY + GOAL_W / 2 - 8);
      } else if (attacking) {
        const push = p.side === 'home' ? 40 : -40;
        tx = p.baseX + push + Math.sin(s.t * 0.01 + p.id) * 15;
        ty = p.baseY + Math.cos(s.t * 0.013 + p.id) * 20;
      } else {
        const pull = p.side === 'home' ? -20 : 20;
        tx = p.baseX + pull;
        ty = p.baseY + Math.sin(s.t * 0.01 + p.id) * 10;
      }
      moveToward(p, tx, ty, SPEED * 0.55);
      p.x = clamp(p.x, P.left + 5, P.right - 5);
      p.y = clamp(p.y, P.top + 5, P.bottom - 5);
      p.runPhase += 0.08;
    }
  }

  function shoot(s, shooter, goalX) {
    const { rng } = s;
    const gy = CY + (rng() - 0.5) * GOAL_W * 0.85;
    s.ball.vx = (goalX - shooter.x) * (rng() < 0.55 ? 0.12 : 0.07);
    s.ball.vy = (gy - shooter.y) * 0.1 + (rng() - 0.5) * 2;
    shooter.hasBall = false; s.ballOwner = null;
  }

  function passTo(s, from, to) {
    s.ball.vx = (to.x - from.x) * 0.1;
    s.ball.vy = (to.y - from.y) * 0.1;
    from.hasBall = false; s.ballOwner = null;
  }

  function moveToward(p, tx, ty, spd) {
    const dx = tx - p.x, dy = ty - p.y;
    const d  = Math.hypot(dx, dy);
    if (d < 1) { p.vx = 0; p.vy = 0; return; }
    const s = Math.min(spd, d);
    p.vx = (dx / d) * s; p.vy = (dy / d) * s;
    p.x += p.vx;        p.y += p.vy;
  }

  function isAhead(p, ref, poss) { return poss === 'home' ? p.x > ref.x : p.x < ref.x; }

  function clampBall(b) {
    if (b.x < P.left)   { b.x = P.left;   b.vx *= -0.6; }
    if (b.x > P.right)  { b.x = P.right;  b.vx *= -0.6; }
    if (b.y < P.top)    { b.y = P.top;    b.vy *= -0.6; }
    if (b.y > P.bottom) { b.y = P.bottom; b.vy *= -0.6; }
  }

  // ── derive display values ──
  const vs      = virtualState;
  const status  = vs?.status  || 'Upcoming';
  const hScore  = vs?.homeScore ?? 0;
  const aScore  = vs?.awayScore ?? 0;
  const phase   = vs?.phase   || '';
  const secsLeft = Math.ceil((vs?.remaining ?? 0) / 1000);

  return (
    <div className="vmv-overlay" onClick={onClose}>
      <div className="vmv-modal" onClick={(e) => e.stopPropagation()}>

        <div className="vmv-header">
          <span className="vmv-title">{homeTeam} vs {awayTeam}</span>
          <span className={`vmv-status${status === 'Live' ? ' is-live' : status === 'Finished' ? ' is-ft' : ''}`}>
            {status === 'Live'     ? `● LIVE · ${phase}` :
             status === 'Finished' ? '● Full Time' :
             `● Kick-off in ${secsLeft}s`}
          </span>
          <button className="vmv-close" onClick={onClose} aria-label="Close viewer">×</button>
        </div>

        <canvas ref={canvasRef} width={W} height={H} className="vmv-canvas" />

        <div className="vmv-footer">
          <span style={{ color: teamColour(homeTeam).main }}>{homeTeam}</span>
          <span className="vmv-score">{hScore} – {aScore}</span>
          <span style={{ color: teamColour(awayTeam).main }}>{awayTeam}</span>
        </div>

      </div>
    </div>
  );
}
