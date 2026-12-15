// Skill tree: pick one of four classes, spend points on its skills, and once you have put
// SUB_UNLOCK points into the class, pick one of its four subclasses (SUB_COST points) for a
// signature power and more skills. Points come from levelling up, multiplied by your win streak
// (up to x5). Max out your subclass and you can take a second one (MAX_SUBS). A build is { c: class id, s: subclass
// id or '', x: [extra subclass ids], n: { skill id: rank } } and is sent
// with your profile, so in online matches everyone computes the same stats for you.
// (let, not const: tune.js sets them from TUNE)
let SUB_UNLOCK = 4, SUB_COST = 2, STREAK_CAP = 5, MAX_SUBS = 2;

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
          { id: 'de_trigger', name: 'Hair Trigger', icon: '💨', max: 3, desc: '+5% fire rate', fx: (s, r) => { s.rate *= 1 - 0.05 * r; } },
          { id: 'de_loader', name: 'Speed Loader', icon: '🔄', max: 3, desc: '-8% reload time', fx: (s, r) => { s.reload *= 1 - 0.08 * r; } },
          { id: 'de_rico', name: 'Ricochet', icon: '🏀', max: 2, desc: '+1 bullet bounce', fx: (s, r) => { s.bounces += r; } },
        ],
      },
      {
        id: 'bounty', name: 'Bounty Hunter', icon: '⭐', tag: 'Dead or alive. Mostly dead.',
        sig: { name: 'Execution', desc: '+40% damage to enemies under 35% HP', fx: s => { s.execute += 0.4; } },
        nodes: [
          { id: 'bo_mark', name: 'Marked', icon: '🎯', max: 3, desc: '+15% execute damage', fx: (s, r) => { s.execute += 0.15 * r; } },
          { id: 'bo_trophy', name: 'Trophy', icon: '🏆', max: 3, desc: 'Knockouts heal 15 HP', fx: (s, r) => { s.killHeal += 15 * r; } },
          { id: 'bo_open', name: 'Opening Shot', icon: '🎬', max: 3, desc: 'First shot of a full mag +20% damage', fx: (s, r) => { s.firstDmg += 0.2 * r; } },
        ],
      },
      {
        id: 'trick', name: 'Trick Shot', icon: '🃏', tag: 'Bank it off the wall. Show off.',
        sig: { name: 'Bank Shot', desc: '+1 bounce, and every bounce adds 20% damage', fx: s => { s.bounces += 1; s.bounceDmg += 0.2; } },
        nodes: [
          { id: 'tr_angle', name: 'Angles', icon: '📐', max: 2, desc: '+1 bullet bounce', fx: (s, r) => { s.bounces += r; } },
          { id: 'tr_spin', name: 'English', icon: '🎱', max: 3, desc: 'Each bounce adds 10% more damage', fx: (s, r) => { s.bounceDmg += 0.1 * r; } },
          { id: 'tr_curve', name: 'Curveball', icon: '〰️', max: 1, desc: 'Snaking bullets, +10% damage', fx: s => { s.wave += 0.7; s.dmg *= 1.1; } },
        ],
      },
    ],
  },
  {
    id: 'bru', name: 'Bruiser', icon: '🛡️', color: '#ff8a3d', tag: 'Big, tough, and hard to move.',
    pros: ['+30% HP', 'Take 10% less damage', 'Big bullets: +60% size, +60% knockback', 'Block recharges 1s faster'], cons: ['-24% move speed', '-36% bullet damage', 'Bigger target'],
    base: s => { s.maxhp *= 1.3; s.armor += 0.1; s.speed *= 0.76; s.size *= 1.12; s.power *= 0.75; s.dmg *= 0.85; s.bsize *= 1.6; s.knock *= 1.6; s.blockCd -= 1; },
    nodes: [
      { id: 'b_skin', name: 'Thick Skin', icon: '🧱', max: 3, desc: '+8% HP', fx: (s, r) => { s.maxhp *= 1 + 0.08 * r; } },
      { id: 'b_hide', name: 'Iron Hide', icon: '⛓️', max: 3, desc: 'Take 4% less damage', fx: (s, r) => { s.armor += 0.04 * r; } },
      { id: 'b_hands', name: 'Heavy Hands', icon: '🥊', max: 3, desc: '+25% knockback', fx: (s, r) => { s.knock *= 1 + 0.25 * r; } },
      { id: 'b_wind', name: 'Second Wind', icon: '💚', max: 3, desc: '+0.5 HP per second', fx: (s, r) => { s.regen += 0.5 * r; } },
    ],
    subs: [
      {
        id: 'guard', name: 'Guardian', icon: '🏰', tag: 'Nothing gets through.',
        sig: { name: 'Bulwark', desc: 'Blocks last 50% longer and heal 8 HP', fx: s => { s.blockDur *= 1.5; s.blockHeal += 8; } },
        nodes: [
          { id: 'gu_quick', name: 'Quick Guard', icon: '⏱️', max: 3, desc: '-0.3s block cooldown', fx: (s, r) => { s.blockCd -= 0.3 * r; } },
          { id: 'gu_mend', name: 'Mending', icon: '🩹', max: 3, desc: 'Blocking heals 4 more HP', fx: (s, r) => { s.blockHeal += 4 * r; } },
          { id: 'gu_mirror', name: 'Mirror Guard', icon: '🪞', max: 1, desc: 'Blocked bullets fly back', fx: s => { s.reflect = 1; } },
          { id: 'gu_burst', name: 'Shield Burst', icon: '💥', max: 2, desc: 'Melee: blocking sets off a mini supernova that knocks enemies back (tiny damage; recharges in 5s+ and starts each round charging)', fx: (s, r) => { s.blockBlast += 4 * r; s.blockCd += 1.5 * r; } },
        ],
      },
      {
        id: 'bers', name: 'Berserker', icon: '🪓', tag: 'The more it hurts, the harder you hit.',
        sig: { name: 'Bloodlust', desc: 'Heal 10% of the damage you deal', fx: s => { s.lifesteal += 0.1; } },
        nodes: [
          { id: 'be_rage', name: 'Rage', icon: '😡', max: 3, desc: 'Up to +15% damage when hurt', fx: (s, r) => { s.rage += 0.15 * r; } },
          { id: 'be_frenzy', name: 'Frenzy', icon: '🌪️', max: 3, desc: '+8% fire rate', fx: (s, r) => { s.rate *= 1 - 0.08 * r; } },
          { id: 'be_reck', name: 'Reckless', icon: '💢', max: 3, desc: '+10% damage, -5% HP', fx: (s, r) => { s.dmg *= 1 + 0.1 * r; s.maxhp *= 1 - 0.05 * r; } },
        ],
      },
      {
        id: 'brawl', name: 'Brawler', icon: '🥊', tag: 'Why shoot when you can shove?',
        sig: { name: 'Shoulder Charge', desc: 'Blocking dashes you forward; ramming deals 15 damage', fx: s => { s.dash = Math.max(s.dash, 850); s.ram += 20; } },
        nodes: [
          { id: 'br_mom', name: 'Momentum', icon: '🚂', max: 3, desc: '+6 ramming damage', fx: (s, r) => { s.ram += 8 * r; } },
          { id: 'br_jab', name: 'Jab', icon: '👊', max: 3, desc: '+20% knockback, +4% damage', fx: (s, r) => { s.knock *= 1 + 0.2 * r; s.dmg *= 1 + 0.04 * r; } },
          { id: 'br_daze', name: 'Daze', icon: '💫', max: 2, desc: 'Hits stun for 0.15s', fx: (s, r) => { s.stun += 0.15 * r; } },
        ],
      },
      {
        id: 'thorn', name: 'Thornback', icon: '🌵', tag: 'Hug me. I dare you.',
        sig: { name: 'Thorns', desc: 'Anyone who shoots you takes 9 damage', fx: s => { s.thorns += 12; } },
        nodes: [
          { id: 'th_barb', name: 'Barbs', icon: '🦔', max: 3, desc: '+3 thorns damage', fx: (s, r) => { s.thorns += 4 * r; } },
          { id: 'th_bark', name: 'Bark Skin', icon: '🪵', max: 3, desc: 'Take 4% less damage', fx: (s, r) => { s.armor += 0.04 * r; } },
          { id: 'th_root', name: 'Deep Roots', icon: '🌱', max: 3, desc: '+0.5 HP per second', fx: (s, r) => { s.regen += 0.5 * r; } },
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
      {
        id: 'acro', name: 'Acrobat', icon: '🤸', tag: 'Never touches the ground.',
        sig: { name: 'Air Ace', desc: '+25% damage in the air and +1 air jump', fx: s => { s.airDmg += 0.25; s.airJumps += 1; } },
        nodes: [
          { id: 'ac_flip', name: 'Somersault', icon: '🌀', max: 3, desc: '+10% damage in the air', fx: (s, r) => { s.airDmg += 0.1 * r; } },
          { id: 'ac_rocket', name: 'Rocket Boots', icon: '🚀', max: 2, desc: 'Shooting kicks you around (aim down to soar)', fx: (s, r) => { s.recoil += 1.5 * r; } },
          { id: 'ac_tumble', name: 'Tumble', icon: '💨', max: 1, desc: 'Blocking dashes you where you aim', fx: s => { s.dash = Math.max(s.dash, 750); } },
        ],
      },
      {
        id: 'gamb', name: 'Gambler', icon: '🎲', tag: 'Feeling lucky?',
        sig: { name: 'Lucky Streak', desc: '12% critical hit chance and 8% dodge chance', fx: s => { s.crit += 0.12; s.dodge += 0.08; } },
        nodes: [
          { id: 'ga_dice', name: 'Loaded Dice', icon: '🎯', max: 3, desc: '+6% critical hit chance', fx: (s, r) => { s.crit += 0.06 * r; } },
          { id: 'ga_charm', name: "Rabbit's Foot", icon: '🐇', max: 3, desc: '+4% dodge chance', fx: (s, r) => { s.dodge += 0.04 * r; } },
          { id: 'ga_allin', name: 'All In', icon: '🃏', max: 2, desc: 'Last bullet in the mag +50% damage', fx: (s, r) => { s.lastDmg += 0.5 * r; } },
        ],
      },
    ],
  },
  {
    id: 'arc', name: 'Arcanist', icon: '✨', color: '#4fe0c0', tag: 'Bullets with a mind of their own.',
    pros: ['+1 bullet bounce', 'Bullets curve slightly toward enemies'], cons: ['-12% damage', '+0.2s reload'],
    base: s => { s.bounces += 1; s.homing += 0.15; s.dmg *= 0.88; s.reload += 0.2; },
    nodes: [
      { id: 'a_focus', name: 'Focus', icon: '🔆', max: 3, desc: '+6% damage', fx: (s, r) => { s.dmg *= 1 + 0.06 * r; } },
      { id: 'a_flow', name: 'Arcane Flow', icon: '💧', max: 3, desc: '-8% reload time', fx: (s, r) => { s.reload *= 1 - 0.08 * r; } },
      { id: 'a_seek', name: 'Seeking', icon: '🧭', max: 3, desc: 'Bullets curve a little harder', fx: (s, r) => { s.homing += 0.05 * r; } },
      { id: 'a_rebound', name: 'Rebound', icon: '🏀', max: 2, desc: '+1 bullet bounce', fx: (s, r) => { s.bounces += r; } },
    ],
    subs: [
      {
        id: 'storm', name: 'Stormcaller', icon: '⛈️', tag: 'Every bullet is a thunderclap.',
        sig: { name: 'Overload', desc: 'Bullets explode on impact; -10% fire rate', fx: s => { s.explode += 32; s.rate *= 1.1; } },
        nodes: [
          { id: 'st_boom', name: 'Bigger Booms', icon: '💥', max: 3, desc: '+8 explosion size', fx: (s, r) => { s.explode += 8 * r; } },
          { id: 'st_static', name: 'Static Field', icon: '🌩️', max: 1, desc: 'Blocking blasts away anyone close', fx: s => { s.shock += 1; } },
          { id: 'st_charge', name: 'Charged Shots', icon: '🔋', max: 3, desc: '+8% damage', fx: (s, r) => { s.dmg *= 1 + 0.08 * r; } },
        ],
      },
      {
        id: 'hex', name: 'Hexer', icon: '🔮', tag: 'Curses that follow you home.',
        sig: { name: 'Curse', desc: 'Hits slow by 30% and heal you 8% of damage', fx: s => { s.slow = Math.min(0.7, s.slow + 0.3); s.lifesteal += 0.08; } },
        nodes: [
          { id: 'hx_splinter', name: 'Splinter', icon: '✨', max: 2, desc: 'Bullets split into +1 on walls', fx: (s, r) => { s.split += r; } },
          { id: 'hx_haunt', name: 'Haunting', icon: '👁️', max: 3, desc: 'Bullets curve a tiny bit harder', fx: (s, r) => { s.homing += 0.02 * r; } },
          { id: 'hx_drain', name: 'Drain', icon: '🩸', max: 3, desc: 'Heal 4% more of your damage', fx: (s, r) => { s.lifesteal += 0.04 * r; } },
        ],
      },
      {
        id: 'cryo', name: 'Cryomancer', icon: '❄️', tag: 'Chill. Permanently.',
        sig: { name: 'Deep Freeze', desc: 'Hits slow by 35% and stun for 0.2s', fx: s => { s.slow = Math.min(0.7, s.slow + 0.35); s.stun += 0.2; } },
        nodes: [
          { id: 'cr_shard', name: 'Ice Shards', icon: '🧊', max: 3, desc: '+7% damage', fx: (s, r) => { s.dmg *= 1 + 0.07 * r; } },
          { id: 'cr_frost', name: 'Permafrost', icon: '🥶', max: 3, desc: 'Hits stun 0.08s longer', fx: (s, r) => { s.stun += 0.08 * r; } },
          { id: 'cr_armor', name: 'Ice Armor', icon: '🛡️', max: 3, desc: 'Take 4% less damage', fx: (s, r) => { s.armor += 0.04 * r; } },
        ],
      },
      {
        id: 'chrono', name: 'Chronomancer', icon: '⏳', tag: 'Faster than you can blink.',
        sig: { name: 'Haste', desc: 'Bullets speed up in flight; -0.5s block cooldown', fx: s => { s.accel += 0.8; s.blockCd -= 0.5; } },
        nodes: [
          { id: 'ch_quick', name: 'Quicken', icon: '⏩', max: 3, desc: '+7% fire rate', fx: (s, r) => { s.rate *= 1 - 0.07 * r; } },
          { id: 'ch_rewind', name: 'Rewind', icon: '⏪', max: 3, desc: 'Blocking heals 8 HP', fx: (s, r) => { s.blockHeal += 8 * r; } },
          { id: 'ch_skip', name: 'Time Skip', icon: '⌛', max: 1, desc: 'Blocking teleports you where you aim', fx: s => { s.blink = 1; } },
        ],
      },
    ],
  },
  {
    id: 'eng', name: 'Engineer', icon: '🔧', color: '#5ca8ff', tag: 'If it moves, upgrade it.',
    pros: ['+2 ammo', '-15% reload time'], cons: ['-10% damage', '-8% move speed'],
    base: s => { s.ammo += 2; s.reload *= 0.85; s.dmg *= 0.9; s.speed *= 0.92; },
    nodes: [
      { id: 'e_calib', name: 'Calibration', icon: '📏', max: 3, desc: '+6% damage', fx: (s, r) => { s.dmg *= 1 + 0.06 * r; } },
      { id: 'e_feed', name: 'Auto Feeder', icon: '⚙️', max: 3, desc: '-8% reload time', fx: (s, r) => { s.reload *= 1 - 0.08 * r; } },
      { id: 'e_plate', name: 'Plating', icon: '🔩', max: 3, desc: 'Take 4% less damage', fx: (s, r) => { s.armor += 0.04 * r; } },
      { id: 'e_lube', name: 'Grease', icon: '🛢️', max: 3, desc: '+5% move speed', fx: (s, r) => { s.speed *= 1 + 0.05 * r; } },
    ],
    subs: [
      {
        id: 'mech', name: 'Mechanic', icon: '🤖', tag: 'Never fights alone.',
        sig: { name: 'Buddy Bot', desc: 'A little drone circles you and shoots on its own', fx: s => { s.drone += 0.5; } },
        nodes: [
          { id: 'me_over', name: 'Overclock', icon: '⚡', max: 3, desc: 'Drone fires 20% faster', fx: (s, r) => { s.drone += 0.1 * r; } },
          { id: 'me_tune', name: 'Tune Up', icon: '🔧', max: 3, desc: '+6% fire rate', fx: (s, r) => { s.rate *= 1 - 0.06 * r; } },
          { id: 'me_spare', name: 'Spare Parts', icon: '🧰', max: 3, desc: '+2 HP per second', fx: (s, r) => { s.regen += 2 * r; } },
        ],
      },
      {
        id: 'smith', name: 'Gunsmith', icon: '🛠️', tag: 'Two triggers are better than one.',
        sig: { name: 'Burst Fire', desc: 'Every shot is a 2-round burst, -25% damage', fx: s => { s.burst += 1; s.dmg *= 0.75; } },
        nodes: [
          { id: 'sm_bore', name: 'Wide Bore', icon: '⭕', max: 3, desc: '+15% bullet size, +5% damage', fx: (s, r) => { s.bsize *= 1 + 0.15 * r; s.dmg *= 1 + 0.05 * r; } },
          { id: 'sm_mag', name: 'Drum Mag', icon: '🥁', max: 3, desc: '+1 ammo', fx: (s, r) => { s.ammo += r; } },
          { id: 'sm_pierce', name: 'AP Rounds', icon: '📌', max: 1, desc: 'Bullets pierce 1 player', fx: s => { s.pierce += 1; } },
        ],
      },
      {
        id: 'tesla', name: 'Tesla', icon: '🔌', tag: 'Shocking, really.',
        sig: { name: 'Tesla Coil', desc: 'Blocking shocks everyone close; hits stun 0.15s', fx: s => { s.shock += 1; s.stun += 0.15; } },
        nodes: [
          { id: 'te_volt', name: 'High Voltage', icon: '⚡', max: 3, desc: 'Hits stun 0.07s longer', fx: (s, r) => { s.stun += 0.07 * r; } },
          { id: 'te_cap', name: 'Capacitor', icon: '🔋', max: 3, desc: '-0.3s block cooldown', fx: (s, r) => { s.blockCd -= 0.3 * r; } },
          { id: 'te_arc', name: 'Arc Rounds', icon: '🌩️', max: 3, desc: '+10% bullet speed, +4% damage', fx: (s, r) => { s.bspeed *= 1 + 0.1 * r; s.dmg *= 1 + 0.04 * r; } },
        ],
      },
      {
        id: 'fort', name: 'Fortifier', icon: '🧱', tag: 'Builds a wall, then hides behind it.',
        sig: { name: 'Deflector', desc: 'A bubble shield eats the first hit each round; 10% less damage', fx: s => { s.bubble += 1; s.armor += 0.1; } },
        nodes: [
          { id: 'fo_layer', name: 'Double Layer', icon: '🫧', max: 1, desc: '+1 bubble shield each round', fx: s => { s.bubble += 1; } },
          { id: 'fo_mend', name: 'Repair Kit', icon: '🩹', max: 3, desc: 'Blocking heals 8 HP', fx: (s, r) => { s.blockHeal += 8 * r; } },
          { id: 'fo_hull', name: 'Hull', icon: '🛡️', max: 3, desc: '+8% HP', fx: (s, r) => { s.maxhp *= 1 + 0.08 * r; } },
        ],
      },
    ],
  },
  {
    id: 'med', name: 'Medic', icon: '🩺', color: '#ff7a9e', tag: 'Keeps going. And going.',
    pros: ['+4 HP per second', 'Blocking heals 10 HP'], cons: ['-15% damage'],
    base: s => { s.regen += 4; s.blockHeal += 10; s.dmg *= 0.85; },
    nodes: [
      { id: 'm_vital', name: 'Vitality', icon: '❤️', max: 3, desc: '+8% HP', fx: (s, r) => { s.maxhp *= 1 + 0.08 * r; } },
      { id: 'm_regen', name: 'Recovery', icon: '💚', max: 3, desc: '+2 HP per second', fx: (s, r) => { s.regen += 2 * r; } },
      { id: 'm_dose', name: 'Dosage', icon: '💉', max: 3, desc: '+6% damage', fx: (s, r) => { s.dmg *= 1 + 0.06 * r; } },
      { id: 'm_brisk', name: 'Bedside Hustle', icon: '👟', max: 3, desc: '+5% move speed', fx: (s, r) => { s.speed *= 1 + 0.05 * r; } },
    ],
    subs: [
      {
        id: 'field', name: 'Field Medic', icon: '⛑️', tag: 'Walk it off.',
        sig: { name: 'Triage', desc: '+8 HP per second', fx: s => { s.regen += 8; } },
        nodes: [
          { id: 'fi_kit', name: 'First Aid', icon: '🩹', max: 3, desc: 'Blocking heals 10 HP', fx: (s, r) => { s.blockHeal += 10 * r; } },
          { id: 'fi_tough', name: 'Tough Love', icon: '🫀', max: 3, desc: 'Take 4% less damage', fx: (s, r) => { s.armor += 0.04 * r; } },
          { id: 'fi_adren', name: 'Epinephrine', icon: '💓', max: 3, desc: 'Up to +15% speed when hurt', fx: (s, r) => { s.adren += 0.15 * r; } },
        ],
      },
      {
        id: 'plague', name: 'Plague Doctor', icon: '🐦‍⬛', tag: 'The cure is worse.',
        sig: { name: 'Miasma', desc: 'Hits poison for 50% extra damage and slow by 15%', fx: s => { s.poison += 0.5; s.slow = Math.min(0.7, s.slow + 0.15); } },
        nodes: [
          { id: 'pl_vial', name: 'Vile Vial', icon: '🧪', max: 3, desc: '+20% poison damage', fx: (s, r) => { s.poison += 0.2 * r; } },
          { id: 'pl_spread', name: 'Contagion', icon: '✨', max: 2, desc: 'Bullets split into +1 on walls', fx: (s, r) => { s.split += r; } },
          { id: 'pl_mask', name: 'Beak Mask', icon: '😷', max: 3, desc: '+8% HP', fx: (s, r) => { s.maxhp *= 1 + 0.08 * r; } },
        ],
      },
      {
        id: 'hemo', name: 'Hemomancer', icon: '🩸', tag: 'Your blood, my business.',
        sig: { name: 'Transfusion', desc: 'Heal 25% of damage dealt; knockouts heal 30 HP', fx: s => { s.lifesteal += 0.25; s.killHeal += 30; } },
        nodes: [
          { id: 'he_draw', name: 'Blood Draw', icon: '💉', max: 3, desc: 'Heal 8% more of your damage', fx: (s, r) => { s.lifesteal += 0.08 * r; } },
          { id: 'he_feast', name: 'Feast', icon: '🍷', max: 3, desc: 'Knockouts heal 20 more HP', fx: (s, r) => { s.killHeal += 20 * r; } },
          { id: 'he_thirst', name: 'Thirst', icon: '😈', max: 3, desc: 'Up to +12% damage when hurt', fx: (s, r) => { s.rage += 0.12 * r; } },
        ],
      },
      {
        id: 'angel', name: 'Guardian Angel', icon: '😇', tag: 'Not today.',
        sig: { name: 'Second Chance', desc: 'Come back once per round at 50% HP', fx: s => { s.revives += 1; } },
        nodes: [
          { id: 'an_wing', name: 'Light Wings', icon: '🪶', max: 3, desc: '-8% gravity', fx: (s, r) => { s.pgrav *= 1 - 0.08 * r; } },
          { id: 'an_grace', name: 'Grace', icon: '🫧', max: 1, desc: 'A bubble shield eats the first hit each round', fx: s => { s.bubble += 1; } },
          { id: 'an_halo', name: 'Halo', icon: '✨', max: 2, desc: '+1.5 HP per second', fx: (s, r) => { s.regen += 1.5 * r; } },
        ],
      },
    ],
  },
  {
    id: 'nin', name: 'Ninja', icon: '🥷', color: '#ff4fd8', tag: 'Gone before you aim.',
    pros: ['+10% move speed', 'Blocking dashes you where you aim', 'Smaller target'], cons: ['-25% HP'],
    base: s => { s.speed *= 1.1; s.dash = Math.max(s.dash, 800); s.size *= 0.9; s.maxhp *= 0.75; },
    nodes: [
      { id: 'n_swift', name: 'Swift', icon: '💨', max: 3, desc: '+5% move speed', fx: (s, r) => { s.speed *= 1 + 0.05 * r; } },
      { id: 'n_blade', name: 'Sharp Edge', icon: '🗡️', max: 3, desc: '+7% damage', fx: (s, r) => { s.dmg *= 1 + 0.07 * r; } },
      { id: 'n_reflex', name: 'Reflex', icon: '⏱️', max: 3, desc: '-0.25s block cooldown', fx: (s, r) => { s.blockCd -= 0.25 * r; } },
      { id: 'n_leap', name: 'Leap', icon: '🦘', max: 3, desc: '+6% jump height', fx: (s, r) => { s.jump *= 1 + 0.06 * r; } },
    ],
    subs: [
      {
        id: 'shadow', name: 'Shadow', icon: '🌑', tag: 'You never saw a thing.',
        sig: { name: 'Smoke Bomb', desc: '15% chance to dodge bullets', fx: s => { s.dodge += 0.15; } },
        nodes: [
          { id: 'sd_mist', name: 'Mist', icon: '🌫️', max: 3, desc: '+4% dodge chance', fx: (s, r) => { s.dodge += 0.04 * r; } },
          { id: 'sd_back', name: 'Backstab', icon: '🔪', max: 3, desc: '+15% damage to enemies under 35% HP', fx: (s, r) => { s.execute += 0.15 * r; } },
          { id: 'sd_fade', name: 'Vanishing Act', icon: '🌀', max: 1, desc: 'Blocking teleports instead of dashing', fx: s => { s.blink = 1; } },
        ],
      },
      {
        id: 'shuri', name: 'Shuriken', icon: '✴️', tag: 'Throw everything.',
        sig: { name: 'Star Storm', desc: '+2 bullets per shot that curve as they fly, -42% damage', fx: s => { s.shots += 2; s.wave += 0.4; s.dmg *= 0.58; } },
        nodes: [
          { id: 'su_edge', name: 'Honed', icon: '🔪', max: 3, desc: '+7% damage', fx: (s, r) => { s.dmg *= 1 + 0.07 * r; } },
          { id: 'su_spin', name: 'Spin', icon: '🌀', max: 1, desc: '+1 bullet bounce', fx: (s, r) => { s.bounces += r; } },
          { id: 'su_pouch', name: 'Pouch', icon: '👝', max: 3, desc: '+1 ammo', fx: (s, r) => { s.ammo += r; } },
        ],
      },
      {
        id: 'ronin', name: 'Ronin', icon: '⚔️', tag: 'One cut.',
        sig: { name: 'Iaido', desc: '15% crit chance and +30% damage to enemies under 35% HP', fx: s => { s.crit += 0.15; s.execute += 0.3; } },
        nodes: [
          { id: 'ro_focus', name: 'Focus', icon: '🎯', max: 3, desc: '+6% crit chance', fx: (s, r) => { s.crit += 0.06 * r; } },
          { id: 'ro_draw', name: 'First Strike', icon: '🎬', max: 3, desc: 'First shot of a full mag +20% damage', fx: (s, r) => { s.firstDmg += 0.2 * r; } },
          { id: 'ro_resolve', name: 'Resolve', icon: '🧘', max: 3, desc: '+8% HP', fx: (s, r) => { s.maxhp *= 1 + 0.08 * r; } },
        ],
      },
      {
        id: 'wind', name: 'Wind Walker', icon: '🍃', tag: 'Rides the breeze.',
        sig: { name: 'Gale', desc: '+1 air jump, +20% damage in the air, -15% gravity', fx: s => { s.airJumps += 1; s.airDmg += 0.2; s.pgrav *= 0.85; } },
        nodes: [
          { id: 'wi_gust', name: 'Gust', icon: '🌬️', max: 3, desc: '+10% damage in the air', fx: (s, r) => { s.airDmg += 0.1 * r; } },
          { id: 'wi_cloud', name: 'Cloud Step', icon: '☁️', max: 1, desc: '+1 air jump', fx: s => { s.airJumps += 1; } },
          { id: 'wi_tail', name: 'Tailwind', icon: '🍃', max: 3, desc: '+12% bullet speed', fx: (s, r) => { s.bspeed *= 1 + 0.12 * r; } },
        ],
      },
    ],
  },
  {
    id: 'gre', name: 'Grenadier', icon: '💣', color: '#9be15d', tag: 'Subtlety is overrated.',
    pros: ['Bullets explode', '+10% damage', '+20% knockback'], cons: ['-20% fire rate', 'Bullets drop more'],
    base: s => { s.explode += 30; s.dmg *= 1.1; s.knock *= 1.2; s.rate *= 1.2; s.bgrav *= 1.6; },
    nodes: [
      { id: 'r_payload', name: 'Payload', icon: '🧨', max: 3, desc: '+6 explosion size', fx: (s, r) => { s.explode += 6 * r; } },
      { id: 'r_powder', name: 'Black Powder', icon: '⚫', max: 3, desc: '+6% damage', fx: (s, r) => { s.dmg *= 1 + 0.06 * r; } },
      { id: 'r_vest', name: 'Blast Vest', icon: '🦺', max: 3, desc: '+8% HP', fx: (s, r) => { s.maxhp *= 1 + 0.08 * r; } },
      { id: 'r_lob', name: 'Long Lob', icon: '🏈', max: 3, desc: '+12% bullet speed', fx: (s, r) => { s.bspeed *= 1 + 0.12 * r; } },
    ],
    subs: [
      {
        id: 'bomb', name: 'Bombardier', icon: '💥', tag: 'Bigger. Always bigger.',
        sig: { name: 'Big Bang', desc: '+25 explosion size', fx: s => { s.explode += 25; } },
        nodes: [
          { id: 'bm_mega', name: 'Megaton', icon: '☢️', max: 3, desc: '+8 explosion size', fx: (s, r) => { s.explode += 8 * r; } },
          { id: 'bm_fuse', name: 'Short Fuse', icon: '⏱️', max: 3, desc: '-10% reload time', fx: (s, r) => { s.reload *= 1 - 0.1 * r; } },
          { id: 'bm_shell', name: 'Heavy Shell', icon: '🪨', max: 3, desc: '+20% knockback', fx: (s, r) => { s.knock *= 1 + 0.2 * r; } },
        ],
      },
      {
        id: 'clust', name: 'Cluster', icon: '🎇', tag: 'One becomes many.',
        sig: { name: 'Shrapnel', desc: 'Bullets split into 2 on walls', fx: s => { s.split += 2; } },
        nodes: [
          { id: 'cl_more', name: 'More Pieces', icon: '✨', max: 2, desc: 'Bullets split into +1 on walls', fx: (s, r) => { s.split += r; } },
          { id: 'cl_bounce', name: 'Skip', icon: '🏀', max: 2, desc: '+1 bullet bounce', fx: (s, r) => { s.bounces += r; } },
          { id: 'cl_frag', name: 'Frag', icon: '🔩', max: 3, desc: '+6% damage', fx: (s, r) => { s.dmg *= 1 + 0.06 * r; } },
        ],
      },
      {
        id: 'rocket', name: 'Rocketeer', icon: '🚀', tag: 'Up, up and kaboom.',
        sig: { name: 'Liftoff', desc: 'Bullets speed up in flight; shooting launches you', fx: s => { s.accel += 1; s.recoil += 2; s.bgrav *= 0.4; } },
        nodes: [
          { id: 'rk_thrust', name: 'Thrust', icon: '🔥', max: 3, desc: 'Bullets speed up 20% more', fx: (s, r) => { s.accel += 0.2 * r; } },
          { id: 'rk_pack', name: 'Jet Pack', icon: '🎒', max: 2, desc: '+1 air jump', fx: (s, r) => { s.airJumps += r; } },
          { id: 'rk_air', name: 'Air Strike', icon: '✈️', max: 3, desc: '+10% damage in the air', fx: (s, r) => { s.airDmg += 0.1 * r; } },
        ],
      },
      {
        id: 'demo', name: 'Demolisher', icon: '🏗️', tag: 'Knocks it all down.',
        sig: { name: 'Wrecking Ball', desc: 'Huge knockback, hits stun 0.25s, fatter bullets', fx: s => { s.knock *= 1.6; s.stun += 0.25; s.bsize *= 1.4; } },
        nodes: [
          { id: 'dm_ram', name: 'Bulldozer', icon: '🚜', max: 3, desc: 'Ramming deals 10 damage', fx: (s, r) => { s.ram += 10 * r; } },
          { id: 'dm_hard', name: 'Hard Hat', icon: '⛑️', max: 3, desc: 'Take 4% less damage', fx: (s, r) => { s.armor += 0.04 * r; } },
          { id: 'dm_quake', name: 'Quake', icon: '🌋', max: 1, desc: 'Blocking shakes everyone close away', fx: s => { s.shock += 1; } },
        ],
      },
    ],
  },
];
// Four more subclasses for every class (eight each). look: the accessory that shows it on your scrapper
// (k = kind, c = colour), drawn by drawSubLook in game.js.
const slowBy = (s, v) => { s.slow = Math.min(0.7, s.slow + v); };
const MORE_SUBS = {
  gun: [
    { id: 'duel', name: 'Duelist', icon: '🤺', tag: 'First to draw, last to fall.', look: { k: 'cape', c: '#c0283a' },
      sig: { name: 'Duel Stance', desc: 'First shot of a full magazine +35% damage; blocks last 20% longer', fx: s => { s.firstDmg += 0.35; s.blockDur *= 1.2; } },
      nodes: [
        { id: 'du_riposte', name: 'Riposte', icon: '🗡️', max: 3, desc: '+5% damage', fx: (s, r) => { s.dmg *= 1 + 0.05 * r; } },
        { id: 'du_feint', name: 'Feint', icon: '💨', max: 3, desc: '+4% dodge', fx: (s, r) => { s.dodge += 0.04 * r; } },
        { id: 'du_lunge', name: 'Lunge', icon: '🏃', max: 1, desc: 'Blocking dashes you where you aim', fx: s => { s.dash = Math.max(s.dash, 700); s.blockCd += 0.3; } },
      ] },
    { id: 'outlaw', name: 'Outlaw', icon: '🏴', tag: 'Wanted, dead or alive.', look: { k: 'patch', c: '#1a1420' },
      sig: { name: 'Dirty Rounds', desc: 'Hits poison', fx: s => { s.poison += 0.3; } },
      nodes: [
        { id: 'ou_rust', name: 'Rusty Lead', icon: '☠️', max: 3, desc: '+10% poison', fx: (s, r) => { s.poison += 0.1 * r; } },
        { id: 'ou_run', name: 'On the Run', icon: '🐎', max: 3, desc: '+5% move speed', fx: (s, r) => { s.speed *= 1 + 0.05 * r; } },
        { id: 'ou_loot', name: 'Loot', icon: '💰', max: 2, desc: 'Heal 10 HP per knockout', fx: (s, r) => { s.killHeal += 10 * r; } },
      ] },
    { id: 'gatl', name: 'Gatling', icon: '🔫', tag: 'More bullets, less aiming.', look: { k: 'pads', c: '#8a5a2e' },
      sig: { name: 'Spin Up', desc: '+2 ammo, +15% fire rate, -15% damage, wider spread', fx: s => { s.ammo += 2; s.rate *= 0.85; s.dmg *= 0.85; s.spread += 0.04; } },
      nodes: [
        { id: 'ga_belt', name: 'Ammo Belt', icon: '🎗️', max: 3, desc: '+1 ammo', fx: (s, r) => { s.ammo += r; } },
        { id: 'ga_barrel', name: 'Hot Barrel', icon: '🔥', max: 3, desc: '+5% fire rate', fx: (s, r) => { s.rate *= 1 - 0.05 * r; } },
        { id: 'ga_brace', name: 'Brace', icon: '🦵', max: 2, desc: '+6% HP', fx: (s, r) => { s.maxhp *= 1 + 0.06 * r; } },
      ] },
    { id: 'ranger', name: 'Ranger', icon: '🏹', tag: 'Patience is a weapon.', look: { k: 'visor', c: '#4a8a3a' },
      sig: { name: 'Long Shot', desc: 'Bullets fly 40% faster and drop half as much', fx: s => { s.bspeed *= 1.4; s.bgrav *= 0.5; } },
      nodes: [
        { id: 'ra_scope', name: 'Scope', icon: '🔭', max: 3, desc: '+5% crit chance', fx: (s, r) => { s.crit += 0.05 * r; } },
        { id: 'ra_wind', name: 'Windage', icon: '🍃', max: 3, desc: '+8% bullet speed', fx: (s, r) => { s.bspeed *= 1 + 0.08 * r; } },
        { id: 'ra_camo', name: 'Camo', icon: '🌿', max: 3, desc: '+4% dodge', fx: (s, r) => { s.dodge += 0.04 * r; } },
      ] },
  ],
  bru: [
    { id: 'titan', name: 'Titan', icon: '🗿', tag: 'Big. Bigger. Biggest.', look: { k: 'crown', c: '#9aa3b5' },
      sig: { name: 'Colossus', desc: '+30% HP; bigger and 8% slower', fx: s => { s.maxhp *= 1.3; s.size *= 1.15; s.speed *= 0.92; } },
      nodes: [
        { id: 'ti_bulk', name: 'Bulk', icon: '🍖', max: 3, desc: '+6% HP', fx: (s, r) => { s.maxhp *= 1 + 0.06 * r; } },
        { id: 'ti_stomp', name: 'Stomp', icon: '🦶', max: 3, desc: 'Ramming deals 6 damage', fx: (s, r) => { s.ram += 8 * r; } },
        { id: 'ti_stone', name: 'Stoneskin', icon: '🪨', max: 3, desc: 'Take 3% less damage', fx: (s, r) => { s.armor += 0.03 * r; } },
      ] },
    { id: 'vik', name: 'Viking', icon: '⚔️', tag: 'Glory in battle.', look: { k: 'horns', c: '#f3ead8' },
      sig: { name: 'Battle Cry', desc: 'Every knockout heals 15 HP; +10% damage', fx: s => { s.killHeal += 15; s.dmg *= 1.1; } },
      nodes: [
        { id: 'vk_axe', name: 'Axe Throw', icon: '🪓', max: 3, desc: '+6% damage', fx: (s, r) => { s.dmg *= 1 + 0.06 * r; } },
        { id: 'vk_mead', name: 'Mead', icon: '🍺', max: 3, desc: '+0.5 HP per second', fx: (s, r) => { s.regen += 0.5 * r; } },
        { id: 'vk_shield', name: 'Round Shield', icon: '🛡️', max: 2, desc: '-0.3s block cooldown', fx: (s, r) => { s.blockCd -= 0.3 * r; } },
      ] },
    { id: 'wrest', name: 'Wrestler', icon: '🤼', tag: 'Grab, slam, repeat.', look: { k: 'mohawk', c: '#ffd23f' },
      sig: { name: 'Body Slam', desc: 'Ramming deals 13 damage; +30% knockback', fx: s => { s.ram += 18; s.knock *= 1.3; } },
      nodes: [
        { id: 'wr_grip', name: 'Iron Grip', icon: '✊', max: 3, desc: '+15% knockback', fx: (s, r) => { s.knock *= 1 + 0.15 * r; } },
        { id: 'wr_suplex', name: 'Suplex', icon: '🤸', max: 2, desc: 'Hits stun for 0.1s', fx: (s, r) => { s.stun += 0.1 * r; } },
        { id: 'wr_tough', name: 'Tough', icon: '💪', max: 3, desc: '+5% HP', fx: (s, r) => { s.maxhp *= 1 + 0.05 * r; } },
      ] },
    { id: 'warlord', name: 'Warlord', icon: '🚩', tag: 'Lead from the front.', look: { k: 'cape', c: '#6c48c9' },
      sig: { name: 'Rally', desc: '+1 HP per second; blocking heals 5 HP', fx: s => { s.regen += 1; s.blockHeal += 5; } },
      nodes: [
        { id: 'wl_banner', name: 'Banner', icon: '🚩', max: 3, desc: '+5% damage', fx: (s, r) => { s.dmg *= 1 + 0.05 * r; } },
        { id: 'wl_drums', name: 'War Drums', icon: '🥁', max: 3, desc: '+5% fire rate', fx: (s, r) => { s.rate *= 1 - 0.05 * r; } },
        { id: 'wl_plate', name: 'Plate', icon: '🔰', max: 2, desc: 'Take 4% less damage', fx: (s, r) => { s.armor += 0.04 * r; } },
      ] },
  ],
  tri: [
    { id: 'illus', name: 'Illusionist', icon: '🎩', tag: 'Now you see me.', look: { k: 'sash', c: '#e8413c' },
      sig: { name: 'Smoke & Mirrors', desc: '+12% dodge; blocking teleports you where you aim', fx: s => { s.dodge += 0.12; s.blink = 1; s.blockCd += 0.5; } },
      nodes: [
        { id: 'il_misdir', name: 'Misdirection', icon: '🪄', max: 3, desc: '+4% dodge', fx: (s, r) => { s.dodge += 0.04 * r; } },
        { id: 'il_card', name: 'Card Trick', icon: '🃏', max: 3, desc: '+6% crit chance', fx: (s, r) => { s.crit += 0.06 * r; } },
        { id: 'il_vanish', name: 'Vanish', icon: '💨', max: 3, desc: '-0.25s block cooldown', fx: (s, r) => { s.blockCd -= 0.25 * r; } },
      ] },
    { id: 'jest', name: 'Jester', icon: '🤡', tag: 'Chaos is a ladder.', look: { k: 'horns', c: '#ff4fd8' },
      sig: { name: 'Pratfall', desc: 'Bullets snake as they fly and bounce once more', fx: s => { s.wave += 0.6; s.bounces += 1; } },
      nodes: [
        { id: 'je_bells', name: 'Bells', icon: '🔔', max: 3, desc: '+5% damage', fx: (s, r) => { s.dmg *= 1 + 0.05 * r; } },
        { id: 'je_juggle', name: 'Juggle', icon: '🤹', max: 2, desc: '+1 ammo', fx: (s, r) => { s.ammo += r; } },
        { id: 'je_tumble', name: 'Tumble', icon: '🤸', max: 2, desc: '+1 air jump', fx: (s, r) => { s.airJumps += r; } },
      ] },
    { id: 'thief', name: 'Thief', icon: '🦝', tag: "What's yours is mine.", look: { k: 'ears', c: '#5a5a6a' },
      sig: { name: 'Pickpocket', desc: 'Heal 12% of the damage you deal and 15 HP per knockout', fx: s => { s.lifesteal += 0.12; s.killHeal += 15; } },
      nodes: [
        { id: 'tf_quick', name: 'Quick Hands', icon: '✋', max: 3, desc: '-8% reload time', fx: (s, r) => { s.reload *= 1 - 0.08 * r; } },
        { id: 'tf_sneak', name: 'Sneak', icon: '👣', max: 3, desc: '+5% move speed', fx: (s, r) => { s.speed *= 1 + 0.05 * r; } },
        { id: 'tf_stash', name: 'Stash', icon: '👝', max: 2, desc: '+1 ammo', fx: (s, r) => { s.ammo += r; } },
      ] },
    { id: 'puppet', name: 'Puppeteer', icon: '🪆', tag: 'Pull the strings.', look: { k: 'antenna', c: '#ff7a9e' },
      sig: { name: 'Strings', desc: 'Bullets curve toward enemies; hits slow by 20%', fx: s => { s.homing += 0.35; slowBy(s, 0.2); } },
      nodes: [
        { id: 'pu_tug', name: 'Tug', icon: '🧵', max: 3, desc: 'Bullets curve harder', fx: (s, r) => { s.homing += 0.15 * r; } },
        { id: 'pu_bind', name: 'Bind', icon: '🪢', max: 2, desc: 'Hits stun for 0.1s', fx: (s, r) => { s.stun += 0.1 * r; } },
        { id: 'pu_dance', name: 'Dance', icon: '💃', max: 3, desc: '+4% dodge', fx: (s, r) => { s.dodge += 0.04 * r; } },
      ] },
  ],
  arc: [
    { id: 'pyro', name: 'Pyromancer', icon: '🔥', tag: 'Everything burns.', look: { k: 'flame', c: '#ff8a3d' },
      sig: { name: 'Ignite', desc: 'Hits set enemies on fire; +5% damage', fx: s => { s.poison += 0.4; s.dmg *= 1.05; } },
      nodes: [
        { id: 'py_heat', name: 'Heat', icon: '🌡️', max: 3, desc: '+10% burn', fx: (s, r) => { s.poison += 0.1 * r; } },
        { id: 'py_flare', name: 'Flare', icon: '🎆', max: 3, desc: '+8% bullet speed', fx: (s, r) => { s.bspeed *= 1 + 0.08 * r; } },
        { id: 'py_ember', name: 'Ember Skin', icon: '🧯', max: 2, desc: 'Anyone who shoots you takes 5 damage', fx: (s, r) => { s.thorns += 5 * r; } },
      ] },
    { id: 'void', name: 'Voidcaller', icon: '🌑', tag: 'Stare back.', look: { k: 'aura', c: '#6c48c9' },
      sig: { name: 'Event Horizon', desc: 'Bullets pass through walls (each wall halves their damage); -10% damage', fx: s => { s.ghost = 1; s.dmg *= 0.9; } },
      nodes: [
        { id: 'vo_pull', name: 'Pull', icon: '🕳️', max: 3, desc: 'Bullets curve a little harder', fx: (s, r) => { s.homing += 0.05 * r; } },
        { id: 'vo_null', name: 'Null', icon: '🌀', max: 3, desc: '+6% damage', fx: (s, r) => { s.dmg *= 1 + 0.06 * r; } },
        { id: 'vo_phase', name: 'Phase', icon: '👁️', max: 3, desc: '+4% dodge', fx: (s, r) => { s.dodge += 0.04 * r; } },
      ] },
    { id: 'rune', name: 'Runesmith', icon: '🪨', tag: 'Carved in stone.', look: { k: 'halo', c: '#ffd23f' },
      sig: { name: 'Ward Rune', desc: 'A bubble shield eats the first hit each round; +10% HP', fx: s => { s.bubble += 1; s.maxhp *= 1.1; } },
      nodes: [
        { id: 'ru_ward', name: 'Ward', icon: '🔰', max: 3, desc: 'Take 3% less damage', fx: (s, r) => { s.armor += 0.03 * r; } },
        { id: 'ru_etch', name: 'Etch', icon: '✍️', max: 3, desc: '+6% damage', fx: (s, r) => { s.dmg *= 1 + 0.06 * r; } },
        { id: 'ru_glyph', name: 'Glyph', icon: '🔆', max: 2, desc: 'Blocking heals 8 HP', fx: (s, r) => { s.blockHeal += 8 * r; } },
      ] },
    { id: 'star', name: 'Starcaller', icon: '🌠', tag: 'Wish upon a bullet.', look: { k: 'crown', c: '#ffe680' },
      sig: { name: 'Shooting Stars', desc: 'Bullets grow as they fly and pierce one player; -10% fire rate', fx: s => { s.grow += 12; s.pierce += 1; s.rate *= 1.1; } },
      nodes: [
        { id: 'sr_comet', name: 'Comet', icon: '☄️', max: 3, desc: '+8% bullet speed', fx: (s, r) => { s.bspeed *= 1 + 0.08 * r; } },
        { id: 'sr_twinkle', name: 'Twinkle', icon: '✨', max: 3, desc: '+5% crit chance', fx: (s, r) => { s.crit += 0.05 * r; } },
        { id: 'sr_orbit', name: 'Orbit', icon: '🪐', max: 2, desc: '+1 bullet bounce', fx: (s, r) => { s.bounces += r; } },
      ] },
  ],
  eng: [
    { id: 'laser', name: 'Laser Tech', icon: '🔦', tag: 'Precision engineering.', look: { k: 'visor', c: '#ff4d4d' },
      sig: { name: 'Focused Beam', desc: 'Bullets 50% faster and pierce one player; -1 ammo', fx: s => { s.bspeed *= 1.5; s.pierce += 1; s.ammo -= 1; } },
      nodes: [
        { id: 'la_lens', name: 'Lens', icon: '🔍', max: 3, desc: '+6% damage', fx: (s, r) => { s.dmg *= 1 + 0.06 * r; } },
        { id: 'la_cool', name: 'Coolant', icon: '❄️', max: 3, desc: '-8% reload time', fx: (s, r) => { s.reload *= 1 - 0.08 * r; } },
        { id: 'la_cal', name: 'Calibrate', icon: '🎯', max: 3, desc: '+5% crit chance', fx: (s, r) => { s.crit += 0.05 * r; } },
      ] },
    { id: 'magn', name: 'Magneteer', icon: '🧲', tag: 'Opposites attract.', look: { k: 'antenna', c: '#e8413c' },
      sig: { name: 'Magnet', desc: 'Bullets curve toward enemies; blocking pushes away anyone close', fx: s => { s.homing += 0.4; s.shock += 1; s.blockCd += 0.5; } },
      nodes: [
        { id: 'mg_field', name: 'Field', icon: '🧲', max: 3, desc: 'Bullets curve harder', fx: (s, r) => { s.homing += 0.15 * r; } },
        { id: 'mg_plate', name: 'Plating', icon: '🔩', max: 3, desc: 'Take 3% less damage', fx: (s, r) => { s.armor += 0.03 * r; } },
        { id: 'mg_coil', name: 'Coil', icon: '🌀', max: 3, desc: '+5% fire rate', fx: (s, r) => { s.rate *= 1 - 0.05 * r; } },
      ] },
    { id: 'scrap', name: 'Scrapper', icon: '🔧', tag: "One bot's trash...", look: { k: 'pads', c: '#9aa3b5' },
      sig: { name: 'Salvage', desc: 'Knockouts heal 25 HP; blocking reloads your gun', fx: s => { s.killHeal += 25; s.refill = 1; s.blockCd += 0.4; } },
      nodes: [
        { id: 'sc_weld', name: 'Weld', icon: '🔥', max: 3, desc: '+2 HP per second', fx: (s, r) => { s.regen += 2 * r; } },
        { id: 'sc_bolt', name: 'Bolts', icon: '🔩', max: 3, desc: '+5% damage', fx: (s, r) => { s.dmg *= 1 + 0.05 * r; } },
        { id: 'sc_junk', name: 'Junk Armor', icon: '🗑️', max: 2, desc: '+8% HP', fx: (s, r) => { s.maxhp *= 1 + 0.08 * r; } },
      ] },
    { id: 'chem', name: 'Chemist', icon: '⚗️', tag: 'Mix, shake, throw.', look: { k: 'flame', c: '#8dff5a' },
      sig: { name: 'Volatile', desc: 'Bullets burst into small poison clouds; -10% fire rate', fx: s => { s.explode += 25; s.poison += 0.2; s.rate *= 1.1; } },
      nodes: [
        { id: 'ch_mix', name: 'Mix', icon: '🧪', max: 3, desc: '+8% poison', fx: (s, r) => { s.poison += 0.08 * r; } },
        { id: 'ch_flask', name: 'Flask', icon: '🫙', max: 2, desc: '+1 ammo', fx: (s, r) => { s.ammo += r; } },
        { id: 'ch_fume', name: 'Fumes', icon: '💨', max: 3, desc: '+5 explosion size', fx: (s, r) => { s.explode += 5 * r; } },
      ] },
  ],
  med: [
    { id: 'surg', name: 'Surgeon', icon: '🔪', tag: 'Precise cuts.', look: { k: 'visor', c: '#5ca8ff' },
      sig: { name: 'Scalpel', desc: '+15% crit chance; +15% damage to enemies under 35% HP', fx: s => { s.crit += 0.15; s.execute += 0.15; } },
      nodes: [
        { id: 'sg_steady', name: 'Steady Hands', icon: '✋', max: 3, desc: '+5% damage', fx: (s, r) => { s.dmg *= 1 + 0.05 * r; } },
        { id: 'sg_suture', name: 'Suture', icon: '🧵', max: 3, desc: '+2 HP per second', fx: (s, r) => { s.regen += 2 * r; } },
        { id: 'sg_mask', name: 'Mask', icon: '😷', max: 2, desc: '+4% dodge', fx: (s, r) => { s.dodge += 0.04 * r; } },
      ] },
    { id: 'herb', name: 'Herbalist', icon: '🌿', tag: 'Nature heals.', look: { k: 'crown', c: '#4a8a3a' },
      sig: { name: 'Bloom', desc: '+6 HP per second; -10% damage', fx: s => { s.regen += 6; s.dmg *= 0.9; } },
      nodes: [
        { id: 'hb_root', name: 'Roots', icon: '🌱', max: 3, desc: '+5% HP', fx: (s, r) => { s.maxhp *= 1 + 0.05 * r; } },
        { id: 'hb_thorn', name: 'Bramble', icon: '🌹', max: 3, desc: 'Anyone who shoots you takes 4 damage', fx: (s, r) => { s.thorns += 4 * r; } },
        { id: 'hb_tea', name: 'Tea', icon: '🍵', max: 2, desc: 'Blocking heals 8 HP', fx: (s, r) => { s.blockHeal += 8 * r; } },
      ] },
    { id: 'pharm', name: 'Pharmacist', icon: '💊', tag: 'Take two of these.', look: { k: 'sash', c: '#ffffff' },
      sig: { name: 'Adrenaline Shot', desc: 'Up to +40% speed when hurt; blocking heals 12 HP', fx: s => { s.adren += 0.4; s.blockHeal += 12; } },
      nodes: [
        { id: 'pm_dose', name: 'Dose', icon: '💉', max: 3, desc: '+5% fire rate', fx: (s, r) => { s.rate *= 1 - 0.05 * r; } },
        { id: 'pm_pill', name: 'Pills', icon: '💊', max: 3, desc: '+5% HP', fx: (s, r) => { s.maxhp *= 1 + 0.05 * r; } },
        { id: 'pm_rush', name: 'Rush', icon: '⚡', max: 3, desc: 'Up to +10% speed when hurt', fx: (s, r) => { s.adren += 0.1 * r; } },
      ] },
    { id: 'necro', name: 'Necromancer', icon: '💀', tag: 'Death is a revolving door.', look: { k: 'horns', c: '#2a2440' },
      sig: { name: 'Soul Harvest', desc: 'Knockouts heal 40 HP; heal 10% of the damage you deal', fx: s => { s.killHeal += 40; s.lifesteal += 0.1; } },
      nodes: [
        { id: 'ne_bone', name: 'Bone Armor', icon: '🦴', max: 3, desc: 'Take 3% less damage', fx: (s, r) => { s.armor += 0.03 * r; } },
        { id: 'ne_curse', name: 'Curse', icon: '🕯️', max: 3, desc: 'Hits poison: +8%', fx: (s, r) => { s.poison += 0.08 * r; } },
        { id: 'ne_dread', name: 'Dread', icon: '👻', max: 2, desc: 'Hits slow by 10%', fx: (s, r) => { slowBy(s, 0.1 * r); } },
      ] },
  ],
  nin: [
    { id: 'assn', name: 'Assassin', icon: '🗡️', tag: 'One cut.', look: { k: 'scarf', c: '#ff3d5a' },
      sig: { name: 'Mark for Death', desc: '+40% damage to enemies under 35% HP; first shot +25%', fx: s => { s.execute += 0.4; s.firstDmg += 0.25; } },
      nodes: [
        { id: 'as_venom', name: 'Venom Blade', icon: '🐍', max: 3, desc: 'Hits poison: +10%', fx: (s, r) => { s.poison += 0.1 * r; } },
        { id: 'as_quiet', name: 'Silent Step', icon: '👣', max: 3, desc: '+4% dodge', fx: (s, r) => { s.dodge += 0.04 * r; } },
        { id: 'as_edge', name: 'Edge', icon: '🔪', max: 3, desc: '+5% crit chance', fx: (s, r) => { s.crit += 0.05 * r; } },
      ] },
    { id: 'monk', name: 'Monk', icon: '🧘', tag: 'Still water runs deep.', look: { k: 'aura', c: '#ffe680' },
      sig: { name: 'Inner Peace', desc: '+4 HP per second; blocks last 30% longer', fx: s => { s.regen += 4; s.blockDur *= 1.3; } },
      nodes: [
        { id: 'mk_palm', name: 'Palm Strike', icon: '🖐️', max: 3, desc: '+15% knockback', fx: (s, r) => { s.knock *= 1 + 0.15 * r; } },
        { id: 'mk_breath', name: 'Breath', icon: '🌬️', max: 3, desc: '-0.2s block cooldown', fx: (s, r) => { s.blockCd -= 0.2 * r; } },
        { id: 'mk_chi', name: 'Chi', icon: '☯️', max: 2, desc: '+8% HP', fx: (s, r) => { s.maxhp *= 1 + 0.08 * r; } },
      ] },
    { id: 'oni', name: 'Oni', icon: '👹', tag: 'Wrath behind a mask.', look: { k: 'horns', c: '#d8203a' },
      sig: { name: 'Demon Rage', desc: 'Up to +40% damage when hurt; +15% HP', fx: s => { s.rage += 0.4; s.maxhp *= 1.15; } },
      nodes: [
        { id: 'on_horn', name: 'Gore', icon: '🐂', max: 3, desc: 'Ramming deals 6 damage', fx: (s, r) => { s.ram += 6 * r; } },
        { id: 'on_fury', name: 'Fury', icon: '💢', max: 3, desc: '+5% fire rate', fx: (s, r) => { s.rate *= 1 - 0.05 * r; } },
        { id: 'on_hide', name: 'Hide', icon: '🛡️', max: 2, desc: 'Take 4% less damage', fx: (s, r) => { s.armor += 0.04 * r; } },
      ] },
    { id: 'smoke', name: 'Smoke Bomb', icon: '💨', tag: 'Gone in a puff.', look: { k: 'tail', c: '#8a84a0' },
      sig: { name: 'Smokescreen', desc: 'Blocking teleports you where you aim; +8% dodge', fx: s => { s.blink = 1; s.dodge += 0.08; s.blockCd += 0.5; } },
      nodes: [
        { id: 'sm_cloud', name: 'Cloud', icon: '☁️', max: 3, desc: '-0.25s block cooldown', fx: (s, r) => { s.blockCd -= 0.25 * r; } },
        { id: 'sm_dart', name: 'Darts', icon: '🎯', max: 2, desc: '+1 ammo', fx: (s, r) => { s.ammo += r; } },
        { id: 'sm_trip', name: 'Caltrops', icon: '📌', max: 3, desc: 'Hits slow by 8%', fx: (s, r) => { slowBy(s, 0.08 * r); } },
      ] },
  ],
  gre: [
    { id: 'mortar', name: 'Mortar', icon: '🎯', tag: 'Lob it over.', look: { k: 'pads', c: '#5d7a2a' },
      sig: { name: 'Arc Shot', desc: 'Shells arc high and hit 25% harder; -10% fire rate', fx: s => { s.bgrav *= 1.5; s.dmg *= 1.25; s.rate *= 1.1; } },
      nodes: [
        { id: 'mt_angle', name: 'Angle', icon: '📐', max: 3, desc: '+8% bullet speed', fx: (s, r) => { s.bspeed *= 1 + 0.08 * r; } },
        { id: 'mt_shell', name: 'Shell', icon: '🥚', max: 3, desc: '+6 explosion size', fx: (s, r) => { s.explode += 6 * r; } },
        { id: 'mt_crew', name: 'Crew', icon: '👷', max: 2, desc: '+6% HP', fx: (s, r) => { s.maxhp *= 1 + 0.06 * r; } },
      ] },
    { id: 'sapper', name: 'Sapper', icon: '⛏️', tag: 'Watch your step.', look: { k: 'visor', c: '#ffb000' },
      sig: { name: 'Sticky Charge', desc: 'Hits slow by 30% and stun for 0.15s', fx: s => { slowBy(s, 0.3); s.stun += 0.15; } },
      nodes: [
        { id: 'sx_trip', name: 'Tripwire', icon: '🧵', max: 3, desc: 'Hits slow by 8% more', fx: (s, r) => { slowBy(s, 0.08 * r); } },
        { id: 'sx_dig', name: 'Dig In', icon: '🪖', max: 3, desc: 'Take 3% less damage', fx: (s, r) => { s.armor += 0.03 * r; } },
        { id: 'sx_charge', name: 'Charge', icon: '🧨', max: 3, desc: '+5% damage', fx: (s, r) => { s.dmg *= 1 + 0.05 * r; } },
      ] },
    { id: 'firebug', name: 'Firebug', icon: '🔥', tag: 'Leave it burning.', look: { k: 'flame', c: '#ff5c2a' },
      sig: { name: 'Napalm', desc: 'Hits set enemies on fire; -10% damage', fx: s => { s.poison += 0.45; s.dmg *= 0.9; } },
      nodes: [
        { id: 'fb_gel', name: 'Gel', icon: '🫗', max: 3, desc: '+10% burn', fx: (s, r) => { s.poison += 0.1 * r; } },
        { id: 'fb_tank', name: 'Tank', icon: '🛢️', max: 3, desc: '+5% HP', fx: (s, r) => { s.maxhp *= 1 + 0.05 * r; } },
        { id: 'fb_spray', name: 'Spray', icon: '🌫️', max: 1, desc: '+1 bullet per shot, -20% damage', fx: s => { s.shots += 1; s.dmg *= 0.8; s.spread += 0.05; } },
      ] },
    { id: 'chain', name: 'Chain Reaction', icon: '⛓️', tag: 'One thing leads to another.', look: { k: 'aura', c: '#ffd23f' },
      sig: { name: 'Ricochet Shells', desc: '+1 bullet bounce; each bounce +15% damage', fx: s => { s.bounces += 1; s.bounceDmg += 0.15; } },
      nodes: [
        { id: 'cr_link', name: 'Links', icon: '⛓️', max: 3, desc: '+5% damage per bounce', fx: (s, r) => { s.bounceDmg += 0.05 * r; } },
        { id: 'cr_spark', name: 'Sparks', icon: '✨', max: 3, desc: '+5% fire rate', fx: (s, r) => { s.rate *= 1 - 0.05 * r; } },
        { id: 'cr_fuse', name: 'Fuse', icon: '🧨', max: 2, desc: '+1 ammo', fx: (s, r) => { s.ammo += r; } },
      ] },
  ],
};
for (const c of CLASSES) c.subs.push(...(MORE_SUBS[c.id] || []));
// One subclass in every class has a melee attack: blocking sets off a blast around you that hits
// everyone close (like the Guardian's Shield Burst). Each one recharges slowly (5s+, TUNE.meleeMinCd)
// and starts every round still charging.
const MELEE_NODES = {
  duel: { id: 'du_whip', name: 'Pistol Whip', icon: '🔫', max: 2, desc: 'Melee: blocking whips your gun around, 10 damage and knockback to anyone close (recharges in 5s+)', fx: (s, r) => { s.meleeDmg += 10 * r; s.meleeR = Math.max(s.meleeR, 160); s.meleeKb = Math.max(s.meleeKb, 900); s.blockCd += 1 * r; } },
  jest: { id: 'je_buzz', name: 'Joy Buzzer', icon: '🤝', max: 2, desc: 'Melee: blocking zaps anyone close for 6 damage and stuns them for 0.3s (recharges in 5s+)', fx: (s, r) => { s.meleeDmg += 6 * r; s.meleeR = Math.max(s.meleeR, 170); s.meleeKb = Math.max(s.meleeKb, 700); s.meleeStun = Math.max(s.meleeStun, 0.3); s.blockCd += 1 * r; } },
  cryo: { id: 'cr_nova', name: 'Frost Nova', icon: '❄️', max: 2, desc: 'Melee: blocking bursts ice around you, 8 damage and slows anyone close by 35% (recharges in 5s+)', fx: (s, r) => { s.meleeDmg += 8 * r; s.meleeR = Math.max(s.meleeR, 190); s.meleeKb = Math.max(s.meleeKb, 700); s.meleeSlow = Math.max(s.meleeSlow, 0.35); s.blockCd += 1 * r; } },
  scrap: { id: 'sc_wrench', name: 'Wrench Swing', icon: '🔧', max: 2, desc: 'Melee: blocking swings a wrench, 12 damage and big knockback to anyone close (recharges in 5s+)', fx: (s, r) => { s.meleeDmg += 12 * r; s.meleeR = Math.max(s.meleeR, 150); s.meleeKb = Math.max(s.meleeKb, 1000); s.blockCd += 1 * r; } },
  plague: { id: 'pl_miasma', name: 'Miasma', icon: '🫧', max: 2, desc: 'Melee: blocking puffs out a cloud, 4 damage and poisons anyone close for 18 more over 3s (recharges in 5s+)', fx: (s, r) => { s.meleeDmg += 4 * r; s.meleePoison += 6 * r; s.meleeR = Math.max(s.meleeR, 190); s.meleeKb = Math.max(s.meleeKb, 600); s.blockCd += 1 * r; } },
  monk: { id: 'mo_palm', name: 'Palm Strike', icon: '🫸', max: 2, desc: 'Melee: blocking strikes out, 8 damage, huge knockback and a short stun to anyone close (recharges in 5s+)', fx: (s, r) => { s.meleeDmg += 8 * r; s.meleeR = Math.max(s.meleeR, 150); s.meleeKb = Math.max(s.meleeKb, 1300); s.meleeStun = Math.max(s.meleeStun, 0.15); s.blockCd += 1 * r; } },
  demo: { id: 'de_hammer', name: 'Sledgehammer', icon: '🔨', max: 2, desc: 'Melee: blocking slams a hammer down, 12 damage and heavy knockback to anyone close (recharges in 5s+)', fx: (s, r) => { s.meleeDmg += 12 * r; s.meleeR = Math.max(s.meleeR, 170); s.meleeKb = Math.max(s.meleeKb, 1150); s.blockCd += 1 * r; } },
};
for (const c of CLASSES) for (const sb of c.subs) if (MELEE_NODES[sb.id]) sb.nodes.push(MELEE_NODES[sb.id]);
const CLASS_BY_ID = Object.fromEntries(CLASSES.map(c => [c.id, c]));

// keep only known classes, subclasses and ranks (builds arrive from other players online).
// s is your first subclass (it sets your look); x lists extra subclasses, each taken once
// every subclass you already have is maxed out.
function cleanBuild(b) {
  const c = b && CLASS_BY_ID[b.c]; if (!c) return null;
  const sub = c.subs.find(x => x.id === b.s);
  const x = sub ? [...new Set(Array.isArray(b.x) ? b.x : [])].filter(id => id !== sub.id && c.subs.some(sb => sb.id === id)).slice(0, MAX_SUBS - 1) : [];
  const subs = sub ? [sub, ...x.map(id => c.subs.find(sb => sb.id === id))] : [];
  const n = {};
  for (const node of c.nodes.concat(...subs.map(sb => sb.nodes))) {
    const r = Math.max(0, Math.min(node.max, Math.floor((b.n || {})[node.id] || 0)));
    if (r) n[node.id] = r;
  }
  return { c: c.id, s: sub ? sub.id : '', x, n };
}
// the subclasses a build has, first one first
function subsOf(b) {
  const c = b && CLASS_BY_ID[b.c]; if (!c || !b.s) return [];
  return [b.s, ...(b.x || [])].map(id => c.subs.find(sb => sb.id === id)).filter(Boolean);
}
function subMaxed(b, sub) { return sub.nodes.every(node => ((b.n || {})[node.id] || 0) >= node.max); }
// may this build take another subclass? (the first needs SUB_UNLOCK class points; more need every one maxed)
function canAddSub(b) {
  const c = b && CLASS_BY_ID[b.c]; if (!c || classPoints(b) < SUB_UNLOCK) return false;
  const have = subsOf(b);
  return have.length < MAX_SUBS && have.every(sb => subMaxed(b, sb));
}
// points spent: 1 per rank, plus each subclass
function buildSpent(b) {
  if (!b) return 0;
  return Object.values(b.n || {}).reduce((a, r) => a + r, 0) + subsOf(b).length * SUB_COST;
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
  for (const sub of subsOf(b)) { sub.sig.fx(s); for (const node of sub.nodes) if (b.n[node.id]) node.fx(s, b.n[node.id]); }
}
function buildLabel(b) {
  b = cleanBuild(b); if (!b) return '';
  const c = CLASS_BY_ID[b.c], subs = subsOf(b);
  return subs.length ? subs[0].icon + ' ' + subs[0].name + (subs.length > 1 ? ' +' + (subs.length - 1) : '') : c.icon + ' ' + c.name;
}
