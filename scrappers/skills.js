// Skill tree: pick one of four classes, spend points on its skills, and once you have put
// SUB_UNLOCK points into the class, pick one of its four subclasses (SUB_COST points) for a
// signature power and more skills. Points come from levelling up, multiplied by your win streak
// (up to x5). Max out a subclass and you can take another. A build is { c: class id, s: subclass
// id or '', x: [extra subclass ids], n: { skill id: rank } } and is sent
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
          { id: 'gu_burst', name: 'Shield Burst', icon: '💥', max: 2, desc: 'Blocking sets off a mini supernova: 20 damage', fx: (s, r) => { s.blockBlast += 20 * r; } },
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
      {
        id: 'brawl', name: 'Brawler', icon: '🥊', tag: 'Why shoot when you can shove?',
        sig: { name: 'Shoulder Charge', desc: 'Blocking dashes you forward; ramming deals 20 damage', fx: s => { s.dash = Math.max(s.dash, 850); s.ram += 20; } },
        nodes: [
          { id: 'br_mom', name: 'Momentum', icon: '🚂', max: 3, desc: '+8 ramming damage', fx: (s, r) => { s.ram += 8 * r; } },
          { id: 'br_jab', name: 'Jab', icon: '👊', max: 3, desc: '+20% knockback, +4% damage', fx: (s, r) => { s.knock *= 1 + 0.2 * r; s.dmg *= 1 + 0.04 * r; } },
          { id: 'br_daze', name: 'Daze', icon: '💫', max: 2, desc: 'Hits stun for 0.15s', fx: (s, r) => { s.stun += 0.15 * r; } },
        ],
      },
      {
        id: 'thorn', name: 'Thornback', icon: '🌵', tag: 'Hug me. I dare you.',
        sig: { name: 'Thorns', desc: 'Anyone who shoots you takes 12 damage', fx: s => { s.thorns += 12; } },
        nodes: [
          { id: 'th_barb', name: 'Barbs', icon: '🦔', max: 3, desc: '+6 thorns damage', fx: (s, r) => { s.thorns += 6 * r; } },
          { id: 'th_bark', name: 'Bark Skin', icon: '🪵', max: 3, desc: 'Take 4% less damage', fx: (s, r) => { s.armor += 0.04 * r; } },
          { id: 'th_root', name: 'Deep Roots', icon: '🌱', max: 3, desc: '+2 HP per second', fx: (s, r) => { s.regen += 2 * r; } },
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
          { id: 'an_halo', name: 'Halo', icon: '✨', max: 3, desc: '+2 HP per second', fx: (s, r) => { s.regen += 2 * r; } },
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
        sig: { name: 'Star Storm', desc: '+2 bullets per shot that curve as they fly, -35% damage', fx: s => { s.shots += 2; s.wave += 0.4; s.dmg *= 0.65; } },
        nodes: [
          { id: 'su_edge', name: 'Honed', icon: '🔪', max: 3, desc: '+7% damage', fx: (s, r) => { s.dmg *= 1 + 0.07 * r; } },
          { id: 'su_spin', name: 'Spin', icon: '🌀', max: 2, desc: '+1 bullet bounce', fx: (s, r) => { s.bounces += r; } },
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
    base: s => { s.explode += 35; s.dmg *= 1.1; s.knock *= 1.2; s.rate *= 1.2; s.bgrav *= 1.6; },
    nodes: [
      { id: 'r_payload', name: 'Payload', icon: '🧨', max: 3, desc: '+10 explosion size', fx: (s, r) => { s.explode += 10 * r; } },
      { id: 'r_powder', name: 'Black Powder', icon: '⚫', max: 3, desc: '+6% damage', fx: (s, r) => { s.dmg *= 1 + 0.06 * r; } },
      { id: 'r_vest', name: 'Blast Vest', icon: '🦺', max: 3, desc: '+8% HP', fx: (s, r) => { s.maxhp *= 1 + 0.08 * r; } },
      { id: 'r_lob', name: 'Long Lob', icon: '🏈', max: 3, desc: '+12% bullet speed', fx: (s, r) => { s.bspeed *= 1 + 0.12 * r; } },
    ],
    subs: [
      {
        id: 'bomb', name: 'Bombardier', icon: '💥', tag: 'Bigger. Always bigger.',
        sig: { name: 'Big Bang', desc: '+40 explosion size', fx: s => { s.explode += 40; } },
        nodes: [
          { id: 'bm_mega', name: 'Megaton', icon: '☢️', max: 3, desc: '+15 explosion size', fx: (s, r) => { s.explode += 15 * r; } },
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
const CLASS_BY_ID = Object.fromEntries(CLASSES.map(c => [c.id, c]));

// keep only known classes, subclasses and ranks (builds arrive from other players online).
// s is your first subclass (it sets your look); x lists extra subclasses, each taken once
// every subclass you already have is maxed out.
function cleanBuild(b) {
  const c = b && CLASS_BY_ID[b.c]; if (!c) return null;
  const sub = c.subs.find(x => x.id === b.s);
  const x = sub ? [...new Set(Array.isArray(b.x) ? b.x : [])].filter(id => id !== sub.id && c.subs.some(sb => sb.id === id)) : [];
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
  return have.length < c.subs.length && have.every(sb => subMaxed(b, sb));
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
