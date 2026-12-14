// Skill tree: pick one of four classes, spend points on its skills, and once you have put
// SUB_UNLOCK points into the class, pick one of its two subclasses (SUB_COST points) for a
// signature power and more skills. Points come from levelling up, multiplied by your win streak
// (up to x5). A build is { c: class id, s: subclass id or '', n: { skill id: rank } } and is sent
// with your profile, so in online matches everyone computes the same stats for you.
const SUB_UNLOCK = 4, SUB_COST = 2, STREAK_CAP = 5;

// fx(s, r): change stats s for rank r. desc is per rank.
const CLASSES = [
  {
    id: 'gun', name: 'Gunslinger', icon: '🎯', color: '#ffd23f', tag: 'Lives and dies by the trigger.',
    pros: ['+15% fire rate', '+15% bullet speed'], cons: ['-15% HP'],
    base: s => { s.rate *= 0.85; s.bspeed *= 1.15; s.maxhp *= 0.85; },
    nodes: [
      { id: 'g_aim', name: 'Steady Aim', icon: '🎯', max: 3, desc: '+6% damage', fx: (s, r) => { s.dmg *= 1 + 0.06 * r; } },
      { id: 'g_draw', name: 'Quick Draw', icon: '⚡', max: 3, desc: '-10% reload time', fx: (s, r) => { s.reload *= 1 - 0.1 * r; } },
      { id: 'g_mag', name: 'Extended Mag', icon: '📦', max: 3, desc: '+1 ammo', fx: (s, r) => { s.ammo += r; } },
      { id: 'g_step', name: 'Light Step', icon: '👟', max: 3, desc: '+5% move speed', fx: (s, r) => { s.speed *= 1 + 0.05 * r; } },
    ],
    subs: [
      {
        id: 'sharp', name: 'Sharpshooter', icon: '🔭', tag: 'One shot, one problem solved.',
        sig: { name: 'Deadeye', desc: '15% chance for critical hits (double damage)', fx: s => { s.crit += 0.15; } },
        nodes: [
          { id: 'sh_hollow', name: 'Hollow Point', icon: '🔩', max: 3, desc: '+8% damage', fx: (s, r) => { s.dmg *= 1 + 0.08 * r; } },
          { id: 'sh_rifle', name: 'Rifling', icon: '🌀', max: 3, desc: '+12% bullet speed, less drop', fx: (s, r) => { s.bspeed *= 1 + 0.12 * r; s.bgrav *= 1 - 0.25 * r; } },
          { id: 'sh_eye', name: 'Lethal Eye', icon: '👁️', max: 3, desc: '+7% critical chance', fx: (s, r) => { s.crit += 0.07 * r; } },
        ],
      },
      {
        id: 'desp', name: 'Desperado', icon: '🤠', tag: 'Empty the cylinder. Ask later.',
        sig: { name: 'Fan the Hammer', desc: '+1 bullet per shot, -10% damage', fx: s => { s.shots += 1; s.spread += 0.04; s.dmg *= 0.9; } },
        nodes: [
          { id: 'de_trigger', name: 'Hair Trigger', icon: '💨', max: 3, desc: '+8% fire rate', fx: (s, r) => { s.rate *= 1 - 0.08 * r; } },
          { id: 'de_loader', name: 'Speed Loader', icon: '🔄', max: 3, desc: '-12% reload time', fx: (s, r) => { s.reload *= 1 - 0.12 * r; } },
          { id: 'de_rico', name: 'Ricochet', icon: '🏀', max: 2, desc: '+1 bullet bounce', fx: (s, r) => { s.bounces += r; } },
        ],
      },
    ],
  },
  {
    id: 'bru', name: 'Bruiser', icon: '🛡️', color: '#ff8a3d', tag: 'Big, tough, and hard to move.',
    pros: ['+30% HP', 'Take 10% less damage'], cons: ['-12% move speed', 'Bigger target'],
    base: s => { s.maxhp *= 1.3; s.armor += 0.1; s.speed *= 0.88; s.size *= 1.12; },
    nodes: [
      { id: 'b_skin', name: 'Thick Skin', icon: '🧱', max: 3, desc: '+8% HP', fx: (s, r) => { s.maxhp *= 1 + 0.08 * r; } },
      { id: 'b_hide', name: 'Iron Hide', icon: '⛓️', max: 3, desc: 'Take 4% less damage', fx: (s, r) => { s.armor += 0.04 * r; } },
      { id: 'b_hands', name: 'Heavy Hands', icon: '🥊', max: 3, desc: '+25% knockback', fx: (s, r) => { s.knock *= 1 + 0.25 * r; } },
      { id: 'b_wind', name: 'Second Wind', icon: '💚', max: 3, desc: '+2 HP per second', fx: (s, r) => { s.regen += 2 * r; } },
    ],
    subs: [
      {
        id: 'guard', name: 'Guardian', icon: '🏰', tag: 'Nothing gets through.',
        sig: { name: 'Bulwark', desc: 'Blocks last 50% longer and heal 15 HP', fx: s => { s.blockDur *= 1.5; s.blockHeal += 15; } },
        nodes: [
          { id: 'gu_quick', name: 'Quick Guard', icon: '⏱️', max: 3, desc: '-0.3s block cooldown', fx: (s, r) => { s.blockCd -= 0.3 * r; } },
          { id: 'gu_mend', name: 'Mending', icon: '🩹', max: 3, desc: 'Blocking heals 8 more HP', fx: (s, r) => { s.blockHeal += 8 * r; } },
          { id: 'gu_mirror', name: 'Mirror Guard', icon: '🪞', max: 1, desc: 'Blocked bullets fly back', fx: s => { s.reflect = 1; } },
        ],
      },
      {
        id: 'bers', name: 'Berserker', icon: '🪓', tag: 'The more it hurts, the harder you hit.',
        sig: { name: 'Bloodlust', desc: 'Heal 25% of the damage you deal', fx: s => { s.lifesteal += 0.25; } },
        nodes: [
          { id: 'be_rage', name: 'Rage', icon: '😡', max: 3, desc: 'Up to +15% damage when hurt', fx: (s, r) => { s.rage += 0.15 * r; } },
          { id: 'be_frenzy', name: 'Frenzy', icon: '🌪️', max: 3, desc: '+8% fire rate', fx: (s, r) => { s.rate *= 1 - 0.08 * r; } },
          { id: 'be_reck', name: 'Reckless', icon: '💢', max: 3, desc: '+10% damage, -5% HP', fx: (s, r) => { s.dmg *= 1 + 0.1 * r; s.maxhp *= 1 - 0.05 * r; } },
        ],
      },
    ],
  },
  {
    id: 'tri', name: 'Trickster', icon: '🌀', color: '#a07bff', tag: 'Fast, slippery, and fragile.',
    pros: ['+15% move speed', '+1 air jump'], cons: ['-20% HP'],
    base: s => { s.speed *= 1.15; s.airJumps += 1; s.maxhp *= 0.8; },
    nodes: [
      { id: 't_fleet', name: 'Fleet Foot', icon: '👟', max: 3, desc: '+5% move speed', fx: (s, r) => { s.speed *= 1 + 0.05 * r; } },
      { id: 't_spring', name: 'Spring Legs', icon: '🦘', max: 3, desc: '+6% jump height', fx: (s, r) => { s.jump *= 1 + 0.06 * r; } },
      { id: 't_evade', name: 'Evasion', icon: '💫', max: 3, desc: '+5% chance to dodge a bullet', fx: (s, r) => { s.dodge += 0.05 * r; } },
      { id: 't_light', name: 'Featherweight', icon: '🪶', max: 3, desc: '-8% gravity', fx: (s, r) => { s.pgrav *= 1 - 0.08 * r; } },
    ],
    subs: [
      {
        id: 'phan', name: 'Phantom', icon: '👻', tag: 'Now you see me.',
        sig: { name: 'Shadowstep', desc: 'Blocking teleports you where you aim', fx: s => { s.blink = 1; } },
        nodes: [
          { id: 'ph_vanish', name: 'Vanish', icon: '🌫️', max: 3, desc: '+5% dodge chance', fx: (s, r) => { s.dodge += 0.05 * r; } },
          { id: 'ph_fade', name: 'Quick Fade', icon: '⏱️', max: 3, desc: '-0.25s block cooldown', fx: (s, r) => { s.blockCd -= 0.25 * r; } },
          { id: 'ph_ghost', name: 'Ghost Rounds', icon: '🔮', max: 1, desc: 'Bullets pass through walls, -15% damage', fx: s => { s.ghost = 1; s.dmg *= 0.85; } },
        ],
      },
      {
        id: 'sabo', name: 'Saboteur', icon: '🧪', tag: 'Death by a thousand cuts.',
        sig: { name: 'Venom', desc: 'Hits poison for 40% extra damage over 3s', fx: s => { s.poison += 0.4; } },
        nodes: [
          { id: 'sa_toxin', name: 'Toxin', icon: '☠️', max: 3, desc: '+20% poison damage', fx: (s, r) => { s.poison += 0.2 * r; } },
          { id: 'sa_chill', name: 'Chill', icon: '❄️', max: 3, desc: 'Hits slow by 12% more', fx: (s, r) => { s.slow = Math.min(0.7, s.slow + 0.12 * r); } },
          { id: 'sa_cluster', name: 'Cluster', icon: '✨', max: 2, desc: 'Bullets split into +1 on walls', fx: (s, r) => { s.split += r; } },
        ],
      },
    ],
  },
  {
    id: 'arc', name: 'Arcanist', icon: '✨', color: '#4fe0c0', tag: 'Bullets with a mind of their own.',
    pros: ['+1 bullet bounce', 'Bullets curve toward enemies'], cons: ['-12% damage', '+0.2s reload'],
    base: s => { s.bounces += 1; s.homing += 0.25; s.dmg *= 0.88; s.reload += 0.2; },
    nodes: [
      { id: 'a_focus', name: 'Focus', icon: '🔆', max: 3, desc: '+6% damage', fx: (s, r) => { s.dmg *= 1 + 0.06 * r; } },
      { id: 'a_flow', name: 'Arcane Flow', icon: '💧', max: 3, desc: '-8% reload time', fx: (s, r) => { s.reload *= 1 - 0.08 * r; } },
      { id: 'a_seek', name: 'Seeking', icon: '🧭', max: 3, desc: 'Bullets curve harder', fx: (s, r) => { s.homing += 0.2 * r; } },
      { id: 'a_rebound', name: 'Rebound', icon: '🏀', max: 2, desc: '+1 bullet bounce', fx: (s, r) => { s.bounces += r; } },
    ],
    subs: [
      {
        id: 'storm', name: 'Stormcaller', icon: '⛈️', tag: 'Every bullet is a thunderclap.',
        sig: { name: 'Overload', desc: 'Bullets explode on impact', fx: s => { s.explode += 45; } },
        nodes: [
          { id: 'st_boom', name: 'Bigger Booms', icon: '💥', max: 3, desc: '+15 explosion size', fx: (s, r) => { s.explode += 15 * r; } },
          { id: 'st_static', name: 'Static Field', icon: '🌩️', max: 1, desc: 'Blocking blasts away anyone close', fx: s => { s.shock += 1; } },
          { id: 'st_charge', name: 'Charged Shots', icon: '🔋', max: 3, desc: '+8% damage', fx: (s, r) => { s.dmg *= 1 + 0.08 * r; } },
        ],
      },
      {
        id: 'hex', name: 'Hexer', icon: '🔮', tag: 'Curses that follow you home.',
        sig: { name: 'Curse', desc: 'Hits slow by 30% and heal you 15% of damage', fx: s => { s.slow = Math.min(0.7, s.slow + 0.3); s.lifesteal += 0.15; } },
        nodes: [
          { id: 'hx_splinter', name: 'Splinter', icon: '✨', max: 2, desc: 'Bullets split into +1 on walls', fx: (s, r) => { s.split += r; } },
          { id: 'hx_haunt', name: 'Haunting', icon: '👁️', max: 3, desc: 'Bullets curve much harder', fx: (s, r) => { s.homing += 0.3 * r; } },
          { id: 'hx_drain', name: 'Drain', icon: '🩸', max: 3, desc: 'Heal 8% more of your damage', fx: (s, r) => { s.lifesteal += 0.08 * r; } },
        ],
      },
    ],
  },
];
const CLASS_BY_ID = Object.fromEntries(CLASSES.map(c => [c.id, c]));

// keep only known classes, subclasses and ranks (builds arrive from other players online)
function cleanBuild(b) {
  const c = b && CLASS_BY_ID[b.c]; if (!c) return null;
  const sub = c.subs.find(x => x.id === b.s);
  const n = {};
  for (const node of c.nodes.concat(sub ? sub.nodes : [])) {
    const r = Math.max(0, Math.min(node.max, Math.floor((b.n || {})[node.id] || 0)));
    if (r) n[node.id] = r;
  }
  return { c: c.id, s: sub ? sub.id : '', n };
}
// points spent: 1 per rank, plus the subclass
function buildSpent(b) {
  if (!b) return 0;
  return Object.values(b.n || {}).reduce((a, r) => a + r, 0) + (b.s ? SUB_COST : 0);
}
function classPoints(b) {
  const c = b && CLASS_BY_ID[b.c]; if (!c) return 0;
  return c.nodes.reduce((a, node) => a + ((b.n || {})[node.id] || 0), 0);
}
function applyBuild(s, b) {
  b = cleanBuild(b); if (!b) return;
  const c = CLASS_BY_ID[b.c];
  c.base(s);
  for (const node of c.nodes) if (b.n[node.id]) node.fx(s, b.n[node.id]);
  const sub = c.subs.find(x => x.id === b.s);
  if (sub) { sub.sig.fx(s); for (const node of sub.nodes) if (b.n[node.id]) node.fx(s, b.n[node.id]); }
}
function buildLabel(b) {
  b = cleanBuild(b); if (!b) return '';
  const c = CLASS_BY_ID[b.c], sub = c.subs.find(x => x.id === b.s);
  return sub ? sub.icon + ' ' + sub.name : c.icon + ' ' + c.name;
}
