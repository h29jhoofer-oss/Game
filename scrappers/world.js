// SCRAPPERS: living arenas (moving platforms, crumbling boards, spikes, flails) and the powers
// behind the Legendary cards (lightning, black holes, wings, rams, drones).
//
// Everything that moves is a function of G.mapT (time since the round began), so every machine
// in an online match sees the same arena without sending positions. Crumbling boards are started
// by whichever machine owns the player who stepped on them ('crm' message). Hazards hurt only the
// players this machine simulates, like bullets do.

// Features for each map in MAPS, in the 1280x720 layout coordinates.
//   movers:   r = rect, dx/dy = swing amplitude, per = seconds per cycle, ph = phase
//   crumbles: rects of wooden boards that break when stood on and grow back
//   spikes:   ri = index of the block they sit on, side 'up' (on top) or 'down' (under it), f0..f1 = span
//   flails:   x,y = pivot, len = chain, mode 'spin' or 'swing' (amp = radians), per, ph
const MAP_FX = [
  { // The Plaza
    movers: [{ r: [560, 170, 160, 20], dx: 300, dy: 0, per: 7 }],
    crumbles: [[40, 470, 130, 20], [1110, 470, 130, 20]],
    spikes: [], flails: [],
  },
  { // The Gap
    movers: [],
    crumbles: [[300, 440, 140, 20], [840, 440, 140, 20]],
    spikes: [],
    flails: [{ x: 640, y: 110, len: 210, mode: 'swing', amp: 1.05, per: 3.2 }],
  },
  { // Twin Towers
    movers: [{ r: [580, 520, 120, 20], dx: 140, dy: 0, per: 4.5 }],
    crumbles: [[30, 520, 110, 20], [1140, 520, 110, 20]],
    spikes: [{ ri: 1, side: 'up' }, { ri: 2, side: 'up' }],
    flails: [],
  },
  { // The Steps
    movers: [],
    crumbles: [[560, 330, 160, 20]],
    spikes: [],
    flails: [{ x: 200, y: 270, len: 150, mode: 'spin', per: 3.6 }, { x: 1080, y: 270, len: 150, mode: 'spin', per: 3.6, ph: Math.PI }],
  },
  { // The Cage
    movers: [{ r: [170, 470, 90, 20], dx: 0, dy: 100, per: 5 }, { r: [1020, 470, 90, 20], dx: 0, dy: 100, per: 5, ph: Math.PI }],
    crumbles: [],
    spikes: [{ ri: 1, side: 'down', f0: 0.3, f1: 0.7 }],
    flails: [{ x: 640, y: 110, len: 220, mode: 'swing', amp: 1.0, per: 3 }],
  },
  { // Islands
    movers: [],
    crumbles: [[380, 600, 120, 20], [780, 600, 120, 20]],
    spikes: [],
    flails: [{ x: 640, y: 420, len: 120, mode: 'spin', per: 4 }],
  },
  { // The Wall
    movers: [{ r: [140, 330, 100, 20], dx: 0, dy: 110, per: 5.5 }, { r: [1040, 330, 100, 20], dx: 0, dy: 110, per: 5.5, ph: Math.PI }],
    crumbles: [],
    spikes: [{ ri: 1, side: 'up' }],
    flails: [],
  },
  { // The Bowl
    movers: [{ r: [560, 170, 160, 20], dx: 260, dy: 0, per: 6 }],
    crumbles: [],
    spikes: [{ ri: 0, side: 'up', f0: 0.42, f1: 0.58 }],
    flails: [],
  },
];
const SPIKE_H = 18, FLAIL_R = 24;

// Called by buildArena with its coordinate transforms, before reachability fixes and spawns.
function buildFeatures(a, mi, tx, ty, s, sy) {
  const fx = MAP_FX[mi] || {};
  const box = ([x, y, w, h]) => { const wide = w >= h, nw = wide ? w * s : w, cx = tx(x + w / 2); return [Math.round(cx - nw / 2), Math.round(ty(y)), Math.round(nw), h]; };
  a.movers = (fx.movers || []).map(m => ({ r: box(m.r), dx: m.dx * s, dy: m.dy * sy, per: m.per, ph: m.ph || 0 }));
  a.crumbles = (fx.crumbles || []).map(box);
  a.spikes = (fx.spikes || []).map(sp => {
    const rc = a.rects[sp.ri], f0 = sp.f0 || 0, f1 = sp.f1 === undefined ? 1 : sp.f1;
    const x = rc[0] + rc[2] * f0, w = rc[2] * (f1 - f0);
    return { x, w, y: sp.side === 'up' ? rc[1] : rc[1] + rc[3], dir: sp.side === 'up' ? -1 : 1 };
  });
  a.flails = (fx.flails || []).map(f => ({ x: tx(f.x), y: ty(f.y), len: f.len * sy, mode: f.mode, amp: f.amp || 1, per: f.per, ph: f.ph || 0 }));
  // space that new stepping stones must stay clear of
  a.keepOut = [
    ...a.movers.map(m => [m.r[0] - Math.abs(m.dx), m.r[1] - Math.abs(m.dy), m.r[2] + 2 * Math.abs(m.dx), m.r[3] + 2 * Math.abs(m.dy)]),
    ...a.crumbles,
    ...a.flails.map(f => [f.x - f.len - FLAIL_R, f.y - f.len - FLAIL_R, 2 * (f.len + FLAIL_R), 2 * (f.len + FLAIL_R)]),
  ];
}
// spots on top of spikes are not places to stand (used by spawns and bot routes)
function spotOnSpikes(a, x, y, r) {
  return (a.spikes || []).some(sp => sp.dir < 0 && x + r > sp.x - 6 && x - r < sp.x + sp.w + 6 && Math.abs(y + r + 2 - sp.y) < 8);
}

// ---------------------------------------------------------------- round state
function resetWorld() {
  const m = G.map;
  G.movers = (m.movers || []).map(o => Object.assign({}, o, { rc: o.r.slice(), ddx: 0, ddy: 0 }));
  G.crumbles = (m.crumbles || []).map((r, k) => ({ k, rc: r.slice(), st: 0, t: 0, pop: 0, wob: 0 }));
  G.flails = (m.flails || []).map(f => Object.assign({}, f, { bx: f.x, by: f.y + f.len, vx: 0, vy: 0, trail: [] }));
  G.spikes = m.spikes || [];
  G.holes = []; G.strikes = [];
  placeWorld(0);
}
function placeWorld(dt) {
  const t = G.mapT;
  for (const mv of G.movers) {
    const w = Math.sin(TAU * t / mv.per + mv.ph);
    const nx = mv.r[0] + mv.dx * w, ny = mv.r[1] + mv.dy * w;
    mv.ddx = nx - mv.rc[0]; mv.ddy = ny - mv.rc[1]; mv.rc[0] = nx; mv.rc[1] = ny;
  }
  for (const f of G.flails) {
    const a = f.mode === 'spin' ? f.ph + TAU * t / f.per : Math.PI / 2 + f.amp * Math.sin(TAU * t / f.per + f.ph);
    const nx = f.x + Math.cos(a) * f.len, ny = f.y + Math.sin(a) * f.len;
    if (dt > 0) { f.vx = (nx - f.bx) / dt; f.vy = (ny - f.by) / dt; }
    f.bx = nx; f.by = ny; f.ang = a;
  }
  G.solids = G.map.rects.concat(G.movers.map(m => m.rc), G.crumbles.filter(c => c.st < 2).map(c => c.rc));
}
const solids = () => G.solids || G.map.rects;

// One fixed step of the arena: runs before the players move.
function updateWorld(dt) {
  const live = G.phase !== 'pick' && G.phase !== 'over' && G.phase !== 'idle';
  if (!live) return;
  placeWorld(dt);
  // ride moving platforms
  for (const p of G.players) {
    if (p.ctrl === 'remote' || !p.alive || p.gone || !p.standOn) continue;
    const mv = G.movers.find(m => m.rc === p.standOn);
    if (mv) { p.x += mv.ddx; p.y += mv.ddy; }
  }
  // crumbling boards
  for (const c of G.crumbles) {
    c.pop = Math.max(0, c.pop - dt * 3); c.wob = Math.max(0, c.wob - dt * 4);
    if (c.st === 0) {
      if (G.phase !== 'fight') continue;
      const on = G.players.find(p => p.ctrl !== 'remote' && p.alive && !p.gone && p.standOn === c.rc);
      if (on) { const ev = { t: 'crm', k: c.k }; send(ev); applyCrumble(ev); }
    } else if (c.st === 1) {
      c.t -= dt;
      if (Math.random() < dt * 30) part({ x: c.rc[0] + rand(0, c.rc[2]), y: c.rc[1] + c.rc[3], vy: rand(40, 140), life: 0.5, max: 0.5, size: rand(2, 4), color: '#8a5a2e', type: 'dot', grav: 900 });
      if (c.t <= 0) breakBoard(c);
    } else if (c.st === 2) {
      c.t -= dt;
      if (c.t <= 0 && !G.players.some(p => p.alive && !p.gone && boxHit(p.x, p.y, p.st.size, c.rc))) { c.st = 0; c.pop = 1; placeWorld(0); }
    }
  }
  // spikes and flails hurt the players this machine runs
  for (const p of G.players) {
    if (p.ctrl === 'remote' || !p.alive || p.gone) continue;
    p.hazT = (p.hazT || 0) - dt;
    if (p.hazT > 0 || G.phase !== 'fight') continue;
    const r = p.st.size;
    for (const sp of G.spikes) {
      const y0 = sp.dir < 0 ? sp.y - SPIKE_H : sp.y, y1 = y0 + SPIKE_H;
      if (p.x + r * 0.8 < sp.x || p.x - r * 0.8 > sp.x + sp.w || p.y + r < y0 || p.y - r > y1) continue;
      hazardHit(p, 22, (p.x < sp.x + sp.w / 2 ? -1 : 1) * 260, sp.dir < 0 ? -1050 : 650, p.x, sp.dir < 0 ? sp.y - SPIKE_H / 2 : sp.y + SPIKE_H / 2);
      break;
    }
    if (p.hazT > 0) continue;
    for (const f of G.flails) {
      const dx = p.x - f.bx, dy = p.y - f.by, d = Math.hypot(dx, dy) || 1;
      if (d > r + FLAIL_R) continue;
      const k = 950 + Math.hypot(f.vx, f.vy) * 0.35;
      hazardHit(p, 26, dx / d * k, dy / d * k - 450, f.bx + dx / d * FLAIL_R, f.by + dy / d * FLAIL_R);
      break;
    }
  }
  updateHoles(dt);
  updateStrikes(dt);
  updateRams(dt);
}
function hazardHit(p, dmg, kx, ky, x, y) {
  p.hazT = 0.55;
  burst(x, y, 14, ['#ffffff', '#ff4f6a', '#ffd0d8'], 420, { type: 'spark', lmin: 0.1, lmax: 0.3 });
  ring(x, y, 6, 46, '#ff4f6a', 0.3, 4);
  shake(6); sfx('spike');
  hurtLocal(p, dmg, p.lastHurtBy, kx, ky, {});
}
function applyCrumble(ev) {
  const c = G.crumbles && G.crumbles[ev.k]; if (!c || c.st !== 0) return;
  c.st = 1; c.t = 0.55; c.wob = 1; sfx('crack');
  dust(c.rc[0] + c.rc[2] / 2, c.rc[1], 6);
}
function breakBoard(c) {
  c.st = 2; c.t = 4.5;
  const [x, y, w, h] = c.rc;
  for (let k = 0; k < 6; k++) part({ x: x + w * (k + 0.5) / 6, y: y + h / 2, vx: rand(-120, 120), vy: rand(-220, -40), vr: rand(-8, 8), rot: rand(0, TAU), life: 1.2, max: 1.2, size: w / 6, color: '#b9783f', type: 'plank', grav: 1600, drag: 0.99 });
  burst(x + w / 2, y + h / 2, 14, ['#d9a066', '#8a5a2e', '#ffffffaa'], 260, { type: 'smoke', smin: 4, smax: 9, lmin: 0.3, lmax: 0.6 });
  sfx('crumble'); placeWorld(0);
}

// ---------------------------------------------------------------- legendary powers
// Thunder God: each volley calls a bolt onto the nearest enemy after a short warning.
function thunderCall(p) {
  if ((p.thunderCd || 0) > G.time) return;
  const e = enemyOf(p); if (!e) return;
  p.thunderCd = G.time + 0.35;
  const ev = { t: 'bolt', o: p.i, x: Math.round(e.x + e.vx * 0.25), y: Math.round(e.y), d: 40 * p.st.thunder };
  send(ev); applyBolt(ev);
}
function applyBolt(ev) { G.strikes.push({ x: ev.x, y: ev.y, o: ev.o, d: ev.d, t: 0.45, fire: 0 }); }
function updateStrikes(dt) {
  for (const s of G.strikes) {
    if (s.fire > 0) { s.fire -= dt; continue; }
    s.t -= dt;
    if (s.t > 0) continue;
    s.fire = 0.3; s.path = boltPath(s.x, s.y);
    flash(0.35, '#d8ecff'); shake(14); sfx('thunder');
    ring(s.x, s.y, 10, 120, '#bfe3ff', 0.4, 8);
    burst(s.x, s.y, 30, ['#ffffff', '#bfe3ff', '#7fc4ff'], 900, { type: 'spark', lmin: 0.15, lmax: 0.4 });
    for (const p of G.players) {
      if (p.ctrl === 'remote' || !p.alive || p.gone || p.i === s.o || ally(G.players[s.o], p)) continue;
      if (Math.hypot(p.x - s.x, p.y - s.y) > 75 + p.st.size) continue;
      if (p.blockT > 0) { p.blockFlash = 1; continue; }
      hurtLocal(p, s.d, s.o, Math.sign(p.x - s.x || 1) * 300, -700, { slow: 0.35 });
    }
  }
  G.strikes = G.strikes.filter(s => s.t > 0 || s.fire > 0);
}
function boltPath(x, y) {
  const pts = [], top = G.cam.y - H / G.cam.z;
  let cx = x + rand(-60, 60);
  for (let k = 0; k <= 12; k++) { const f = k / 12; pts.push(lerp(cx, x, f) + (k < 12 ? rand(-26, 26) : 0), lerp(top, y, f)); }
  return pts;
}
// Singularity: bullets open black holes where they land.
function spawnHole(x, y, o, n) {
  if (!G.holes) return;
  G.holes.push({ x, y, o, t: 1.7, max: 1.7, r: 190 + 30 * (n - 1), k: n });
  if (G.holes.length > 6) G.holes.shift();
  sfx('hole'); ring(x, y, 60, 4, '#b07cff', 0.35, 5);
}
function updateHoles(dt) {
  for (const h of G.holes) {
    h.t -= dt;
    const life = h.t / h.max, str = Math.min(1, (h.max - h.t) * 5) * Math.min(1, life * 4);
    if (Math.random() < dt * 40) { const a = rand(0, TAU), d = h.r * rand(0.6, 1); part({ x: h.x + Math.cos(a) * d, y: h.y + Math.sin(a) * d, vx: -Math.cos(a + 0.9) * d * 2.2, vy: -Math.sin(a + 0.9) * d * 2.2, life: 0.45, max: 0.45, size: rand(2, 4), color: ['#b07cff', '#ffffff', '#6a3dff'][randi(3)], type: 'dot', drag: 0.95 }); }
    for (const p of G.players) {
      if (p.ctrl === 'remote' || !p.alive || p.gone || p.i === h.o || ally(G.players[h.o], p)) continue;
      const dx = h.x - p.x, dy = h.y - p.y, d = Math.hypot(dx, dy) || 1;
      if (d > h.r) continue;
      const pull = 3400 * str * (1 - d / h.r * 0.6) * h.k;
      p.vx += dx / d * pull * dt; p.vy += dy / d * pull * dt;
      if (d < 46 && G.phase === 'fight') {
        p.hp -= 30 * h.k * dt; p.lastHurtBy = h.o; p.hitFlash = Math.max(p.hitFlash, 0.5);
        if (p.hp <= 0) killLocal(p, h.o);
      }
    }
  }
  G.holes = G.holes.filter(h => h.t > 0);
}
// Juggernaut: running into people hurts them. Each machine checks its own players.
function updateRams(dt) {
  if (G.phase !== 'fight') return;
  for (const v of G.players) {
    if (v.ctrl === 'remote' || !v.alive || v.gone) continue;
    v.ramT = (v.ramT || 0) - dt;
    if (v.ramT > 0) continue;
    for (const j of G.players) {
      if (j === v || !j.alive || j.gone || !j.st.ram || ally(j, v)) continue;
      const dx = v.x - j.x, dy = v.y - j.y, d = Math.hypot(dx, dy) || 1;
      if (d > v.st.size + j.st.size + 6) continue;
      v.ramT = 0.6;
      const k = 1150;
      burst((v.x + j.x) / 2, (v.y + j.y) / 2, 18, ['#ffffff', j.color, '#c9d2e0'], 520, { type: 'shard', smin: 3, smax: 7, grav: 900 });
      ring((v.x + j.x) / 2, (v.y + j.y) / 2, 10, 80, '#ffffff', 0.3, 6);
      shake(12); sfx('ram');
      if (v.blockT > 0) { v.blockFlash = 1; break; }
      hurtLocal(v, j.st.ram, j.i, dx / d * k, dy / d * k * 0.5 - 520, {});
      break;
    }
  }
}
// War Drone: an orbiting drone that fires at the nearest enemy it can see.
function dronePos(p) {
  const t = G.time * 2.2 + p.i;
  return { x: p.x + Math.cos(t) * (p.st.size + 40), y: p.y - p.st.size - 26 + Math.sin(t * 2) * 10 };
}
function updateDrone(p, dt) {
  if (!p.st.drone || G.phase !== 'fight') return;
  p.droneCd = (p.droneCd || 0.6) - dt;
  if (p.droneCd > 0) return;
  const d = dronePos(p);
  let best = null, bd = 950;
  for (const e of G.players) {
    if (e === p || !e.alive || e.gone || ally(p, e)) continue;
    const dd = Math.hypot(e.x - d.x, e.y - d.y);
    if (dd < bd && losClear(d.x, d.y, e.x, e.y)) { bd = dd; best = e; }
  }
  if (!best) { p.droneCd = 0.15; return; }
  p.droneCd = 0.75 / p.st.drone;
  const tt = bd / 1300, a = Math.atan2(best.y + best.vy * tt * 0.5 - d.y, best.x + best.vx * tt * 0.7 - d.x);
  p.droneAim = a;
  const b = { id: p.i * 1e7 + (++G.bulletSeq), o: p.i, x: d.x + Math.cos(a) * 12, y: d.y + Math.sin(a) * 12, vx: Math.cos(a) * 1300, vy: Math.sin(a) * 1300, r: 4, d: 14, bn: 0, ex: 0, hm: 0.3, gh: 0, lf: 1.1, ps: 0, sl: 0, kb: 160, sp: 0, gv: 0, ls: 0, bh: 0, dr: 1 };
  spawnBullets([b]); send({ t: 'shot', b: [b] });
}
// Seraph Wings: hold jump in the air to fly, on a fuel bar that refills on the ground.
function updateWings(p, inp, dt) {
  const s = p.st; if (!s.fly) return;
  const cap = 1.3 + 0.5 * (s.fly - 1);
  if (p.grounded) p.flyFuel = Math.min(cap, (p.flyFuel === undefined ? cap : p.flyFuel) + dt * 2.5);
  const e = p.ctrl === 'bot' ? enemyOf(p) : null;
  const want = p.ctrl === 'bot' ? !!(e && e.y < p.y - 90) : inp.jumpHeld;
  p.flying = false;
  if (!p.grounded && want && (p.flyFuel || 0) > 0 && p.coyote <= 0) {
    p.flyFuel -= dt; p.flying = true;
    p.vy = Math.max(-560, p.vy - 4600 * s.pgrav * dt);
    if (Math.random() < dt * 22) part({ x: p.x + rand(-20, 20), y: p.y + s.size * 0.5, vx: rand(-40, 40), vy: rand(60, 160), vr: rand(-4, 4), rot: rand(0, TAU), life: 0.9, max: 0.9, size: rand(5, 8), color: '#ffffff', type: 'feather', grav: 120, drag: 0.96 });
  }
}

// ---------------------------------------------------------------- drawing
function drawWorldBack() {
  // rails for moving platforms
  ctx.save(); ctx.setLineDash([6, 10]); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  for (const mv of G.movers) {
    const cx = mv.r[0] + mv.r[2] / 2, cy = mv.r[1] + mv.r[3] / 2;
    ctx.beginPath(); ctx.moveTo(cx - mv.dx, cy - mv.dy); ctx.lineTo(cx + mv.dx, cy + mv.dy); ctx.stroke();
    for (const sg of [-1, 1]) { ctx.beginPath(); ctx.arc(cx + sg * mv.dx, cy + sg * mv.dy, 5, 0, TAU); ctx.setLineDash([]); ctx.stroke(); ctx.setLineDash([6, 10]); }
  }
  ctx.restore();
  // flail chains and pivots (behind blocks)
  for (const f of G.flails) {
    const n = Math.max(4, Math.round(f.len / 18));
    ctx.fillStyle = '#9aa3b5';
    for (let k = 1; k < n; k++) { const q = k / n; ctx.beginPath(); ctx.ellipse(lerp(f.x, f.bx, q), lerp(f.y, f.by, q), 5, 3.5, f.ang, 0, TAU); ctx.fill(); }
    ctx.fillStyle = '#3a3346'; ctx.beginPath(); ctx.arc(f.x, f.y, 11, 0, TAU); ctx.fill();
    ctx.fillStyle = '#c9d2e0'; ctx.beginPath(); ctx.arc(f.x, f.y, 5, 0, TAU); ctx.fill();
  }
}
function drawWorldFront() {
  const blk = G.map.block, mapIn = clamp(G.mapT / 0.6, 0, 1);
  ctx.save(); ctx.globalAlpha = mapIn;
  // moving platforms: a block with glowing hazard stripes
  for (const mv of G.movers) {
    const [x, y, w, h] = mv.rc;
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; rrect(x + 5, y + 7, w, h, 7); ctx.fill();
    ctx.fillStyle = lighten(blk, -0.3); rrect(x, y, w, h, 7); ctx.fill();
    ctx.save(); rrect(x, y, w, h - 5, 7); ctx.clip();
    ctx.fillStyle = blk; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(255,190,60,0.55)';
    const off = (G.time * 40) % 24;
    for (let sx = x - 24 + off; sx < x + w + 24; sx += 24) { ctx.beginPath(); ctx.moveTo(sx, y + h); ctx.lineTo(sx + 10, y + h); ctx.lineTo(sx + 22, y); ctx.lineTo(sx + 12, y); ctx.closePath(); ctx.fill(); }
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; rrect(x + 4, y + 3, w - 8, 3, 2); ctx.fill();
    // little motor lights
    const on = Math.sin(G.time * 8) > 0;
    ctx.fillStyle = on ? '#ffd23f' : '#7a5a10'; ctx.beginPath(); ctx.arc(x + 9, y + h / 2, 3, 0, TAU); ctx.arc(x + w - 9, y + h / 2, 3, 0, TAU); ctx.fill();
  }
  // crumbling boards
  for (const c of G.crumbles) {
    if (c.st === 2) {
      // ghost outline counting down to regrowth
      ctx.save(); ctx.globalAlpha = 0.18 + 0.12 * Math.sin(G.time * 6) * (c.t < 1 ? 1 : 0);
      ctx.setLineDash([5, 6]); ctx.strokeStyle = '#d9a066'; ctx.lineWidth = 2; rrect(c.rc[0], c.rc[1], c.rc[2], c.rc[3], 5); ctx.stroke();
      ctx.restore(); continue;
    }
    const [x, y, w, h] = c.rc;
    const sh = c.st === 1 ? (1 - c.t / 0.55) : 0, jx = sh ? rand(-3, 3) * (0.5 + sh) : 0, jy = sh ? rand(-1.5, 1.5) * (0.5 + sh) : 0;
    const sc = 1 + c.pop * 0.25 * Math.sin(c.pop * 9);
    ctx.save(); ctx.translate(x + w / 2 + jx, y + h / 2 + jy); ctx.scale(sc, sc);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; rrect(-w / 2 + 4, -h / 2 + 6, w, h, 4); ctx.fill();
    const planks = Math.max(2, Math.round(w / 34)), pw = w / planks;
    for (let k = 0; k < planks; k++) {
      const px = -w / 2 + k * pw, dip = sh * ((k % 2) ? 3 : -2);
      ctx.fillStyle = k % 2 ? '#c98b4a' : '#b9783f'; rrect(px + 1, -h / 2 + dip, pw - 2, h, 4); ctx.fill();
      ctx.strokeStyle = 'rgba(90,50,20,0.55)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(px + 5, -h / 2 + dip + 6); ctx.quadraticCurveTo(px + pw / 2, -h / 2 + dip + 9, px + pw - 5, -h / 2 + dip + 5); ctx.stroke();
      ctx.fillStyle = '#5b3a1c'; ctx.beginPath(); ctx.arc(px + 5, -h / 2 + dip + h / 2, 1.8, 0, TAU); ctx.arc(px + pw - 6, -h / 2 + dip + h / 2, 1.8, 0, TAU); ctx.fill();
    }
    if (sh > 0) { // cracks spread while it shakes
      ctx.strokeStyle = 'rgba(40,20,5,0.9)'; ctx.lineWidth = 2; ctx.beginPath();
      for (let k = 1; k < planks; k++) { const cx = -w / 2 + k * pw; ctx.moveTo(cx, -h / 2); ctx.lineTo(cx + 4, -h / 2 + h * sh); }
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,230,190,0.35)'; ctx.fillRect(-w / 2 + 3, -h / 2 + 2, w - 6, 2);
    ctx.restore();
  }
  // spikes
  for (const sp of G.spikes) {
    const n = Math.max(2, Math.round(sp.w / 16)), sw = sp.w / n, dir = sp.dir;
    for (let k = 0; k < n; k++) {
      const x0 = sp.x + k * sw, tipX = x0 + sw / 2, tipY = sp.y + dir * SPIKE_H * (0.92 + 0.08 * Math.sin(G.time * 5 + k));
      ctx.fillStyle = '#8b93a5'; ctx.beginPath(); ctx.moveTo(x0, sp.y); ctx.lineTo(tipX, tipY); ctx.lineTo(x0 + sw, sp.y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8edf5'; ctx.beginPath(); ctx.moveTo(x0 + sw * 0.2, sp.y); ctx.lineTo(tipX, tipY); ctx.lineTo(x0 + sw * 0.5, sp.y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff4f6a'; ctx.beginPath(); ctx.arc(tipX, tipY, 1.8, 0, TAU); ctx.fill();
    }
  }
  // flail balls with a motion trail
  for (const f of G.flails) {
    f.trail.push(f.bx, f.by); if (f.trail.length > 16) f.trail.splice(0, 2);
    for (let k = 0; k < f.trail.length; k += 2) { ctx.globalAlpha = mapIn * 0.25 * k / f.trail.length; ctx.fillStyle = '#ff8a9e'; ctx.beginPath(); ctx.arc(f.trail[k], f.trail[k + 1], FLAIL_R * (0.6 + 0.4 * k / f.trail.length), 0, TAU); ctx.fill(); }
    ctx.globalAlpha = mapIn;
    ctx.save(); ctx.translate(f.bx, f.by); ctx.rotate(G.time * 3);
    ctx.fillStyle = '#c9d2e0';
    for (let k = 0; k < 8; k++) { const a = k * TAU / 8; ctx.beginPath(); ctx.moveTo(Math.cos(a - 0.25) * FLAIL_R * 0.8, Math.sin(a - 0.25) * FLAIL_R * 0.8); ctx.lineTo(Math.cos(a) * (FLAIL_R + 11), Math.sin(a) * (FLAIL_R + 11)); ctx.lineTo(Math.cos(a + 0.25) * FLAIL_R * 0.8, Math.sin(a + 0.25) * FLAIL_R * 0.8); ctx.closePath(); ctx.fill(); }
    ctx.fillStyle = '#4a4458'; ctx.beginPath(); ctx.arc(0, 0, FLAIL_R, 0, TAU); ctx.fill();
    ctx.fillStyle = '#6b6480'; ctx.beginPath(); ctx.arc(-6, -6, FLAIL_R * 0.55, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ff4f6a'; ctx.beginPath(); ctx.arc(0, 0, 5, 0, TAU); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}
// black holes, lightning and drones sit on top of everything in the world
function drawPowers() {
  for (const h of G.holes) {
    const life = h.t / h.max, grow = Math.min(1, (h.max - h.t) * 6), fade = Math.min(1, life * 4), rr = 34 * grow * fade * (0.8 + 0.2 * h.k);
    ctx.save(); ctx.translate(h.x, h.y);
    const g = ctx.createRadialGradient(0, 0, rr * 0.2, 0, 0, rr * 3.2);
    g.addColorStop(0, 'rgba(120,60,255,0.55)'); g.addColorStop(1, 'rgba(120,60,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rr * 3.2, 0, TAU); ctx.fill();
    ctx.rotate(-G.time * 5);
    ctx.lineWidth = 3;
    for (let k = 0; k < 3; k++) { ctx.strokeStyle = ['#d6b8ff', '#8a5cff', '#ffffff'][k]; ctx.globalAlpha = 0.8 * fade; ctx.beginPath(); ctx.arc(0, 0, rr * (1.3 + k * 0.35), k * 2, k * 2 + Math.PI * 1.1); ctx.stroke(); }
    ctx.globalAlpha = 1; ctx.fillStyle = '#05010d'; ctx.beginPath(); ctx.arc(0, 0, rr, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#c9a8ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, rr, 0, TAU); ctx.stroke();
    ctx.restore();
  }
  for (const s of G.strikes) {
    if (s.fire > 0 && s.path) {
      const a = s.fire / 0.3;
      for (const [w, c] of [[14, 'rgba(127,196,255,0.35)'], [6, '#bfe3ff'], [2.5, '#ffffff']]) {
        ctx.strokeStyle = c; ctx.lineWidth = w * a; ctx.lineJoin = 'round'; ctx.beginPath();
        for (let k = 0; k < s.path.length; k += 2) (k ? ctx.lineTo : ctx.moveTo).call(ctx, s.path[k], s.path[k + 1]);
        ctx.stroke();
      }
    } else if (s.t > 0) { // target warning
      const f = 1 - s.t / 0.45;
      ctx.save(); ctx.translate(s.x, s.y); ctx.globalAlpha = 0.5 + 0.5 * Math.sin(G.time * 40);
      ctx.strokeStyle = '#bfe3ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 75 * (1.4 - f * 0.4), 0, TAU); ctx.stroke();
      ctx.fillStyle = 'rgba(191,227,255,0.18)'; ctx.beginPath(); ctx.arc(0, 0, 75 * f, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }
  for (const p of G.players) {
    if (!p.alive || p.gone || !p.st.drone) continue;
    const d = dronePos(p);
    ctx.save(); ctx.translate(d.x, d.y);
    ctx.globalAlpha = 0.25; ctx.fillStyle = p.color; ctx.beginPath(); ctx.ellipse(0, 16, 12, 3, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    ctx.save(); ctx.rotate(p.droneAim || 0); ctx.fillStyle = '#231d2b'; ctx.fillRect(4, -2.5, 13, 5); ctx.restore();
    ctx.fillStyle = '#c9d2e0'; ctx.beginPath(); ctx.ellipse(0, 0, 15, 6, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(0, -3, 7, Math.PI, 0); ctx.fill();
    ctx.fillStyle = Math.sin(G.time * 10 + p.i) > 0 ? '#ff4f6a' : '#ffffff'; ctx.beginPath(); ctx.arc(0, 1, 2, 0, TAU); ctx.fill();
    // spinning rotor
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2; const ra = G.time * 30;
    ctx.beginPath(); ctx.moveTo(Math.cos(ra) * 12, -11 + Math.sin(ra) * 2); ctx.lineTo(-Math.cos(ra) * 12, -11 - Math.sin(ra) * 2); ctx.stroke();
    ctx.restore();
  }
}
// wings and juggernaut armour are drawn behind and around the body
function drawPerksBehind(p) {
  const s = p.st, r = s.size;
  if (s.fly) {
    const flap = p.flying || (p.ctrl === 'remote' && !p.grounded && p.vy < -50) ? Math.sin(G.time * 28) : Math.sin(G.time * 3) * 0.3;
    for (const side of [-1, 1]) {
      ctx.save(); ctx.scale(side, 1); ctx.rotate(-0.35 - flap * 0.45);
      for (let k = 0; k < 4; k++) {
        ctx.fillStyle = k % 2 ? '#ffffff' : '#fff3c4';
        ctx.beginPath(); ctx.ellipse(r * 0.6 + k * 9, -r * 0.2 - k * 5, r * (0.95 - k * 0.12), r * 0.28, -0.5 - k * 0.12, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
  }
  if (s.ram) {
    ctx.save(); ctx.rotate(G.time * 0.8);
    ctx.fillStyle = '#9aa3b5';
    for (let k = 0; k < 10; k++) { const a = k * TAU / 10; ctx.beginPath(); ctx.moveTo(Math.cos(a - 0.18) * (r + 2), Math.sin(a - 0.18) * (r + 2)); ctx.lineTo(Math.cos(a) * (r + 13), Math.sin(a) * (r + 13)); ctx.lineTo(Math.cos(a + 0.18) * (r + 2), Math.sin(a + 0.18) * (r + 2)); ctx.closePath(); ctx.fill(); }
    ctx.restore();
  }
}
function drawPerksFront(p) {
  const s = p.st, r = s.size;
  if (s.ram) { ctx.strokeStyle = 'rgba(220,228,240,0.9)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, r + 1, 0, TAU); ctx.stroke(); }
  if (s.thunder && Math.random() < 0.15) part({ x: p.x + rand(-r, r), y: p.y + rand(-r, r), life: 0.12, max: 0.12, size: rand(2, 4), color: '#bfe3ff', type: 'spark', vx: rand(-200, 200), vy: rand(-200, 200) });
  if (s.hole && Math.random() < 0.08) part({ x: p.x + rand(-r, r), y: p.y + rand(-r, r), vy: -30, life: 0.6, max: 0.6, size: rand(2, 4), color: '#b07cff', type: 'dot' });
}
