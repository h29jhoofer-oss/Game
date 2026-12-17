'use strict';
// SCRAPPERS — core engine: physics, combat, effects, rendering, round flow and the bot.
// Network model: each browser simulates its own player and decides whether a bullet hit it
// ("favor the victim"), then tells the other side. The host runs the round flow and card deals.
const W = 1280, H = 720, STEP = 1 / 120, GRAV = 2300;
const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const randi = n => Math.floor(Math.random() * n);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const approach = (v, t, d) => v < t ? Math.min(v + d, t) : Math.max(v - d, t);
const easeOutBack = t => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
const FONT = "'Lilita One', 'Arial Black', 'Segoe UI Black', system-ui, sans-serif";

// ---------------------------------------------------------------- arenas
const MAPS = [
  { name: 'The Plaza', bg: ['#191a3a', '#43306a'], block: '#f3ead8', rects: [[160, 600, 960, 60], [260, 440, 220, 28], [800, 440, 220, 28], [540, 290, 200, 28]], spawn: [[300, 560], [980, 560]] },
  { name: 'The Gap', bg: ['#0f2a33', '#1f5a5a'], block: '#e9f5e1', rects: [[80, 600, 480, 60], [720, 600, 480, 60], [560, 440, 160, 24], [80, 300, 40, 300], [1160, 300, 40, 300]], spawn: [[250, 560], [1030, 560]] },
  { name: 'Twin Towers', bg: ['#2a1630', '#6a2c4a'], block: '#ffe9dc', rects: [[140, 620, 1000, 50], [380, 450, 50, 170], [850, 450, 50, 170], [170, 410, 140, 24], [970, 410, 140, 24], [540, 330, 200, 24], [600, 190, 80, 20]], spawn: [[220, 580], [1060, 580]] },
  { name: 'The Steps', bg: ['#1d2b1a', '#47602f'], block: '#f4f0d0', rects: [[140, 620, 1000, 50], [340, 540, 600, 80], [490, 460, 300, 80], [120, 450, 160, 24], [1000, 450, 160, 24]], spawn: [[200, 580], [1080, 580]] },
  { name: 'The Cage', bg: ['#221a12', '#5c3b1e'], block: '#fbe7c6', rects: [[120, 640, 1040, 40], [120, 80, 1040, 30], [120, 110, 30, 300], [1130, 110, 30, 300], [480, 460, 320, 26], [280, 300, 120, 22], [880, 300, 120, 22]], spawn: [[260, 600], [1020, 600]] },
  { name: 'Islands', bg: ['#10203d', '#2b5c8a'], block: '#e5f1ff', rects: [[120, 560, 240, 40], [520, 620, 240, 40], [920, 560, 240, 40], [330, 390, 160, 24], [790, 390, 160, 24], [560, 230, 160, 24]], spawn: [[240, 520], [1040, 520]] },
  { name: 'The Wall', bg: ['#2b1820', '#6b2f3c'], block: '#ffe2e2', rects: [[100, 620, 1080, 50], [615, 330, 50, 290], [240, 470, 200, 24], [840, 470, 200, 24], [500, 230, 280, 24]], spawn: [[250, 580], [1030, 580]] },
  { name: 'The Bowl', bg: ['#1a1838', '#3f3a7a'], block: '#ece8ff', rects: [[300, 640, 680, 40], [200, 560, 120, 120], [960, 560, 120, 120], [100, 470, 120, 210], [1060, 470, 120, 210], [560, 420, 160, 24], [330, 300, 120, 22], [830, 300, 120, 22]], spawn: [[400, 600], [880, 600]] },
  { name: 'Sawmill', bg: ['#2a1a10', '#6a4020'], block: '#f6e3c8', rects: [[100, 620, 1080, 50], [250, 460, 220, 24], [810, 460, 220, 24], [540, 320, 200, 24]], spawn: [[220, 580], [1060, 580]] },
  { name: 'Laser Grid', bg: ['#0a1424', '#1a3a5a'], block: '#dff4ff', rects: [[140, 620, 1000, 50], [200, 480, 200, 24], [880, 480, 200, 24], [540, 400, 200, 24], [330, 320, 160, 24], [790, 320, 160, 24]], spawn: [[240, 580], [1040, 580]] },
  { name: 'The Forge', bg: ['#2a0e08', '#6a2410'], block: '#ffe6d0', rects: [[100, 620, 380, 50], [800, 620, 380, 50], [560, 470, 160, 24], [180, 460, 180, 24], [920, 460, 180, 24], [480, 320, 320, 24]], spawn: [[200, 580], [1080, 580]] },
  { name: 'Spike Pit', bg: ['#1a1020', '#4a2040'], block: '#f0e0ff', rects: [[100, 640, 1080, 40], [220, 500, 180, 24], [880, 500, 180, 24], [550, 420, 180, 24], [340, 340, 140, 22], [800, 340, 140, 22], [600, 210, 80, 20]], spawn: [[200, 600], [1080, 600]] },
  { name: 'Reactor', bg: ['#08201a', '#12503a'], block: '#dfffee', rects: [[160, 620, 960, 50], [260, 470, 180, 24], [840, 470, 180, 24], [560, 340, 160, 24], [120, 330, 120, 22], [1040, 330, 120, 22]], spawn: [[300, 580], [980, 580]] },
];

// The test range (not in the random rotation): a long floor, ledges at different heights and one
// thin wall, for trying out bouncing and wall-piercing shots.
const TEST_MAP = { name: 'Test Range', bg: ['#141c2a', '#2c3e5a'], block: '#e8eef8',
  rects: [[60, 620, 1160, 50], [700, 470, 26, 150], [820, 470, 200, 24], [520, 330, 200, 24], [900, 250, 200, 24], [60, 300, 30, 320], [1190, 300, 30, 320]],
  spawn: [[220, 580], [1000, 580]] };
// where test dummies stand (feet y), filled in this order
const DUMMY_SPOTS = [[900, 620], [1060, 620], [780, 620], [1140, 620], [920, 470], [620, 330], [1000, 250], [560, 620], [1000, 470], [840, 620], [700, 330], [1080, 250]];

// Arenas grow with the player count. The layouts above are drawn for 1280x720 (two players);
// for three or four players they are stretched wider (and a little taller), stepping stones are
// added wherever a ledge would be out of jumping reach, and extra spawn points are spread out.
const ARENA_SIZES = { 2: [1280, 720], 3: [1600, 900], 4: [1920, 1080] };
const arenaCache = {};
function buildArena(mi, n) {
  n = clamp(n, 2, 4);
  const key = mi + ':' + n; if (arenaCache[key]) return arenaCache[key];
  const base = mi === 'test' ? TEST_MAP : MAPS[mi], [WW, WH] = ARENA_SIZES[n], s = WW / 1280, sy = 1 + (s - 1) * 0.4;
  const tx = x => (x - 640) * s + WW / 2, ty = y => WH - (720 - y) * sy;
  const rects = base.rects.map(([x, y, w, h]) => {
    const wide = w >= h, nw = wide ? w * s : w, nh = wide ? h : h * sy, cx = tx(x + w / 2);
    return [Math.round(cx - nw / 2), Math.round(ty(y)), Math.round(nw), Math.round(nh)];
  });
  const a = { name: base.name, bg: base.bg, block: base.block, rects, WW, WH, spawn: [] };
  buildFeatures(a, mi, tx, ty, s, sy);
  const spawn0 = base.spawn.map(([x, y]) => [Math.round(tx(x)), Math.round(ty(y))]);
  if (n > 2) { fixReach(a, spawn0); a._spots = null; }
  a.spawn = n > 2 ? pickSpawns(a, spawn0, n) : spawn0;
  return (arenaCache[key] = a);
}
const STD_JUMP_H = (1000 * 1000) / (2 * 2300) * 0.9;
// rects reachable on foot from the spawn points, using the bot's jump rules
function reachedRects(a, starts) {
  const r = 20, spots = arenaSpots(a, r), seen = new Array(spots.length).fill(false), queue = [];
  for (const [x, y] of starts) spots.forEach((sp, i) => { if (!seen[i] && canHopIn(a.rects, { x, y: y + 18 }, sp, STD_JUMP_H, r)) { seen[i] = true; queue.push(i); } });
  while (queue.length) {
    const u = queue.shift();
    spots.forEach((sp, v) => { if (!seen[v] && canHopIn(a.rects, spots[u], sp, STD_JUMP_H, r)) { seen[v] = true; queue.push(v); } });
  }
  const out = new Set(); spots.forEach((sp, i) => { if (seen[i]) out.add(sp.rc); });
  return out;
}
function fixReach(a, starts) {
  for (let it = 0; it < 8; it++) {
    a._spots = null;
    const got = reachedRects(a, starts), spots = arenaSpots(a, 20);
    const missing = a.rects.filter(rc => !got.has(rc) && spots.some(sp => sp.rc === rc));
    if (!missing.length) return;
    for (const rc of missing) {
      const c = rc[0] + rc[2] / 2, inward = c < a.WW / 2 - 10 ? 1 : c > a.WW / 2 + 10 ? -1 : 0;
      const sides = inward ? [inward, -inward] : [-1, 1];
      let placed = 0;
      for (const side of sides) for (const drop of [150, 125, 100]) {
        const w = 130, nx = side > 0 ? rc[0] + rc[2] + 30 : rc[0] - 30 - w, ny = rc[1] + drop;
        const nr = [Math.round(nx), Math.round(ny), w, 22];
        if (nx < 30 || nx + w > a.WW - 30 || ny + 22 > a.WH - 20) continue;
        if (a.rects.concat(a.keepOut).some(q => nr[0] - 46 < q[0] + q[2] && nr[0] + nr[2] + 46 > q[0] && nr[1] - 46 < q[1] + q[3] && nr[1] + nr[3] + 46 > q[1])) continue;
        a.rects.push(nr); placed++;
        break;
      }
      void placed;
    }
  }
}
function pickSpawns(a, base, n) {
  const got = reachedRects(a, base);
  const spots = arenaSpots(a, 20).filter(sp => got.has(sp.rc) && sp.y > a.WH * 0.3);
  const out = base.slice(0, 2);
  while (out.length < n && spots.length) {
    let best = null, bd = -1;
    for (const sp of spots) {
      const d = Math.min(...out.map(([x, y]) => Math.hypot(x - sp.x, (y - sp.y) * 1.5)));
      if (d > bd + 0.5 || (Math.abs(d - bd) <= 0.5 && best && sp.y > best.y)) { bd = d; best = sp; }
    }
    out.push([best.x, best.y - 20]);
  }
  return out;
}
function arenaSpots(a, r) {
  a._spots = a._spots || {};
  const key = Math.round(r);
  if (a._spots[key]) return a._spots[key];
  const out = [];
  for (const rc of a.rects) {
    for (let sx = rc[0] + r + 4; sx <= rc[0] + rc[2] - r - 4; sx += 36) {
      const sy = rc[1] - r - 2;
      if (sy > 20 && freeIn(a.rects, sx, sy, r) && !spotOnSpikes(a, sx, sy, r)) out.push({ x: sx, y: sy, rc });
    }
    if (rc[2] < 2 * r + 8) { const sx = rc[0] + rc[2] / 2, sy = rc[1] - r - 2; if (sy > 20 && freeIn(a.rects, sx, sy, r) && !spotOnSpikes(a, sx, sy, r)) out.push({ x: sx, y: sy, rc }); }
  }
  return (a._spots[key] = out);
}

// ---------------------------------------------------------------- state
const G = {
  mode: 'none', role: null, me: 0, players: [], bullets: [], parts: [], texts: [],
  map: null, mapIdx: -1, phase: 'idle', phaseT: 0, scores: [0, 0], round: 0, myId: 0, cam: { x: W / 2, y: H / 2, z: 1 }, pings: {},
  timeScale: 1, slowT: 0, hitstop: 0, shake: 0, flash: 0, flashColor: '#fff', hurtVig: 0,
  zoom: 1, zoomX: W / 2, zoomY: H / 2, zoomT: 0, tasks: [], bulletSeq: 0, mapT: 0, wipeT: 1, wipeColor: '#000',
  banner: null, ko: 0, koText: 'K.O.!', pipAnim: [[], []], acc: 0, time: 0, ping: 0, roundEnding: false,
  botLevel: 1, stats: null, lastSend: 0, countdownSaid: -1, teams: null,
};
window.G = G;

function makePlayer(i, prof, ctrl) {
  const build = typeof cleanBuild === 'function' ? cleanBuild(prof.sk) : null;
  const pp = Math.max(0, Math.min(TUNE.prestCap, +prof.pp || 0)) | 0;
  const st = computeStats([], build, pp);
  return {
    i, build, pp, name: prof.name || ('P' + (i + 1)), color: prof.color || '#ff8a3d', hat: prof.hat || 'none', ctrl,
    cards: [], st, x: W / 2, y: H / 2, vx: 0, vy: 0, hp: st.maxhp, alive: true, aim: i ? Math.PI : 0,
    grounded: false, coyote: 0, wall: 0, airJumps: 0, jumpBuf: 0, landVy: 0,
    ammo: st.ammo, reloadT: 0, fireCd: 0, idleFire: 0, burstQ: 0, burstT: 0,
    blockCd: 0, blockT: 0, poisonT: 0, poisonDps: 0, poisonBy: -1, slowT: 0, slowAmt: 0, revives: 0,
    hitFlash: 0, sq: 1, sqv: 0, gunKick: 0, blinkT: rand(1, 4), blinkAnim: 0, ghostHp: st.maxhp, lastHurtBy: -1,
    stunT: 0, spawnT: 0, hpShown: st.maxhp, hpAcc: 0, hpAccT: 0, blockFlash: 0, readyFlash: 0, prevBlockCd: 0,
    net: { x: W / 2, y: H / 2, vx: 0, vy: 0, t: 0, b: 0, g: 0, rl: -1 },
    bot: { aim: 0, seeT: 0, strafe: 0, strafeT: 0, decided: new Map(), jit: 0, jitT: 0, hopT: 0 },
  };
}
const isHost = () => G.mode !== 'online' || G.role === 'host';
// Duos: with four players, G.teams[i] is 0 or 1 for each player (null in free-for-all).
// Teammates can't hurt each other, and a round ends when one team is left standing.
const TEAMS = [{ name: 'RED', color: '#ff5c6c' }, { name: 'BLUE', color: '#5ca8ff' }];
const teamOf = i => (G.teams ? G.teams[i] : i);
const ally = (a, b) => !!(G.teams && a && b && a !== b && G.teams[a.i] === G.teams[b.i]);
// nearest living opponent
function enemyOf(p, x = p.x, y = p.y) {
  let best = null, bd = 1e18;
  for (const q of G.players) if (q !== p && q.alive && !q.gone && !ally(p, q)) { const d = (q.x - x) ** 2 + (q.y - y) ** 2; if (d < bd) { bd = d; best = q; } }
  return best;
}
const activePlayers = () => G.players.filter(p => !p.gone);
const worldW = () => G.map.WW, worldH = () => G.map.WH;
function screenToWorld(sx, sy) { const c = G.cam; return { x: c.x + (sx - W / 2) / c.z, y: c.y + (sy - H / 2) / c.z }; }
const sfxOn = () => G.mode !== 'attract';
function sfx(name, ...a) { if (sfxOn()) SFX[name](...a); }
function send(m) { if (G.mode === 'online') Net.send(m); }
// host-authored flow events: run here and on the other side
function dispatch(m) { send(m); handleFlow(m); }
function later(sec, fn) { G.tasks.push({ at: performance.now() + sec * 1000, fn }); }

// ---------------------------------------------------------------- input
const keys = {};
const mouse = { x: W / 2, y: H / 2, l: false };
const pressQ = { jump: 0, block: 0, reload: 0, fire: 0 };
let padState = { mx: 0, ax: 0, ay: 0, fire: false, jump: false, block: false, use: false };
let canvas, ctx, stageScale = 1, dpr = 1;

function setupInput() {
  const JUMP = ['KeyW', 'ArrowUp'], BLOCK = ['Space', 'ShiftLeft', 'ShiftRight', 'KeyF', 'KeyQ'];
  addEventListener('keydown', e => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
    if (!e.repeat) {
      if (JUMP.includes(e.code)) pressQ.jump++;
      if (BLOCK.includes(e.code)) pressQ.block++;
      if (e.code === 'KeyR') pressQ.reload++;
    }
    keys[e.code] = true;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  });
  addEventListener('keyup', e => { keys[e.code] = false; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouse.l = false; padPrev.f = false; });
  canvas.addEventListener('mousemove', e => toWorld(e));
  addEventListener('mousemove', e => toWorld(e));
  canvas.addEventListener('mousedown', e => {
    SFX.init(); toWorld(e);
    if (e.button === 0) mouse.l = true;
    if (e.button === 2) pressQ.block++;
  });
  addEventListener('mouseup', e => { if (e.button === 0 && mouse.l) { mouse.l = false; pressQ.fire++; } });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
}
function toWorld(e) {
  const r = canvas.getBoundingClientRect();
  mouse.x = (e.clientX - r.left) / r.width * W;
  mouse.y = (e.clientY - r.top) / r.height * H;
}
let padPrev = {};
function pollPad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const gp = pads && [...pads].find(p => p && p.connected);
  if (!gp) { padState.use = false; return; }
  const ax = gp.axes[0] || 0, rx = gp.axes[2] || 0, ry = gp.axes[3] || 0;
  const btn = i => gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.4);
  padState.mx = Math.abs(ax) > 0.25 ? ax : (btn(14) ? -1 : btn(15) ? 1 : 0);
  if (Math.hypot(rx, ry) > 0.35) { padState.ax = rx; padState.ay = ry; padState.use = true; }
  padState.fire = btn(7) || btn(5);
  if (padPrev.f && !padState.fire) pressQ.fire++;
  const j = btn(0), b = btn(6) || btn(4) || btn(1), rl = btn(2);
  if (j && !padPrev.j) pressQ.jump++;
  if (b && !padPrev.b) pressQ.block++;
  if (rl && !padPrev.rl) pressQ.reload++;
  padState.jump = j; padPrev = { j, b, rl, f: padState.fire };
  if (padState.mx || j || padState.fire) padState.use = padState.use || Math.hypot(rx, ry) > 0.35;
}
function humanInput(p) {
  let mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  if (!mx && padState.mx) mx = clamp(padState.mx * 1.3, -1, 1);
  const mw = screenToWorld(mouse.x, mouse.y);
  let aim = Math.atan2(mw.y - p.y, mw.x - p.x);
  if (padState.use && Math.hypot(padState.ax, padState.ay) > 0.35) aim = Math.atan2(padState.ay, padState.ax);
  const inp = {
    mx, aim, jumpPress: pressQ.jump > 0, jumpHeld: !!(keys.KeyW || keys.ArrowUp || padState.jump),
    aiming: mouse.l || padState.fire, fire: pressQ.fire > 0, block: pressQ.block > 0, reload: pressQ.reload > 0,
  };
  pressQ.jump = pressQ.block = pressQ.reload = pressQ.fire = 0;
  return inp;
}

// ---------------------------------------------------------------- collision helpers
function boxHit(x, y, r, rc) { return x + r > rc[0] && x - r < rc[0] + rc[2] && y + r > rc[1] && y - r < rc[1] + rc[3]; }
function circleRect(x, y, r, rc) {
  const cx = clamp(x, rc[0], rc[0] + rc[2]), cy = clamp(y, rc[1], rc[1] + rc[3]);
  return (x - cx) ** 2 + (y - cy) ** 2 < r * r;
}
function segRect(x1, y1, x2, y2, rc, pad = 0) {
  let t0 = 0, t1 = 1; const dx = x2 - x1, dy = y2 - y1;
  const p = [-dx, dx, -dy, dy], q = [x1 - (rc[0] - pad), rc[0] + rc[2] + pad - x1, y1 - (rc[1] - pad), rc[1] + rc[3] + pad - y1];
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) { if (q[i] < 0) return false; continue; }
    const t = q[i] / p[i];
    if (p[i] < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
  }
  return true;
}
function losClear(x1, y1, x2, y2) { return !solids().some(rc => segRect(x1, y1, x2, y2, rc, 2)); }
function groundBelow(x, y, maxd) { return solids().some(rc => x >= rc[0] - 4 && x <= rc[0] + rc[2] + 4 && rc[1] >= y - 4 && rc[1] - y < maxd); }
function freeIn(rects, x, y, r) { return !rects.some(rc => boxHit(x, y, r, rc)); }
function freeSpot(x, y, r) { return freeIn(solids(), x, y, r); }

// ---------------------------------------------------------------- particles & effects
function part(o) { if (G.parts.length < 1800) G.parts.push(Object.assign({ x: 0, y: 0, vx: 0, vy: 0, life: 0.5, max: 0.5, size: 4, color: '#fff', type: 'dot', rot: 0, vr: 0, grav: 0, drag: 0.9 }, o)); }
function burst(x, y, n, color, spd, o = {}) {
  for (let k = 0; k < n; k++) {
    const a = o.angle !== undefined ? o.angle + rand(-(o.arc || Math.PI), o.arc || Math.PI) : rand(0, TAU);
    const s = rand(spd * 0.3, spd);
    const life = rand(o.lmin || 0.25, o.lmax || 0.6);
    part({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life, max: life, size: rand(o.smin || 2, o.smax || 5), color: Array.isArray(color) ? color[randi(color.length)] : color, type: o.type || 'dot', grav: o.grav || 0, drag: o.drag || 0.9, rot: rand(0, TAU), vr: rand(-12, 12) });
  }
}
function ring(x, y, r0, r1, color, life = 0.35, w = 4) { part({ x, y, type: 'ring', size: r0, r1, color, life, max: life, w }); }
function popText(x, y, text, color, size = 26, life = 0.9) { if (G.texts.length < 60) G.texts.push({ x: x + rand(-8, 8), y, vy: -140, text, color, size, life, max: life }); }
function shake(a) { G.shake = Math.min(28, G.shake + a); }
function flash(a, c = '#fff') { G.flash = Math.max(G.flash, a); G.flashColor = c; }
function dust(x, y, n, dir = 0) { burst(x, y, n, ['#ffffffaa', '#ffffff66'], 180, { angle: dir ? (dir > 0 ? 0 : Math.PI) : -Math.PI / 2, arc: 1.2, type: 'smoke', smin: 4, smax: 9, lmin: 0.25, lmax: 0.5, drag: 0.86 }); }
function lighten(hex, f) {
  const n = parseInt(hex.slice(1, 7), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  if (f > 0) { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; } else { r *= 1 + f; g *= 1 + f; b *= 1 + f; }
  return '#' + [r, g, b].map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
}
const glowCache = {};
function glow(color) {
  if (glowCache[color]) return glowCache[color];
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, color + 'ff'); gr.addColorStop(0.35, color + '88'); gr.addColorStop(1, color + '00');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return (glowCache[color] = c);
}

// ---------------------------------------------------------------- round flow (host runs, all apply)
// owner: 0 = host's human, 1..3 = guest peer ids, 'b' = a bot run by the host. bl = bot level.
function profileOf(p) { return { name: p.name, color: p.color, hat: p.hat, owner: p.owner, bl: p.botLevel, sk: p.build, pp: p.pp || 0, tm: G.teams ? G.teams[p.i] : undefined }; }
// teams from the players' profiles: only a 2 + 2 split counts, anything else is free-for-all
function teamsFrom(profiles) {
  const tm = profiles.map(pr => pr.tm);
  return profiles.length === 4 && tm.filter(t => t === 0).length === 2 && tm.filter(t => t === 1).length === 2 ? tm : null;
}
function hostStartMatch(profiles) {
  G.tasks = []; G.pings = {};
  dispatch({ t: 'match', p: profiles || activePlayers().map(profileOf), tu: G.mode === 'online' ? Tune.netValues() : undefined });
  later(0.05, hostStartRound);
}
function hostStartRound() {
  let mi; do { mi = randi(MAPS.length); } while (mi === G.mapIdx && MAPS.length > 1);
  dispatch({ t: 'round', m: mi, n: G.round + 1 });
}
function checkRoundEnd() {
  if (!isHost() || G.phase !== 'fight' || G.roundEnding || G.mode === 'test') return;
  if (new Set(activePlayers().filter(p => p.alive).map(p => teamOf(p.i))).size > 1) return;
  G.roundEnding = true;
  later(1.5, () => {
    if (G.phase !== 'fight') return;
    const al = activePlayers().filter(p => p.alive);
    const w = new Set(al.map(p => teamOf(p.i))).size === 1 ? al[0].i : -1;
    dispatch(G.teams && w >= 0 ? { t: 'score', w, tw: teamOf(w) } : { t: 'score', w });
    later(1.7, () => {
      if (G.phase !== 'roundEnd') return;
      if (w >= 0 && G.scores[w] >= TUNE.winRounds) {
        if (G.mode === 'attract') { G.players.forEach(p => { p.cards = []; }); G.scores = G.scores.map(() => 0); hostStartRound(); return; }
        dispatch({ t: 'over', w });
      } else if (w < 0) hostStartRound();
      else {
        const hands = {};
        for (const p of activePlayers()) if (teamOf(p.i) !== teamOf(w)) hands[p.i] = isBirdDog(p) ? birdDogHand() : dealCards(5);
        dispatch({ t: 'pick', hands });
      }
    });
  });
}
// Cheat: a player named "Bird Dog" (any capitals) always finds a Legendary in their hand.
// The host deals the cards, so it works online too.
const isBirdDog = p => (p.name || '').trim().toLowerCase().replace(/\s+/g, ' ') === 'bird dog';
function birdDogHand() {
  const hand = dealCards(5);
  if (hand.some(id => CARD_BY_ID[id].rar === 3)) return hand;
  const legends = CARDS.filter(c => c.rar === 3).map(c => c.id);
  hand[randi(hand.length)] = legends[randi(legends.length)];
  return hand;
}
function hostGrant(who, id) {
  if (G.phase !== 'pick' || !G.pending || !G.pending.has(who) || !(G.hands[who] || []).includes(id)) return;
  dispatch({ t: 'grant', who, c: id });
  hostFinishPicks();
}
function hostFinishPicks() {
  if (G.phase === 'pick' && G.pending.size === 0 && !G.pickDone) { G.pickDone = true; later(G.mode === 'attract' ? 0.4 : 2.1, hostStartRound); }
}
// a player dropped out mid-match
function hostAfterLeave() {
  if (G.phase === 'over' || G.phase === 'idle') return;
  const act = activePlayers();
  if (new Set(act.map(p => teamOf(p.i))).size < 2) { G.tasks = []; dispatch({ t: 'over', w: act.length ? act[0].i : -1 }); return; }
  if (G.phase === 'pick') hostFinishPicks(); else checkRoundEnd();
}
// A pick made on this machine (by the human or a bot).
function localPick(who, id) {
  if (isHost()) hostGrant(who, id);
  else send({ t: 'picked', who, c: id });
}
function botPick(who, cards) {
  const pref = c => CARD_BY_ID[c].rar * 2 + Math.random() * 2.5;
  const best = cards.slice().sort((a, b) => pref(b) - pref(a))[0];
  if (G.mode === 'attract') { later(0.3, () => hostGrant(who, best)); return; }
  if (G.pending.size > 1) { later(rand(1.6, 3.2), () => hostGrant(who, best)); return; }
  // the only picker: everyone watches, so show it thinking
  const hover = i => { if (G.phase === 'pick' && G.pending.has(who)) { UI.remoteHover(i); send({ t: 'hov', i }); } };
  let t = 0.9;
  for (let k = 0; k < 3; k++) { const idx = randi(cards.length); t += rand(0.35, 0.6); later(t, () => hover(idx)); }
  later(t + 0.5, () => hover(cards.indexOf(best)));
  later(t + 0.9, () => hostGrant(who, best));
}

function handleFlow(m) {
  switch (m.t) {
    case 'match': {
      if (G.mode === 'online' && !isHost()) Tune.useHost(m.tu); // everyone plays with the host's numbers
      G.players = m.p.map((pr, i) => {
        const ctrl = pr.owner === 'b' ? (isHost() ? 'bot' : 'remote') : (pr.owner === G.myId ? 'human' : 'remote');
        const p = makePlayer(i, pr, ctrl); p.owner = pr.owner; if (pr.bl !== undefined && pr.bl !== null) p.botLevel = pr.bl;
        return p;
      });
      G.me = Math.max(0, G.players.findIndex(p => p.ctrl === 'human'));
      G.teams = teamsFrom(m.p);
      const N = G.players.length, z = () => new Array(N).fill(0);
      G.scores = z(); G.round = 0; G.mapIdx = -1; G.pipAnim = G.players.map(() => []);
      G.stats = { dmg: z(), shots: z(), hits: z(), kills: z() };
      G.pending = new Set(); G.hands = {};
      UI.hideResults && UI.hideResults();
      break;
    }
    case 'round': beginRound(m.m, m.n); break;
    case 'score': {
      G.phase = 'roundEnd'; G.phaseT = 0;
      if (m.w >= 0 && G.players[m.w] && G.teams && m.tw !== undefined) {
        // the whole team scores; every member's diamonds fill together
        G.players.forEach(q => { if (G.teams[q.i] === m.tw) { G.scores[q.i]++; G.pipAnim[q.i][G.scores[q.i] - 1] = performance.now(); } });
        const mine = G.players[G.me] && G.players[G.me].ctrl === 'human' && G.teams[G.me] === m.tw;
        G.banner = { text: mine ? 'YOUR TEAM TAKES THE ROUND' : TEAMS[m.tw].name + ' TEAM TAKES THE ROUND', color: TEAMS[m.tw].color, t: 0 };
        sfx('point');
      } else if (m.w >= 0 && G.players[m.w]) {
        G.scores[m.w]++;
        G.pipAnim[m.w][G.scores[m.w] - 1] = performance.now();
        const p = G.players[m.w], you = m.w === G.me && G.players[m.w].ctrl === 'human';
        G.banner = { text: (you ? 'YOU TAKE' : p.name.toUpperCase() + ' TAKES') + ' THE ROUND', color: p.color, t: 0 };
        sfx('point');
      } else { G.banner = { text: 'DRAW!', color: '#ffffff', t: 0 }; }
      break;
    }
    case 'pick': {
      G.phase = 'pick'; G.phaseT = 0; G.banner = null; G.bullets = []; G.pickDone = false;
      G.hands = {}; for (const k in m.hands) G.hands[+k] = m.hands[k];
      G.pending = new Set(Object.keys(G.hands).map(Number));
      if (G.mode !== 'attract') UI.showPick(G.hands);
      if (isHost()) for (const i of G.pending) if (G.players[i].ctrl === 'bot') botPick(i, G.hands[i]);
      break;
    }
    case 'grant': {
      const p = G.players[m.who]; if (!p) break;
      if (G.pending) G.pending.delete(m.who);
      p.cards.push(m.c); p.st = computeStats(p.cards, p.build, p.pp);
      if (G.mode !== 'attract') UI.onGrant(m.who, m.c);
      break;
    }
    case 'left': {
      const p = G.players[m.i]; if (!p || p.gone) break;
      p.gone = true;
      if (p.alive) { p.alive = false; burst(p.x, p.y, 20, p.color, 400, { type: 'shard', grav: 900 }); }
      if (G.pending) G.pending.delete(m.i);
      if (G.mode !== 'attract') { UI.toast(p.name + ' left the match'); UI.onGrant(-1); }
      if (isHost()) hostAfterLeave();
      break;
    }
    case 'over': {
      G.phase = 'over'; G.phaseT = 0; G.banner = null;
      if (G.mode !== 'attract') UI.showResults(m.w);
      break;
    }
  }
}

function beginRound(mi, n) {
  G.mapIdx = mi; G.map = buildArena(mi, G.players.length); G.round = n;
  G.phase = 'countdown'; G.phaseT = 0; G.bullets = []; G.roundEnding = false; G.mapT = 0; G.wipeT = 0; G.camSnap = true;
  pressQ.jump = pressQ.block = pressQ.reload = pressQ.fire = 0; mouse.l = false;
  resetWorld();
  G.wipeColor = G.map.bg[1]; G.banner = null; G.ko = 0; G.countdownSaid = -1; G.timeScale = 1; G.slowT = 0; G.zoomT = 0;
  G.players.forEach((p, i) => {
    p.st = computeStats(p.cards, p.build, p.pp); p.alive = !p.gone; p.hp = p.st.maxhp; p.ghostHp = p.hp; p.hpShown = p.hp; p.hpAcc = 0;
    p.ammo = p.st.ammo; p.reloadT = 0; p.fireCd = 0; p.burstQ = 0; p.blockCd = p.st.blockBlast > 0 || p.st.meleeKb > 0 ? p.st.blockCd : 0; p.blockT = 0; // Shield Burst starts the round charging
    p.poisonT = 0; p.slowT = 0; p.revives = p.st.revives; p.stunT = 0; p.bubble = p.st.bubble; p.stunFx = 0;
    p.lastHurtBy = -1; p.standOn = null; p.flyFuel = undefined; p.flying = false; p.hazT = 0; p.ramT = 0; p.droneCd = 0.6;
    const [sx, sy] = G.map.spawn[i] || G.map.spawn[i % 2];
    p.x = sx; p.y = sy - p.st.size + 20; p.vx = 0; p.vy = 0; p.spawnT = 0;
    p.aim = sx < G.map.WW / 2 ? 0 : Math.PI; p.net = { x: p.x, y: p.y, vx: 0, vy: 0, t: performance.now(), b: 0, g: 1, rl: -1 };
    p.bot.decided.clear(); p.bot.goal = null;
  });
  if (G.mode !== 'attract') UI.hideCards();
}

// ---------------------------------------------------------------- simulation
function step(dt) {
  G.time += dt; G.phaseT += dt; G.mapT += dt;
  if (G.phase === 'countdown') {
    const n = 3 - Math.floor(G.phaseT / 0.75);
    if (n !== G.countdownSaid && n >= 1) { G.countdownSaid = n; sfx('count', n); }
    if (G.phaseT >= 2.25) { G.phase = 'fight'; G.phaseT = 0; sfx('count', 0); shake(6); }
  }
  const frozen = G.phase === 'pick' || G.phase === 'over' || G.phase === 'idle';
  updateWorld(dt);
  for (const p of G.players) {
    if (p.ctrl === 'remote') { updateRemote(p, dt); continue; }
    if (G.mode === 'test') testTick(p, dt);
    if (!p.alive || p.gone || frozen) continue;
    const inp = p.ctrl === 'human' ? humanInput(p) : p.pr ? practiceInput(p, dt) : botInput(p, dt);
    updateLocal(p, inp, dt);
  }
  if (!frozen) updateBullets(dt);
}

function updateLocal(p, inp, dt) {
  const s = p.st, r = s.size;
  p.fireCd -= dt; p.blockCd -= dt; p.blockT -= dt; p.coyote -= dt; p.jumpBuf -= dt; p.slowT -= dt; p.stunT -= dt;
  p.aim = inp.aim;
  if (s.regen && p.hp < s.maxhp && G.phase === 'fight') p.hp = Math.min(s.maxhp, p.hp + s.regen * dt);
  if (p.poisonT > 0) {
    p.poisonT -= dt; p.hp -= p.poisonDps * dt;
    if (Math.random() < dt * 14) part({ x: p.x + rand(-r, r), y: p.y + rand(-r, r), vy: -60, life: 0.6, max: 0.6, size: rand(3, 6), color: '#8dff5a', type: 'bubble', drag: 0.98 });
    if (p.hp <= 0) { killLocal(p, p.poisonBy); return; }
  }
  // movement
  const spd = s.speed * (p.slowT > 0 ? 1 - p.slowAmt : 1) * (1 + s.adren * clamp(1 - p.hp / s.maxhp, 0, 1));
  const accel = (p.grounded ? 5200 : 2700) * (p.stunT > 0 ? 0.2 : 1);
  p.vx = approach(p.vx, inp.mx * spd, accel * dt);
  if (inp.jumpPress) p.jumpBuf = 0.13;
  if (p.jumpBuf > 0) {
    if (p.grounded || p.coyote > 0) {
      p.vy = -s.jump * (p.slowT > 0 ? 0.85 : 1); p.jumpBuf = 0; p.coyote = 0; p.grounded = false;
      p.sq = 1.35; p.sqv = 0; dust(p.x, p.y + r, 6); sfx('jump');
    } else if (p.wall !== 0) {
      p.vy = -s.jump * 0.92; p.vx = -p.wall * spd * 1.25; p.jumpBuf = 0; p.sq = 1.3; p.sqv = 0;
      dust(p.x + p.wall * r, p.y, 7, -p.wall); sfx('jump');
    } else if (p.airJumps > 0) {
      p.airJumps--; p.vy = -s.jump * 0.85; p.jumpBuf = 0; p.sq = 1.3; p.sqv = 0;
      ring(p.x, p.y + r, 6, r + 16, '#ffffff', 0.3, 3); burst(p.x, p.y + r, 8, '#ffffff', 220, { angle: Math.PI / 2, arc: 0.8, type: 'spark' }); sfx('jump');
    }
  }
  updateWings(p, inp, dt);
  let g = GRAV * s.pgrav * (p.vy < 0 && !inp.jumpHeld && !p.flying ? 2 : 1);
  p.vy = Math.min(p.vy + g * dt, 1500);
  if (p.wall !== 0 && p.vy > 250 && inp.mx === p.wall) { p.vy = 250; if (Math.random() < dt * 30) dust(p.x + p.wall * r, p.y + r * 0.5, 1); }
  moveAndCollide(p, dt);

  // gun
  if (p.reloadT > 0) { p.reloadT -= dt; if (p.reloadT <= 0) { p.ammo = s.ammo; p.readyFlash = 1; } }
  p.idleFire += dt;
  if (inp.reload && p.ammo < s.ammo && p.reloadT <= 0) p.reloadT = s.reload;
  if (s.infinite) p.ammo = s.ammo;
  if (p.ammo < s.ammo && p.reloadT <= 0 && p.idleFire > 1.6) p.reloadT = s.reload;
  const canShoot = G.phase === 'fight';
  if (p.burstQ > 0) { p.burstT -= dt; if (p.burstT <= 0 && canShoot) { fireVolley(p); p.burstQ--; p.burstT = 0.07; } }
  p.aiming = !!inp.aiming && p.ctrl === 'human';
  if (p.aiming) p.aimT = (p.aimT || 0) + dt; else if (!inp.fire) p.aimT = 0;
  if (inp.fire) p.fireBuf = p.ctrl === 'human' ? 0.3 : 0.02;
  p.fireBuf = (p.fireBuf || 0) - dt;
  if (inp.fire && p.ctrl === 'human' && canShoot && p.ammo <= 0) sfx('click');
  if (p.fireBuf > 0 && canShoot && p.fireCd <= 0 && p.ammo > 0 && p.burstQ === 0) {
    p.fireBuf = 0; p.aimT = 0;
    if (!s.infinite) p.ammo--;
    p.fireCd = s.rate; p.idleFire = 0; p.reloadT = 0;
    fireVolley(p); p.burstQ = s.burst - 1; p.burstT = 0.07;
    if (s.thunder) thunderCall(p);
    if (p.ammo <= 0) p.reloadT = s.reload;
  }
  updateDrone(p, dt);
  // block
  if (inp.block && p.blockCd <= 0 && (G.phase === 'fight' || G.phase === 'countdown' || G.phase === 'roundEnd')) doBlock(p);
  if (p.prevBlockCd > 0 && p.blockCd <= 0) p.readyFlash = Math.max(p.readyFlash, 0.6);
  p.prevBlockCd = p.blockCd;
  // out of bounds
  if (p.y > worldH() + 140 || p.x < -220 || p.x > worldW() + 220 || p.y < -900) {
    if (G.phase === 'fight') { G.ko = 1; G.koText = 'RING OUT!'; killLocal(p, p.lastHurtBy, true); }
    else { const [sx, sy] = G.map.spawn[p.i]; p.x = sx; p.y = sy - r; p.vx = p.vy = 0; }
  }
}

function moveAndCollide(p, dt) {
  const r = p.st.size;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(p.vx), Math.abs(p.vy)) * dt / (r * 0.5)));
  const wasGround = p.grounded; p.grounded = false; p.wall = 0; p.standOn = null;
  let landV = 0; const S = solids();
  for (let k = 0; k < steps; k++) {
    p.x += p.vx * dt / steps;
    for (const rc of S) if (boxHit(p.x, p.y, r, rc)) {
      if (Math.abs(p.vx) > 700) { shake(Math.abs(p.vx) / 220); burst(p.x + Math.sign(p.vx) * r, p.y, 10, '#ffffff', 300, { angle: p.vx > 0 ? Math.PI : 0, arc: 1, type: 'spark' }); }
      if (p.vx > 0) p.x = rc[0] - r; else if (p.vx < 0) p.x = rc[0] + rc[2] + r;
      else p.x = p.x < rc[0] + rc[2] / 2 ? rc[0] - r : rc[0] + rc[2] + r;
      p.vx = 0;
    }
    p.y += p.vy * dt / steps;
    for (const rc of S) if (boxHit(p.x, p.y, r, rc)) {
      if (p.vy >= 0) { p.y = rc[1] - r; p.grounded = true; p.standOn = rc; landV = Math.max(landV, p.vy); }
      else { p.y = rc[1] + rc[3] + r; if (p.vy < -500) p.sq = 0.8; }
      p.vy = 0;
    }
  }
  for (const rc of S) {
    if (p.y + r * 0.6 > rc[1] && p.y - r * 0.6 < rc[1] + rc[3]) {
      if (Math.abs(p.x + r - rc[0]) < 3) p.wall = 1;
      else if (Math.abs(p.x - r - (rc[0] + rc[2])) < 3) p.wall = -1;
    }
  }
  if (p.grounded) {
    p.coyote = 0.1; p.airJumps = p.st.airJumps;
    if (!wasGround && landV > 300) {
      p.sq = clamp(1 - landV / 2400, 0.55, 0.85); p.sqv = 0; dust(p.x, p.y + r, Math.min(12, landV / 120));
      if (landV > 900) shake(landV / 300);
      sfx('land');
    }
  }
}

function fireVolley(p) {
  const s = p.st, n = s.shots, r = s.size;
  const spreadTot = n > 1 ? Math.min(1.3, 0.1 * (n - 1) + s.spread) : 0;
  const list = [];
  // skill tree: Deadeye crits double a whole volley; Rage hits harder the more you are hurt
  const crit = s.crit > 0 && Math.random() < s.crit;
  let dmg = s.dmg * (crit ? 2 : 1) * (1 + s.rage * clamp(1 - p.hp / s.maxhp, 0, 1));
  if (s.airDmg && !p.grounded) dmg *= 1 + s.airDmg;
  if (!s.infinite && !p.burstQ) { if (s.firstDmg && p.ammo === s.ammo - 1) dmg *= 1 + s.firstDmg; if (s.lastDmg && p.ammo === 0) dmg *= 1 + s.lastDmg; }
  for (let k = 0; k < n; k++) {
    const a = p.aim + (n > 1 ? -spreadTot / 2 + spreadTot * k / (n - 1) : 0) + rand(-s.spread, s.spread) * 0.6;
    const v = s.bspeed * (n > 1 ? rand(0.88, 1.08) : 1);
    list.push({
      id: p.i * 1e7 + (++G.bulletSeq), o: p.i, x: p.x + Math.cos(a) * (r + 10), y: p.y + Math.sin(a) * (r + 10),
      vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: s.bsize * (crit ? 1.4 : 1), d: dmg, cr: crit ? 1 : 0, bn: s.bounces, ex: s.explode, hm: s.homing,
      gh: s.ghost, lf: s.life, ps: s.poison, sl: s.slow, kb: s.knock, sp: s.split, gv: s.bgrav, ls: s.lifesteal, bh: s.hole,
      pc: s.pierce, wv: s.wave, ac: s.accel, gr: s.grow, xe: s.execute, sn: s.stun, bb: s.bounceDmg,
    });
  }
  spawnBullets(list);
  send({ t: 'shot', b: list });
  const kick = Math.min(260, 40 + s.dmg * 1.2);
  p.vx -= Math.cos(p.aim) * kick * (p.grounded ? 0.5 : 1) * Math.min(s.recoil, 3);
  if (s.recoil > 1) { // rocket jump: the kick works upward too
    p.vy = Math.max(-1300, p.vy - Math.sin(p.aim) * Math.max(kick, 110) * (s.recoil - 1) * 1.1);
    if (Math.sin(p.aim) > 0.4) { p.grounded = false; burst(p.x, p.y + s.size, 8, ['#ffb02e', '#ffffff'], 300, { angle: Math.PI / 2, arc: 0.9, type: 'fire', smin: 4, smax: 8, lmin: 0.15, lmax: 0.3 }); }
  }
  if (G.stats) G.stats.shots[p.i]++;
}
function spawnBullets(list) {
  for (const b of list) {
    b.age = 0; b.trail = []; b.hidden = 0; b.dead = false;
    G.bullets.push(b);
  }
  const b = list[0], p = G.players[b.o];
  if (p) {
    if (!b.dr) p.gunKick = 1;
    const a = Math.atan2(b.vy, b.vx), mx = b.x, my = b.y;
    burst(mx, my, 6 + list.length, [p.color, '#fff6c8', '#ffffff'], 380, { angle: a, arc: 0.45, type: 'spark', lmin: 0.08, lmax: 0.18 });
    part({ x: mx, y: my, type: 'flash', size: 16 + b.r * 2, color: '#fff6c8', life: 0.07, max: 0.07 });
    if (p.ctrl === 'human' && !b.dr) shake(1.5 + b.d / 40);
    sfx('shoot', b.r > 8);
  }
}

function updateBullets(dt) {
  for (const b of G.bullets) {
    if (b.dead) continue;
    b.age += dt;
    if (b.age > b.lf) { b.dead = true; burst(b.x, b.y, 4, colorOf(b.o), 80, { type: 'smoke', smin: 3, smax: 6 }); continue; }
    if (b.hm) {
      const e = enemyOf(G.players[b.o] || {}, b.x, b.y);
      if (e && e.i !== b.o && b.age > 0.08) { // only ever curves toward someone else
        const sp = Math.hypot(b.vx, b.vy), cur = Math.atan2(b.vy, b.vx), want = Math.atan2(e.y - b.y, e.x - b.x);
        let d = want - cur; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU;
        const na = cur + clamp(d, -TUNE.homingTurn * b.hm * dt, TUNE.homingTurn * b.hm * dt);
        b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp;
      }
    } else b.vy += b.gv * dt;
    if (b.wv) { const w = b.wv * 9 * Math.cos(b.age * 15) * dt, c = Math.cos(w), sn = Math.sin(w); const vx = b.vx; b.vx = vx * c - b.vy * sn; b.vy = vx * sn + b.vy * c; }
    if (b.ac) { const sp0 = Math.hypot(b.vx, b.vy), f = Math.min(1 + b.ac * dt * 1.6, 3200 / Math.max(1, sp0)); if (f > 1) { b.vx *= f; b.vy *= f; } }
    if (b.gr && b.r < 34) { b.r = Math.min(34, b.r + b.gr * dt); b.d *= 1 + 0.035 * b.gr * dt; }
    if (b.hidden > 0) b.hidden -= dt;
    const sp = Math.hypot(b.vx, b.vy);
    const n = Math.max(1, Math.ceil(sp * dt / Math.max(3, b.r)));
    for (let k = 0; k < n && !b.dead; k++) {
      const px = b.x, py = b.y;
      b.x += b.vx * dt / n; b.y += b.vy * dt / n;
      if (!b.gh) {
        for (const f of G.flails || []) if ((b.x - f.bx) ** 2 + (b.y - f.by) ** 2 < (FLAIL_R + b.r) ** 2) { burst(b.x, b.y, 6, '#ffffff', 300, { type: 'spark', lmin: 0.08, lmax: 0.2 }); bulletDie(b, px, py, false); break; }
        if (b.dead) break;
        for (const rc of solids()) {
          if (!circleRect(b.x, b.y, b.r, rc)) continue;
          if (b.bn > 0) {
            const inX = px + b.r > rc[0] && px - b.r < rc[0] + rc[2];
            if (inX) b.vy = -b.vy; else b.vx = -b.vx;
            b.x = px; b.y = py; b.bn--; if (b.bb) b.d *= 1 + b.bb;
            burst(b.x, b.y, 5, '#ffffff', 200, { type: 'spark', lmin: 0.1, lmax: 0.2 }); sfx('bounce');
          } else { bulletDie(b, px, py, true); }
          break;
        }
        if (b.dead) break;
      } else { // ghost bullets lose half their damage each time they go through a wall
        const inW = solids().some(rc => circleRect(b.x, b.y, b.r, rc));
        if (inW && !b.inW) { b.d *= TUNE.ghostWall; burst(b.x, b.y, 6, ['#b9a8ff', '#ffffff'], 160, { type: 'spark', lmin: 0.1, lmax: 0.25 }); }
        b.inW = inW;
      }
      for (const p of G.players) {
        if (!p.alive || p.gone || (p.i === b.o && (!TUNE.selfHit || b.age < 0.3)) || (b.hv && b.hv.includes(p.i)) || ally(G.players[b.o], p)) continue;
        const rr = p.st.size + b.r;
        if ((b.x - p.x) ** 2 + (b.y - p.y) ** 2 > rr * rr) continue;
        if (p.ctrl !== 'remote') { localBulletHit(p, b); break; }
        if (b.hidden <= 0 && b.hiddenFor !== p.i) { b.hidden = 0.3; b.hiddenFor = p.i; }
      }
    }
    if (b.hidden <= 0) b.hiddenFor = -1;
    if (b.x < -400 || b.x > worldW() + 400 || b.y > worldH() + 400) b.dead = true;
    b.trail.push(b.x, b.y); if (b.trail.length > 16) b.trail.splice(0, 2);
  }
  G.bullets = G.bullets.filter(b => !b.dead);
}
const colorOf = i => (G.players[i] ? G.players[i].color : '#ffffff');

function bulletDie(b, x, y, wall) {
  b.dead = true;
  burst(x, y, 7, [colorOf(b.o), '#ffffff'], 260, { type: 'spark', lmin: 0.1, lmax: 0.25 });
  if (b.bh) spawnHole(x, y, b.o, b.bh);
  if (b.ex > 0) explosion(x, y, b.ex, b.d * 0.6, b.o, b.kb);
  if (wall && b.sp > 0) {
    const base = Math.atan2(-b.vy, -b.vx), kids = [];
    for (let k = 0; k < b.sp; k++) {
      const a = base + (k - (b.sp - 1) / 2) * 0.55, v = Math.hypot(b.vx, b.vy) * 0.7;
      kids.push({ pc: 0, wv: b.wv, ac: 0, gr: 0, xe: b.xe, sn: b.sn, bb: 0, id: b.id + 's' + k, o: b.o, x: x + Math.cos(a) * 6, y: y + Math.sin(a) * 6, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.max(3, b.r * 0.7), d: b.d * 0.4, bn: 0, ex: 0, hm: 0, gh: 0, lf: 0.8, ps: b.ps, sl: b.sl, kb: b.kb * 0.5, sp: 0, gv: b.gv, ls: b.ls, age: 0.3, trail: [], hidden: 0, dead: false });
    }
    G.bullets.push(...kids);
  }
}

function localBulletHit(p, b) {
  if (p.blockT <= 0 && p.bubble > 0) {
    const ev = { t: 'blk', id: b.id, v: p.i, x: Math.round(b.x), y: Math.round(b.y), bu: 1 };
    send(ev); applyBlock(ev); return;
  }
  if (p.blockT <= 0 && p.st.dodge > 0 && !b.dodged && Math.random() < p.st.dodge) {
    b.dodged = 1; // one roll per bullet
    const ev = { t: 'blk', id: b.id, v: p.i, x: Math.round(b.x), y: Math.round(b.y), dg: 1 };
    send(ev); applyBlock(ev); return;
  }
  if (p.blockT > 0) {
    const ev = { t: 'blk', id: b.id, v: p.i, x: b.x, y: b.y };
    send(ev); applyBlock(ev);
    if (p.st.reflect) {
      const sh = G.players[b.o], e = sh && sh !== p && sh.alive ? sh : enemyOf(p);
      const sp = Math.hypot(b.vx, b.vy) * 1.1;
      const a = e ? Math.atan2(e.y - b.y, e.x - b.x) : Math.atan2(-b.vy, -b.vx);
      const nb = Object.assign({}, b, { id: p.i * 1e7 + (++G.bulletSeq), o: p.i, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, trail: undefined, age: undefined, hm: Math.max(b.hm, 0.4) });
      delete nb.trail; delete nb.age; delete nb.hidden; delete nb.dead; delete nb.hiddenFor;
      spawnBullets([nb]); send({ t: 'shot', b: [nb] });
    }
    return;
  }
  const sp = Math.hypot(b.vx, b.vy) || 1;
  const exe = b.xe > 0 && p.hp < p.st.maxhp * 0.35;
  const d = b.d * (exe ? 1 + b.xe : 1);
  const ev = { t: 'hit', id: b.id, v: p.i, o: b.o, d: Math.round(d * 10) / 10, x: Math.round(b.x), y: Math.round(b.y), ex: b.ex, ls: b.ls, kb: b.kb, bh: b.bh || 0, cr: b.cr || 0, pc: b.pc > 0 ? 1 : 0, xe: exe ? 1 : 0 };
  send(ev); applyHit(ev);
  hurtLocal(p, d, b.o, b.vx / sp * b.kb, b.vy / sp * b.kb * 0.6 - b.kb * 0.45, { poison: b.ps * b.d / 3, slow: b.sl, stun: b.sn });
  // thorns: whoever shot you gets pricked (an area hit on them, so it lands on their own machine)
  const sh = G.players[b.o];
  if (p.st.thorns > 0 && sh && sh !== p && sh.alive) {
    const tv = { t: 'aoe', o: p.i, x: Math.round(sh.x), y: Math.round(sh.y), r: 70, d: p.st.thorns, kb: 250, th: 1 }; send(tv); applyAoe(tv);
  }
}

function applyHit(ev) {
  const b = G.bullets.find(q => q.id === ev.id);
  if (b) { if (ev.pc && b.pc > 0) { b.pc--; (b.hv = b.hv || []).push(ev.v); } else b.dead = true; }
  const v = G.players[ev.v], o = G.players[ev.o];
  if (v) {
    if (ev.cr) { popText(ev.x, ev.y - 30, 'CRIT!', '#ffd23f', 30, 0.8); ring(ev.x, ev.y, 6, 60, '#ffd23f', 0.3, 5); }
    if (b && b.sn) v.stunFx = Math.max(v.stunFx || 0, b.sn);
    if (ev.xe) { popText(ev.x, ev.y - 52, 'EXECUTE!', '#ff4f6a', 26, 0.8); ring(ev.x, ev.y, 6, 70, '#ff4f6a', 0.3, 6); }
    if (ev.pc) burst(ev.x, ev.y, 10, ['#ffffff', '#bff6ff'], 700, { angle: b ? Math.atan2(b.vy, b.vx) : 0, arc: 0.3, type: 'spark', lmin: 0.1, lmax: 0.25 });
    v.hitFlash = 1; v.sq = 0.75; v.sqv = 0;
    burst(ev.x, ev.y, 14 + Math.min(20, ev.d / 2), [v.color, lighten(v.color, 0.4), '#ffffff'], 420, { type: 'dot', smin: 3, smax: 7, grav: 900, lmin: 0.3, lmax: 0.7 });
    burst(ev.x, ev.y, 8, '#ffffff', 600, { type: 'spark', lmin: 0.08, lmax: 0.2 });
    ring(ev.x, ev.y, 4, 30 + ev.d, '#ffffff', 0.25, 3);
    shake(3 + ev.d / 10);
    if (ev.d >= 40) G.hitstop = Math.max(G.hitstop, 0.045);
  }
  if (o && o.ctrl !== 'remote' && ev.ls > 0 && o.alive && G.phase === 'fight') o.hp = Math.min(o.st.maxhp, o.hp + ev.d * ev.ls);
  if (G.stats && o) { G.stats.dmg[ev.o] += ev.d; G.stats.hits[ev.o]++; }
  sfx('hit');
  if (ev.ex > 0) explosion(ev.x, ev.y, ev.ex, ev.d * 0.6, ev.o, ev.kb);
  if (ev.bh) spawnHole(ev.x, ev.y, ev.o, ev.bh);
}
function applyBlock(ev) {
  const b = G.bullets.find(q => q.id === ev.id); if (b) b.dead = true;
  const v = G.players[ev.v]; if (!v) return;
  if (ev.bu) { // a bubble pops instead of you
    v.bubble = Math.max(0, (v.bubble || 0) - 1);
    burst(v.x, v.y, 18, ['#bff6ff', '#ffffff', '#ff9ef0'], 420, { type: 'bubble', smin: 3, smax: 7, lmin: 0.3, lmax: 0.6, drag: 0.9 });
    ring(v.x, v.y, v.st.size + 10, v.st.size + 46, '#bff6ff', 0.3, 4);
    popText(v.x, v.y - v.st.size - 40, 'POP!', '#bff6ff', 26, 0.7); sfx('blockHit');
    return;
  }
  if (ev.dg) { // dodged: a quick sidestep blur instead of a shield
    for (let k = 1; k <= 3; k++) part({ x: v.x - k * 9, y: v.y, type: 'ghost', size: v.st.size, color: v.color, life: 0.12 + k * 0.05, max: 0.3 });
    popText(v.x, v.y - v.st.size - 40, 'DODGE!', '#d6b8ff', 24, 0.7); sfx('blink');
    return;
  }
  v.blockFlash = 1;
  ring(v.x, v.y, v.st.size + 8, v.st.size + 40, '#ffffff', 0.3, 5);
  burst(ev.x, ev.y, 12, ['#ffffff', v.color, '#bff6ff'], 500, { type: 'spark', lmin: 0.1, lmax: 0.3 });
  popText(v.x, v.y - v.st.size - 40, 'BLOCKED', '#ffffff', 22, 0.7);
  shake(4); sfx('blockHit');
}
function explosion(x, y, rad, dmg, owner, kb) {
  part({ x, y, type: 'flash', size: rad * 1.3, color: '#fff3c4', life: 0.12, max: 0.12 });
  ring(x, y, 10, rad * 1.15, '#ffe08a', 0.35, 8);
  ring(x, y, 10, rad * 0.8, '#ffffff', 0.25, 4);
  burst(x, y, 26, ['#ff6a2a', '#ffb02e', '#ffe08a', '#ff3d3d'], rad * 5, { type: 'fire', smin: 6, smax: 14, lmin: 0.3, lmax: 0.7, drag: 0.86 });
  burst(x, y, 12, ['#55505a', '#3a3540', '#6b6570'], rad * 2.5, { type: 'smoke', smin: 8, smax: 16, lmin: 0.6, lmax: 1.1, drag: 0.9, grav: -100 });
  burst(x, y, 10, '#ffffff', rad * 7, { type: 'spark', lmin: 0.15, lmax: 0.35 });
  shake(10 + rad / 12); flash(0.15, '#ffd28a'); sfx('explode', rad / 90);
  for (const p of G.players) {
    if (p.ctrl === 'remote' || !p.alive || ally(G.players[owner], p)) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d > rad + p.st.size) continue;
    if (p.blockT > 0) { p.blockFlash = 1; continue; }
    const f = 1 - 0.5 * d / (rad + p.st.size), a = Math.atan2(p.y - y, p.x - x);
    if (p.i === owner && !TUNE.selfHit) { p.vx += Math.cos(a) * (kb + 400) * f * 0.6; p.vy += Math.sin(a) * (kb + 400) * f * 0.6 - 180 * f; continue; } // your own blast pushes you but never hurts
    hurtLocal(p, dmg * f * (p.i === owner ? 0.5 : 1), owner, Math.cos(a) * (kb + 400) * f, Math.sin(a) * (kb + 400) * f - 300 * f, {});
  }
}
function applyAoe(ev) {
  const o = G.players[ev.o];
  if (ev.th) { // thorns: a small prick, not a blast
    burst(ev.x, ev.y, 10, ['#7ad15a', '#ffffff'], 380, { type: 'shard', smin: 3, smax: 6, lmin: 0.2, lmax: 0.4 });
    popText(ev.x, ev.y - 46, '🌵', '#7ad15a', 22, 0.6);
    for (const p of G.players) {
      if (p.ctrl === 'remote' || !p.alive || p.i === ev.o || ally(o, p)) continue;
      if (Math.hypot(p.x - ev.x, p.y - ev.y) > ev.r + p.st.size) continue;
      const a = Math.atan2(p.y - ev.y, p.x - ev.x);
      hurtLocal(p, ev.d, ev.o, Math.cos(a) * ev.kb, -ev.kb * 0.4, {});
    }
    return;
  }
  if (ev.nv) {
    part({ x: ev.x, y: ev.y, type: 'flash', size: ev.r * 1.4, color: '#fff3c4', life: 0.25, max: 0.25 });
    for (let k = 0; k < 4; k++) ring(ev.x, ev.y, 10, ev.r * (0.6 + k * 0.17), ['#ffffff', '#ffd23f', '#ff9a2e', o ? o.color : '#fff'][k], 0.45 + k * 0.1, 12 - k * 2);
    burst(ev.x, ev.y, 60, ['#ffffff', '#ffd23f', '#ff9a2e'], 1600, { type: 'spark', lmin: 0.2, lmax: 0.5 });
    burst(ev.x, ev.y, 30, ['#ffd23f', '#ff6a2a'], 700, { type: 'fire', smin: 8, smax: 16, lmin: 0.3, lmax: 0.7, drag: 0.88 });
    if (ev.nv === 2) { flash(0.22, '#fff3c4'); shake(8); sfx('nova'); } else { flash(0.5, '#fff3c4'); shake(16); sfx('nova'); }
  }
  if (ev.ml) { // melee blast: a swing-shaped flash tinted by its effect
    const tint = ev.po ? '#8dff5a' : ev.sl ? '#bfefff' : ev.sn ? '#ffe14d' : '#ffb37a';
    part({ x: ev.x, y: ev.y, type: 'flash', size: ev.r * 1.1, color: tint, life: 0.18, max: 0.18 });
    for (let k = 0; k < 3; k++) ring(ev.x, ev.y, 10, ev.r * (0.7 + k * 0.15), [tint, '#ffffff', o ? o.color : '#fff'][k], 0.3 + k * 0.08, 9 - k * 2);
    burst(ev.x, ev.y, 26, [tint, '#ffffff'], 1100, { type: ev.po ? 'smoke' : ev.sl ? 'shard' : 'spark', smin: 4, smax: 9, lmin: 0.2, lmax: 0.45 });
    shake(9); sfx('slam');
  }
  ring(ev.x, ev.y, 20, ev.r, o ? o.color : '#fff', 0.4, 10);
  ring(ev.x, ev.y, 10, ev.r * 0.7, '#ffffff', 0.3, 4);
  burst(ev.x, ev.y, 30, ['#ffffff', o ? o.color : '#fff'], 900, { type: 'spark', lmin: 0.15, lmax: 0.35 });
  shake(12); sfx('shock');
  for (const p of G.players) {
    if (p.ctrl === 'remote' || !p.alive || p.i === ev.o || ally(o, p)) continue;
    const d = Math.hypot(p.x - ev.x, p.y - ev.y);
    if (d > ev.r + p.st.size || p.blockT > 0) continue;
    const a = Math.atan2(p.y - ev.y, p.x - ev.x);
    hurtLocal(p, ev.d, ev.o, Math.cos(a) * ev.kb, Math.sin(a) * ev.kb - ev.kb * 0.5, ev.ml ? { poison: ev.po || 0, slow: ev.sl || 0, stun: ev.sn || 0 } : {});
  }
}

function doBlock(p) {
  const s = p.st;
  p.blockT = s.blockDur; p.blockCd = s.blockCd; p.blockFlash = 0.6;
  ring(p.x, p.y, s.size, s.size + 30, '#ffffff', 0.25, 4);
  sfx('block');
  if (s.blockHeal) { p.hp = Math.min(s.maxhp, p.hp + s.blockHeal); burst(p.x, p.y, 10, '#6dff8a', 160, { type: 'plus', smin: 6, smax: 9, grav: -200, lmin: 0.5, lmax: 0.8 }); }
  if (s.refill) { p.ammo = s.ammo; p.reloadT = 0; p.readyFlash = 1; }
  if (s.dash && !s.blink) {
    const ox = p.x, oy = p.y;
    p.vx = Math.cos(p.aim) * s.dash; p.vy = Math.min(p.vy, 0) + Math.sin(p.aim) * s.dash * 0.55 - 120;
    for (let k = 1; k <= 4; k++) part({ x: ox - Math.cos(p.aim) * k * 10, y: oy - Math.sin(p.aim) * k * 10, type: 'ghost', size: s.size, color: p.color, life: 0.1 + k * 0.04, max: 0.3 });
    burst(ox, oy, 10, '#ffffff', 300, { angle: p.aim + Math.PI, arc: 0.7, type: 'spark' }); sfx('jump');
  }
  if (s.blink) {
    const ox = p.x, oy = p.y; let d = 240;
    while (d > 0) { const nx = p.x + Math.cos(p.aim) * d, ny = p.y + Math.sin(p.aim) * d; if (freeSpot(nx, ny, s.size) && nx > -100 && nx < worldW() + 100) { p.x = nx; p.y = ny; break; } d -= 12; }
    p.vy = Math.min(p.vy, 0) * 0.3;
    blinkFx(ox, oy, p.x, p.y, p.color); sfx('blink');
  }
  if (s.nova) {
    p.hp = Math.min(s.maxhp, p.hp + TUNE.novaHeal);
    const ev = { t: 'aoe', o: p.i, x: Math.round(p.x), y: Math.round(p.y), r: TUNE.novaRadius, d: TUNE.novaDmg * s.nova * s.power, kb: 1450, nv: 1 }; send(ev); applyAoe(ev);
  }
  if (s.blockBlast && !s.nova) { // Guardian's Shield Burst: a mini supernova that barely hurts
    const ev = { t: 'aoe', o: p.i, x: Math.round(p.x), y: Math.round(p.y), r: TUNE.burstRadius, d: s.blockBlast, kb: TUNE.burstKnock, nv: 2 }; send(ev); applyAoe(ev);
  }
  if (s.meleeKb > 0) { // a subclass melee blast: hits everyone close, with that subclass's extra effect
    const ev = { t: 'aoe', o: p.i, x: Math.round(p.x), y: Math.round(p.y), r: s.meleeR, d: s.meleeDmg, kb: s.meleeKb, ml: 1, po: s.meleePoison, sl: s.meleeSlow, sn: s.meleeStun };
    send(ev); applyAoe(ev);
  }
  if (s.shock) { const ev = { t: 'aoe', o: p.i, x: Math.round(p.x), y: Math.round(p.y), r: TUNE.shockRadius, d: TUNE.shockDmg * s.shock * s.power, kb: 950 }; send(ev); applyAoe(ev); }
}
function blinkFx(ox, oy, x, y, color) {
  for (let k = 0; k <= 8; k++) part({ x: lerp(ox, x, k / 8), y: lerp(oy, y, k / 8), type: 'ghost', size: 16, color, life: 0.15 + k * 0.03, max: 0.4 });
  burst(ox, oy, 12, color, 300, { type: 'spark' }); burst(x, y, 12, '#ffffff', 300, { type: 'spark' });
}

function hurtLocal(p, dmg, by, kx, ky, o) {
  if (!p.alive || dmg <= 0 || (G.phase !== 'fight' && G.phase !== 'roundEnd')) return;
  if (p.st.armor) { dmg *= 1 - p.st.armor; kx *= 0.55; ky *= 0.55; }
  p.hp -= dmg; p.vx += kx; p.vy += ky; p.stunT = 0.1 + Math.min(0.35, Math.hypot(kx, ky) / 2500);
  p.lastHurtBy = by; p.hitFlash = 1;
  if (p.ctrl === 'human') { G.hurtVig = Math.min(1, G.hurtVig + 0.4 + dmg / 80); sfx('hurt'); }
  if (o.poison > 0) { p.poisonT = 3; p.poisonDps = o.poison; p.poisonBy = by; }
  if (o.stun > 0) { p.stunT = Math.max(p.stunT, o.stun); p.stunFx = Math.max(p.stunFx || 0, o.stun); }
  if (o.slow > 0) { p.slowT = 2; p.slowAmt = o.slow; burst(p.x, p.y, 10, ['#bfefff', '#ffffff'], 200, { type: 'shard', smin: 3, smax: 6 }); }
  if (p.hp <= 0) killLocal(p, by);
}
function killLocal(p, by, ringOut) {
  if (!p.alive) return;
  if (p.revives > 0) {
    p.revives--; p.hp = p.st.maxhp * 0.5; p.poisonT = 0;
    if (ringOut) { const [sx, sy] = G.map.spawn[p.i]; p.x = sx; p.y = sy - p.st.size; p.vx = p.vy = 0; }
    const ev = { t: 'rev', v: p.i, x: Math.round(p.x), y: Math.round(p.y) }; send(ev); applyRevive(ev); return;
  }
  p.hp = 0;
  const ev = { t: 'die', v: p.i, by, x: Math.round(p.x), y: Math.round(p.y), ro: ringOut ? 1 : 0 };
  send(ev); applyDie(ev);
}
function applyDie(ev) {
  const p = G.players[ev.v]; if (!p || !p.alive) return;
  p.alive = false; p.hp = 0;
  const x = clamp(ev.x, 20, worldW() - 20), y = clamp(ev.y, 20, worldH() - 20);
  burst(x, y, 40, [p.color, lighten(p.color, 0.3), lighten(p.color, -0.3)], 900, { type: 'shard', smin: 5, smax: 12, grav: 1400, lmin: 0.8, lmax: 1.6, drag: 0.97 });
  burst(x, y, 30, '#ffffff', 1200, { type: 'spark', lmin: 0.2, lmax: 0.5 });
  burst(x, y, 14, [p.color, '#ffffff'], 250, { type: 'smoke', smin: 10, smax: 22, lmin: 0.6, lmax: 1.2 });
  ring(x, y, 10, 160, p.color, 0.5, 10); ring(x, y, 10, 260, '#ffffff', 0.6, 4);
  part({ x, y, type: 'flash', size: 140, color: '#ffffff', life: 0.15, max: 0.15 });
  shake(22); flash(0.45, '#ffffff'); G.hitstop = 0.09; G.slowT = 0.9; G.zoomT = 1.1; G.zoomX = x; G.zoomY = y;
  if (!ev.ro) { G.ko = 1; G.koText = ['K.O.!', 'SPLAT!', 'BONK!', 'POP!', 'WRECKED!'][randi(5)]; }
  if (G.stats && ev.by >= 0 && ev.by !== ev.v) G.stats.kills[ev.by]++;
  const k = G.players[ev.by];
  if (k && k !== p && k.alive && k.ctrl !== 'remote' && k.st.killHeal > 0) {
    const h = Math.min(k.st.maxhp - k.hp, k.st.killHeal);
    if (h > 0) { k.hp += h; burst(k.x, k.y, 14, '#6dff8a', 200, { type: 'plus', smin: 6, smax: 10, grav: -200, lmin: 0.5, lmax: 0.9 }); }
  }
  sfx('die');
  checkRoundEnd();
}
function applyRevive(ev) {
  const p = G.players[ev.v]; if (!p) return;
  p.x = ev.x; p.y = ev.y;
  burst(ev.x, ev.y, 40, ['#ff9a2e', '#ffd23f', '#ff4f2e', '#ffffff'], 700, { type: 'fire', smin: 5, smax: 12, grav: -500, lmin: 0.4, lmax: 0.9 });
  ring(ev.x, ev.y, 10, 140, '#ffb02e', 0.5, 8);
  popText(ev.x, ev.y - 50, 'REVIVED!', '#ffb02e', 34, 1.2);
  flash(0.3, '#ffb02e'); shake(10); sfx('revive');
}

// ---------------------------------------------------------------- remote players
function applyState(m) {
  const p = G.players[m.i]; if (!p || p.ctrl !== 'remote') return;
  const n = p.net;
  const wasB = n.b;
  n.x = m.x; n.y = m.y; n.vx = m.vx; n.vy = m.vy; n.t = performance.now(); n.g = m.g; n.rl = m.rl; n.b = m.b;
  p.aiming = !!m.ai; p.aim = m.a; if (p.alive) p.hp = m.h; p.ammo = m.am; p.blockCd = m.bc;
  if (m.b && !wasB) { p.blockT = p.st.blockDur; p.blockFlash = 0.6; ring(p.x, p.y, p.st.size, p.st.size + 30, '#ffffff', 0.25, 4); sfx('block'); }
  if (!m.b) p.blockT = 0;
}
function updateRemote(p, dt) {
  const n = p.net, age = Math.min(0.12, (performance.now() - n.t) / 1000);
  const tx = n.x + n.vx * age, ty = n.y + n.vy * age;
  const d = Math.hypot(tx - p.x, ty - p.y);
  if (d > 160) { if (G.phase === 'fight' && p.alive) blinkFx(p.x, p.y, tx, ty, p.color); p.x = tx; p.y = ty; }
  else { const k = 1 - Math.pow(0.0005, dt); p.x = lerp(p.x, tx, k); p.y = lerp(p.y, ty, k); }
  const wasG = p.grounded;
  p.grounded = !!n.g;
  if (p.vy < -200 && n.vy > -50 && !p.grounded) { /* apex */ }
  if (!wasG && p.grounded && p.vy > 300) { p.sq = clamp(1 - p.vy / 2400, 0.55, 0.85); p.sqv = 0; dust(p.x, p.y + p.st.size, 6); }
  if (wasG && !p.grounded && n.vy < -300) { p.sq = 1.3; p.sqv = 0; dust(p.x, p.y + p.st.size, 5); }
  p.vx = n.vx; p.vy = n.vy;
  p.reloadT = n.rl >= 0 ? (1 - n.rl) * p.st.reload : 0;
  if (p.blockT > 0) p.blockT -= dt * 0.2;
}
function netTick(now) {
  if (G.mode !== 'online' || !Net.connected) return;
  const locals = G.players.filter(p => (p.ctrl === 'human' || p.ctrl === 'bot') && !p.gone);
  // the backup relay goes through a public server, so send position updates less often over it
  if (now - G.lastSend < (Net.viaRelay ? 45 : locals.length > 1 ? 28 : 15)) return;
  G.lastSend = now;
  const r1 = v => Math.round(v * 10) / 10;
  for (const p of locals)
    send({ t: 'st', i: p.i, x: r1(p.x), y: r1(p.y), vx: Math.round(p.vx), vy: Math.round(p.vy), a: Math.round(p.aim * 1000) / 1000, h: r1(p.hp), b: p.blockT > 0 ? 1 : 0, am: p.ammo, rl: p.reloadT > 0 ? r1(1 - p.reloadT / p.st.reload) : -1, g: p.grounded ? 1 : 0, bc: r1(Math.max(0, p.blockCd)), ai: p.aiming ? 1 : 0 });
  if (!G.pingAt || now - G.pingAt > 2000) { G.pingAt = now; send({ t: 'ping', ts: now }); }
}
// messages the host passes on from one guest to the others
const RELAY = new Set(['st', 'shot', 'hit', 'blk', 'aoe', 'die', 'rev', 'hov', 'crm', 'bolt']);
const FLOW = ['match', 'round', 'score', 'pick', 'grant', 'over', 'left'];
function onNetMessage(m, from = 0) {
  if (!m || !m.t) return;
  if (isHost() && from > 0 && RELAY.has(m.t)) Net.sendExcept(from, m);
  switch (m.t) {
    case 'st': applyState(m); break;
    case 'shot': if (m.b && m.b.length && G.players[m.b[0].o]) spawnBullets(m.b); break;
    case 'hit': applyHit(m); break;
    case 'blk': applyBlock(m); break;
    case 'aoe': applyAoe(m); break;
    case 'die': applyDie(m); break;
    case 'rev': applyRevive(m); break;
    case 'crm': applyCrumble(m); break;
    case 'bolt': if (G.phase === 'fight') applyBolt(m); break;
    case 'ping': if (isHost()) Net.sendTo(from, { t: 'pong', ts: m.ts }); else send({ t: 'pong', ts: m.ts }); break;
    case 'pong': {
      const rtt = Math.round(performance.now() - m.ts);
      if (isHost()) { G.pings[from] = rtt; G.ping = Math.max(0, ...Object.values(G.pings)); } else G.ping = rtt;
      break;
    }
    case 'hov': UI.remoteHover(m.i); break;
    case 'picked': if (isHost()) { const p = G.players[m.who]; if (p && p.owner === from) hostGrant(m.who, m.c); } break;
    default:
      if (FLOW.includes(m.t)) { if (Net.role === 'guest') { if (m.t === 'match') UI.enterMatch(); if (G.mode === 'online') handleFlow(m); } }
      else UI.onNet && UI.onNet(m, from);
  }
}

// ---------------------------------------------------------------- bot
const BOT_LEVELS = [
  { noise: 0.16, block: 0.12, react: 0.55, lead: 0.3 },
  { noise: 0.07, block: 0.4, react: 0.25, lead: 0.75 },
  { noise: 0.03, block: 0.72, react: 0.1, lead: 0.95 },
];
function botInput(p, dt) {
  const L = BOT_LEVELS[p.botLevel !== undefined ? p.botLevel : G.botLevel], B = p.bot, s = p.st, r = s.size;
  const inp = { mx: 0, aim: B.aim, jumpPress: false, jumpHeld: true, fire: false, block: false, reload: false };
  const e = enemyOf(p);
  B.strafeT -= dt; B.jitT -= dt; B.hopT -= dt;
  if (B.jitT <= 0) { B.jit = rand(-1, 1) * L.noise; B.jitT = rand(0.2, 0.6); }
  if (B.strafeT <= 0) { B.strafe = [-1, 0, 1][randi(3)]; B.strafeT = rand(0.5, 1.4); }
  if (e) {
    const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
    const t = d / s.bspeed;
    const tx = e.x + e.vx * t * L.lead, ty = e.y + e.vy * t * L.lead * 0.5 - (s.homing ? 0 : 0.5 * s.bgrav * t * t);
    const want = Math.atan2(ty - p.y, tx - p.x) + B.jit;
    let da = want - B.aim; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
    B.aim += clamp(da, -12 * dt, 12 * dt); inp.aim = B.aim;
    const see = s.ghost || losClear(p.x, p.y, e.x, e.y) || (s.bounces > 0 && Math.random() < 0.02);
    B.seeT = see ? B.seeT + dt : 0;
    B.blindT = see ? 0 : (B.blindT || 0) + dt;
    B.navT = (B.navT || 0) - dt;
    if (B.navT <= 0) { B.navT = 0.4; B.goal = B.blindT > 0.5 ? findVantage(p, e) : null; }
    if (B.seeT > L.react && Math.abs(da) < 0.2 && G.phase === 'fight') inp.fire = true;
    // spacing
    const ideal = s.shots >= 5 ? 200 : 380;
    if (d > ideal + 150) inp.mx = Math.sign(dx); else if (d < ideal - 140) inp.mx = -Math.sign(dx); else inp.mx = B.strafe;
    if (dy < -140 && p.grounded && Math.random() < dt * 2) inp.jumpPress = true;
    if (B.goal) navigate(p, B.goal, inp);
    // unstick: if we have not moved for a while without a shot, hop the other way
    B.stuckT = (B.stuckT || 0) + dt;
    if (B.stuckT > 1.2) { const moved = Math.abs(p.x - (B.sx || 0)); B.stuckT = 0; B.sx = p.x; B.sy = p.y; if (moved < 40 && !see) B.unstickT = 0.7; }
    if (B.unstickT > 0) { B.unstickT -= dt; inp.mx = -Math.sign(dx) || 1; if (p.grounded && B.unstickT < 0.4) inp.jumpPress = true; }
  } else inp.mx = B.strafe;
  // walls & ledges
  if (inp.mx && p.wall === inp.mx && p.grounded && freeSpot(p.x, p.y - 90, r)) inp.jumpPress = true;
  if (inp.mx && p.grounded && !groundBelow(p.x + inp.mx * (r + 24), p.y + r, 420) && !(B.goal && B.goal.y > p.y + 20)) inp.mx = 0;
  // recover from falling into the void
  if (!p.grounded && !groundBelow(p.x, p.y + r, 900)) {
    let best = null, bd = 1e9;
    for (const rc of G.map.rects) { const cx = rc[0] + rc[2] / 2, dd = Math.abs(cx - p.x) + Math.max(0, p.y - rc[1]) * 0.5; if (dd < bd) { bd = dd; best = rc; } }
    if (best) inp.mx = Math.sign(best[0] + best[2] / 2 - p.x) || 1;
    if (p.vy > 100 && (p.airJumps > 0 || p.wall)) inp.jumpPress = true;
  }
  // blocking & dodging
  for (const b of G.bullets) {
    if (b.o === p.i || b.dead) continue;
    const rx = b.x - p.x, ry = b.y - p.y, vx = b.vx - p.vx, vy = b.vy - p.vy, vv = vx * vx + vy * vy || 1;
    const tc = -(rx * vx + ry * vy) / vv;
    if (tc < 0 || tc > 0.16) continue;
    const cx = rx + vx * tc, cy = ry + vy * tc;
    if (Math.hypot(cx, cy) > r + b.r + 10) continue;
    if (!B.decided.has(b.id)) B.decided.set(b.id, Math.random() < L.block);
    if (B.decided.get(b.id) && p.blockCd <= 0) inp.block = true;
    else if (p.grounded && B.hopT <= 0 && Math.random() < L.block * 0.4) { inp.jumpPress = true; B.hopT = 0.5; }
  }
  if (p.st.meleeKb > 0 && p.blockCd <= 0) { const e = enemyOf(p); if (e && Math.hypot(e.x - p.x, e.y - p.y) < p.st.meleeR * 0.8 && Math.random() < 0.5 + L.block) inp.block = true; }
  if (B.decided.size > 200) B.decided.clear();
  // hazards: hop over spikes ahead, back away from a flail that is swinging close
  for (const sp of G.spikes || []) {
    if (sp.dir > 0 || !p.grounded || !inp.mx) continue;
    const ahead = p.x + inp.mx * (r + 50);
    if (Math.abs(sp.y - (p.y + r)) < 30 && ahead > sp.x - 10 && ahead < sp.x + sp.w + 10) inp.jumpPress = true;
  }
  for (const f of G.flails || []) {
    const d = Math.hypot(f.bx - p.x, f.by - p.y);
    if (d < 150 + r) { inp.mx = Math.sign(p.x - f.bx) || 1; if (L.block > 0.3 && d < 70 + r && p.blockCd <= 0) inp.block = true; }
  }
  // the newer traps: back off from saws and crushers, step out of vents and beams that are about to fire, hop out of lava
  for (const w of G.saws || []) {
    const d = Math.hypot(w.cx - p.x, w.cy - p.y);
    if (d < w.R + r + 90) { inp.mx = Math.sign(p.x - w.cx) || 1; if (p.grounded && w.cy > p.y - 10 && Math.abs(w.cx - p.x) < w.R + r + 60) inp.jumpPress = true; }
  }
  for (const k of G.crushers || []) if (k.st >= 1 && k.st <= 2 && p.x + r > k.x - 30 && p.x - r < k.x + k.w + 30 && p.y < k.bot + 20) inp.mx = p.x < k.x + k.w / 2 ? -1 : 1;
  for (const j of G.jets || []) if (j.st >= 1 && Math.abs(p.x - j.x) < JET_W + r + 30 && p.y < j.y && p.y > j.y - j.h - r) inp.mx = Math.sign(p.x - j.x) || 1;
  for (const l of G.lasers || []) {
    if (l.st < 1) continue;
    if (l.dir === 'v' && Math.abs(p.x - l.x0) < r + 40 && p.y > l.y0 && p.y < l.y1) inp.mx = Math.sign(p.x - l.x0) || 1;
    if (l.dir === 'h' && p.grounded && Math.abs(p.y - l.y0) < r + 10 && p.x > l.x0 && p.x < l.x1) inp.jumpPress = true;
  }
  for (const l of G.lava || []) if (p.x > l.x0 - 20 && p.x < l.x1 + 20 && p.y + r > l.sy - 60) inp.jumpPress = true;
  return inp;
}

// Bot route-finding: standing spots on top of every block, linked when one jump can get between them.
const spotsFor = r => arenaSpots(G.map, r);
function segClearIn(rects, x1, y1, x2, y2, pad) { return !rects.some(rc => segRect(x1, y1, x2, y2, rc, pad)); }
function canHopIn(rects, a, b, jumpH, r) {
  if (a.y - b.y > jumpH || Math.abs(a.x - b.x) > 300 + Math.max(0, b.y - a.y) * 0.8) return false;
  const pad = r * 0.6, sc = (x1, y1, x2, y2) => segClearIn(rects, x1, y1, x2, y2, pad);
  if (Math.abs(a.y - b.y) < 4) return sc(a.x, a.y - 4, b.x, b.y - 4) || (sc(a.x, a.y, a.x, a.y - 60) && sc(a.x, a.y - 60, b.x, b.y - 60) && sc(b.x, b.y - 60, b.x, b.y));
  const top = Math.min(a.y, b.y) - 30, mx = b.y < a.y ? a.x + (b.x - a.x) * 0.35 : a.x + (b.x - a.x) * 0.65;
  return sc(a.x, a.y - 2, mx, top) && sc(mx, top, b.x, b.y - 2);
}
const canHop = (a, b, jumpH, r) => canHopIn(G.map.rects, a, b, jumpH, r);
// The next spot to head for on the cheapest route to a spot with a clear shot.
function findVantage(p, e) {
  const r = p.st.size, spots = spotsFor(r), n = spots.length;
  const jumpH = Math.min(260, (p.st.jump * p.st.jump) / (2 * GRAV * p.st.pgrav) * 0.94 + p.st.airJumps * 120);
  const start = { x: p.x, y: p.y };
  const dist = new Array(n).fill(1e9), first = new Array(n).fill(-1), done = new Array(n).fill(false);
  for (let i = 0; i < n; i++) if (canHop(start, spots[i], jumpH, r)) { dist[i] = Math.hypot(spots[i].x - p.x, spots[i].y - p.y); first[i] = i; }
  let best = -1, bestCost = 1e9;
  for (let it = 0; it < n; it++) {
    let u = -1; for (let i = 0; i < n; i++) if (!done[i] && dist[i] < 1e9 && (u < 0 || dist[i] < dist[u])) u = i;
    if (u < 0) break; done[u] = true;
    const su = spots[u], de = Math.hypot(su.x - e.x, su.y - e.y);
    if (de > 150 && losClear(su.x, su.y, e.x, e.y)) { const c = dist[u] + Math.abs(de - 380) * 0.3; if (c < bestCost) { bestCost = c; best = u; } }
    for (let v = 0; v < n; v++) {
      if (done[v] || !canHop(su, spots[v], jumpH, r)) continue;
      const c = dist[u] + Math.hypot(spots[v].x - su.x, spots[v].y - su.y) + 40;
      if (c < dist[v]) { dist[v] = c; first[v] = first[u]; }
    }
  }
  return best >= 0 ? spots[first[best]] : null;
}
function navigate(p, goal, inp) {
  const r = p.st.size, rc = goal.rc, dx = goal.x - p.x;
  if (goal.y < p.y - 30) {
    // goal is higher: if we are under its platform, go round the nearest edge first
    const under = p.x > rc[0] - r - 6 && p.x < rc[0] + rc[2] + r + 6 && p.y > rc[1];
    if (under && p.grounded) {
      const left = rc[0] - r - 26, right = rc[0] + rc[2] + r + 26;
      const ex = Math.abs(p.x - left) < Math.abs(p.x - right) ? left : right;
      inp.mx = Math.sign(ex - p.x);
      if (Math.abs(ex - p.x) < 24) { inp.jumpPress = true; inp.mx = Math.sign(goal.x - p.x); }
    } else {
      inp.mx = Math.abs(dx) > 10 ? Math.sign(dx) : 0;
      if (p.grounded && Math.abs(dx) < 300) inp.jumpPress = true;
      if (!p.grounded && p.vy > 0 && p.y > goal.y && p.airJumps > 0) inp.jumpPress = true;
    }
  } else inp.mx = Math.abs(dx) > 10 ? Math.sign(dx) : 0;
}

// ---------------------------------------------------------------- rendering
// ---------------------------------------------------------------- art: backdrops and platforms
// Each arena gets a painted backdrop (sky gradient, a soft light, light shafts, a far skyline and
// near hills in the map's own colours), drawn once into an offscreen canvas and reused every frame.
// Dust motes drift in front of it. Platforms are drawn as lit slabs: soft shadow, shaded body,
// a bright top lip with an accent trim, and seams on long pieces.
const bgCache = {};
function seeded(str) { let h = 2166136261; for (const ch of str) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function mapAccent(m) { return m.accent || (m.accent = lighten(m.bg[1], 0.45)); }
function backdrop(m) {
  const k = stageScale * dpr, key = m.name + ':' + Math.round(W * k);
  if (bgCache[key]) return bgCache[key];
  const cv = document.createElement('canvas'); cv.width = Math.round(W * k); cv.height = Math.round(H * k);
  const g = cv.getContext('2d'); g.scale(k, k);
  const rnd = seeded(m.name), [c0, c1] = m.bg;
  // sky
  let gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, lighten(c0, -0.45)); gr.addColorStop(0.55, c0); gr.addColorStop(1, c1);
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  // a big soft light behind the arena
  const lx = W * (0.3 + rnd() * 0.4), ly = H * (0.22 + rnd() * 0.12);
  gr = g.createRadialGradient(lx, ly, 0, lx, ly, H * 0.95);
  gr.addColorStop(0, lighten(c1, 0.35) + '66'); gr.addColorStop(0.35, lighten(c1, 0.15) + '22'); gr.addColorStop(1, c1 + '00');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  // light shafts
  for (let s = 0; s < 4; s++) {
    const x = lx + (rnd() - 0.5) * W * 0.9, w = 40 + rnd() * 90, sk = 220 + rnd() * 120;
    gr = g.createLinearGradient(0, 0, 0, H * 0.9); gr.addColorStop(0, `rgba(255,255,255,${0.05 + rnd() * 0.04})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + w, 0); g.lineTo(x + w + sk, H); g.lineTo(x + sk, H); g.closePath(); g.fill();
  }
  // far skyline: blocky towers with a few lit windows
  const far = lighten(c0, -0.3);
  for (let x = -20; x < W + 20;) {
    const w = 40 + rnd() * 80, h = 110 + rnd() * 230, y = H - h;
    g.globalAlpha = 0.5; g.fillStyle = far; g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h + 10, [10, 10, 0, 0]) : g.rect(x, y, w, h + 10); g.fill();
    g.globalAlpha = 0.18; g.fillStyle = lighten(c1, 0.55);
    for (let wy = y + 14; wy < H - 20; wy += 22) for (let wx = x + 9; wx < x + w - 12; wx += 16) if (rnd() < 0.18) g.fillRect(wx, wy, 6, 9);
    x += w + 6 + rnd() * 26;
  }
  g.globalAlpha = 1;
  // near hills
  const hill = (base, amp, col, alpha) => {
    g.globalAlpha = alpha; g.fillStyle = col; g.beginPath(); g.moveTo(0, H);
    const n = 5, ph = rnd() * TAU;
    for (let i = 0; i <= n * 8; i++) { const x = i / (n * 8) * W; g.lineTo(x, base - Math.sin(i / 8 * 1.3 + ph) * amp - Math.sin(i / 3 + ph * 2) * amp * 0.25); }
    g.lineTo(W, H); g.closePath(); g.fill(); g.globalAlpha = 1;
  };
  hill(H * 0.8, 28, lighten(c0, -0.42), 0.75);
  hill(H * 0.9, 18, lighten(c0, -0.55), 0.85);
  // haze toward the floor, and a soft vignette baked in
  gr = g.createLinearGradient(0, H * 0.55, 0, H); gr.addColorStop(0, c1 + '00'); gr.addColorStop(1, c1 + '88');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  gr = g.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, H * 1.05); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.5)');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  return (bgCache[key] = cv);
}
// a lit slab: used for every solid block and the moving platforms. Each size and colour is painted
// once into its own small canvas (soft shadows are slow to draw every frame) and then reused.
const slabCache = {};
function drawSlab(c, x, y, w, h, base, accent) {
  const k = Math.max(1, stageScale * dpr), key = Math.round(w) + 'x' + Math.round(h) + base + accent + k.toFixed(2), pad = 32;
  let cv = slabCache[key];
  if (!cv) {
    cv = document.createElement('canvas'); cv.width = Math.ceil((w + pad * 2) * k); cv.height = Math.ceil((h + pad * 2) * k);
    const g = cv.getContext('2d'); g.scale(k, k); paintSlab(g, pad, pad, w, h, base, accent);
    slabCache[key] = cv;
  }
  c.drawImage(cv, x - pad, y - pad, cv.width / k, cv.height / k);
}
function paintSlab(c, x, y, w, h, base, accent, r = 8) {
  r = Math.min(r, w / 2, h / 2);
  c.save();
  c.shadowColor = 'rgba(5,0,20,0.45)'; c.shadowBlur = 18; c.shadowOffsetY = 9;
  let gr = c.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, lighten(base, -0.12)); gr.addColorStop(1, lighten(base, -0.42));
  c.fillStyle = gr; rrectOn(c, x, y, w, h, r); c.fill();
  c.restore();
  c.save(); rrectOn(c, x, y, w, h, r); c.clip();
  const lip = Math.min(11, Math.max(5, h * 0.42));
  gr = c.createLinearGradient(0, y, 0, y + lip); gr.addColorStop(0, lighten(base, 0.35)); gr.addColorStop(1, base);
  c.fillStyle = gr; c.fillRect(x, y, w, lip);
  c.fillStyle = accent; c.globalAlpha = 0.85; c.fillRect(x, y + lip, w, 2); c.globalAlpha = 1; // accent trim
  c.fillStyle = 'rgba(255,255,255,0.75)'; c.fillRect(x + r * 0.6, y + 1.5, w - r * 1.2, 1.5); // top highlight
  if (w >= 120 && h >= 18) { // panel seams on long pieces
    c.strokeStyle = 'rgba(0,0,0,0.12)'; c.lineWidth = 2; c.beginPath();
    for (let sx = x + 72; sx < x + w - 30; sx += 72) { c.moveTo(sx, y + lip + 4); c.lineTo(sx, y + h - 4); }
    c.stroke();
  }
  if (h > w * 1.5) { c.fillStyle = 'rgba(255,255,255,0.10)'; c.fillRect(x + 3, y + lip, 3, h - lip - 4); } // a lit edge on walls
  gr = c.createLinearGradient(0, y + h - 8, 0, y + h); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.28)');
  c.fillStyle = gr; c.fillRect(x, y + h - 8, w, 8);
  c.restore();
  c.strokeStyle = 'rgba(10,5,25,0.35)'; c.lineWidth = 1.5; rrectOn(c, x, y, w, h, r); c.stroke();
}
function rrectOn(c, x, y, w, h, r) { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); }
// a soft shadow on whatever is under a player, smaller the higher they are
function drawContactShadow(p) {
  const r = p.st.size, fy = p.y + r;
  let best = Infinity;
  for (const rc of solids()) if (p.x >= rc[0] - r * 0.5 && p.x <= rc[0] + rc[2] + r * 0.5 && rc[1] >= fy - 6 && rc[1] - fy < best) best = rc[1] - fy;
  if (best > 420) return;
  const gy = fy + Math.max(0, best), f = 1 - clamp(best / 420, 0, 1);
  ctx.fillStyle = `rgba(5,0,20,${0.32 * f})`;
  ctx.beginPath(); ctx.ellipse(p.x, gy + 1, r * (0.55 + 0.45 * f), r * 0.22 * (0.6 + 0.4 * f), 0, 0, TAU); ctx.fill();
}
// dust motes and a few big soft bokeh drifting over the backdrop
const bgShapes = [];
for (let k = 0; k < 34; k++) { const big = k < 6; bgShapes.push({ x: rand(0, W), y: rand(0, H), s: big ? rand(40, 110) : rand(1.2, 3.2), vx: rand(-6, 6), vy: big ? rand(-5, -2) : rand(-16, -5), depth: big ? rand(0.2, 0.4) : rand(0.5, 1), a: big ? rand(0.012, 0.025) : rand(0.15, 0.45), tw: rand(0, TAU) }); }

function resize() {
  const vw = innerWidth, vh = innerHeight;
  stageScale = Math.min(vw / W, vh / H);
  dpr = Math.min(2, window.devicePixelRatio || 1);
  const stage = document.getElementById('stage');
  stage.style.transform = `translate(-50%,-50%) scale(${stageScale})`;
  canvas.width = Math.round(W * stageScale * dpr); canvas.height = Math.round(H * stageScale * dpr);
}

function render(dt) {
  const k = stageScale * dpr;
  ctx.setTransform(k, 0, 0, k, 0, 0);
  // camera: shake + kill zoom
  G.shake *= Math.pow(0.0015, dt); if (G.shake < 0.2) G.shake = 0;
  const sx = (Math.random() - 0.5) * G.shake * 2, sy = (Math.random() - 0.5) * G.shake * 2;
  if (G.zoomT > 0) G.zoomT -= dt;
  updateCamera(dt);
  const m = G.map;
  // background
  ctx.drawImage(backdrop(m), 0, 0, W, H);
  const mote = lighten(m.bg[1], 0.6);
  for (const s of bgShapes) {
    s.y += s.vy * dt; s.x += s.vx * dt; s.tw += dt * 2;
    if (s.y < -120) { s.y = H + 120; s.x = rand(0, W); } if (s.x < -120) s.x = W + 120; else if (s.x > W + 120) s.x = -120;
    ctx.globalAlpha = s.a * (s.s > 10 ? 1 : 0.6 + 0.4 * Math.sin(s.tw)); ctx.fillStyle = s.s > 10 ? mote : '#ffffff';
    ctx.beginPath(); ctx.arc(s.x + sx * s.depth * 0.5, s.y + sy * s.depth * 0.5, s.s, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.save();
  const cam = G.cam;
  ctx.translate(sx + W / 2, sy + H / 2); ctx.scale(cam.z, cam.z); ctx.translate(-cam.x, -cam.y);
  drawWorldBack();
  drawBlocks();
  drawWorldFront();
  drawBullets();
  for (const p of G.players) if (p.alive && p.aiming && G.phase !== 'pick') drawAimGuide(p);
  for (const p of G.players) if (p.alive) drawContactShadow(p);
  for (const p of G.players) if (p.alive) drawPlayer(p, dt);
  drawPowers();
  drawParts(dt);
  drawTexts(dt);
  ctx.restore();
  drawHUD(dt);
  // wipe reveal
  if (G.wipeT < 1) {
    G.wipeT = Math.min(1, G.wipeT + dt * 1.6);
    const t = easeOutCubic(G.wipeT);
    ctx.fillStyle = G.wipeColor;
    ctx.beginPath(); const x0 = lerp(0, W + 300, t);
    ctx.moveTo(x0, 0); ctx.lineTo(W + 300, 0); ctx.lineTo(W + 300, H); ctx.lineTo(x0 - 300, H); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.9;
    ctx.beginPath(); ctx.moveTo(x0, 0); ctx.lineTo(x0 + 18, 0); ctx.lineTo(x0 - 282, H); ctx.lineTo(x0 - 300, H); ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 1;
  }
  // vignettes and flashes
  const me = G.players[G.me];
  if (me && G.mode !== 'attract' && me.ctrl === 'human') {
    const low = me.alive && me.hp < me.st.maxhp * 0.3 ? (0.35 + 0.2 * Math.sin(G.time * 8)) : 0;
    const v = Math.max(G.hurtVig, low);
    if (v > 0.01) {
      const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.85);
      vg.addColorStop(0, 'rgba(255,0,40,0)'); vg.addColorStop(1, `rgba(255,0,40,${0.55 * v})`);
      ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    }
  }
  G.hurtVig = Math.max(0, G.hurtVig - dt * 1.8);
  const vg2 = ctx.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H);
  vg2.addColorStop(0, 'rgba(0,0,0,0)'); vg2.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = vg2; ctx.fillRect(0, 0, W, H);
  if (G.flash > 0) { ctx.globalAlpha = G.flash; ctx.fillStyle = G.flashColor; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; G.flash = Math.max(0, G.flash - dt * 2.5); }
}

// Camera: the whole arena while the round counts down, then it frames the living players, so big
// four-player arenas zoom in when the fight closes up. Two-player arenas fit the screen exactly.
function camTarget() {
  const m = G.map, zmin = Math.min(W / m.WW, H / m.WH);
  if (m.WW <= W) return { x: W / 2, y: H / 2, z: 1 };
  const ps = G.players.filter(p => p.alive && !p.gone);
  if (G.phase === 'countdown' || G.phase === 'pick' || G.phase === 'idle' || !ps.length) return { x: m.WW / 2, y: m.WH / 2, z: zmin };
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const p of ps) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  const bw = x1 - x0 + 640, bh = y1 - y0 + 440;
  const z = clamp(Math.min(W / bw, H / bh), zmin, 1);
  const hw = W / (2 * z), hh = H / (2 * z);
  return { x: clamp((x0 + x1) / 2, hw, m.WW - hw), y: clamp((y0 + y1) / 2, hh, m.WH - hh), z };
}
function updateCamera(dt) {
  const t = camTarget(), c = G.cam;
  const zt = G.zoomT > 0 ? Math.sin(Math.min(1, G.zoomT / 1.1) * Math.PI) : 0;
  if (zt > 0) { t.z *= 1 + 0.12 * zt; t.x = lerp(t.x, G.zoomX, 0.35 * zt); t.y = lerp(t.y, G.zoomY, 0.35 * zt); }
  if (G.camSnap) { c.x = t.x; c.y = t.y; c.z = t.z; G.camSnap = false; return; }
  const k = 1 - Math.pow(0.04, dt);
  c.x = lerp(c.x, t.x, k); c.y = lerp(c.y, t.y, k); c.z = lerp(c.z, t.z, k);
}

function rrect(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
function drawBlocks() {
  const m = G.map;
  m.rects.forEach((rc, i) => {
    const t = clamp((G.mapT - i * 0.06) / 0.5, 0, 1); if (t <= 0) return;
    const e = easeOutBack(t);
    const [x, y, w, h] = rc, cx = x + w / 2, cy = y + h / 2;
    ctx.save(); ctx.translate(cx, cy + (1 - e) * -60); ctx.scale(e, e); ctx.globalAlpha = Math.min(1, t * 2);
    drawSlab(ctx, -w / 2, -h / 2, w, h, m.block, mapAccent(m));
    ctx.restore();
  });
}
// Click and hold shows where the volley will go; letting go fires it.
// The path follows the bullet's own physics: gravity, bounces off walls, stops on a wall or a player.
function predictPath(p, a, maxLen) {
  const s = p.st, r = s.size, pts = [];
  let x = p.x + Math.cos(a) * (r + 10), y = p.y + Math.sin(a) * (r + 10), vx = Math.cos(a) * s.bspeed, vy = Math.sin(a) * s.bspeed;
  let bn = s.bounces, len = 0, t = 0, hit = null, end = 'fade';
  const dt = 1 / 120, life = s.life;
  pts.push(x, y);
  while (len < maxLen && t < life) {
    if (!s.homing) vy += s.bgrav * dt;
    const px = x, py = y; x += vx * dt; y += vy * dt; t += dt; len += Math.hypot(x - px, y - py);
    if (!s.ghost) {
      const rc = solids().find(q => circleRect(x, y, s.bsize, q));
      if (rc) {
        if (bn > 0) {
          const inX = px + s.bsize > rc[0] && px - s.bsize < rc[0] + rc[2];
          if (inX) vy = -vy; else vx = -vx; x = px; y = py; bn--; pts.push(x, y, NaN, NaN);
          continue;
        }
        pts.push(px, py); end = 'wall'; break;
      }
    }
    const o = G.players.find(q => q !== p && q.alive && !q.gone && !ally(p, q) && (x - q.x) ** 2 + (y - q.y) ** 2 < (q.st.size + s.bsize) ** 2);
    if (o) { pts.push(x, y); end = 'hit'; hit = o; break; }
    if (x < -200 || x > worldW() + 200 || y > worldH() + 200) break;
    if (pts.length < 2 || Math.hypot(x - pts[pts.length - 2], y - pts[pts.length - 1]) > 14) pts.push(x, y);
  }
  if (pts[pts.length - 1] !== y) pts.push(x, y);
  return { pts, end, hit };
}
function drawAimGuide(p) {
  const mine = p.ctrl === 'human', s = p.st, n = s.shots;
  const grow = easeOutCubic(Math.min(1, (p.aimT || 0.2) / 0.18));
  const maxLen = (mine ? 900 : 260) * grow;
  const spreadTot = n > 1 ? Math.min(1.3, 0.1 * (n - 1) + s.spread) : 0;
  const ready = p.ammo > 0 && p.reloadT <= 0 && G.phase === 'fight';
  const col = ready ? p.color : '#9a93a8';
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // spread fan for multi-shot cards
  if (n > 1 && mine) {
    ctx.globalAlpha = 0.12 * grow; ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.arc(p.x, p.y, 220 * grow, p.aim - spreadTot / 2, p.aim + spreadTot / 2); ctx.closePath(); ctx.fill();
  }
  const { pts, end, hit } = predictPath(p, p.aim, maxLen);
  // dashed path that flows toward the target
  const dash = 16, gap = 12;
  ctx.setLineDash([dash, gap]); ctx.lineDashOffset = -G.time * 90;
  for (const pass of [0, 1]) {
    ctx.strokeStyle = pass ? col : 'rgba(10,6,20,0.55)';
    ctx.lineWidth = (pass ? 4 : 8) * (mine ? 1 : 0.7);
    ctx.globalAlpha = (mine ? 0.95 : 0.45) * grow;
    ctx.beginPath(); let pen = false;
    for (let k = 0; k < pts.length; k += 2) {
      if (isNaN(pts[k])) { pen = false; continue; }
      if (!pen) { ctx.moveTo(pts[k], pts[k + 1]); pen = true; } else ctx.lineTo(pts[k], pts[k + 1]);
    }
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // bounce markers
  for (let k = 2; k < pts.length; k += 2) if (isNaN(pts[k])) {
    const bx = pts[k - 2], by = pts[k - 1];
    ctx.globalAlpha = 0.9 * grow; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(bx, by, 7 + Math.sin(G.time * 10) * 2, 0, TAU); ctx.stroke();
  }
  // arrowhead at the end, pointing along the last segment
  let L = pts.length - 2; while (L > 0 && isNaN(pts[L])) L -= 2;
  let P = L - 2; while (P >= 0 && (isNaN(pts[P]) || Math.hypot(pts[L] - pts[P], pts[L + 1] - pts[P + 1]) < 4)) P -= 2;
  if (L > 0 && P >= 0) {
    const ex = pts[L], ey = pts[L + 1], ang = Math.atan2(ey - pts[P + 1], ex - pts[P]);
    const pulse = 1 + Math.sin(G.time * 14) * 0.12, sz = (mine ? 20 : 13) * pulse * grow;
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(ang); ctx.globalAlpha = (mine ? 1 : 0.55) * grow;
    ctx.fillStyle = 'rgba(10,6,20,0.6)'; ctx.beginPath(); ctx.moveTo(sz * 0.6 + 3, 0); ctx.lineTo(-sz * 0.8 - 3, -sz * 0.75 - 3); ctx.lineTo(-sz * 0.8 - 3, sz * 0.75 + 3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = end === 'hit' ? '#ffffff' : col; ctx.beginPath(); ctx.moveTo(sz * 0.6, 0); ctx.lineTo(-sz * 0.8, -sz * 0.75); ctx.lineTo(-sz * 0.8, sz * 0.75); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // lock-on ring when the shot lines up with someone
  if (hit && mine) {
    const rr = hit.st.size + 12 + Math.sin(G.time * 12) * 3;
    ctx.globalAlpha = 0.9; ctx.strokeStyle = ready ? '#ffffff' : '#9a93a8'; ctx.lineWidth = 3;
    ctx.save(); ctx.translate(hit.x, hit.y); ctx.rotate(G.time * 2.5);
    for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc(0, 0, rr, k * TAU / 4 + 0.25, (k + 1) * TAU / 4 - 0.25); ctx.stroke(); }
    ctx.restore();
  }
  // tell the player why nothing will come out
  if (mine && !ready && G.phase === 'fight') {
    ctx.globalAlpha = 0.9; ctx.textAlign = 'center'; ctx.font = `18px ${FONT}`; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(20,10,30,0.85)'; ctx.fillStyle = '#ffffff';
    const msg = p.reloadT > 0 ? 'RELOADING…' : 'EMPTY'; ctx.strokeText(msg, p.x, p.y - p.st.size - 46); ctx.fillText(msg, p.x, p.y - p.st.size - 46);
  }
  ctx.restore();
}
function drawBullets() {
  ctx.lineCap = 'round';
  for (const b of G.bullets) {
    if (b.hidden > 0) continue;
    const c = colorOf(b.o), tr = b.trail;
    if (tr.length >= 4) {
      for (let k = 2; k < tr.length; k += 2) {
        const a = k / tr.length;
        ctx.strokeStyle = c; ctx.globalAlpha = a * 0.6; ctx.lineWidth = b.r * 2 * a;
        ctx.beginPath(); ctx.moveTo(tr[k - 2], tr[k - 1]); ctx.lineTo(tr[k], tr[k + 1]); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'lighter';
    const gs = b.r * 6; ctx.drawImage(glow(c), b.x - gs / 2, b.y - gs / 2, gs, gs);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fill();
    ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.stroke();
    if (b.cr) { ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(glow('#ffd23f'), b.x - gs * 0.7, b.y - gs * 0.7, gs * 1.4, gs * 1.4); ctx.globalCompositeOperation = 'source-over'; ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 2, 0, TAU); ctx.stroke(); }
    if (b.ex) { ctx.strokeStyle = '#ffb02e'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 3 + Math.sin(G.time * 30) * 1.5, 0, TAU); ctx.stroke(); }
  }
  ctx.globalAlpha = 1;
}

// Skill-tree class gear, drawn in three layers around the blob (all in the blob's own frame).
// back: behind the body; body: on the body, under the face; face: over the eyes, under the hat.
const INK = '#1a1420';
const ARC_GLOW = { hex: '#c06bff', storm: '#9be8ff', cryo: '#bfefff', chrono: '#ffd98a' };
const PLATE = { bers: '#7d5a4a', thorn: '#6b7a3a' };
const TRI_SCARF = { sabo: '#3f8a3a', acro: '#e8413c', gamb: '#2f7a4a' };
const TRI_MASK = { sabo: '#24402a', acro: '#7a1f2a', gamb: '#1f3a2a' };
const GUN_DRUM = { desp: '#c9632e', bounty: '#c8ccd6', trick: '#e8413c' };
function star(c, x, y, R, n = 5) {
  c.beginPath();
  for (let k = 0; k < n * 2; k++) { const a = -Math.PI / 2 + k * Math.PI / n, q = k % 2 ? R * 0.45 : R; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  c.closePath();
}
// gear for the Engineer, Medic, Ninja and Grenadier
const NIN_BAND = { shadow: '#1a1626', shuri: '#e8413c', ronin: '#f3ead8', wind: '#7fd6ff' };
function drawGearMore(c, layer, b, r, color, aim, t) {
  const S = r / 20, sub = b.s, face = Math.cos(aim) >= 0 ? 1 : -1;
  const fx = Math.cos(aim) * r * 0.22, fy = Math.sin(aim) * r * 0.16, ex = r * 0.3, ey = -r * 0.12, er = r * 0.24;
  const ln = w => { c.lineWidth = Math.max(1.5, w * S); c.strokeStyle = INK; };
  const clipBody = () => { c.save(); c.beginPath(); c.arc(0, 0, r, 0, TAU); c.clip(); };
  const poly = pts => { c.beginPath(); pts.forEach(([x, y], k) => k ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); };
  c.save(); c.lineJoin = 'round'; c.lineCap = 'round';
  if (b.c === 'eng') {
    if (layer === 'back') {
      if (sub === 'mech') { // a cog turning behind the shoulder
        c.save(); c.translate(-face * r * 0.98, -r * 0.62); c.rotate(t * 2 * face); c.fillStyle = '#9aa3b5'; ln(1.6);
        c.beginPath(); for (let k = 0; k < 16; k++) { const a = k * TAU / 16, q = k % 2 ? 6.5 * S : 9 * S; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.closePath(); c.fill(); c.stroke();
        c.fillStyle = '#5d6474'; c.beginPath(); c.arc(0, 0, 2.6 * S, 0, TAU); c.fill(); c.restore();
      }
      if (sub === 'smith') { // ammo crate on the back
        c.save(); c.translate(-face * r * 1.08, r * 0.1); c.rotate(-face * 0.2); c.fillStyle = '#6b7a3a'; ln(1.6); c.fillRect(-7 * S, -6 * S, 14 * S, 12 * S); c.strokeRect(-7 * S, -6 * S, 14 * S, 12 * S);
        c.fillStyle = '#ffd23f'; for (const k of [-4, 0, 4]) c.fillRect((k - 1.2) * S, -10 * S, 2.4 * S, 5 * S); c.restore();
      }
      if (sub === 'tesla') { // a coil on the back
        const bx = -face * r * 0.7; c.fillStyle = '#c9632e'; ln(1.3);
        for (let k = 0; k < 4; k++) { c.beginPath(); c.ellipse(bx, -r * 0.7 - k * 3.4 * S, 4.5 * S - k * 0.6 * S, 1.6 * S, 0, 0, TAU); c.fill(); c.stroke(); }
        c.fillStyle = '#bfefff'; c.beginPath(); c.arc(bx, -r * 0.7 - 15 * S, 3.4 * S, 0, TAU); c.fill(); c.stroke();
        if ((t * 9 | 0) % 3 === 0) { c.strokeStyle = '#9be8ff'; c.lineWidth = 1.5 * S; c.beginPath(); let px = bx, py = -r * 0.7 - 15 * S; c.moveTo(px, py); for (let k = 0; k < 3; k++) { px += (k % 2 ? 3 : -3) * S - face * 2 * S; py -= 4 * S; c.lineTo(px, py); } c.stroke(); }
      }
      if (sub === 'fort') { // shield generator backpack
        c.save(); c.translate(-face * r * 1.08, -r * 0.1); c.fillStyle = '#5d6474'; ln(1.6); c.fillRect(-6 * S, -9 * S, 12 * S, 18 * S); c.strokeRect(-6 * S, -9 * S, 12 * S, 18 * S);
        c.globalAlpha = 0.6 + 0.4 * Math.sin(t * 5); c.fillStyle = '#5ce1ff'; c.beginPath(); c.arc(0, -2 * S, 3.2 * S, 0, TAU); c.fill(); c.globalAlpha = 1; c.restore();
      }
    }
    if (layer === 'body') { // tool belt with a buckle
      clipBody(); c.fillStyle = '#6b4a2a'; c.fillRect(-r, r * 0.48, r * 2, r * 0.17); c.fillStyle = '#ffd23f'; c.fillRect(-3 * S, r * 0.48 - 0.5 * S, 6 * S, r * 0.17 + S); c.restore();
    }
    if (layer === 'face') { // wrench hanging from the belt
      c.save(); c.translate(-face * r * 0.62, r * 0.62); c.rotate(face * 0.35); c.strokeStyle = '#c8ccd6'; c.lineWidth = 3 * S; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 9 * S); c.stroke();
      c.lineWidth = 2.4 * S; c.beginPath(); c.arc(0, 11 * S, 2.8 * S, -0.6, Math.PI + 0.6); c.stroke(); c.restore();
    }
  } else if (b.c === 'med') {
    if (layer === 'back') {
      if (sub === 'angel') { // little wings
        for (const k of [-1, 1]) { c.save(); c.translate(k * r * 0.85, -r * 0.2); c.rotate(k * (0.5 + Math.sin(t * 8) * 0.25)); c.fillStyle = '#ffffff'; ln(1.6); c.beginPath(); c.ellipse(k * 6 * S, 0, 9 * S, 5 * S, 0, 0, TAU); c.fill(); c.stroke(); c.beginPath(); c.moveTo(k * 2 * S, 2 * S); c.lineTo(k * 10 * S, 2 * S); c.stroke(); c.restore(); }
      }
      if (sub === 'hemo') { // tall vampire collar
        for (const k of [-1, 1]) { c.fillStyle = '#7a1020'; ln(1.6); poly([[k * r * 0.35, r * 0.2], [k * r * 1.15, -r * 0.55], [k * r * 0.9, r * 0.55]]); c.fill(); c.stroke(); }
      }
    }
    if (layer === 'body') { // red cross badge
      const bx = -face * r * 0.45, by = r * 0.5; c.fillStyle = '#ffffff'; ln(1.4); c.beginPath(); c.arc(bx, by, 5.5 * S, 0, TAU); c.fill(); c.stroke();
      c.fillStyle = '#e8413c'; c.fillRect(bx - 1.2 * S, by - 3.6 * S, 2.4 * S, 7.2 * S); c.fillRect(bx - 3.6 * S, by - 1.2 * S, 7.2 * S, 2.4 * S);
    }
    if (layer === 'face') {
      if (sub === 'field') { // stethoscope around the neck
        c.strokeStyle = '#5d6474'; c.lineWidth = 2 * S; c.beginPath(); c.moveTo(-r * 0.62, r * 0.45); c.quadraticCurveTo(0, r * 1.05, r * 0.62, r * 0.45); c.moveTo(face * r * 0.3, r * 0.78); c.quadraticCurveTo(face * r * 0.5, r * 1.05, face * r * 0.75, r * 0.95); c.stroke();
        c.fillStyle = '#c8ccd6'; ln(1.2); c.beginPath(); c.arc(face * r * 0.78, r * 0.95, 3 * S, 0, TAU); c.fill(); c.stroke();
      }
      if (sub === 'plague') { // goggle rims and a long beak
        for (const k of [-1, 1]) { c.strokeStyle = '#2b2530'; c.lineWidth = 2.4 * S; c.beginPath(); c.arc(fx + k * ex, fy + ey, er * 1.25, 0, TAU); c.stroke(); }
        c.fillStyle = '#2b2530'; ln(1.4); poly([[fx - face * 0.05 * r, fy + 0.02 * r], [fx + face * r * 1.6, fy + r * 0.42], [fx - face * 0.05 * r, fy + r * 0.38]]); c.fill(); c.stroke();
        c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1.2 * S; c.beginPath(); c.moveTo(fx + face * 0.1 * r, fy + 0.1 * r); c.lineTo(fx + face * r * 1.2, fy + r * 0.35); c.stroke();
      }
      if (sub === 'hemo') { // fangs
        c.fillStyle = '#ffffff'; ln(1); for (const k of [-1, 1]) { poly([[fx + k * 3.2 * S - 1.4 * S, fy + r * 0.27], [fx + k * 3.2 * S, fy + r * 0.27 + 4.5 * S], [fx + k * 3.2 * S + 1.4 * S, fy + r * 0.27]]); c.fill(); c.stroke(); }
      }
      if (sub === 'angel') { c.fillStyle = '#ffe680'; for (let k = 0; k < 3; k++) { const a = t * 3 + k * TAU / 3; star(c, Math.cos(a) * r * 1.15, Math.sin(a) * r * 0.4 - r * 0.2, 2.6 * S, 4); c.fill(); } }
    }
  } else if (b.c === 'nin') {
    const band = NIN_BAND[sub] || '#2a2440';
    if (layer === 'back') {
      // headband tails
      c.strokeStyle = band; c.lineWidth = 3.4 * S; const L = sub === 'wind' ? 8 : 4;
      for (const k of [0, 1]) { c.beginPath(); c.moveTo(-face * r * 0.85, -r * 0.58); for (let j = 1; j <= L; j++) c.lineTo(-face * (r * 0.85 + j * 5 * S), -r * 0.58 + (k * 4 + j * 1.2 + Math.sin(t * 11 - j + k) * 2.2) * S); c.stroke(); }
      if (sub === 'shadow') for (let k = 0; k < 4; k++) { const ph = (t * 0.7 + k / 4) % 1; c.globalAlpha = 0.35 * (1 - ph); c.fillStyle = '#8a84a0'; c.beginPath(); c.arc((k - 1.5) * 9 * S, r * (0.8 - ph * 0.9), (4 + ph * 6) * S, 0, TAU); c.fill(); } c.globalAlpha = 1;
      if (sub === 'ronin') { // katana across the back
        c.save(); c.rotate(-face * 0.85 + (face > 0 ? Math.PI : 0)); c.fillStyle = '#c8ccd6'; c.fillRect(-r * 1.45, -1.6 * S, r * 1.3, 3.2 * S);
        c.fillStyle = '#ffd23f'; c.fillRect(-r * 0.2, -3.5 * S, 2 * S, 7 * S); c.fillStyle = '#2b2530'; c.fillRect(-r * 0.18 + 2 * S, -2 * S, r * 0.75, 4 * S); c.restore();
      }
      if (sub === 'wind') { c.strokeStyle = 'rgba(191,239,255,.7)'; c.lineWidth = 1.6 * S; for (let k = 0; k < 3; k++) { const y = (-6 + k * 8) * S, o = (t * 60 + k * 17) % 30; c.beginPath(); c.arc(-face * (r + o * S * 0.4), y, 4 * S, 0, Math.PI * 1.4); c.stroke(); } }
    }
    if (layer === 'body') { clipBody(); c.fillStyle = band; c.fillRect(-r, -r * 0.7, r * 2, r * 0.17); c.restore(); }
    if (layer === 'face') {
      clipBody(); // cloth mask over the lower face
      c.fillStyle = sub === 'ronin' ? '#3a2a20' : '#2a2440'; c.beginPath(); c.moveTo(-r, fy + r * 0.2); c.quadraticCurveTo(fx, fy + r * 0.13, r, fy + r * 0.2); c.lineTo(r, r); c.lineTo(-r, r); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(255,255,255,.15)'; c.lineWidth = 1.2 * S; c.beginPath(); c.moveTo(fx - 4 * S, fy + r * 0.3); c.lineTo(fx + 4 * S, fy + r * 0.32); c.stroke(); c.restore();
      if (sub === 'shuri') { c.save(); c.translate(face * r * 0.55, -r * 0.62); c.rotate(t * 1.5); c.fillStyle = '#c8ccd6'; ln(1.2); star(c, 0, 0, 5 * S, 4); c.fill(); c.stroke(); c.fillStyle = INK; c.beginPath(); c.arc(0, 0, 1 * S, 0, TAU); c.fill(); c.restore(); }
    }
  } else if (b.c === 'gre') {
    if (layer === 'back') {
      if (sub === 'bomb') { // lit fuse
        c.strokeStyle = '#5a4030'; c.lineWidth = 2.2 * S; c.beginPath(); c.moveTo(0, -r * 0.9); c.quadraticCurveTo(face * 4 * S, -r * 1.2, face * 7 * S, -r * 1.35); c.stroke();
        c.fillStyle = (t * 12 | 0) % 2 ? '#ffd23f' : '#ff6a2a'; star(c, face * 7 * S, -r * 1.35, (3 + ((t * 12 | 0) % 2)) * S, 6); c.fill();
      }
      if (sub === 'rocket') { // jetpack
        for (const k of [-1, 1]) {
          const x = -face * r * 1.02 + k * 4.5 * S; c.fillStyle = '#9aa3b5'; ln(1.4); c.beginPath(); c.roundRect ? c.roundRect(x - 3.5 * S, -r * 0.55, 7 * S, r * 1.05, 3 * S) : c.rect(x - 3.5 * S, -r * 0.55, 7 * S, r * 1.05); c.fill(); c.stroke();
          c.fillStyle = (t * 14 | 0) % 2 ? '#ffb02e' : '#ff6a2a'; poly([[x - 2.5 * S, r * 0.5], [x, r * 0.5 + (7 + Math.sin(t * 30 + k) * 2) * S], [x + 2.5 * S, r * 0.5]]); c.fill();
        }
      }
    }
    if (layer === 'body' && sub === 'clust') { clipBody(); c.strokeStyle = '#4a5a2a'; c.lineWidth = 5 * S; c.beginPath(); c.moveTo(-r, -r); c.lineTo(r, r); c.moveTo(r, -r); c.lineTo(-r, r); c.stroke(); c.restore(); }
    if (layer === 'face') {
      for (const k of [-1, 1]) { // grenades hanging off the belt
        const gx = k * r * 0.72, gy = r * 0.72; c.fillStyle = '#5d7a2a'; ln(1.4); c.beginPath(); c.ellipse(gx, gy, 3.8 * S, 4.6 * S, 0, 0, TAU); c.fill(); c.stroke();
        c.fillStyle = '#9aa3b5'; c.fillRect(gx - 1.6 * S, gy - 6.6 * S, 3.2 * S, 2.4 * S); c.strokeStyle = '#c8ccd6'; c.lineWidth = 1.1 * S; c.beginPath(); c.arc(gx + 2.6 * S, gy - 5.6 * S, 1.6 * S, 0, TAU); c.stroke();
      }
      if (sub === 'demo') { // miner's headlamp
        clipBody(); c.fillStyle = '#3a3540'; c.fillRect(-r, -r * 0.7, r * 2, r * 0.15); c.restore();
        const lx = fx * 0.8 + face * r * 0.2, ly = -r * 0.62;
        c.globalAlpha = 0.14; c.fillStyle = '#fff3b0'; poly([[lx, ly], [lx + face * r * 1.3, ly - r * 0.28], [lx + face * r * 1.3, ly + r * 0.28]]); c.fill(); c.globalAlpha = 1;
        c.fillStyle = '#ffe14d'; ln(1.4); c.beginPath(); c.arc(lx, ly, 3.4 * S, 0, TAU); c.fill(); c.stroke();
      }
    }
  }
  c.restore();
}
// The newer subclasses show with an accessory from their `look` in skills.js: { k: kind, c: colour }.
function subLookOf(b) {
  const cl = typeof CLASS_BY_ID !== 'undefined' && b && CLASS_BY_ID[b.c];
  const sb = cl && cl.subs.find(x => x.id === b.s);
  return sb && sb.look;
}
function drawSubLook(c, layer, b, r, color, aim, t) {
  const L = subLookOf(b); if (!L) return;
  const S = r / 20, face = Math.cos(aim) >= 0 ? 1 : -1, col = L.c;
  const fx = Math.cos(aim) * r * 0.22, fy = Math.sin(aim) * r * 0.16;
  c.save(); c.lineJoin = 'round'; c.lineCap = 'round'; c.strokeStyle = INK; c.lineWidth = Math.max(1.5, 1.6 * S);
  const k = L.k;
  if (layer === 'back') {
    if (k === 'cape') {
      const w = Math.sin(t * 6) * 3 * S;
      c.fillStyle = col; c.beginPath(); c.moveTo(-r * 0.7, -r * 0.35); c.quadraticCurveTo(-face * r * 1.5, r * 0.2 + w, -face * r * 1.35 + w, r * 1.05);
      c.lineTo(face * r * 0.2, r * 0.95); c.lineTo(r * 0.7, -r * 0.35); c.closePath(); c.fill(); c.stroke();
    } else if (k === 'aura') {
      for (let q = 0; q < 6; q++) { const a = t * 1.6 + q * TAU / 6, z = Math.sin(a); if (z > 0) continue; c.fillStyle = col; c.globalAlpha = 0.85; c.beginPath(); c.arc(Math.cos(a) * r * 1.3, Math.sin(a) * r * 0.32 + r * 0.25, 4.2 * S, 0, TAU); c.fill(); }
    } else if (k === 'tail') {
      c.strokeStyle = col; c.lineWidth = 6 * S; c.beginPath(); c.moveTo(-face * r * 0.6, r * 0.55);
      c.bezierCurveTo(-face * r * 1.3, r * 0.7, -face * r * 1.2, r * (0.1 + 0.15 * Math.sin(t * 4)), -face * r * 1.6, -r * 0.1 + 3 * S * Math.sin(t * 4)); c.stroke();
      c.fillStyle = col; c.globalAlpha = 0.6; for (let q = 0; q < 3; q++) { const ph = (t * 0.8 + q / 3) % 1; c.beginPath(); c.arc(-face * (r * 1.6 + ph * 14 * S), -r * 0.1 - ph * 16 * S, (3 + ph * 5) * S, 0, TAU); c.fill(); }
    }
  } else if (layer === 'body') {
    if (k === 'pads') {
      for (const sg of [-1, 1]) { c.fillStyle = col; c.beginPath(); c.ellipse(sg * r * 0.88, -r * 0.05, r * 0.34, r * 0.26, sg * 0.5, 0, TAU); c.fill(); c.stroke();
        c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.arc(sg * r * 0.88, -r * 0.1, 1.6 * S, 0, TAU); c.fill(); }
    } else if (k === 'sash') {
      c.save(); c.beginPath(); c.arc(0, 0, r, 0, TAU); c.clip();
      c.strokeStyle = col; c.lineWidth = 6 * S; c.beginPath(); c.moveTo(-r, -r * 0.2); c.lineTo(r, r * 0.9); c.stroke();
      c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 1.2 * S; c.beginPath(); c.moveTo(-r, -r * 0.2 + 3 * S); c.lineTo(r, r * 0.9 + 3 * S); c.stroke();
      c.restore();
    }
  } else if (layer === 'face') {
    const top = -r * 0.92;
    if (k === 'horns') {
      for (const sg of [-1, 1]) { c.fillStyle = col; c.beginPath(); c.moveTo(sg * r * 0.3, top + 3 * S); c.quadraticCurveTo(sg * r * 0.85, top - 2 * S, sg * r * 0.78, top - 13 * S); c.quadraticCurveTo(sg * r * 0.6, top - 3 * S, sg * r * 0.62, top + 5 * S); c.closePath(); c.fill(); c.stroke(); }
    } else if (k === 'crown') {
      c.fillStyle = col; c.beginPath(); c.moveTo(-r * 0.4, top + 4 * S); c.lineTo(-r * 0.45, top - 7 * S); c.lineTo(-r * 0.2, top - 1 * S); c.lineTo(0, top - 9 * S); c.lineTo(r * 0.2, top - 1 * S); c.lineTo(r * 0.45, top - 7 * S); c.lineTo(r * 0.4, top + 4 * S); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#ff4f6a'; c.beginPath(); c.arc(0, top, 1.6 * S, 0, TAU); c.fill();
    } else if (k === 'halo') {
      c.strokeStyle = col; c.lineWidth = 3 * S; c.globalAlpha = 0.9; c.beginPath(); c.ellipse(0, top - 9 * S + Math.sin(t * 3) * 1.5 * S, r * 0.5, r * 0.14, 0, 0, TAU); c.stroke();
    } else if (k === 'antenna') {
      const sw = Math.sin(t * 5) * 3 * S; c.lineWidth = 1.8 * S; c.beginPath(); c.moveTo(r * 0.1, top + 2 * S); c.quadraticCurveTo(r * 0.15 + sw, top - 8 * S, r * 0.05 + sw, top - 14 * S); c.stroke();
      c.globalAlpha = 0.35 + 0.25 * Math.sin(t * 7); c.fillStyle = col; c.beginPath(); c.arc(r * 0.05 + sw, top - 15 * S, 6 * S, 0, TAU); c.fill(); c.globalAlpha = 1;
      c.fillStyle = col; c.beginPath(); c.arc(r * 0.05 + sw, top - 15 * S, 3.2 * S, 0, TAU); c.fill(); c.stroke();
    } else if (k === 'mohawk') {
      c.fillStyle = col; c.beginPath(); c.moveTo(-r * 0.45, top + 5 * S);
      for (let q = 0; q < 5; q++) { const x0 = -r * 0.45 + q * r * 0.18; c.lineTo(x0 + r * 0.09 - face * 3 * S, top - (9 + (q % 2) * 3) * S); c.lineTo(x0 + r * 0.18, top + 2 * S); }
      c.closePath(); c.fill(); c.stroke();
    } else if (k === 'ears') {
      for (const sg of [-1, 1]) { c.fillStyle = col; c.beginPath(); c.moveTo(sg * r * 0.25, top + 4 * S); c.lineTo(sg * r * 0.62, top - 10 * S); c.lineTo(sg * r * 0.75, top + 7 * S); c.closePath(); c.fill(); c.stroke();
        c.fillStyle = '#ffb3c6'; c.beginPath(); c.moveTo(sg * r * 0.38, top + 4 * S); c.lineTo(sg * r * 0.6, top - 5 * S); c.lineTo(sg * r * 0.66, top + 5 * S); c.closePath(); c.fill(); }
    } else if (k === 'visor') {
      const ey = fy - r * 0.12;
      c.fillStyle = col; c.globalAlpha = 0.55; c.beginPath(); c.roundRect ? c.roundRect(fx - r * 0.72, ey - r * 0.22, r * 1.44, r * 0.44, 5 * S) : c.rect(fx - r * 0.72, ey - r * 0.22, r * 1.44, r * 0.44); c.fill();
      c.globalAlpha = 1; c.stroke(); c.fillStyle = 'rgba(255,255,255,.6)'; c.fillRect(fx - r * 0.55, ey - r * 0.16, r * 0.35, 2 * S);
    } else if (k === 'patch') {
      const ex = fx - face * r * 0.3, ey = fy - r * 0.12;
      c.lineWidth = 1.4 * S; c.beginPath(); c.moveTo(-r * 0.95, -r * 0.45); c.lineTo(r * 0.95, -r * 0.05); c.stroke();
      c.fillStyle = col; c.beginPath(); c.ellipse(ex, ey, r * 0.28, r * 0.26, 0, 0, TAU); c.fill();
      c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(ex, ey, 1.3 * S, 0, TAU); c.fill();
    } else if (k === 'flame') {
      const fl = 1 + 0.15 * Math.sin(t * 13);
      c.fillStyle = col; c.beginPath(); c.moveTo(-r * 0.35, top + 4 * S); c.quadraticCurveTo(-r * 0.4, top - 10 * S * fl, -r * 0.05, top - 18 * S * fl); c.quadraticCurveTo(0, top - 8 * S, r * 0.15, top - 13 * S * fl); c.quadraticCurveTo(r * 0.45, top - 6 * S, r * 0.35, top + 4 * S); c.closePath(); c.fill();
      c.fillStyle = '#fff3b0'; c.beginPath(); c.moveTo(-r * 0.15, top + 3 * S); c.quadraticCurveTo(-r * 0.15, top - 6 * S * fl, 0, top - 10 * S * fl); c.quadraticCurveTo(r * 0.18, top - 4 * S, r * 0.15, top + 3 * S); c.closePath(); c.fill();
    } else if (k === 'scarf') {
      c.save(); c.beginPath(); c.arc(0, 0, r * 1.02, 0, TAU); c.clip(); c.fillStyle = col; c.fillRect(-r, r * 0.38, 2 * r, r * 0.26); c.restore();
      const w = Math.sin(t * 8) * 3 * S; c.fillStyle = col;
      c.beginPath(); c.moveTo(-face * r * 0.6, r * 0.45); c.quadraticCurveTo(-face * r * 1.2, r * 0.4 + w, -face * r * 1.55, r * 0.6 + w); c.lineTo(-face * r * 1.45, r * 0.78 + w); c.quadraticCurveTo(-face * r * 1.1, r * 0.62, -face * r * 0.55, r * 0.62); c.closePath(); c.fill(); c.stroke();
    } else if (k === 'aura') {
      for (let q = 0; q < 6; q++) { const a = t * 1.6 + q * TAU / 6; if (Math.sin(a) <= 0) continue; c.fillStyle = col; c.beginPath(); c.arc(Math.cos(a) * r * 1.3, Math.sin(a) * r * 0.32 + r * 0.25, 4.2 * S, 0, TAU); c.fill(); }
    }
  }
  c.restore();
}
function drawGear(c, layer, b, r, color, aim, t) {
  if (!b || !b.c) return;
  if (b.c === 'eng' || b.c === 'med' || b.c === 'nin' || b.c === 'gre') { drawGearMore(c, layer, b, r, color, aim, t); return; }
  const S = r / 20, sub = b.s, face = Math.cos(aim) >= 0 ? 1 : -1;
  const fx = Math.cos(aim) * r * 0.22, fy = Math.sin(aim) * r * 0.16, ex = r * 0.3, ey = -r * 0.12, er = r * 0.24;
  const ln = w => { c.lineWidth = Math.max(1.5, w * S); c.strokeStyle = INK; };
  const clipBody = () => { c.save(); c.beginPath(); c.arc(0, 0, r, 0, TAU); c.clip(); };
  c.save(); c.lineJoin = 'round'; c.lineCap = 'round';
  if (b.c === 'gun') {
    if (layer === 'back' && sub === 'desp') { // neckerchief ends flapping out behind
      c.fillStyle = '#e8413c'; ln(2);
      for (const k of [0, 1]) { const w = Math.sin(t * 9 + k * 2) * 3 * S; c.beginPath(); c.moveTo(-face * 8 * S, 9 * S); c.quadraticCurveTo(-face * 18 * S, (8 + k * 6) * S + w, -face * 27 * S, (6 + k * 9) * S + w); c.lineTo(-face * 22 * S, (12 + k * 6) * S + w); c.quadraticCurveTo(-face * 15 * S, (14 + k * 3) * S, -face * 7 * S, 13 * S); c.closePath(); c.fill(); c.stroke(); }
    }
    if (layer === 'body') {
      clipBody(); // bandolier strap with brass rounds
      c.rotate(-0.75); c.fillStyle = '#7a4a25'; c.fillRect(-r * 1.2, -4 * S, r * 2.4, 8 * S); c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 1.5 * S; c.strokeRect(-r * 1.2, -4 * S, r * 2.4, 8 * S);
      c.fillStyle = '#ffd23f'; for (let k = -2; k <= 2; k++) { c.fillRect(k * 6.5 * S - 1.6 * S, -3 * S, 3.2 * S, 6 * S); }
      c.restore();
      if (sub === 'bounty') { c.fillStyle = '#ffd23f'; ln(1.6); star(c, 9 * S, 9 * S, 5 * S); c.fill(); c.stroke(); c.fillStyle = '#fff3b0'; c.beginPath(); c.arc(9 * S, 9 * S, 1.2 * S, 0, TAU); c.fill(); } // sheriff star
      if (sub === 'desp') { // red neckerchief
        c.fillStyle = '#e8413c'; ln(2); c.beginPath(); c.moveTo(-11 * S, 9 * S); c.quadraticCurveTo(0, 13 * S, 11 * S, 9 * S); c.lineTo(face * 3 * S, 22 * S); c.closePath(); c.fill(); c.stroke();
        c.fillStyle = '#fff'; for (const [a, q] of [[-5, 12], [4, 12], [0, 16]]) { c.beginPath(); c.arc((a + face) * S, q * S, 1.2 * S, 0, TAU); c.fill(); }
      }
    }
    if (layer === 'face' && sub === 'trick') { // an ace tucked behind the strap, poking out
      c.save(); c.translate(13 * S, -12 * S); c.rotate(0.35 + Math.sin(t * 2) * 0.06);
      c.fillStyle = '#ffffff'; ln(1.5); c.beginPath(); c.roundRect ? c.roundRect(-4 * S, -6 * S, 8 * S, 12 * S, 1.5 * S) : c.rect(-4 * S, -6 * S, 8 * S, 12 * S); c.fill(); c.stroke();
      c.fillStyle = '#e8413c'; c.font = `${8 * S}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('♥', 0, 0.5 * S);
      c.restore();
    }
    if (layer === 'face' && sub === 'sharp') { // monocle scope on the leading eye
      const cx = fx + face * ex, cy = fy + ey;
      c.strokeStyle = '#ffd23f'; c.lineWidth = Math.max(2, 2.6 * S); c.beginPath(); c.arc(cx, cy, er * 1.45, 0, TAU); c.stroke();
      c.strokeStyle = 'rgba(255,60,60,.8)'; c.lineWidth = Math.max(1, S); c.beginPath(); c.moveTo(cx - er, cy); c.lineTo(cx + er, cy); c.moveTo(cx, cy - er); c.lineTo(cx, cy + er); c.stroke();
      c.strokeStyle = '#ffd23f'; c.lineWidth = Math.max(1, 1.2 * S); c.beginPath(); c.moveTo(cx, cy + er * 1.45); c.quadraticCurveTo(cx + face * 4 * S, cy + 10 * S, cx - face * 2 * S, cy + 15 * S); c.stroke();
    }
  } else if (b.c === 'bru') {
    if (layer === 'back' && sub === 'brawl') { // headband tails
      c.fillStyle = '#e8413c'; ln(1.8);
      for (const k of [0, 1]) { const w = Math.sin(t * 10 + k * 2) * 2.5 * S; c.beginPath(); c.moveTo(-face * r * 0.8, -r * 0.6); c.lineTo(-face * (r + 12 * S), -r * 0.6 + (k * 7 - 2) * S + w); c.lineTo(-face * (r + 9 * S), -r * 0.6 + (k * 7 + 2) * S + w); c.closePath(); c.fill(); c.stroke(); }
    }
    if (layer === 'back' && sub === 'thorn') { // cactus spikes along the back
      c.fillStyle = '#4a8a3a'; ln(1.8);
      for (let a = -2.9; a <= -0.2; a += 0.45) { const ca = Math.cos(a), sa = Math.sin(a); c.beginPath(); c.moveTo(ca * r * 0.85 - sa * 3.5 * S, sa * r * 0.85 + ca * 3.5 * S); c.lineTo(ca * r * 1.42, sa * r * 1.42); c.lineTo(ca * r * 0.85 + sa * 3.5 * S, sa * r * 0.85 - ca * 3.5 * S); c.closePath(); c.fill(); c.stroke(); }
      c.fillStyle = '#ff7ab8'; for (let k = 0; k < 5; k++) { const a = k * TAU / 5; c.beginPath(); c.arc(-4 * S + Math.cos(a) * 2 * S, -r * 1.05 + Math.sin(a) * 2 * S, 1.6 * S, 0, TAU); c.fill(); }
      c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(-4 * S, -r * 1.05, 1.3 * S, 0, TAU); c.fill();
    }
    if (layer === 'body') {
      clipBody(); // steel chest plate on the lower body
      c.fillStyle = PLATE[sub] || '#9aa3b5'; c.fillRect(-r, r * 0.42, r * 2, r);
      c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(-r, r * 0.42, r * 2, 2 * S);
      c.strokeStyle = INK; c.lineWidth = 2 * S; c.beginPath(); c.moveTo(-r, r * 0.42); c.lineTo(r, r * 0.42); c.stroke();
      c.fillStyle = '#5d6474'; for (const k of [-12, -4, 4, 12]) { c.beginPath(); c.arc(k * S, r * 0.42 + 4 * S, 1.4 * S, 0, TAU); c.fill(); }
      c.restore();
      if (sub === 'brawl') { // fighter's headband
        clipBody(); c.fillStyle = '#e8413c'; c.fillRect(-r, -r * 0.66, r * 2, r * 0.2); c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(-r, -r * 0.66, r * 2, 1.5 * S); c.restore();
      }
      if (sub === 'guard') { // crest on the plate
        c.fillStyle = '#4fb3ff'; ln(1.8); c.beginPath(); c.moveTo(-5 * S, 12 * S); c.lineTo(5 * S, 12 * S); c.lineTo(5 * S, 16 * S); c.quadraticCurveTo(0, 21 * S, -5 * S, 16 * S); c.closePath(); c.fill(); c.stroke();
        c.fillStyle = '#ffd23f'; c.fillRect(-1 * S, 13 * S, 2 * S, 5 * S);
      }
      if (sub === 'bers') { // war paint
        c.strokeStyle = '#d8203a'; c.lineWidth = Math.max(1.5, 2.2 * S);
        for (const sg of [-1, 1]) for (const k of [0, 1]) { const x0 = fx + sg * ex - 3 * S + k * 4 * S, y0 = fy + ey + er * 1.3; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0 - 1.5 * S, y0 + 5 * S); c.stroke(); }
      }
      // shoulder pauldrons stick out of the silhouette
      for (const k of [-1, 1]) {
        c.fillStyle = PLATE[sub] || '#9aa3b5'; ln(2.2);
        c.beginPath(); c.ellipse(k * r * 0.9, r * 0.05, r * 0.36, r * 0.3, k * 0.3, Math.PI, 0); c.closePath(); c.fill(); c.stroke();
        if (sub === 'bers') { c.fillStyle = '#f3ead8'; for (const d of [-0.18, 0.12]) { const bx = k * r * (0.9 + d), by = r * 0.05 - r * 0.24; c.beginPath(); c.moveTo(bx - 2.5 * S, by + 2 * S); c.lineTo(bx + k * 2 * S, by - 7 * S); c.lineTo(bx + 2.5 * S, by + 2 * S); c.closePath(); c.fill(); c.stroke(); } }
        if (sub === 'guard') { c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(k * r * 0.9, r * -0.08, 1.8 * S, 0, TAU); c.fill(); }
      }
    }
  } else if (b.c === 'tri') {
    if (layer === 'back') {
      if (sub === 'phan') { // ghostly wisp instead of a bottom
        c.globalAlpha = 0.55; c.fillStyle = color;
        c.beginPath(); c.moveTo(-r * 0.85, r * 0.3);
        for (let k = 0; k <= 4; k++) { const xx = -r * 0.85 + k * r * 0.425, yy = r * (1.25 + 0.15 * Math.sin(t * 7 + k * 1.7)); c.quadraticCurveTo(xx - r * 0.2, yy + r * 0.2, xx, yy); }
        c.lineTo(r * 0.85, r * 0.3); c.closePath(); c.fill(); c.globalAlpha = 1;
      }
      // long scarf trailing behind
      c.strokeStyle = TRI_SCARF[sub] || '#6c48c9'; c.lineWidth = 6 * S; c.beginPath(); c.moveTo(-face * 4 * S, 10 * S);
      for (let k = 1; k <= 4; k++) c.lineTo(-face * (4 + k * 7) * S, (10 + k * 1.5 + Math.sin(t * 9 - k) * 3) * S);
      c.stroke();
    }
    if (layer === 'body') {
      if (sub === 'phan') { clipBody(); c.fillStyle = '#4b3f78'; c.beginPath(); c.arc(0, -r * 1.3, r * 1.08, 0, TAU); c.fill(); c.strokeStyle = '#8a78c9'; c.lineWidth = 2.5 * S; c.stroke(); c.restore(); } // hood
      // domino mask behind the eyes
      c.fillStyle = TRI_MASK[sub] || '#3a2a6a';
      c.beginPath(); c.ellipse(fx, fy + ey, r * 0.72, er * 1.45, 0, 0, TAU); c.fill();
      for (const k of [-1, 1]) { c.beginPath(); c.moveTo(fx + k * r * 0.66, fy + ey - 2 * S); c.lineTo(fx + k * r * 0.98, fy + ey - 5 * S); c.lineTo(fx + k * r * 0.95, fy + ey + 2 * S); c.fill(); }
    }
    if (layer === 'face' && sub === 'acro') { // circus ruff collar
      for (let k = 0; k <= 8; k++) {
        const a = 0.35 + k * (Math.PI - 0.7) / 8, ca = Math.cos(a), sa = Math.sin(a);
        c.fillStyle = k % 2 ? '#e8413c' : '#ffffff'; ln(1.3);
        c.beginPath(); c.moveTo(ca * r * 0.72 - sa * 3.2 * S, sa * r * 0.72 + ca * 3.2 * S); c.lineTo(ca * r * 1.12, sa * r * 1.12); c.lineTo(ca * r * 0.72 + sa * 3.2 * S, sa * r * 0.72 - ca * 3.2 * S); c.closePath(); c.fill(); c.stroke();
      }
    }
    if (layer === 'face' && sub === 'gamb') { // green dealer's visor
      clipBody(); c.fillStyle = '#1f3a2a'; c.fillRect(-r, -r * 0.72, r * 2, r * 0.16); c.restore();
      c.globalAlpha = 0.8; c.fillStyle = '#3ccf78'; ln(1.6);
      c.beginPath(); c.ellipse(face * r * 0.45, -r * 0.6, r * 0.62, r * 0.14, face * 0.12, 0, TAU); c.fill(); c.globalAlpha = 1; c.stroke();
      c.fillStyle = '#ffffff'; ln(1.2); c.save(); c.translate(-face * r * 0.85, r * 0.55); c.rotate(0.3); c.fillRect(-3.5 * S, -3.5 * S, 7 * S, 7 * S); c.strokeRect(-3.5 * S, -3.5 * S, 7 * S, 7 * S);
      c.fillStyle = INK; for (const [dx, dy] of [[-1.6, -1.6], [0, 0], [1.6, 1.6]]) { c.beginPath(); c.arc(dx * S, dy * S, 0.8 * S, 0, TAU); c.fill(); } c.restore();
    }
    if (layer === 'body' || layer === 'face') {
      if (sub === 'sabo' && layer === 'face') { // goggles pushed up + a vial
        c.strokeStyle = '#5a4030'; c.lineWidth = 2.5 * S; c.beginPath(); c.moveTo(-r * 0.95, -r * 0.55); c.lineTo(r * 0.95, -r * 0.55); c.stroke();
        for (const k of [-1, 1]) { c.fillStyle = '#8dff5a'; ln(2); c.beginPath(); c.arc(k * 6 * S, -r * 0.58, 4.2 * S, 0, TAU); c.fill(); c.stroke(); c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.arc(k * 6 * S - 1.3 * S, -r * 0.58 - 1.3 * S, 1.2 * S, 0, TAU); c.fill(); }
        c.fillStyle = '#8dff5a'; ln(1.6); c.beginPath(); c.roundRect ? c.roundRect(-face * 17 * S, 6 * S, 5 * S, 8 * S, 2 * S) : c.rect(-face * 17 * S, 6 * S, 5 * S, 8 * S); c.fill(); c.stroke();
      }
    }
  } else if (b.c === 'arc') {
    const glowC = ARC_GLOW[sub] || '#4fe0c0';
    const orbit = (front) => { // little motes circling the body; the front half is drawn over it
      for (let k = 0; k < 3; k++) {
        const a = t * 2.2 + k * TAU / 3, z = Math.sin(a);
        if ((z > 0) !== front) continue;
        const ox = Math.cos(a) * r * 1.4, oy = Math.sin(a) * r * 0.28 + r * 0.62;
        c.globalAlpha = front ? 1 : 0.55; c.fillStyle = glowC; c.beginPath(); c.arc(ox, oy, (2.4 + z) * S, 0, TAU); c.fill();
        c.globalAlpha = 0.25; c.beginPath(); c.arc(ox, oy, 5 * S, 0, TAU); c.fill(); c.globalAlpha = 1;
      }
    };
    if (layer === 'back') orbit(false);
    if (layer === 'back' && sub === 'cryo') { // ice crown
      for (const [a, L] of [[-2.2, 1.35], [-1.57, 1.6], [-0.94, 1.35]]) {
        const ca = Math.cos(a), sa = Math.sin(a); c.fillStyle = '#bfefff'; ln(1.6);
        c.beginPath(); c.moveTo(ca * r * 0.8 - sa * 4 * S, sa * r * 0.8 + ca * 4 * S); c.lineTo(ca * r * L, sa * r * L); c.lineTo(ca * r * 0.8 + sa * 4 * S, sa * r * 0.8 - ca * 4 * S); c.closePath(); c.fill(); c.stroke();
        c.fillStyle = 'rgba(255,255,255,.8)'; c.beginPath(); c.arc(ca * r * 1.05, sa * r * 1.05, 1.2 * S, 0, TAU); c.fill();
      }
    }
    if (layer === 'body' && sub === 'cryo') { // icicles dripping off the bottom
      c.fillStyle = '#dff7ff'; ln(1.4);
      for (const [x, L] of [[-0.45, 7], [-0.12, 10], [0.25, 8], [0.55, 5]]) { const yy = Math.sqrt(1 - x * x) * r * 0.93; c.beginPath(); c.moveTo((x - 0.09) * r, yy); c.lineTo(x * r, yy + L * S * (1 + 0.08 * Math.sin(t * 3 + x * 9))); c.lineTo((x + 0.09) * r, yy); c.closePath(); c.fill(); c.stroke(); }
    }
    if (layer === 'face') {
      if (sub === 'hex') { // third eye
        const cx = fx * 0.7, cy = -r * 0.58;
        c.fillStyle = '#fff'; ln(1.6); c.beginPath(); c.ellipse(cx, cy, 4.6 * S, 3.4 * S * (0.6 + 0.4 * Math.abs(Math.sin(t * 1.3))), 0, 0, TAU); c.fill(); c.stroke();
        c.fillStyle = '#c06bff'; c.beginPath(); c.arc(cx + Math.cos(aim) * 1.2 * S, cy, 1.9 * S, 0, TAU); c.fill();
      } else if (sub === 'chrono') { // a ticking clock on the forehead
        const cx = fx * 0.7, cy = -r * 0.58;
        c.fillStyle = '#fff6dc'; ln(1.6); c.beginPath(); c.arc(cx, cy, 5 * S, 0, TAU); c.fill(); c.stroke();
        c.strokeStyle = INK; c.lineWidth = Math.max(1, 1.1 * S);
        const m = t * 2.4, h = t * 0.2;
        c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(m) * 3.8 * S, cy + Math.sin(m) * 3.8 * S); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(h) * 2.4 * S, cy + Math.sin(h) * 2.4 * S); c.stroke();
        c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(cx, cy - 6.3 * S, 1.4 * S, 0, TAU); c.fill();
      } else if (sub === 'storm') { // lightning mark and crackles
        c.fillStyle = '#ffe14d'; ln(1.4); c.beginPath(); const cx = fx * 0.7, cy = -r * 0.6;
        c.moveTo(cx + 1 * S, cy - 5 * S); c.lineTo(cx - 3 * S, cy + 1 * S); c.lineTo(cx, cy + 1 * S); c.lineTo(cx - 1.5 * S, cy + 6 * S); c.lineTo(cx + 3.5 * S, cy - 1 * S); c.lineTo(cx + 0.5 * S, cy - 1 * S); c.closePath(); c.fill(); c.stroke();
        if ((t * 8 | 0) % 3 === 0) { const a = ((t * 8 | 0) * 2.4) % TAU; c.strokeStyle = '#9be8ff'; c.lineWidth = 1.6 * S; c.beginPath(); let px = Math.cos(a) * r, py = Math.sin(a) * r; c.moveTo(px, py); for (let k = 0; k < 3; k++) { px += Math.cos(a) * 4 * S + (k % 2 ? 3 : -3) * S; py += Math.sin(a) * 4 * S; c.lineTo(px, py); } c.stroke(); }
      } else { // glowing rune gem
        const cx = fx * 0.7, cy = -r * 0.6;
        c.globalAlpha = 0.35 + 0.2 * Math.sin(t * 4); c.fillStyle = glowC; c.beginPath(); c.arc(cx, cy, 6 * S, 0, TAU); c.fill(); c.globalAlpha = 1;
        c.fillStyle = glowC; ln(1.4); c.beginPath(); c.moveTo(cx, cy - 4 * S); c.lineTo(cx + 3 * S, cy); c.lineTo(cx, cy + 4 * S); c.lineTo(cx - 3 * S, cy); c.closePath(); c.fill(); c.stroke();
      }
      orbit(true);
    }
  }
  c.restore();
}
// The gun matches the class: revolver, hand cannon, crossbow, or wand.
function drawGun(c, b, gl, gw, color, shots, t = G.time) {
  const cls = b && b.c, sub = b && b.s;
  const rr = (x, y, w, h, q) => { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, q) : c.rect(x, y, w, h); };
  c.fillStyle = '#231d2b';
  if (cls === 'gun') {
    rr(0, -gw / 2 + 1, gl, gw - 2, 2); c.fill();
    c.fillStyle = GUN_DRUM[sub] || '#ffd23f'; c.beginPath(); c.arc(5, 0, gw * 0.62, 0, TAU); c.fill(); c.strokeStyle = '#231d2b'; c.lineWidth = 2; c.stroke();
    c.fillStyle = '#7a4a25'; c.beginPath(); c.moveTo(-1, 0); c.lineTo(-6, gw * 1.2); c.lineTo(1, gw * 1.2); c.lineTo(5, 0); c.closePath(); c.fill();
    if (sub === 'sharp') { c.fillStyle = '#231d2b'; rr(gl * 0.3, -gw / 2 - 5, gl * 0.45, 4, 2); c.fill(); c.fillStyle = '#ff4d4d'; c.fillRect(gl * 0.3 + gl * 0.45 - 2, -gw / 2 - 4, 2, 2); }
  } else if (cls === 'bru') {
    const w = gw * 1.35; rr(0, -w / 2, gl * 0.95, w, 4); c.fill();
    c.fillStyle = '#5d6474'; rr(gl * 0.95 - 3, -w / 2 - 3, 7, w + 6, 2); c.fill();
    c.fillStyle = sub === 'bers' || sub === 'brawl' ? '#d8203a' : sub === 'thorn' ? '#4a8a3a' : color; c.fillRect(4, -w / 2 + 2, gl * 0.35, 3);
  } else if (cls === 'tri') {
    rr(0, -gw * 0.3, gl * 1.05, gw * 0.6, 2); c.fill();
    c.strokeStyle = TRI_SCARF[sub] || '#6c48c9'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(gl * 0.55, -gw * 1.4); c.quadraticCurveTo(gl * 0.85, 0, gl * 0.55, gw * 1.4); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 1; c.beginPath(); c.moveTo(gl * 0.55, -gw * 1.4); c.lineTo(gl * 0.35, 0); c.lineTo(gl * 0.55, gw * 1.4); c.stroke();
    if (sub === 'sabo') { c.fillStyle = '#8dff5a'; c.beginPath(); c.arc(gl * 1.05, 0, 2.5, 0, TAU); c.fill(); }
  } else if (cls === 'eng') { // riveter
    rr(-2, -gw * 0.6, gl * 0.7, gw * 1.2, 3); c.fill(); rr(gl * 0.6, -gw * 0.3, gl * 0.4, gw * 0.6, 2); c.fill();
    c.fillStyle = '#ffd23f'; c.fillRect(2, -gw * 0.6 + 2, gl * 0.55, 3); c.fillStyle = '#231d2b'; for (let k = 0; k < 3; k++) c.fillRect(5 + k * 6, -gw * 0.6 + 2, 3, 3);
    if (sub === 'tesla') { c.fillStyle = '#9be8ff'; c.beginPath(); c.arc(gl, 0, 2.5, 0, TAU); c.fill(); }
    return;
  } else if (cls === 'med') { // syringe
    c.fillStyle = 'rgba(255,255,255,.85)'; rr(0, -gw * 0.4, gl * 0.8, gw * 0.8, 2); c.fill();
    c.fillStyle = sub === 'plague' ? '#8dff5a' : sub === 'hemo' ? '#d8203a' : '#ff7a9e'; c.fillRect(gl * 0.25, -gw * 0.3 + 1, gl * 0.5, gw * 0.6 - 2);
    c.fillStyle = '#231d2b'; c.fillRect(-4, -gw * 0.55, 4, gw * 1.1); c.fillRect(gl * 0.8, -1, gl * 0.35, 2);
    return;
  } else if (cls === 'nin') { // blowgun
    c.fillStyle = '#8a9a5b'; rr(0, -2.6, gl * 1.15, 5.2, 2.6); c.fill();
    c.fillStyle = '#5d6a3a'; for (const k of [0.3, 0.65, 0.95]) c.fillRect(gl * k, -3, 2, 6);
    return;
  } else if (cls === 'gre') { // grenade launcher
    rr(0, -gw * 0.55, gl * 0.95, gw * 1.1, 4); c.fill();
    c.fillStyle = '#5d7a2a'; c.beginPath(); c.arc(4, 0, gw * 0.85, 0, TAU); c.fill(); c.strokeStyle = '#231d2b'; c.lineWidth = 2; c.stroke();
    c.fillStyle = '#231d2b'; for (let k = 0; k < 6; k++) { const a = k * TAU / 6; c.beginPath(); c.arc(4 + Math.cos(a) * gw * 0.5, Math.sin(a) * gw * 0.5, 1.4, 0, TAU); c.fill(); }
    return;
  } else if (cls === 'arc') {
    const glowC = ARC_GLOW[sub] || '#4fe0c0';
    c.fillStyle = '#6b4226'; rr(0, -2.5, gl * 0.95, 5, 2.5); c.fill();
    c.globalAlpha = 0.3 + 0.15 * Math.sin(t * 6); c.fillStyle = glowC; c.beginPath(); c.arc(gl, 0, 8, 0, TAU); c.fill(); c.globalAlpha = 1;
    c.fillStyle = glowC; c.beginPath(); c.arc(gl, 0, 4.5, 0, TAU); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(gl - 1, -1, 1.5, 0, TAU); c.fill();
    return;
  } else {
    rr(0, -gw / 2, gl, gw, 3); c.fill();
    c.fillStyle = color; c.fillRect(4, -gw / 2 + 2, gl * 0.4, 3);
  }
  if (shots > 1) { c.fillStyle = '#231d2b'; rr(gl - 6, -gw / 2 - 3, 8, gw + 6, 2); c.fill(); }
}

// A blob holding its gun, for menus and previews.
function drawAvatar(c, x, y, r, color, hat, aim, t, build, o = {}) {
  c.save(); c.translate(x, y); c.rotate(aim); c.translate(r * 0.55, 0); c.scale(r / 20, r / 20);
  drawGun(c, build, 26, 13, color, 1, t);
  c.restore();
  drawBlob(c, x, y, r, color, hat, aim, t, Object.assign({ build }, o));
}

// Draws a blob body (used by the game and the menu preview).
function drawBlob(c, x, y, r, color, hat, aim, t, o = {}) {
  const sqx = o.sqx || 1, sqy = o.sqy || 1;
  c.save(); c.translate(x, y + r * (1 - sqy)); c.scale(sqx, sqy);
  drawGear(c, 'back', o.build, r, color, aim, t); drawSubLook(c, 'back', o.build, r, color, aim, t);
  c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(3, 5, r, r, 0, 0, TAU); c.fill();
  c.fillStyle = color; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
  c.lineWidth = Math.max(3, r * 0.16); c.strokeStyle = lighten(color, -0.45); c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.28)'; c.beginPath(); c.ellipse(-r * 0.35, -r * 0.4, r * 0.32, r * 0.2, -0.6, 0, TAU); c.fill();
  drawGear(c, 'body', o.build, r, color, aim, t); drawSubLook(c, 'body', o.build, r, color, aim, t);
  if (o.flash > 0) { c.globalAlpha = o.flash; c.fillStyle = '#ffffff'; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); c.globalAlpha = 1; }
  // face
  const fx = Math.cos(aim) * r * 0.22, fy = Math.sin(aim) * r * 0.16;
  const ex = r * 0.3, ey = -r * 0.12, er = r * 0.24;
  const hurt = o.hurt > 0.35;
  for (const sgn of [-1, 1]) {
    const cx = fx + sgn * ex, cy = fy + ey;
    if (hurt) {
      c.strokeStyle = '#1a1420'; c.lineWidth = Math.max(2, r * 0.1); c.beginPath();
      c.moveTo(cx - er * 0.7, cy - er * 0.5 * -sgn); c.lineTo(cx + er * 0.7, cy); c.lineTo(cx - er * 0.7, cy + er * 0.5 * -sgn);
      c.stroke(); continue;
    }
    c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(cx, cy, er, er * (o.blink ? 0.12 : 1), 0, 0, TAU); c.fill();
    if (!o.blink) {
      c.fillStyle = '#1a1420'; c.beginPath(); c.arc(cx + Math.cos(aim) * er * 0.4, cy + Math.sin(aim) * er * 0.4, er * 0.55, 0, TAU); c.fill();
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(cx + Math.cos(aim) * er * 0.4 - er * 0.2, cy + Math.sin(aim) * er * 0.4 - er * 0.2, er * 0.16, 0, TAU); c.fill();
    }
    if (o.angry) { c.strokeStyle = '#1a1420'; c.lineWidth = Math.max(2, r * 0.09); c.beginPath(); c.moveTo(cx - er * sgn * 1.1, cy - er * 1.5); c.lineTo(cx + er * sgn * 0.6, cy - er * 1.0); c.stroke(); }
  }
  c.strokeStyle = '#1a1420'; c.lineWidth = Math.max(2, r * 0.08); c.beginPath();
  if (hurt) { c.fillStyle = '#1a1420'; c.ellipse(fx, fy + r * 0.35, r * 0.12, r * 0.15, 0, 0, TAU); c.fill(); }
  else c.arc(fx, fy + r * 0.2, r * 0.18, 0.2 * Math.PI, 0.8 * Math.PI);
  c.stroke();
  drawGear(c, 'face', o.build, r, color, aim, t); drawSubLook(c, 'face', o.build, r, color, aim, t);
  drawHat(c, hat, r, t);
  c.restore();
}
function drawHat(c, hat, r, t) {
  if (!hat || hat === 'none') return;
  c.save(); c.translate(0, -r * 0.82);
  const S = r / 20; c.scale(S, S);
  c.lineWidth = 2.5; c.strokeStyle = '#1a1420';
  switch (hat) {
    case 'cap': c.fillStyle = '#e8413c'; c.beginPath(); c.arc(0, 2, 13, Math.PI, 0); c.fill(); c.stroke(); c.fillRect(0, 0, 20, 4); c.strokeRect(0, 0, 20, 4); break;
    case 'bow': c.fillStyle = '#ff5fa2'; c.beginPath(); c.moveTo(0, -2); c.lineTo(-12, -10); c.lineTo(-12, 6); c.closePath(); c.moveTo(0, -2); c.lineTo(12, -10); c.lineTo(12, 6); c.closePath(); c.fill(); c.stroke(); c.beginPath(); c.arc(0, -2, 4, 0, TAU); c.fill(); c.stroke(); break;
    case 'horns': c.fillStyle = '#f3ead8'; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 6, 2); c.quadraticCurveTo(s * 18, -4, s * 16, -18); c.quadraticCurveTo(s * 12, -6, s * 1, -2); c.closePath(); c.fill(); c.stroke(); } break;
    case 'crown': c.fillStyle = '#ffd23f'; c.beginPath(); c.moveTo(-13, 2); c.lineTo(-13, -12); c.lineTo(-6, -4); c.lineTo(0, -15); c.lineTo(6, -4); c.lineTo(13, -12); c.lineTo(13, 2); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#ff4f9a'; c.beginPath(); c.arc(0, -3, 2.5, 0, TAU); c.fill(); break;
    case 'halo': c.strokeStyle = '#ffe680'; c.lineWidth = 4; c.beginPath(); c.ellipse(0, -12 + Math.sin(t * 3) * 2, 14, 5, 0, 0, TAU); c.stroke(); break;
    case 'tophat': c.fillStyle = '#26202e'; c.fillRect(-16, -1, 32, 5); c.strokeRect(-16, -1, 32, 5); c.fillRect(-10, -22, 20, 22); c.strokeRect(-10, -22, 20, 22); c.fillStyle = '#e8413c'; c.fillRect(-10, -6, 20, 4); break;
    case 'propeller': c.fillStyle = '#4fb3ff'; c.beginPath(); c.arc(0, 2, 12, Math.PI, 0); c.fill(); c.stroke(); c.fillStyle = '#1a1420'; c.fillRect(-1.5, -16, 3, 8); c.save(); c.translate(0, -16); c.scale(Math.cos(t * 25), 1); c.fillStyle = '#ffd23f'; c.fillRect(-16, -2.5, 32, 5); c.strokeRect(-16, -2.5, 32, 5); c.restore(); break;
    case 'antenna': c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(6, -12, 2 + Math.sin(t * 5) * 3, -22); c.stroke(); c.fillStyle = '#9be15d'; c.beginPath(); c.arc(2 + Math.sin(t * 5) * 3, -22, 5, 0, TAU); c.fill(); c.stroke(); break;
    case 'party': c.fillStyle = '#a07bff'; c.beginPath(); c.moveTo(-10, 2); c.lineTo(0, -24); c.lineTo(10, 2); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(0, -24, 4, 0, TAU); c.fill(); c.fillStyle = '#3dd6ff'; c.beginPath(); c.arc(-3, -8, 2, 0, TAU); c.arc(3, -14, 2, 0, TAU); c.fill(); break;
    case 'chef': c.fillStyle = '#ffffff'; c.beginPath(); c.arc(-7, -10, 8, 0, TAU); c.arc(7, -10, 8, 0, TAU); c.arc(0, -15, 9, 0, TAU); c.fill(); c.stroke(); c.fillRect(-10, -6, 20, 8); c.strokeRect(-10, -6, 20, 8); break;
  }
  c.restore();
}

function drawPlayer(p, dt) {
  const s = p.st, r = s.size;
  p.spawnT = Math.min(1, p.spawnT + dt * 2.2);
  const sp = easeOutBack(p.spawnT);
  // squash spring
  p.sqv += (1 - p.sq) * 380 * dt; p.sqv *= Math.pow(0.002, dt); p.sq += p.sqv * dt;
  let sqy = p.sq, sqx = 1 / Math.sqrt(Math.max(0.3, p.sq));
  if (!p.grounded) { const st = clamp(Math.abs(p.vy) / 5000, 0, 0.12); sqy *= 1 + st; sqx *= 1 - st; }
  p.hitFlash = Math.max(0, p.hitFlash - dt * 5);
  p.gunKick = Math.max(0, p.gunKick - dt * 9);
  p.blockFlash = Math.max(0, p.blockFlash - dt * 3);
  p.readyFlash = Math.max(0, p.readyFlash - dt * 2.5);
  p.blinkT -= dt; if (p.blinkT <= 0) { p.blinkAnim = 0.12; p.blinkT = rand(1.5, 4.5); }
  p.blinkAnim -= dt;
  p.ghostHp = p.ghostHp > p.hp ? Math.max(p.hp, p.ghostHp - dt * 60 * (p.ghostHp - p.hp > 30 ? 2 : 1)) : p.hp;
  // hp change popups
  const dh = p.hp - p.hpShown;
  if (Math.abs(dh) > 0.01) { if (!p.hpAcc) p.hpAccT = 0; p.hpAcc += dh; p.hpShown = p.hp; }
  p.hpAccT += dt;
  if (Math.abs(p.hpAcc) >= 1 && p.hpAccT > 0.12) {
    const v = Math.round(p.hpAcc);
    if (v < 0) popText(p.x, p.y - r - 10, String(-v), p.poisonT > 0 && -v < 10 ? '#8dff5a' : '#ffffff', clamp(20 + -v * 0.5, 20, 56));
    else popText(p.x, p.y - r - 10, '+' + v, '#6dff8a', 22);
    p.hpAcc = 0;
  } else if (Math.abs(p.hpAcc) < 1 && p.hpAccT > 1) p.hpAcc = 0;

  ctx.save(); ctx.translate(p.x, p.y); ctx.scale(sp, sp);
  drawPerksBehind(p);
  // slow aura
  if (p.slowT > 0) { ctx.strokeStyle = 'rgba(190,240,255,0.7)'; ctx.lineWidth = 3; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.arc(0, 0, r + 6, G.time * 2, G.time * 2 + TAU); ctx.stroke(); ctx.setLineDash([]); }
  // gun (behind body when aiming up-ish is fine)
  ctx.save(); ctx.rotate(p.aim);
  const gl = 20 + Math.min(16, s.dmg / 5), gw = 8 + Math.min(10, s.bsize);
  ctx.translate(r * 0.55 - p.gunKick * 9, 0);
  drawGun(ctx, p.build, gl, gw, p.color, s.shots);
  ctx.restore();
  const blink = p.blinkAnim > 0;
  drawBlob(ctx, 0, 0, r, p.color, p.hat, p.aim, G.time, { sqx, sqy, flash: p.hitFlash, hurt: p.hitFlash, blink, angry: p.gunKick > 0.3 || p.blockT > 0, build: p.build });
  drawPerksFront(p);
  // bubble shields (one ring per bubble) and stun stars
  if (p.bubble > 0 && p.alive) {
    for (let k = 0; k < p.bubble; k++) {
      const rr = r + 9 + k * 6;
      ctx.globalAlpha = 0.16; ctx.fillStyle = '#bff6ff'; if (!k) { ctx.beginPath(); ctx.arc(0, 0, rr, 0, TAU); ctx.fill(); }
      ctx.globalAlpha = 0.75; ctx.strokeStyle = k ? '#ff9ef0' : '#bff6ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, rr + Math.sin(G.time * 4 + k) * 1.5, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 0.8; ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-rr * 0.5, -rr * 0.55, 2.5, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  p.stunFx = Math.max(0, (p.stunFx || 0) - dt);
  if (p.stunFx > 0) {
    ctx.font = `14px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let k = 0; k < 3; k++) { const a = G.time * 7 + k * TAU / 3; ctx.fillStyle = '#ffe14d'; ctx.fillText('★', Math.cos(a) * r * 0.9, -r - 6 + Math.sin(a) * 5); }
  }
  // shield
  if (p.blockT > 0 || p.blockFlash > 0) {
    const a = Math.max(p.blockT > 0 ? 1 : 0, p.blockFlash);
    ctx.globalAlpha = 0.25 * a; ctx.fillStyle = '#bff6ff'; ctx.beginPath(); ctx.arc(0, 0, r + 12, 0, TAU); ctx.fill();
    ctx.globalAlpha = a; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, r + 12, 0, TAU); ctx.stroke();
    ctx.strokeStyle = p.color; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, r + 17, G.time * 6, G.time * 6 + Math.PI * 1.2); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  // block cooldown arc
  const cd = clamp(p.blockCd / s.blockCd, 0, 1);
  if (cd > 0) { ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p.x, p.y, r + 7, Math.PI / 2 - Math.PI * (1 - cd) * 0.5, Math.PI / 2 + Math.PI * (1 - cd) * 0.5); ctx.stroke(); }
  if (p.readyFlash > 0) { ctx.globalAlpha = p.readyFlash; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p.x, p.y, r + 7 + (1 - p.readyFlash) * 10, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }
  // hp bar + ammo
  const bw = 64, bx = p.x - bw / 2, by = p.y - r - 22 - (p.hat !== 'none' ? 10 : 0);
  const tc = G.teams && G.mode !== 'attract' && G.mode !== 'test' ? TEAMS[G.teams[p.i]].color : null;
  if (tc && p.alive) { // team ring at the feet
    ctx.strokeStyle = tc; ctx.lineWidth = 3; ctx.globalAlpha = 0.85; ctx.beginPath(); ctx.ellipse(p.x, p.y + r + 3, r * 1.05, 5, 0, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
  }
  ctx.fillStyle = tc || 'rgba(10,5,25,0.72)'; rrect(bx - 2, by - 2, bw + 4, 10, 5); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 1; ctx.stroke();
  if (tc) { ctx.fillStyle = 'rgba(10,5,25,0.6)'; rrect(bx, by, bw, 6, 3); ctx.fill(); }
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; rrect(bx, by, bw * clamp(p.ghostHp / s.maxhp, 0, 1), 6, 3); ctx.fill();
  const hpc = p.hp < s.maxhp * 0.3 ? '#ff4060' : p.color, hg = ctx.createLinearGradient(0, by, 0, by + 6);
  hg.addColorStop(0, lighten(hpc, 0.35)); hg.addColorStop(1, lighten(hpc, -0.1));
  ctx.fillStyle = hg; rrect(bx, by, bw * clamp(p.hp / s.maxhp, 0, 1), 6, 3); ctx.fill();
  if (p.revives > 0) { ctx.font = `14px ${FONT}`; ctx.textAlign = 'left'; ctx.fillText('🔥', bx + bw + 4, by + 8); }
  if (p.pr && p.alive) drawDummyMeter(p, by);
  if (G.players.length > 2 && G.mode !== 'attract') { ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; outlined(p.name, p.x, by - 26, 14, p.color, 'rgba(20,10,30,0.9)', 4); }
  // ammo pips / reload ring
  const ay = by - 9;
  if (p.reloadT > 0) {
    const f = 1 - p.reloadT / s.reload;
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p.x, ay - 2, 6, 0, TAU); ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.beginPath(); ctx.arc(p.x, ay - 2, 6, -Math.PI / 2, -Math.PI / 2 + TAU * f); ctx.stroke();
  } else if (s.infinite) {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; outlined('∞', p.x, ay - 1, 15, '#ffe9a8', 'rgba(20,10,30,0.9)', 3);
  } else {
    const n = s.ammo, gap = Math.min(9, 60 / n);
    for (let k = 0; k < n; k++) {
      ctx.fillStyle = k < p.ammo ? '#ffe9a8' : 'rgba(255,255,255,0.2)';
      ctx.beginPath(); ctx.arc(p.x - (n - 1) * gap / 2 + k * gap, ay, k < p.ammo ? 2.8 : 2.2, 0, TAU); ctx.fill();
    }
  }
}

function drawParts(dt) {
  for (const q of G.parts) {
    q.life -= dt; if (q.life <= 0) continue;
    const t = q.life / q.max;
    q.vx *= Math.pow(q.drag, dt * 60); q.vy *= Math.pow(q.drag, dt * 60); q.vy += q.grav * dt;
    q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.vr * dt;
    ctx.globalAlpha = Math.min(1, t * 1.5);
    switch (q.type) {
      case 'dot': ctx.fillStyle = q.color; ctx.beginPath(); ctx.arc(q.x, q.y, q.size * (0.4 + 0.6 * t), 0, TAU); ctx.fill(); break;
      case 'spark': {
        const sp = Math.hypot(q.vx, q.vy), l = Math.min(30, sp * 0.03) + 2;
        ctx.strokeStyle = q.color; ctx.lineWidth = Math.max(1, q.size * 0.6 * t); ctx.beginPath();
        ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - q.vx / (sp || 1) * l, q.y - q.vy / (sp || 1) * l); ctx.stroke(); break;
      }
      case 'smoke': ctx.globalAlpha = t * 0.5; ctx.fillStyle = q.color; ctx.beginPath(); ctx.arc(q.x, q.y, q.size * (1.8 - t), 0, TAU); ctx.fill(); break;
      case 'fire': ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = q.color; ctx.beginPath(); ctx.arc(q.x, q.y, q.size * t, 0, TAU); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; break;
      case 'shard': ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot); ctx.fillStyle = q.color; ctx.beginPath(); ctx.moveTo(-q.size, -q.size * 0.6); ctx.lineTo(q.size, 0); ctx.lineTo(-q.size * 0.4, q.size * 0.7); ctx.closePath(); ctx.fill(); ctx.restore(); break;
      case 'ring': { const rr = lerp(q.r1, q.size, t); ctx.strokeStyle = q.color; ctx.lineWidth = q.w * t; ctx.beginPath(); ctx.arc(q.x, q.y, rr, 0, TAU); ctx.stroke(); break; }
      case 'flash': ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(glow(q.color.slice(0, 7)), q.x - q.size, q.y - q.size, q.size * 2, q.size * 2); ctx.globalCompositeOperation = 'source-over'; break;
      case 'bubble': ctx.strokeStyle = q.color; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(q.x, q.y, q.size, 0, TAU); ctx.stroke(); break;
      case 'plus': ctx.fillStyle = q.color; ctx.fillRect(q.x - q.size / 2, q.y - 1.5, q.size, 3); ctx.fillRect(q.x - 1.5, q.y - q.size / 2, 3, q.size); break;
      case 'ghost': ctx.globalAlpha = t * 0.4; ctx.fillStyle = q.color; ctx.beginPath(); ctx.arc(q.x, q.y, q.size, 0, TAU); ctx.fill(); break;
      case 'plank': ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot); ctx.fillStyle = q.color; rrect(-q.size / 2, -5, q.size, 10, 3); ctx.fill(); ctx.fillStyle = 'rgba(60,30,10,0.5)'; ctx.fillRect(-q.size / 2 + 3, -1, q.size - 6, 2); ctx.restore(); break;
      case 'feather': ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot); ctx.fillStyle = q.color; ctx.beginPath(); ctx.ellipse(0, 0, q.size, q.size * 0.35, 0, 0, TAU); ctx.fill(); ctx.restore(); break;
      case 'confetti': ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot); ctx.scale(1, Math.cos(q.rot * 2)); ctx.fillStyle = q.color; ctx.fillRect(-q.size / 2, -q.size / 4, q.size, q.size / 2); ctx.restore(); break;
    }
  }
  ctx.globalAlpha = 1;
  G.parts = G.parts.filter(q => q.life > 0);
}
function drawTexts(dt) {
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const t of G.texts) {
    t.life -= dt; t.y += t.vy * dt; t.vy *= Math.pow(0.05, dt);
    const age = t.max - t.life, sc = age < 0.12 ? easeOutBack(age / 0.12) : 1;
    ctx.globalAlpha = clamp(t.life / 0.3, 0, 1);
    ctx.save(); ctx.translate(t.x, t.y); ctx.scale(sc, sc);
    ctx.font = `${t.size}px ${FONT}`; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(20,10,30,0.85)';
    ctx.strokeText(t.text, 0, 0); ctx.fillStyle = t.color; ctx.fillText(t.text, 0, 0);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  G.texts = G.texts.filter(t => t.life > 0);
}
function outlined(text, x, y, size, color, stroke = 'rgba(20,10,30,0.9)', lw = 6) {
  ctx.font = `${size}px ${FONT}`; ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.lineJoin = 'round';
  ctx.strokeText(text, x, y); ctx.fillStyle = color; ctx.fillText(text, x, y);
}
function drawHUD(dt) {
  if (!G.players.length) return;
  ctx.textBaseline = 'middle';
  const now = performance.now();
  if (G.mode === 'test') drawTestHUD();
  else if (G.mode !== 'attract') {
    // scores: one block per player across the top, their cards along the bottom
    const N = G.players.length, seg = W / N;
    // duos: teammates sit side by side under their team's name
    const slots = G.teams ? G.players.map(q => q.i).sort((a, b) => G.teams[a] - G.teams[b] || a - b) : G.players.map(q => q.i);
    // the round number in a pill at the very top
    if (G.round) {
      const txt = 'ROUND ' + G.round + (G.mode === 'online' && G.ping ? '  ·  ' + G.ping + ' ms' : '');
      ctx.font = `14px ${FONT}`; const tw = ctx.measureText(txt).width + 26;
      ctx.fillStyle = 'rgba(12,8,26,0.7)'; rrect(W / 2 - tw / 2, 6, tw, 22, 11); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.textAlign = 'center'; ctx.fillText(txt, W / 2, 18);
    }
    if (G.teams) for (const t of [0, 1]) {
      const cx = seg * (2 * t + 1); ctx.textAlign = 'center';
      ctx.fillStyle = TEAMS[t].color; ctx.globalAlpha = 0.9; rrect(cx - seg * 0.75, 30, seg * 1.5, 3, 2); ctx.fill(); ctx.globalAlpha = 1;
      outlined(TEAMS[t].name + ' TEAM', cx, 18, 13, TEAMS[t].color);
    }
    const DIA = Math.ceil(TUNE.winRounds / 2), R = 9, DG = 23, top = 36;
    G.players.forEach((p, i) => {
      const x0 = seg * (slots.indexOf(i) + 0.5);
      ctx.globalAlpha = p.gone ? 0.3 : 1;
      // score panel: a dark glass chip with the player's colour along the top
      const pw = Math.min(seg - 16, Math.max(170, DIA * DG + 34)), px = x0 - pw / 2, ph = 58;
      ctx.fillStyle = 'rgba(12,8,26,0.62)'; rrect(px, top, pw, ph, 14); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.10)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.save(); rrect(px, top, pw, ph, 14); ctx.clip(); ctx.fillStyle = p.color; ctx.fillRect(px, top, pw, 3);
      const sh = ctx.createLinearGradient(0, top, 0, top + ph); sh.addColorStop(0, lighten(p.color, -0.2) + '30'); sh.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = sh; ctx.fillRect(px, top, pw, ph); ctx.restore();
      ctx.textAlign = 'center';
      const you = (G.mode !== 'bot' || G.teams) && i === G.me && p.ctrl === 'human';
      outlined(p.name + (isBirdDog(p) ? ' 🌟' : '') + (you ? ' (you)' : ''), x0, top + 18, N > 2 ? 17 : 19, lighten(p.color, 0.15), 'rgba(10,5,25,0.85)', 4);
      // round wins to take the match (10 unless tuned): each win fills half a diamond
      for (let k = 0; k < DIA; k++) {
        const cx = x0 + (k - (DIA - 1) / 2) * DG, cy = top + 41;
        const halves = [2 * k < G.scores[i], 2 * k + 1 < G.scores[i]];
        const ages = [0, 1].map(h => { const at = G.pipAnim[i] && G.pipAnim[i][2 * k + h]; return at ? (now - at) / 1000 : 9; });
        const age = Math.min(halves[0] ? ages[0] : 9, halves[1] ? ages[1] : 9);
        const sc = age < 0.5 ? 1 + 0.8 * Math.sin(age / 0.5 * Math.PI) * (1 - age / 0.5) + easeOutBack(Math.min(1, age / 0.3)) - 1 : 1;
        ctx.save(); ctx.translate(cx, cy); ctx.scale(sc, sc);
        const dia = () => { ctx.beginPath(); ctx.moveTo(0, -R); ctx.lineTo(R, 0); ctx.lineTo(0, R); ctx.lineTo(-R, 0); ctx.closePath(); };
        ctx.fillStyle = 'rgba(0,0,0,0.35)'; dia(); ctx.fill();
        for (const h of [0, 1]) {
          if (!halves[h]) continue;
          const sx = h ? 1 : -1; // left half, then right half
          ctx.fillStyle = p.color; ctx.beginPath(); ctx.moveTo(0, -R + 1); ctx.lineTo(sx * (R - 1), 0); ctx.lineTo(0, R - 1); ctx.closePath(); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); ctx.moveTo(0, -R + 1); ctx.lineTo(sx * (R - 1) * 0.55, -R * 0.45); ctx.lineTo(0, -R * 0.1); ctx.closePath(); ctx.fill();
        }
        if (halves[0] && !halves[1]) { ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, -R); ctx.lineTo(0, R); ctx.stroke(); }
        ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2; dia(); ctx.stroke();
        ctx.restore();
        if (age < 0.6) { ctx.globalAlpha = (1 - age / 0.6) * (p.gone ? 0.3 : 1); ctx.strokeStyle = p.color; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, 12 + age * 80, 0, TAU); ctx.stroke(); ctx.globalAlpha = p.gone ? 0.3 : 1; }
      }
      const n = p.cards.length, size = Math.min(30, Math.max(14, (seg - 30) / Math.max(1, n) - 4)), gap = size + 4;
      if (n) { const tw = n * gap + 10; ctx.fillStyle = 'rgba(12,8,26,0.5)'; rrect(x0 - tw / 2, H - 28 - size / 2 - 6, tw, size + 12, 10); ctx.fill(); }
      p.cards.forEach((c, k) => {
        const card = CARD_BY_ID[c]; if (!card) return;
        const cx = x0 + (k - (n - 1) / 2) * gap, cy = H - 28;
        ctx.fillStyle = 'rgba(15,10,25,0.7)'; rrect(cx - size / 2, cy - size / 2, size, size, 6); ctx.fill();
        ctx.strokeStyle = RARITY[card.rar].color; ctx.lineWidth = 2; ctx.stroke();
        ctx.textAlign = 'center'; ctx.font = `${Math.round(size * 0.56)}px ${FONT}`; ctx.fillStyle = '#fff'; ctx.fillText(card.icon, cx, cy + 1);
      });
      ctx.globalAlpha = 1;
    });
  }
  if (G.mode === 'attract') return;
  // countdown
  ctx.textAlign = 'center';
  if (G.phase === 'countdown') {
    const n = 3 - Math.floor(G.phaseT / 0.75), f = (G.phaseT % 0.75) / 0.75;
    const sc = easeOutBack(Math.min(1, f * 3)) * (1 + f * 0.2);
    ctx.save(); ctx.translate(W / 2, H / 2 - 40); ctx.scale(sc, sc); ctx.rotate((1 - Math.min(1, f * 3)) * 0.4);
    ctx.globalAlpha = 1 - Math.max(0, f - 0.7) / 0.3;
    outlined(String(n), 0, 0, 150, '#ffffff', 'rgba(20,10,30,0.9)', 12);
    ctx.restore(); ctx.globalAlpha = 1;
    const ma = Math.min(1, G.phaseT * 3);
    ctx.globalAlpha = ma; outlined(G.map.name.toUpperCase(), W / 2, H / 2 + 60, 30, '#ffe9a8'); ctx.globalAlpha = 1;
  } else if (G.phase === 'fight' && G.phaseT < 0.8) {
    const f = G.phaseT / 0.8, sc = easeOutBack(Math.min(1, f * 4)) * (1 + f * 0.3);
    ctx.save(); ctx.translate(W / 2, H / 2 - 40); ctx.scale(sc, sc); ctx.rotate(-0.06);
    ctx.globalAlpha = 1 - Math.max(0, f - 0.6) / 0.4;
    outlined('FIGHT!', 0, 0, 130, '#ffd23f', 'rgba(20,10,30,0.95)', 14);
    ctx.restore(); ctx.globalAlpha = 1;
  }
  // K.O. stamp
  if (G.ko > 0) {
    G.ko -= dt * 0.9; const f = 1 - G.ko, sc = f < 0.15 ? lerp(3, 1, easeOutCubic(f / 0.15)) : 1;
    ctx.save(); ctx.translate(W / 2, H / 2 - 120); ctx.scale(sc, sc); ctx.rotate(-0.1);
    ctx.globalAlpha = clamp(G.ko * 3, 0, 1);
    outlined(G.koText, 0, 0, 100, '#ff4f6a', '#ffffff', 10);
    ctx.restore(); ctx.globalAlpha = 1;
  }
  // round banner
  if (G.banner) {
    const b = G.banner; b.t += dt;
    const inT = easeOutCubic(Math.min(1, b.t / 0.35)), out = b.t > 2.6 ? Math.min(1, (b.t - 2.6) / 0.3) : 0;
    const y = H / 2 + 20, hh = 90;
    ctx.save(); ctx.globalAlpha = 1 - out;
    ctx.fillStyle = b.color; ctx.beginPath();
    const x0 = lerp(-W, 0, inT) + out * W;
    ctx.moveTo(x0 - 40, y - hh / 2); ctx.lineTo(x0 + W + 40, y - hh / 2 - 14); ctx.lineTo(x0 + W + 40, y + hh / 2 - 14); ctx.lineTo(x0 - 40, y + hh / 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(x0 - 40, y + hh / 2 - 12, W + 80, 10);
    ctx.textAlign = 'center';
    const tx = lerp(W * 1.5, W / 2, easeOutBack(Math.min(1, b.t / 0.5))) + out * -W;
    outlined(b.text, tx, y - 6, 54, '#ffffff', 'rgba(20,10,30,0.9)', 10);
    ctx.restore();
  }
}

// ---------------------------------------------------------------- main loop
let lastTs = 0, lastSim = 0;
function simulate(dt) {
  pollPad();
  const now = performance.now(); lastSim = now;
  const due = G.tasks.filter(t => t.at <= now); G.tasks = G.tasks.filter(t => t.at > now);
  due.forEach(t => t.fn());
  if (G.slowT > 0) { G.slowT -= dt; G.timeScale = 0.3; } else G.timeScale = Math.min(1, G.timeScale + dt * 3);
  if (G.hitstop > 0) G.hitstop -= dt;
  else {
    G.acc += dt * G.timeScale; let n = 0;
    while (G.acc >= STEP && n < 10) { step(STEP); G.acc -= STEP; n++; }
    if (n >= 10) G.acc = 0;
  }
  netTick(now);
}
function frame(ts) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016); lastTs = ts;
  simulate(dt);
  render(dt * G.timeScale);
}
// Browsers pause requestAnimationFrame in hidden tabs. In an online match that would freeze this
// player (and, on the host, the whole round flow), so a worker timer keeps the simulation going.
function startBackgroundTicker() {
  try {
    const src = 'setInterval(function(){postMessage(0)},33)';
    const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    w.onmessage = () => {
      const now = performance.now();
      if (now - lastSim < 120 || G.mode !== 'online') return;
      simulate(Math.min(0.05, (now - lastSim) / 1000));
    };
  } catch (e) { /* no workers: nothing to do */ }
}

// ---------------------------------------------------------------- practice room
// Practice against bots on any map. Switches decide whether the bots move, shoot and block (all off
// makes them training dummies). Each bot has its own class, subclasses, skill ranks, cards and
// health. Bots and you come back a moment after a knockout, and nothing is scored.
// cfg: { map: 'test' or a MAPS index, move, shoot, block, level: 0-2, bots: [{ c, s, x, n, cards, hp, color }] }
const DUMMY_COLORS = ['#c9c2d8', '#d8c9a8', '#a8c9d8', '#d8a8b8', '#c8d8a8', '#d8b8e8', '#b8e8d8', '#e8c8a8'];
const PRACTICE_MAX = 8;
const defaultPracticeBot = () => ({ c: '', s: '', x: [], n: {}, cards: [], hp: TUNE.dummyHp });
function startPractice(prof, cfg) {
  cfg = Object.assign({ map: 'test', move: false, shoot: false, block: false, level: 1, bots: [defaultPracticeBot()] }, cfg || {});
  G.mode = 'test'; G.role = null; G.myId = 0; G.tasks = []; G.bullets = []; G.parts = []; G.texts = []; G.banner = null; G.ko = 0;
  G.prc = cfg;
  const me = makePlayer(0, prof, 'human'); me.owner = 0;
  G.players = [me]; G.me = 0; G.dummyN = 0; G.teams = [0];
  G.scores = [0]; G.pipAnim = [[]]; G.stats = { dmg: [0], shots: [0], hits: [0], kills: [0] }; G.pending = new Set(); G.hands = {};
  const mi = cfg.map === 'test' || !MAPS[cfg.map] ? 'test' : +cfg.map;
  beginRound(mi, 1);
  if (mi !== 'test' && cfg.bots.length > 1) { // more bots, bigger arena (as in a real match)
    G.map = buildArena(mi, clamp(cfg.bots.length + 1, 2, 4)); resetWorld(); G.camSnap = true;
    const [sx, sy] = G.map.spawn[0]; me.x = sx; me.y = sy - me.st.size + 20;
  }
  G.phase = 'fight'; G.phaseT = 1;
  G.prSpots = practiceSpots(mi);
  cfg.bots.slice(0, PRACTICE_MAX).forEach((b, k) => spawnPracticeBot(k));
}
// where bots stand: fixed spots in the test range; elsewhere standing spots far from you, spread out
function practiceSpots(mi) {
  if (mi === 'test') return DUMMY_SPOTS.map(([x, y]) => [x, y]);
  const me = G.players[G.me], all = arenaSpots(G.map, 22).filter(sp => Math.hypot(sp.x - me.x, sp.y - me.y) > 260);
  const out = [];
  while (out.length < 12 && all.length) {
    let best = null, bd = -1;
    for (const sp of all) {
      const d = Math.min(Math.hypot(sp.x - me.x, sp.y - me.y) * 0.6, ...out.map(([x, y]) => Math.hypot(x - sp.x, (y + 22 - sp.y) * 1.5)));
      if (d > bd) { bd = d; best = sp; }
    }
    if (bd < 60 && out.length) break;
    out.push([best.x, best.y + 22]); all.splice(all.indexOf(best), 1);
  }
  return out.length ? out : [[G.map.spawn[1][0], G.map.spawn[1][1] + 20]];
}
// a bot from loadout `k` of the setup (new bots from the panel cycle through the loadouts)
function spawnPracticeBot(k) {
  if (G.mode !== 'test') return null;
  const live = G.players.filter(p => p.pr);
  if (live.length >= Math.min(PRACTICE_MAX, G.prSpots.length)) { UI.toast('The room is full (' + Math.min(PRACTICE_MAX, G.prSpots.length) + ' bots)'); return null; }
  const bots = G.prc.bots.length ? G.prc.bots : [defaultPracticeBot()];
  const lo = bots[(k === undefined ? live.length : k) % bots.length];
  const used = new Set(live.map(p => p.spot));
  const spot = G.prSpots.findIndex((_, j) => !used.has(j));
  const i = G.players.length, n = ++G.dummyN;
  const build = lo.c ? { c: lo.c, s: lo.s || '', x: lo.x || [], n: lo.n || {} } : null;
  const p = makePlayer(i, { name: 'Bot ' + n, color: lo.color || DUMMY_COLORS[(n - 1) % DUMMY_COLORS.length], hat: 'none', sk: build }, 'bot');
  p.owner = 'b'; p.pr = true; p.spot = spot; p.lo = lo; p.botLevel = G.prc.level;
  G.players.push(p); G.scores.push(0); G.pipAnim.push([]); G.teams.push(1);
  for (const key in G.stats) G.stats[key].push(0);
  resetPracticeBot(p); p.spawnT = 0;
  ring(p.x, p.y, 10, 90, '#ffffff', 0.4, 4); sfx('jump');
  return p;
}
const spawnDummy = () => spawnPracticeBot();
function resetPracticeBot(p) {
  const lo = p.lo;
  p.cards = (lo.cards || []).filter(id => CARD_BY_ID[id]);
  p.st = computeStats(p.cards, p.build, p.pp);
  if (lo.hp > 0) p.st.maxhp = lo.hp;
  const [x, y] = G.prSpots[p.spot];
  p.x = x; p.y = y - p.st.size; p.vx = p.vy = 0; p.alive = true; p.hp = p.st.maxhp; p.ghostHp = p.hpShown = p.hp; p.hpAcc = 0;
  p.ammo = p.st.ammo; p.reloadT = 0; p.fireCd = 0.6; p.burstQ = 0; p.blockT = 0; p.blockCd = p.st.blockBlast > 0 || p.st.meleeKb > 0 ? p.st.blockCd : 0;
  p.poisonT = 0; p.slowT = 0; p.stunT = 0; p.stunFx = 0; p.bubble = p.st.bubble; p.revives = p.st.revives; p.lastHurtBy = -1; p.standOn = null;
  p.flyFuel = undefined; p.flying = false; p.hazT = 0; p.ramT = 0; p.droneCd = 0.6; p.bot.decided.clear(); p.bot.goal = null;
  p.dLog = []; p.dTotal = 0; p.dLastT = -9; p.prevHp = p.hp; p.deadT = 0;
}
function clearDummies() {
  G.players = G.players.filter(p => !p.pr);
  const N = G.players.length; G.scores.length = N; G.pipAnim.length = N; G.teams.length = N; for (const k in G.stats) G.stats[k].length = N;
  G.bullets = G.bullets.filter(b => b.o < N); G.dummyN = 0;
}
// the switches: what practice bots are allowed to do
function practiceInput(p, dt) {
  const inp = botInput(p, dt), c = G.prc;
  if (!c.move) { inp.mx = 0; inp.jumpPress = false; inp.jumpHeld = false; }
  if (!c.shoot) { inp.fire = false; inp.aiming = false; p.burstQ = 0; }
  if (!c.block) inp.block = false;
  if (!c.shoot && !c.move) { const me = G.players[G.me]; if (me) inp.aim = Math.atan2(me.y - p.y, me.x - p.x); } // dummies just watch you
  return inp;
}
function testTick(p, dt) {
  if (!p.alive) { // back on their feet shortly
    p.deadT = (p.deadT || 0) + dt;
    if (p.deadT > (p.pr ? 1.2 : 1)) {
      if (p.pr) resetPracticeBot(p);
      else {
        p.st = computeStats(p.cards, p.build, p.pp); p.alive = true; p.hp = p.ghostHp = p.hpShown = p.st.maxhp; p.ammo = p.st.ammo; p.poisonT = p.slowT = p.stunT = 0;
        p.revives = p.st.revives; p.bubble = p.st.bubble; p.deadT = 0; const [sx, sy] = G.map.spawn[0]; p.x = sx; p.y = sy - p.st.size; p.vx = p.vy = 0;
      }
      p.spawnT = 0; ring(p.x, p.y, 10, 90, '#ffffff', 0.4, 4);
    }
    return;
  }
  if (!p.pr) return;
  // damage meter: every drop in health counts (bullets, poison, blasts, traps)
  const lost = p.prevHp - p.hp; p.prevHp = p.hp;
  if (lost > 0) { if (G.time - p.dLastT > 3) { p.dTotal = 0; p.dLog = []; } p.dTotal += lost; p.dLog.push([G.time, lost]); p.dLastT = G.time; }
  while (p.dLog.length && G.time - p.dLog[0][0] > 3) p.dLog.shift();
}
function drawDummyMeter(p, by) {
  if (G.time - p.dLastT > 3 || !p.dTotal) return;
  const dps = p.dLog.reduce((a, e) => a + e[1], 0) / 3;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  outlined(Math.round(p.dTotal) + ' dmg · ' + Math.round(dps) + '/s', p.x, by - 44, 15, '#ffe9a8', 'rgba(20,10,30,0.9)', 4);
}
function drawTestHUD() {
  const me = G.players[G.me]; if (!me) return;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  outlined('🎯 PRACTICE · ' + G.map.name.toUpperCase(), W / 2, 22, 22, '#ffe9a8');
  const n = me.cards.length, size = n > 30 ? 18 : 26, gap = size + 4;
  me.cards.forEach((c, k) => {
    const card = CARD_BY_ID[c]; if (!card) return;
    const cx = W / 2 + (k - (n - 1) / 2) * gap, cy = H - 60;
    ctx.fillStyle = 'rgba(15,10,25,0.7)'; rrect(cx - size / 2, cy - size / 2, size, size, 6); ctx.fill();
    ctx.strokeStyle = RARITY[card.rar].color; ctx.lineWidth = 2; ctx.stroke();
    ctx.font = `${Math.round(size * 0.56)}px ${FONT}`; ctx.fillStyle = '#fff'; ctx.fillText(card.icon, cx, cy + 1);
  });
}
// cards for yourself, from the side panel
function testGiveCard(id) {
  const me = G.players[G.me]; if (G.mode !== 'test' || !me || !CARD_BY_ID[id]) return;
  const f = me.hp / me.st.maxhp; me.cards.push(id); me.st = computeStats(me.cards, me.build, me.pp);
  me.hp = me.st.maxhp * f; me.ammo = me.st.ammo; me.revives = me.st.revives; me.bubble = me.st.bubble;
}
function testClearCards() {
  const me = G.players[G.me]; if (G.mode !== 'test' || !me) return;
  me.cards = []; me.st = computeStats([], me.build, me.pp); me.hp = Math.min(me.hp, me.st.maxhp); me.ammo = me.st.ammo; me.revives = me.st.revives; me.bubble = me.st.bubble;
}

// ---------------------------------------------------------------- game setup
// players: profiles with owner (0 = this machine's human, 'b' = bot, peer id = a guest). The host
// sends them out in the 'match' message; a guest calls this with no players and waits for it.
function startGame(mode, opts = {}) {
  G.mode = mode; G.tasks = []; G.bullets = []; G.parts = []; G.texts = []; G.banner = null; G.ko = 0;
  G.role = opts.role || null; G.myId = opts.myId || 0; G.botLevel = opts.botLevel !== undefined ? opts.botLevel : 1;
  G.players = []; G.phase = 'idle'; G.map = buildArena(0, Math.max(2, (opts.players || []).length)); G.camSnap = true; resetWorld();
  if (isHost()) hostStartMatch(opts.players);
}

function boot() {
  canvas = document.getElementById('game'); ctx = canvas.getContext('2d');
  setupInput(); resize(); addEventListener('resize', resize);
  Net.onMessage = onNetMessage;
  G.map = buildArena(0, 2); resetWorld();
  UI.init();
  requestAnimationFrame(frame);
  startBackgroundTicker();
}
addEventListener('DOMContentLoaded', boot);
