// Every card changes your stats, usually with a trade-off. The loser of each round picks one of five.
// rar: 0 common, 1 uncommon, 2 rare, 3 legendary (no downsides, very rare). good:[...] green lines, bad:[...] red lines.
const BASE_STATS = {
  maxhp: 100, speed: 430, jump: 1000, airJumps: 0, size: 20, pgrav: 1,
  dmg: 28, bspeed: 1150, bsize: 5, bgrav: 420, ammo: 3, reload: 1.5, rate: 0.26,
  shots: 1, spread: 0.05, bounces: 0, explode: 0, homing: 0, ghost: 0, life: 2.2,
  lifesteal: 0, poison: 0, slow: 0, knock: 240, blockCd: 3, blockDur: 0.32,
  reflect: 0, shock: 0, refill: 0, blink: 0, blockHeal: 0, regen: 0, revives: 0, burst: 1, split: 0,
  thunder: 0, hole: 0, fly: 0, armor: 0, ram: 0, drone: 0, infinite: 0, nova: 0,
  crit: 0, rage: 0, dodge: 0,
};

const CARDS = [
  // ---- common ----
  { id: 'quick', name: 'Quick Hands', icon: '⚡', rar: 0, desc: 'Reload in a blink.', good: ['-45% reload time'], bad: [], fx: s => { s.reload *= 0.55; } },
  { id: 'drum', name: 'Big Drum', icon: '🥁', rar: 0, desc: 'More bullets in the tank.', good: ['+3 ammo'], bad: ['+0.3s reload'], fx: s => { s.ammo += 3; s.reload += 0.3; } },
  { id: 'chonk', name: 'Chonk', icon: '🍔', rar: 0, desc: 'Big snack, big body.', good: ['+80% HP'], bad: ['+25% size', '-10% speed'], fx: s => { s.maxhp *= 1.8; s.size *= 1.25; s.speed *= 0.9; } },
  { id: 'spring', name: 'Springheels', icon: '🦘', rar: 0, desc: 'Jump again in mid-air.', good: ['+1 air jump', '+10% jump'], bad: [], fx: s => { s.airJumps += 1; s.jump *= 1.1; } },
  { id: 'feather', name: 'Feather', icon: '🪶', rar: 0, desc: 'Gravity is more of a suggestion.', good: ['-35% gravity'], bad: ['-10% HP'], fx: s => { s.pgrav *= 0.65; s.maxhp *= 0.9; } },
  { id: 'haymaker', name: 'Haymaker', icon: '🥊', rar: 0, desc: 'Send them flying.', good: ['+150% knockback', '+10% damage'], bad: [], fx: s => { s.knock *= 2.5; s.dmg *= 1.1; } },
  { id: 'zoomies', name: 'Zoomies', icon: '👟', rar: 0, desc: 'Gotta go.', good: ['+30% move speed'], bad: [], fx: s => { s.speed *= 1.3; } },
  { id: 'boulder', name: 'Boulder Rounds', icon: '🪨', rar: 0, desc: 'Fat, slow, painful.', good: ['+100% bullet size', '+30% damage'], bad: ['-25% bullet speed'], fx: s => { s.bsize *= 2; s.dmg *= 1.3; s.bspeed *= 0.75; } },
  { id: 'patch', name: 'Patch Up', icon: '🩹', rar: 0, desc: 'Blocking heals you.', good: ['Block heals 25 HP'], bad: [], fx: s => { s.blockHeal += 25; } },
  { id: 'refill', name: 'Refill Block', icon: '🔄', rar: 0, desc: 'Blocking reloads your gun.', good: ['Block = instant reload'], bad: ['+0.5s block cooldown'], fx: s => { s.refill = 1; s.blockCd += 0.5; } },
  { id: 'moss', name: 'Moss', icon: '🌿', rar: 0, desc: 'Slowly grow back.', good: ['+6 HP per second'], bad: [], fx: s => { s.regen += 6; } },
  { id: 'scope', name: 'Long Barrel', icon: '🔭', rar: 0, desc: 'Faster, straighter, meaner.', good: ['+60% bullet speed', '+15% damage'], bad: ['-15% fire rate'], fx: s => { s.bspeed *= 1.6; s.dmg *= 1.15; s.rate *= 1.15; s.bgrav *= 0.5; } },
  // ---- uncommon ----
  { id: 'bouncy', name: 'Bouncy', icon: '🏀', rar: 1, desc: 'Bullets bounce off walls.', good: ['+3 bounces'], bad: ['-10% damage'], fx: s => { s.bounces += 3; s.dmg *= 0.9; } },
  { id: 'scatter', name: 'Scatter', icon: '🎆', rar: 1, desc: 'Why one when you can have three?', good: ['+2 bullets per shot'], bad: ['-35% damage'], fx: s => { s.shots += 2; s.dmg *= 0.65; } },
  { id: 'buckshot', name: 'Buckshot', icon: '🔫', rar: 1, desc: 'Up close and personal.', good: ['+4 pellets', '+2 ammo'], bad: ['-55% damage', 'Short range'], fx: s => { s.shots += 4; s.dmg *= 0.45; s.ammo += 2; s.life *= 0.3; s.spread += 0.12; } },
  { id: 'toxic', name: 'Toxic', icon: '🧪', rar: 1, desc: 'Hits leave poison behind.', good: ['Poison: +70% dmg over 3s'], bad: ['-15% direct damage'], fx: s => { s.poison += 0.7; s.dmg *= 0.85; } },
  { id: 'frost', name: 'Frostbite', icon: '❄️', rar: 1, desc: 'Chill them out.', good: ['Hits slow by 45% for 2s'], bad: ['-10% fire rate'], fx: s => { s.slow = Math.min(0.7, s.slow + 0.45); s.rate *= 1.1; } },
  { id: 'leech', name: 'Leech', icon: '🩸', rar: 1, desc: 'Drink their health.', good: ['Heal 50% of damage dealt'], bad: ['-20% HP'], fx: s => { s.lifesteal += 0.5; s.maxhp *= 0.8; } },
  { id: 'seeker', name: 'Seeker', icon: '🎯', rar: 1, desc: 'Bullets curve toward the enemy.', good: ['Homing bullets'], bad: ['-20% bullet speed', '-15% damage'], fx: s => { s.homing += 1; s.bspeed *= 0.8; s.dmg *= 0.85; } },
  { id: 'hummingbird', name: 'Hummingbird', icon: '🐦', rar: 1, desc: 'Rapid fire.', good: ['+60% fire rate', '+1 ammo'], bad: ['-25% damage'], fx: s => { s.rate *= 0.6; s.ammo += 1; s.dmg *= 0.75; } },
  { id: 'triple', name: 'Triple Tap', icon: '🎵', rar: 1, desc: 'Every shot is a three-round burst.', good: ['3-round burst'], bad: ['-40% damage', '+0.3s reload'], fx: s => { s.burst += 2; s.dmg *= 0.6; s.reload += 0.3; } },
  { id: 'shock', name: 'Shockwave', icon: '🌊', rar: 1, desc: 'Blocking blasts away anyone nearby.', good: ['Block: 30 dmg blast'], bad: ['+0.75s block cooldown'], fx: s => { s.shock += 1; s.blockCd += 0.75; } },
  { id: 'blink', name: 'Blink', icon: '🌀', rar: 1, desc: 'Blocking teleports you where you aim.', good: ['Block: teleport'], bad: ['+0.5s block cooldown'], fx: s => { s.blink = 1; s.blockCd += 0.5; } },
  { id: 'glass', name: 'Glass Cannon', icon: '💥', rar: 1, desc: 'Hit like a truck. Break like a vase.', good: ['+100% damage'], bad: ['-50% HP'], fx: s => { s.dmg *= 2; s.maxhp *= 0.5; } },
  { id: 'mortar', name: 'Mortar', icon: '☄️', rar: 1, desc: 'Heavy shells that arc hard.', good: ['+70% damage'], bad: ['Bullets drop fast'], fx: s => { s.dmg *= 1.7; s.bgrav = s.bgrav * 3 + 300; s.bspeed *= 0.9; } },
  // ---- rare ----
  { id: 'boom', name: 'Big Boom', icon: '💣', rar: 2, desc: 'Bullets explode on impact.', good: ['Explosions!', '+20% damage'], bad: ['+0.5s reload', '-20% fire rate'], fx: s => { s.explode += 85; s.dmg *= 1.2; s.reload += 0.5; s.rate *= 1.2; } },
  { id: 'mirror', name: 'Mirror', icon: '🪞', rar: 2, desc: 'Blocked bullets fly back at the shooter.', good: ['Block reflects'], bad: ['+0.5s block cooldown'], fx: s => { s.reflect = 1; s.blockCd += 0.5; } },
  { id: 'phoenix', name: 'Phoenix', icon: '🔥', rar: 2, desc: 'Rise from the ashes once per round.', good: ['Revive once at 50% HP'], bad: ['-30% HP'], fx: s => { s.revives += 1; s.maxhp *= 0.7; } },
  { id: 'phantom', name: 'Phantom', icon: '👻', rar: 2, desc: 'Bullets pass through walls.', good: ['Shoot through walls'], bad: ['-20% damage'], fx: s => { s.ghost = 1; s.dmg *= 0.8; } },
  { id: 'splitter', name: 'Splitter', icon: '✨', rar: 2, desc: 'Bullets shatter into three on walls.', good: ['Split into 3 on impact'], bad: ['-10% damage'], fx: s => { s.split += 3; s.dmg *= 0.9; } },
  { id: 'overclock', name: 'Overclock', icon: '🌪️', rar: 2, desc: 'Become a bullet hose.', good: ['+5 ammo', '+150% fire rate'], bad: ['-55% damage', 'Wild spread'], fx: s => { s.ammo += 5; s.rate *= 0.4; s.dmg *= 0.45; s.spread += 0.12; } },
  { id: 'titan', name: 'Titan', icon: '🗿', rar: 2, desc: 'Absolute unit.', good: ['+150% HP', '+20% damage'], bad: ['+60% size', '-25% speed'], fx: s => { s.maxhp *= 2.5; s.dmg *= 1.2; s.size *= 1.6; s.speed *= 0.75; } },
  // ---- legendary ----
  { id: 'thunder', name: 'Thunder God', icon: '🌩️', rar: 3, desc: 'Every shot calls lightning down on the nearest enemy.', good: ['Lightning: 40 dmg', '+20% damage'], bad: [], fx: s => { s.thunder += 1; s.dmg *= 1.2; } },
  { id: 'singularity', name: 'Singularity', icon: '🕳️', rar: 3, desc: 'Bullets tear open black holes that swallow anyone nearby.', good: ['Black holes on impact', '+15% damage'], bad: [], fx: s => { s.hole += 1; s.dmg *= 1.15; } },
  { id: 'wings', name: 'Seraph Wings', icon: '🪽', rar: 3, desc: 'Hold jump in the air to fly.', good: ['Flight', '+40% HP', '+15% speed'], bad: [], fx: s => { s.fly += 1; s.maxhp *= 1.4; s.speed *= 1.15; } },
  { id: 'jugg', name: 'Juggernaut', icon: '🛡️', rar: 3, desc: 'Unstoppable. Run into people to crush them.', good: ['-45% damage taken', 'Ramming: 35 dmg', '+60% HP'], bad: [], fx: s => { s.armor = Math.max(s.armor, 0.45); s.ram += 35; s.maxhp *= 1.6; s.size *= 1.15; } },
  { id: 'drone', name: 'War Drone', icon: '🛸', rar: 3, desc: 'A loyal drone circles you and shoots on its own.', good: ['Auto-firing drone'], bad: [], fx: s => { s.drone += 1; } },
  { id: 'infinity', name: 'Infinity Gun', icon: '♾️', rar: 3, desc: 'Never reload again.', good: ['Infinite ammo', '+80% fire rate', '+15% damage'], bad: [], fx: s => { s.infinite = 1; s.rate *= 0.55; s.dmg *= 1.15; } },
  { id: 'nova', name: 'Supernova', icon: '☀️', rar: 3, desc: 'Blocking unleashes a blinding nova.', good: ['Block: 50 dmg nova', 'Block heals 25 HP'], bad: [], fx: s => { s.nova += 1; } },
];
const CARD_BY_ID = Object.fromEntries(CARDS.map(c => [c.id, c]));
const RARITY = [
  { name: 'Common', w: 60, color: '#e8e2d4' },
  { name: 'Uncommon', w: 30, color: '#4fe0c0' },
  { name: 'Rare', w: 10, color: '#ffc845' },
  { name: 'Legendary', w: 5, color: '#ff5cf0' },
];

// build: the player's skill tree (skills.js), applied before the cards
function computeStats(cardIds, build) {
  const s = { ...BASE_STATS };
  if (build && typeof applyBuild === 'function') applyBuild(s, build);
  for (const id of cardIds) { const c = CARD_BY_ID[id]; if (c) c.fx(s); }
  s.rate = Math.max(0.05, s.rate);
  s.reload = Math.max(0.25, s.reload);
  s.size = Math.min(60, s.size);
  s.maxhp = Math.round(s.maxhp);
  s.ammo = Math.min(20, s.ammo);
  s.shots = Math.min(15, s.shots);
  s.armor = Math.min(0.6, s.armor); s.dodge = Math.min(0.35, s.dodge); s.crit = Math.min(0.6, s.crit);
  s.blockCd = Math.max(0.6, s.blockCd);
  return s;
}

// Deal n different cards, weighted by rarity.
function dealCards(n, rnd = Math.random) {
  const out = [];
  const pool = CARDS.slice();
  while (out.length < n && pool.length) {
    const total = pool.reduce((a, c) => a + RARITY[c.rar].w, 0);
    let r = rnd() * total, k = 0;
    for (; k < pool.length - 1; k++) { r -= RARITY[pool[k].rar].w; if (r <= 0) break; }
    out.push(pool[k].id); pool.splice(k, 1);
  }
  return out;
}
