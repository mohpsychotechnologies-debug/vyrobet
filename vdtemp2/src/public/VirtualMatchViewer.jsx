/**
 * VirtualMatchViewer — animated football pitch.
 * - Proper player figures (head + torso + arms + legs, animated)
 * - Side-boards painted with "VYROBET" in brand purple/blue
 * - Vyrobet logo stamped at centre circle
 * - Live score / timer / goal banner driven by real virtualState
 */
import { useEffect, useRef } from 'react';

// ─── pitch & canvas dims ──────────────────────────────────────────────────────
const W  = 720;
const H  = 500;
const CX = W / 2;
const CY = H / 2;

// Inner pitch (leaves room for ad boards on each side)
const BOARD = 28;   // width of ad-board strip top & bottom
const P = {
  left:   52,
  right:  W - 52,
  top:    BOARD + 10,
  bottom: H - BOARD - 10,
  get w() { return this.right - this.left; },
  get h() { return this.bottom - this.top; },
};

const GOAL_W  = 62;
const GOAL_D  = 16;
const PEN_W   = 180;
const PEN_H   = 90;
const CIRCLE_R = 56;
const PR = 10;      // player radius
const BR =  7;      // ball radius
const SPD = 1.65;
const FRIC = 0.984;

// 4-4-2
const FORMATION = [
  { x: 0.04, y: 0.50 },
  { x: 0.22, y: 0.17 }, { x: 0.22, y: 0.39 }, { x: 0.22, y: 0.61 }, { x: 0.22, y: 0.83 },
  { x: 0.52, y: 0.17 }, { x: 0.52, y: 0.38 }, { x: 0.52, y: 0.62 }, { x: 0.52, y: 0.83 },
  { x: 0.76, y: 0.34 }, { x: 0.76, y: 0.66 },
];

// ─── helpers ──────────────────────────────────────────────────────────────────
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function seededRng(seed) {
  let s = (seed | 0) || 1;
  return () => { s = (s * 1664525 + 1013904223) & 0xffffffff; return (s >>> 0) / 0x100000000; };
}
function hashCode(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) & 0xffffffff;
  return h >>> 0;
}
function kitColour(name) {
  const hue = hashCode(name) % 360;
  return { main: `hsl(${hue},72%,50%)`, dark: `hsl(${hue},72%,30%)`, light: `hsl(${hue},72%,80%)` };
}

function buildTeam(name, side, rng) {
  const col = kitColour(name);
  const numOff = Math.floor(rng() * 50);
  return FORMATION.map((pos, i) => {
    const baseX = side === 'home'
      ? P.left  + pos.x * (P.w / 2)
      : P.right - pos.x * (P.w / 2);
    const baseY = P.top + pos.y * P.h;
    return {
      id: i, side, col,
      number: (numOff + i) % 99 + 1,
      x: baseX, y: baseY,
      baseX, baseY,
      vx: 0, vy: 0,
      phase: rng() * Math.PI * 2,
      hasBall: false,
      isGK: i === 0,
    };
  });
}

// ─── draw pitch ───────────────────────────────────────────────────────────────
function drawPitch(ctx, logoImg) {
  // ── ad boards (top & bottom) ──
  for (const y of [0, H - BOARD]) {
    const grad = ctx.createLinearGradient(0, y, W, y + BOARD);
    grad.addColorStop(0,   '#1a0a2e');
    grad.addColorStop(0.5, '#2d1060');
    grad.addColorStop(1,   '#1a0a2e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y, W, BOARD);

    // Repeated VYROBET text
    ctx.save();
    ctx.font = 'bold 13px Arial';
    ctx.textBaseline = 'middle';
    const textGrad = ctx.createLinearGradient(0, 0, W, 0);
    textGrad.addColorStop(0,   '#c23fff');
    textGrad.addColorStop(0.5, '#7c5cff');
    textGrad.addColorStop(1,   '#496cff');
    ctx.fillStyle = textGrad;
    const text = '  VYROBET  ·  ';
    const tw = ctx.measureText(text).width;
    for (let x = 0; x < W + tw; x += tw) ctx.fillText(text, x, y + BOARD / 2);
    ctx.restore();

    // thin highlight line between board and pitch
    ctx.fillStyle = 'rgba(194,63,255,0.4)';
    ctx.fillRect(0, y === 0 ? BOARD - 2 : y, W, 2);
  }

  // ── grass ──
  const grassGrad = ctx.createLinearGradient(P.left, P.top, P.left, P.bottom);
  grassGrad.addColorStop(0,   '#1b7d2d');
  grassGrad.addColorStop(0.5, '#1f9535');
  grassGrad.addColorStop(1,   '#1b7d2d');
  ctx.fillStyle = grassGrad;
  ctx.fillRect(P.left, P.top, P.w, P.h);

  // stripes
  ctx.save();
  ctx.beginPath(); ctx.rect(P.left, P.top, P.w, P.h); ctx.clip();
  ctx.fillStyle = 'rgba(0,0,0,0.04)';
  const sw = P.w / 10;
  for (let i = 0; i < 10; i += 2) ctx.fillRect(P.left + i * sw, P.top, sw, P.h);
  ctx.restore();

  // ── lines ──
  ctx.strokeStyle = 'rgba(255,255,255,0.78)'; ctx.lineWidth = 1.6;
  ctx.strokeRect(P.left, P.top, P.w, P.h);
  ctx.beginPath(); ctx.moveTo(CX, P.top); ctx.lineTo(CX, P.bottom); ctx.stroke();

  // centre circle
  ctx.beginPath(); ctx.arc(CX, CY, CIRCLE_R, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(CX, CY, 2.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fill();

  // penalty areas
  for (const side of ['left', 'right']) {
    const ax = side === 'left' ? P.left : P.right - PEN_W;
    ctx.strokeRect(ax, CY - PEN_H / 2, PEN_W, PEN_H);
    const sx = side === 'left' ? P.left : P.right - 60;
    ctx.strokeRect(sx, CY - 30, 60, 60);
    const px = side === 'left' ? P.left + 56 : P.right - 56;
    ctx.beginPath(); ctx.arc(px, CY, 2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fill();
  }

  // goals
  ctx.lineWidth = 2;
  ctx.strokeRect(P.left - GOAL_D, CY - GOAL_W / 2, GOAL_D, GOAL_W);
  ctx.strokeRect(P.right,         CY - GOAL_W / 2, GOAL_D, GOAL_W);

  // goal nets (crosshatch)
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 0.6;
  for (const side of ['left', 'right']) {
    const nx = side === 'left' ? P.left - GOAL_D : P.right;
    ctx.save(); ctx.beginPath(); ctx.rect(nx, CY - GOAL_W / 2, GOAL_D, GOAL_W); ctx.clip();
    for (let gx = nx; gx < nx + GOAL_D + 8; gx += 8) {
      ctx.beginPath(); ctx.moveTo(gx, CY - GOAL_W / 2); ctx.lineTo(gx, CY + GOAL_W / 2); ctx.stroke();
    }
    for (let gy = CY - GOAL_W / 2; gy < CY + GOAL_W / 2 + 8; gy += 8) {
      ctx.beginPath(); ctx.moveTo(nx, gy); ctx.lineTo(nx + GOAL_D, gy); ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();

  // corner arcs
  ctx.lineWidth = 1.2;
  for (const [cx2, cy2, a0, a1] of [
    [P.left,  P.top,    0,            Math.PI / 2],
    [P.right, P.top,    Math.PI / 2,  Math.PI],
    [P.right, P.bottom, Math.PI,      Math.PI * 1.5],
    [P.left,  P.bottom, Math.PI * 1.5, Math.PI * 2],
  ]) {
    ctx.beginPath(); ctx.arc(cx2, cy2, 9, a0, a1);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.stroke();
  }

  // ── Vyrobet logo at centre circle ──
  if (logoImg?.complete && logoImg.naturalWidth > 0) {
    const ls = CIRCLE_R * 0.9;
    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.drawImage(logoImg, CX - ls / 2, CY - ls / 2, ls, ls);
    ctx.restore();
  } else {
    // text fallback
    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.font = 'bold italic 13px Arial';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.fillText('VYROBET', CX, CY + CIRCLE_R * 0.5);
    ctx.restore();
  }
}

// ─── draw player (top-down figure) ───────────────────────────────────────────
function drawPlayer(ctx, p, hasBall, t) {
  const moving = Math.hypot(p.vx, p.vy) > 0.3;
  const bob    = Math.sin(p.phase + t * 0.013) * (moving ? 1.6 : 0.4);
  const legSwing = moving ? Math.sin(p.phase + t * 0.028) : 0;

  ctx.save();
  ctx.translate(p.x, p.y + bob);

  // ── shadow ──
  ctx.beginPath(); ctx.ellipse(1, PR + 3, PR * 0.9, 3.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fill();

  // ── legs (behind body) ──
  ctx.strokeStyle = p.col.dark; ctx.lineWidth = 4; ctx.lineCap = 'round';
  // left leg
  ctx.beginPath();
  ctx.moveTo(-3, PR * 0.5);
  ctx.lineTo(-3 + legSwing * 6, PR * 1.5);
  ctx.stroke();
  // right leg
  ctx.beginPath();
  ctx.moveTo( 3, PR * 0.5);
  ctx.lineTo( 3 - legSwing * 6, PR * 1.5);
  ctx.stroke();
  // boots
  ctx.fillStyle = '#111';
  ctx.beginPath(); ctx.ellipse(-3 + legSwing * 6, PR * 1.5, 3, 2, 0.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse( 3 - legSwing * 6, PR * 1.5, 3, 2, -0.4, 0, Math.PI * 2); ctx.fill();

  // ── arms ──
  ctx.strokeStyle = p.col.main; ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(-PR * 0.75, -PR * 0.1);
  ctx.lineTo(-PR * 1.35,  PR * 0.55 + legSwing * 4);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo( PR * 0.75, -PR * 0.1);
  ctx.lineTo( PR * 1.35,  PR * 0.55 - legSwing * 4);
  ctx.stroke();

  // ── jersey body ──
  ctx.beginPath(); ctx.ellipse(0, 0, PR, PR * 1.0, 0, 0, Math.PI * 2);
  ctx.fillStyle = p.col.main; ctx.fill();
  ctx.strokeStyle = p.col.dark; ctx.lineWidth = 1.5; ctx.stroke();

  // jersey collar
  ctx.beginPath(); ctx.arc(0, -PR * 0.55, PR * 0.25, 0, Math.PI * 2);
  ctx.fillStyle = p.col.light; ctx.fill();

  // jersey number
  ctx.fillStyle = '#fff'; ctx.font = `bold ${PR * 0.72}px Arial`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(p.number, 0, PR * 0.15);

  // ── head ──
  const headY = -PR * 0.95;
  ctx.beginPath(); ctx.arc(0, headY, PR * 0.6, 0, Math.PI * 2);
  ctx.fillStyle = '#f5c89a'; ctx.fill();
  ctx.strokeStyle = '#d4976a'; ctx.lineWidth = 1; ctx.stroke();

  // hair
  ctx.beginPath(); ctx.arc(0, headY, PR * 0.6, Math.PI, Math.PI * 2);
  ctx.fillStyle = p.col.dark; ctx.fill();

  // face — simple eyes
  ctx.fillStyle = '#333';
  ctx.beginPath(); ctx.arc(-PR * 0.2, headY - PR * 0.05, 1.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc( PR * 0.2, headY - PR * 0.05, 1.2, 0, Math.PI * 2); ctx.fill();

  // ── ball-carrier glow ──
  if (hasBall) {
    ctx.beginPath(); ctx.arc(0, 0, PR + 4, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,215,0,0.9)'; ctx.lineWidth = 2.2; ctx.stroke();
  }

  ctx.restore();
}

// ─── draw ball ────────────────────────────────────────────────────────────────
function drawBall(ctx, ball, t) {
  ctx.save(); ctx.translate(ball.x, ball.y);
  // shadow
  ctx.beginPath(); ctx.ellipse(2, BR + 1, BR * 0.85, 2.8, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.32)'; ctx.fill();
  // white base
  ctx.beginPath(); ctx.arc(0, 0, BR, 0, Math.PI * 2);
  ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#1a1a1a'; ctx.lineWidth = 1; ctx.stroke();
  // spinning patches
  const spin = t * 0.03;
  for (let i = 0; i < 5; i++) {
    const a = spin + (i / 5) * Math.PI * 2;
    ctx.beginPath(); ctx.arc(Math.cos(a) * BR * 0.48, Math.sin(a) * BR * 0.48, BR * 0.3, 0, Math.PI * 2);
    ctx.fillStyle = i % 2 === 0 ? '#1a1a1a' : '#444'; ctx.fill();
    ctx.strokeStyle = '#000'; ctx.lineWidth = 0.5; ctx.stroke();
  }
  ctx.restore();
}

// ─── draw HUD ─────────────────────────────────────────────────────────────────
function drawHUD(ctx, home, away, hCol, aCol, hScore, aScore, timeStr, isLive, phase) {
  // scoreboard background
  const sbW = 260, sbH = 32, sbX = CX - sbW / 2, sbY = P.top - 30;
  ctx.fillStyle = 'rgba(10,5,20,0.82)';
  ctx.beginPath(); ctx.roundRect(sbX, sbY, sbW, sbH, 6); ctx.fill();
  ctx.strokeStyle = 'rgba(194,63,255,0.5)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(sbX, sbY, sbW, sbH, 6); ctx.stroke();

  // home team name
  ctx.font = 'bold 10px Arial'; ctx.textBaseline = 'middle';
  ctx.fillStyle = hCol; ctx.textAlign = 'left';
  ctx.fillText(home.slice(0, 16), sbX + 8, sbY + sbH / 2);

  // score
  ctx.fillStyle = '#fff'; ctx.font = 'bold 15px Arial'; ctx.textAlign = 'center';
  ctx.fillText(`${hScore}  –  ${aScore}`, CX, sbY + sbH / 2);

  // away team name
  ctx.fillStyle = aCol; ctx.font = 'bold 10px Arial'; ctx.textAlign = 'right';
  ctx.fillText(away.slice(0, 16), sbX + sbW - 8, sbY + sbH / 2);

  // timer badge
  ctx.fillStyle = 'rgba(10,5,20,0.82)';
  ctx.beginPath(); ctx.roundRect(CX - 44, P.bottom + 8, 88, 22, 5); ctx.fill();
  ctx.strokeStyle = isLive ? 'rgba(74,222,128,0.6)' : 'rgba(255,255,255,0.2)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(CX - 44, P.bottom + 8, 88, 22, 5); ctx.stroke();
  ctx.fillStyle = isLive ? '#4ade80' : '#ccc';
  ctx.font = `bold 11px Arial`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(timeStr, CX, P.bottom + 19);

  // phase label
  if (isLive && phase) {
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = '9px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillText(phase.toUpperCase(), CX, P.bottom + 32);
  }
}

// ─── goal flash ───────────────────────────────────────────────────────────────
function drawGoalFlash(ctx, side, alpha) {
  ctx.save(); ctx.globalAlpha = alpha;
  const gx  = side === 'home' ? P.right + GOAL_D / 2 : P.left - GOAL_D / 2;
  const grad = ctx.createRadialGradient(gx, CY, 0, gx, CY, 110);
  grad.addColorStop(0, 'rgba(255,215,0,1)');
  grad.addColorStop(0.4, 'rgba(255,100,0,0.6)');
  grad.addColorStop(1, 'rgba(255,50,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(gx - 110, CY - GOAL_W, 220, GOAL_W * 2);
  ctx.restore();
}

// ─── overlays: pre-match / FT ─────────────────────────────────────────────────
function drawOverlay(ctx, label, sub) {
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(P.left, P.top, P.w, P.h);
  ctx.font = 'bold 30px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff'; ctx.fillText(label, CX, CY - 16);
  ctx.font = '14px Arial'; ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fillText(sub, CX, CY + 20);
}

// ─── goal banner ──────────────────────────────────────────────────────────────
function drawGoalBanner(ctx, team, score, alpha) {
  ctx.save(); ctx.globalAlpha = alpha;
  const bh = 54, bw = 300;
  // drop shadow
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.beginPath(); ctx.roundRect(CX - bw / 2 + 3, CY - bh / 2 + 3, bw, bh, 10); ctx.fill();
  // banner
  const bg = ctx.createLinearGradient(CX - bw / 2, 0, CX + bw / 2, 0);
  bg.addColorStop(0, '#c23fff'); bg.addColorStop(1, '#496cff');
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.roundRect(CX - bw / 2, CY - bh / 2, bw, bh, 10); ctx.fill();
  // text
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = 'bold 22px Arial'; ctx.fillText('⚽  GOAL!', CX, CY - 10);
  ctx.font = '13px Arial'; ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText(`${team}  ·  ${score}`, CX, CY + 14);
  ctx.restore();
}

// ─── component ────────────────────────────────────────────────────────────────
export default function VirtualMatchViewer({ match, virtualState, onClose }) {
  const canvasRef = useRef(null);
  const simRef    = useRef(null);
  const vsRef     = useRef(virtualState);
  const logoRef   = useRef(null);

  const homeTeam = String(match?.home_team || 'Home');
  const awayTeam = String(match?.away_team || 'Away');

  // keep vsRef current every render so animation loop sees live data
  vsRef.current = virtualState;

  // build sim once
  if (!simRef.current) {
    const rng = seededRng(hashCode(homeTeam + awayTeam));
    simRef.current = {
      home: buildTeam(homeTeam, 'home', rng),
      away: buildTeam(awayTeam, 'away', rng),
      ball: { x: CX, y: CY, vx: 0, vy: 0 },
      t: 0, phaseTimer: 0,
      possession: 'home',
      ballOwner: null,
      simPhase: 'kickoff',
      goalFlash: 0, goalSide: null,
      bannerAlpha: 0, bannerTeam: '', bannerScore: '',
      lastGoalScore: '0:0',
      rng,
    };
  }

  // preload logo
  useEffect(() => {
    const img = new Image();
    img.src = '/vyrobet-logo.png';
    logoRef.current = img;
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx    = canvas.getContext('2d');
    const hCol   = kitColour(homeTeam).main;
    const aCol   = kitColour(awayTeam).main;
    let animId;
    let alive = true;

    function tick() {
      if (!alive) return;
      const vs     = vsRef.current;
      const s      = simRef.current;
      const status = vs?.status || 'Upcoming';

      s.t++;
      s.phaseTimer++;

      // ── detect new goal from live data ──
      const liveScoreStr = `${vs?.homeScore ?? 0}:${vs?.awayScore ?? 0}`;
      if (status === 'Live' && liveScoreStr !== s.lastGoalScore) {
        const prev = s.lastGoalScore.split(':').map(Number);
        const next = liveScoreStr.split(':').map(Number);
        const side = next[0] > prev[0] ? 'home' : 'away';
        s.lastGoalScore = liveScoreStr;
        s.goalFlash   = 100;
        s.goalSide    = side;
        s.bannerAlpha = 1;
        s.bannerTeam  = side === 'home' ? homeTeam : awayTeam;
        s.bannerScore = `${next[0]} – ${next[1]}`;
        s.simPhase    = 'goal';
        s.phaseTimer  = 0;
        if (s.ballOwner) { s.ballOwner.hasBall = false; s.ballOwner = null; }
        s.ball.x  = side === 'home' ? P.right + GOAL_D * 0.5 : P.left - GOAL_D * 0.5;
        s.ball.y  = CY + (s.rng() - 0.5) * 20;
        s.ball.vx = 0; s.ball.vy = 0;
      }

      // fade banner
      if (s.bannerAlpha > 0) s.bannerAlpha = Math.max(0, s.bannerAlpha - 0.007);

      // simulate only when live
      if (status === 'Live') updateSim(s);

      // ── render ──
      ctx.clearRect(0, 0, W, H);
      drawPitch(ctx, logoRef.current);

      if (s.goalFlash > 0) {
        drawGoalFlash(ctx, s.goalSide, Math.min(s.goalFlash / 50, 0.9));
        s.goalFlash--;
      }

      for (const p of [...s.home, ...s.away]) drawPlayer(ctx, p, s.ballOwner === p, s.t);
      drawBall(ctx, s.ball, s.t);

      // ── HUD with REAL live data ──
      const hScore = vs?.homeScore ?? 0;
      const aScore = vs?.awayScore ?? 0;
      const phase  = vs?.phase || '';
      const rem    = vs?.remaining ?? 0;
      let timeStr;
      if (status === 'Finished') {
        timeStr = 'FT';
      } else if (status === 'Live') {
        if (phase === 'First half') {
          const mins = clamp(Math.floor((25000 - rem) / 25000 * 45) + 1, 1, 45);
          timeStr = `${mins}'`;
        } else if (phase === 'Second half') {
          const mins = clamp(Math.floor((25000 - rem) / 25000 * 45) + 46, 46, 90);
          timeStr = `${mins}'`;
        } else {
          timeStr = 'LIVE';
        }
      } else {
        timeStr = `KO in ${Math.ceil(rem / 1000)}s`;
      }

      drawHUD(ctx, homeTeam, awayTeam, hCol, aCol, hScore, aScore, timeStr, status === 'Live', phase);

      if (status === 'Upcoming') drawOverlay(ctx, 'Pre-match', `Kick-off in ${Math.ceil(rem / 1000)}s`);
      if (status === 'Finished') drawOverlay(ctx, `${hScore} – ${aScore}`, 'Full Time');

      if (s.bannerAlpha > 0) drawGoalBanner(ctx, s.bannerTeam, s.bannerScore, s.bannerAlpha);

      animId = requestAnimationFrame(tick);
    }

    animId = requestAnimationFrame(tick);
    return () => { alive = false; cancelAnimationFrame(animId); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [homeTeam, awayTeam]);

  // ─── simulation ───────────────────────────────────────────────────────────
  function updateSim(s) {
    const { home, away, ball, rng } = s;
    const all = [...home, ...away];

    if (s.simPhase === 'kickoff') {
      if (s.phaseTimer > 55) {
        s.simPhase = 'play'; s.phaseTimer = 0;
        const kicker = s.possession === 'home' ? home[6] : away[6];
        s.ballOwner = kicker; kicker.hasBall = true;
        ball.x = kicker.x; ball.y = kicker.y;
      }
      return;
    }

    if (s.simPhase === 'goal') {
      if (s.phaseTimer > 110) {
        s.simPhase = 'kickoff'; s.phaseTimer = 0;
        for (const p of all) { p.x = p.baseX; p.y = p.baseY; p.vx = 0; p.vy = 0; p.hasBall = false; }
        s.ballOwner = null; ball.x = CX; ball.y = CY; ball.vx = 0; ball.vy = 0;
        s.possession = s.goalSide === 'home' ? 'away' : 'home';
      } else {
        const scorer = (s.goalSide === 'home' ? home : away)[rng() < 0.5 ? 9 : 10];
        for (const p of (s.goalSide === 'home' ? home : away)) {
          if (p !== scorer) moveToward(p, scorer.x + (rng() - 0.5) * 28, scorer.y + (rng() - 0.5) * 28, SPD * 0.6);
        }
      }
      return;
    }

    if (rng() < 0.004) {
      s.possession = s.possession === 'home' ? 'away' : 'home';
      if (s.ballOwner) { s.ballOwner.hasBall = false; s.ballOwner = null; }
    }

    const attackers = s.possession === 'home' ? home : away;
    const defenders = s.possession === 'home' ? away : home;

    if (s.ballOwner) {
      const owner = s.ballOwner;
      ball.x = owner.x; ball.y = owner.y; ball.vx = 0; ball.vy = 0;
      const goalX = s.possession === 'home' ? P.right : P.left;
      moveToward(owner, goalX, CY + Math.sin(s.t * 0.07) * 20, SPD * 1.1);

      if (rng() < 0.018) {
        if (Math.abs(owner.x - goalX) < P.w * 0.3) shoot(s, owner, goalX);
        else {
          const ahead = attackers.filter((p) => p !== owner && isAhead(p, owner, s.possession));
          if (ahead.length) passTo(s, owner, ahead[Math.floor(rng() * ahead.length)]);
        }
      }

      for (const def of defenders) {
        if (Math.hypot(def.x - owner.x, def.y - owner.y) < PR * 2.6 && rng() < 0.055) {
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
        moveToward(nearest, ball.x, ball.y, SPD * 1.3);
        if (nearDist < PR + BR + 2) { s.ballOwner = nearest; nearest.hasBall = true; }
      }
      ball.x += ball.vx; ball.y += ball.vy;
      ball.vx *= FRIC; ball.vy *= FRIC;
      if (ball.x < P.left)   { ball.x = P.left;   ball.vx *= -0.6; }
      if (ball.x > P.right)  { ball.x = P.right;  ball.vx *= -0.6; }
      if (ball.y < P.top)    { ball.y = P.top;     ball.vy *= -0.6; }
      if (ball.y > P.bottom) { ball.y = P.bottom;  ball.vy *= -0.6; }
    }

    for (const p of all) {
      if (p === s.ballOwner) continue;
      const attacking = (s.possession === 'home') === (p.side === 'home');
      let tx = p.baseX, ty = p.baseY;
      if (p.isGK) {
        ty = clamp(ball.y, CY - GOAL_W / 2 + 10, CY + GOAL_W / 2 - 10);
      } else if (attacking) {
        const push = p.side === 'home' ? 42 : -42;
        tx = p.baseX + push + Math.sin(s.t * 0.01 + p.id) * 16;
        ty = p.baseY + Math.cos(s.t * 0.013 + p.id) * 22;
      } else {
        const pull = p.side === 'home' ? -22 : 22;
        tx = p.baseX + pull;
        ty = p.baseY + Math.sin(s.t * 0.01 + p.id) * 11;
      }
      moveToward(p, tx, ty, SPD * 0.52);
      p.x = clamp(p.x, P.left + 6, P.right - 6);
      p.y = clamp(p.y, P.top  + 6, P.bottom - 6);
      p.phase += 0.09;
    }
  }

  function shoot(s, shooter, goalX) {
    const { rng } = s;
    const gy = CY + (rng() - 0.5) * GOAL_W * 0.8;
    s.ball.vx = (goalX - shooter.x) * (rng() < 0.5 ? 0.13 : 0.08);
    s.ball.vy = (gy - shooter.y) * 0.11 + (rng() - 0.5) * 2;
    shooter.hasBall = false; s.ballOwner = null;
  }

  function passTo(s, from, to) {
    s.ball.vx = (to.x - from.x) * 0.1;
    s.ball.vy = (to.y - from.y) * 0.1;
    from.hasBall = false; s.ballOwner = null;
  }

  function moveToward(p, tx, ty, spd) {
    const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
    if (d < 1) { p.vx = 0; p.vy = 0; return; }
    const mv = Math.min(spd, d);
    p.vx = dx / d * mv; p.vy = dy / d * mv;
    p.x += p.vx; p.y += p.vy;
  }

  function isAhead(p, ref, poss) { return poss === 'home' ? p.x > ref.x : p.x < ref.x; }

  // ── derived display ──
  const vs     = virtualState;
  const status = vs?.status  || 'Upcoming';
  const hScore = vs?.homeScore ?? 0;
  const aScore = vs?.awayScore ?? 0;
  const phase  = vs?.phase   || '';
  const rem    = vs?.remaining ?? 0;

  return (
    <div className="vmv-overlay" onClick={onClose}>
      <div className="vmv-modal" onClick={(e) => e.stopPropagation()}>
        <div className="vmv-header">
          <span className="vmv-title">{homeTeam} vs {awayTeam}</span>
          <span className={`vmv-status${status === 'Live' ? ' is-live' : status === 'Finished' ? ' is-ft' : ''}`}>
            {status === 'Live'     ? `● ${phase} · LIVE` :
             status === 'Finished' ? '● Full Time' :
             `● Kick-off in ${Math.ceil(rem / 1000)}s`}
          </span>
          <button className="vmv-close" onClick={onClose} aria-label="Close viewer">×</button>
        </div>

        <canvas ref={canvasRef} width={W} height={H} className="vmv-canvas" />

        <div className="vmv-footer">
          <span style={{ color: kitColour(homeTeam).main, fontWeight: 700 }}>{homeTeam}</span>
          <span className="vmv-score">{hScore} – {aScore}</span>
          <span style={{ color: kitColour(awayTeam).main, fontWeight: 700 }}>{awayTeam}</span>
        </div>
      </div>
    </div>
  );
}
