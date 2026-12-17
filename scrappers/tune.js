'use strict';
// SCRAPPERS tuning: every number that decides how the game plays, changeable on tune.html.
//
// - Cards, class bonuses, skills and subclass powers are written as small effect functions
//   (fx: s => { s.dmg *= 1.2; }). Every number inside one is a "knob": Tune rebuilds the function
//   from its ORIGINAL source with the new numbers swapped in, so only numbers ever change.
// - BASE_STATS (every player's starting stats) and TUNE (rules and traps) are plain numbers.
// - Texts (card lines, skill descriptions) can be rewritten too, so they match the new numbers.
//
// Saved in this browser (localStorage 'scr_tune'). Online, the host's numbers (never texts) go out
// with the 'match' message, so everyone in a room simulates the same game; guests go back to their
// own numbers when they return to the menu.
const Tune = (() => {
  const KEY = 'scr_tune';
  const NUM = /(?<![\w$.])(\d+\.\d+|\d+|\.\d+)(?![\w.])/g;
  const BASE0 = Object.assign({}, BASE_STATS);
  const TUNE0 = Object.assign({}, TUNE);
  const RAR0 = RARITY.map(r => r.w);
  const items = [];
  const byKey = {};

  function reg(key, kind, group, sub, name, icon, obj, field, textFields) {
    const fn = obj[field], src = fn.toString(), nums = [];
    src.replace(NUM, m => { nums.push(+m); return m; });
    const text0 = {};
    for (const f of textFields) text0[f] = Array.isArray(obj[f]) ? obj[f].slice() : obj[f];
    const it = { key, kind, group, sub, name, icon, obj, field, fn0: fn, src, nums, text0, textFields };
    items.push(it); byKey[key] = it;
  }
  for (const c of CLASSES) {
    reg('cls:' + c.id, 'class', c.id, '', c.name + ' (class)', c.icon, c, 'base', ['pros', 'cons']);
    for (const n of c.nodes) reg('node:' + n.id, 'node', c.id, '', n.name, n.icon, n, 'fx', ['desc']);
    for (const sb of c.subs) {
      reg('sig:' + sb.id, 'sig', c.id, sb.id, sb.name + ' ★ ' + sb.sig.name, sb.icon, sb.sig, 'fx', ['desc']);
      for (const n of sb.nodes) reg('node:' + n.id, 'node', c.id, sb.id, n.name, n.icon, n, 'fx', ['desc']);
    }
  }
  for (const c of CARDS) reg('card:' + c.id, 'card', String(c.rar), '', c.name, c.icon, c, 'fx', ['desc', 'good', 'bad']);

  // the rules and trap numbers in TUNE, with labels for the page
  const CONSTS = [
    ['Match', 'winRounds', 'Round wins to take the match', 1, 30, 1],
    ['Match', 'rar0', 'Card odds: Common (weight)', 0, 1000, 1],
    ['Match', 'rar1', 'Card odds: Uncommon (weight)', 0, 1000, 1],
    ['Match', 'rar2', 'Card odds: Rare (weight)', 0, 1000, 1],
    ['Match', 'rar3', 'Card odds: Legendary (weight)', 0, 1000, 1],
    ['Skill tree', 'subUnlock', 'Class points needed to unlock subclasses', 0, 50, 1],
    ['Skill tree', 'subCost', 'Points a subclass costs', 0, 50, 1],
    ['Skill tree', 'maxSubs', 'Most subclasses one player can have', 1, 8, 1],
    ['Skill tree', 'streakCap', 'Highest win-streak multiplier for points', 1, 20, 1],
    ['Bullets', 'selfHit', 'Your own bullets and explosions can hurt you (0 = no, 1 = yes)', 0, 1, 1],
    ['Bullets', 'homingTurn', 'How fast homing bullets turn (per point of homing)', 0, 50, 0.1],
    ['Bullets', 'ghostWall', 'Damage left after a bullet passes through a wall (0.5 = half)', 0, 1, 0.05],
    ['Blocks', 'burstMinCd', 'Shield Burst: shortest block cooldown (seconds)', 0, 60, 0.5],
    ['Blocks', 'burstRadius', 'Shield Burst: blast size', 0, 1000, 10],
    ['Blocks', 'burstKnock', 'Shield Burst: knockback', 0, 5000, 50],
    ['Blocks', 'meleeMinCd', 'Melee block blasts (every class): shortest block cooldown (seconds)', 0, 60, 0.5],
    ['Blocks', 'novaDmg', 'Supernova card: damage', 0, 500, 1],
    ['Blocks', 'novaRadius', 'Supernova card: blast size', 0, 1000, 10],
    ['Blocks', 'novaHeal', 'Supernova card: healing', 0, 500, 1],
    ['Blocks', 'shockDmg', 'Shockwave: damage', 0, 500, 1],
    ['Blocks', 'shockRadius', 'Shockwave: blast size', 0, 1000, 10],
    ['Traps', 'spikeDmg', 'Spikes: damage', 0, 500, 1],
    ['Traps', 'flailDmg', 'Flails: damage', 0, 500, 1],
    ['Traps', 'sawDmg', 'Saw blades: damage', 0, 500, 1],
    ['Traps', 'laserDmg', 'Lasers: damage', 0, 500, 1],
    ['Traps', 'crusherDmg', 'Crushers: damage', 0, 500, 1],
    ['Traps', 'jetDmg', 'Flame jets: damage', 0, 500, 1],
    ['Traps', 'lavaDmg', 'Lava: damage', 0, 500, 1],
    ['Traps', 'lavaBounce', 'Lava: how hard it throws you out', 0, 5000, 50],
    ['Prestige', 'prestHp', 'Extra max HP per prestige point (0.005 = +0.5%)', 0, 0.1, 0.0005],
    ['Prestige', 'prestDmg', 'Extra damage per prestige point', 0, 0.1, 0.0005],
    ['Prestige', 'prestSpeed', 'Extra move speed per prestige point', 0, 0.1, 0.0005],
    ['Prestige', 'prestCap', 'Most prestige points that count', 0, 10000, 10],
    ['Test range', 'dummyHp', 'Test dummies: health', 1, 100000, 10],
    ['Traps', 'trapCooldown', 'Seconds before the same player can be hurt by a trap again', 0.05, 10, 0.05],
  ].map(([group, k, label, min, max, step]) => ({ group, k, label, min, max, step, def: k.startsWith('rar') ? RAR0[+k[3]] : TUNE0[k] }));

  // what every player starts with (labels for BASE_STATS)
  const STAT_LABELS = {
    maxhp: 'Health', speed: 'Move speed', jump: 'Jump power', airJumps: 'Extra air jumps', size: 'Body size', pgrav: 'Gravity on players (×)',
    dmg: 'Bullet damage', bspeed: 'Bullet speed', bsize: 'Bullet size', bgrav: 'Bullet drop', ammo: 'Ammo', reload: 'Reload time (s)',
    rate: 'Time between shots (s)', shots: 'Bullets per shot', spread: 'Spread', bounces: 'Bounces', explode: 'Explosion size',
    homing: 'Homing', ghost: 'Bullets pass through walls (1 = yes)', life: 'Bullet lifetime (s)', lifesteal: 'Lifesteal (0.25 = 25%)',
    poison: 'Poison', slow: 'Slow on hit (0–0.7)', knock: 'Knockback', blockCd: 'Block cooldown (s)', blockDur: 'Block length (s)',
    reflect: 'Blocks reflect (1 = yes)', shock: 'Block shockwaves', refill: 'Block reloads (1 = yes)', blink: 'Block teleports (1 = yes)',
    blockHeal: 'Block heals', regen: 'Health regen per second', revives: 'Revives per round', burst: 'Shots per trigger pull', split: 'Splits on walls',
    thunder: 'Thunder strikes', hole: 'Black holes', fly: 'Flying', armor: 'Armor (0.1 = 10% less damage)', ram: 'Ramming damage', drone: 'Drones',
    infinite: 'Infinite ammo (1 = yes)', nova: 'Supernovas', crit: 'Crit chance', rage: 'Rage (damage when hurt)', dodge: 'Dodge chance',
    pierce: 'Players a bullet pierces', wave: 'Snaking bullets', accel: 'Bullets speed up', grow: 'Bullets grow', execute: 'Execute bonus',
    stun: 'Stun on hit (s)', thorns: 'Thorns damage', killHeal: 'Heal per knockout', adren: 'Speed when hurt', dash: 'Block dash speed',
    bubble: 'Bubble shields', airDmg: 'Damage bonus in the air', firstDmg: 'First-shot bonus', lastDmg: 'Last-bullet bonus',
    bounceDmg: 'Damage bonus per bounce', recoil: 'Recoil', blockBlast: 'Block blast damage', meleeDmg: 'Melee blast damage', meleeR: 'Melee blast size', meleeKb: 'Melee blast knockback', meleePoison: 'Melee blast poison (damage per second)', meleeSlow: 'Melee blast slow', meleeStun: 'Melee blast stun (seconds)', power: 'Damage multiplier (all damage dealt)',
  };

  const finite = v => typeof v === 'number' && isFinite(v) && Math.abs(v) < 1e7;
  const compiled = {};
  function compile(src) {
    if (!compiled[src]) compiled[src] = (0, eval)('(' + src + ')'); // the item's own source with only numbers swapped
    return compiled[src];
  }
  function srcWith(it, over) {
    let k = -1;
    return it.src.replace(NUM, m => { k++; return over && finite(over[k]) ? '(' + over[k] + ')' : m; });
  }

  let local = load(), active = null;
  function load() {
    try { const t = JSON.parse(localStorage.getItem(KEY)); if (t && typeof t === 'object') return t; } catch (e) {}
    return {};
  }
  function save(t) { local = t; localStorage.setItem(KEY, JSON.stringify(t)); }

  // only well-formed numbers, for known keys
  function clean(t) {
    const o = { n: {}, b: {}, c: {} };
    if (!t || typeof t !== 'object') return o;
    for (const key in (t.n || {})) {
      const it = byKey[key], row = t.n[key]; if (!it || !row || typeof row !== 'object') continue;
      for (const i in row) if (+i >= 0 && +i < it.nums.length && finite(row[i])) (o.n[key] = o.n[key] || {})[+i] = row[i];
    }
    for (const k in (t.b || {})) if (k in BASE0 && finite(t.b[k])) o.b[k] = t.b[k];
    for (const c of CONSTS) if (t.c && finite(t.c[c.k])) o.c[c.k] = clamp(t.c[c.k], c.min, c.max);
    return o;
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  // numbers from `nums` (local or the host's); texts always from this browser
  function apply(nums, texts) {
    const t = clean(nums);
    for (const it of items) {
      const over = t.n[it.key];
      it.obj[it.field] = over ? compile(srcWith(it, over)) : it.fn0;
      const tx = texts && texts[it.key];
      for (const f of it.textFields) {
        const v = tx && typeof tx[f] === 'string' ? (Array.isArray(it.text0[f]) ? tx[f].split('\n').map(s => s.trim()).filter(Boolean) : tx[f]) : it.text0[f];
        it.obj[f] = Array.isArray(v) ? v.slice() : v;
      }
    }
    Object.keys(BASE_STATS).forEach(k => { BASE_STATS[k] = k in t.b ? t.b[k] : BASE0[k]; });
    for (const c of CONSTS) {
      const v = c.k in t.c ? t.c[c.k] : c.def;
      if (c.k.startsWith('rar')) RARITY[+c.k[3]].w = v; else TUNE[c.k] = v;
    }
    SUB_UNLOCK = TUNE.subUnlock; SUB_COST = TUNE.subCost; STREAK_CAP = TUNE.streakCap; MAX_SUBS = TUNE.maxSubs;
    active = t;
  }
  const useLocal = () => { local = load(); apply(local, local.t); };
  const useHost = nums => apply(nums || {}, local.t);
  const netValues = () => clean(local);
  const changed = t => { const c = clean(t); return Object.keys(c.n).length + Object.keys(c.b).length + Object.keys(c.c).length; };

  useLocal();
  // the tuning page saved in another tab: pick it up (the game re-checks before every match too)
  addEventListener('storage', e => { if (e.key === KEY && typeof UI !== 'undefined' && (UI.screen === 'menu' || UI.screen === 'skills')) useLocal(); });

  return { items, byKey, CONSTS, STAT_LABELS, BASE0, NUM, load, save, useLocal, useHost, netValues, changed, active: () => active };
})();
