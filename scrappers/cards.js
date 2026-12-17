// Every card changes your stats, usually with a trade-off. The loser of each round picks one of five.
// rar: 0 common, 1 uncommon, 2 rare, 3 legendary (no downsides, very rare). good:[...] green lines, bad:[...] red lines.
// Game rules and trap numbers that are not part of any card or skill. tune.html can change them
// (see tune.js); online, everyone in a room plays with the host's numbers.
const TUNE = {
  winRounds: 10, selfHit: 0, maxSubs: 2, subUnlock: 4, subCost: 2, streakCap: 5,
  homingTurn: 4.5, ghostWall: 0.5,
  burstMinCd: 5, meleeMinCd: 5, burstRadius: 250, burstKnock: 1150, novaDmg: 50, novaRadius: 320, novaHeal: 25, shockDmg: 30, shockRadius: 170,
  spikeDmg: 22, flailDmg: 26, sawDmg: 24, laserDmg: 20, crusherDmg: 34, jetDmg: 18, lavaDmg: 30, lavaBounce: 1250, trapCooldown: 0.55, dummyHp: 300,
  prestHp: 0.005, prestDmg: 0.004, prestSpeed: 0.0015, prestCap: 200,
};
const BASE_STATS = {
  maxhp: 100, speed: 430, jump: 1000, airJumps: 0, size: 20, pgrav: 1,
  dmg: 28, bspeed: 1150, bsize: 5, bgrav: 420, ammo: 3, reload: 1.5, rate: 0.26,
  shots: 1, spread: 0.05, bounces: 0, explode: 0, homing: 0, ghost: 0, life: 2.2,
  lifesteal: 0, poison: 0, slow: 0, knock: 240, blockCd: 3, blockDur: 0.32,
  reflect: 0, shock: 0, refill: 0, blink: 0, blockHeal: 0, regen: 0, revives: 0, burst: 1, split: 0,
  thunder: 0, hole: 0, fly: 0, armor: 0, ram: 0, drone: 0, infinite: 0, nova: 0,
  crit: 0, rage: 0, dodge: 0,
  // pierce: players a bullet passes through; wave: snaking bullets; accel: bullets speed up; grow: bullets
  // swell and hit harder in flight; execute: bonus vs targets under 35% HP; stun: seconds; thorns: damage
  // back to whoever shoots you; killHeal: HP per knockout; adren: up to +x speed when hurt; dash: block
  // dash speed; bubble: hits popped for free each round; airDmg/firstDmg/lastDmg: damage bonuses in the
  // air / on the first shot of a full magazine / on the last bullet; bounceDmg: per bounce; recoil: kick
  pierce: 0, wave: 0, accel: 0, grow: 0, execute: 0, stun: 0, thorns: 0, killHeal: 0, adren: 0, dash: 0,
  bubble: 0, airDmg: 0, firstDmg: 0, lastDmg: 0, bounceDmg: 0, recoil: 1, blockBlast: 0,
  // melee: a blast around you when you block (one subclass skill per class). meleeKb > 0 turns it on.
  meleeDmg: 0, meleeR: 0, meleeKb: 0, meleePoison: 0, meleeSlow: 0, meleeStun: 0,
  power: 1, // scales all the damage you deal (the Bruiser hits softer)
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
  { id: 'tiny', name: 'Pocket Size', icon: '🐭', rar: 0, desc: 'Harder to hit. Easier to squish.', good: ['-30% size', '+10% move speed'], bad: ['-20% HP'], fx: s => { s.size *= 0.7; s.speed *= 1.1; s.maxhp *= 0.8; } },
  { id: 'iron', name: 'Iron Plating', icon: '🔩', rar: 0, desc: 'Bolt some metal on.', good: ['Take 15% less damage'], bad: ['-10% move speed'], fx: s => { s.armor += 0.15; s.speed *= 0.9; } },
  { id: 'opener', name: 'Opening Shot', icon: '🎬', rar: 0, desc: 'Make the first one count.', good: ['First shot of a full mag: +80% damage'], bad: [], fx: s => { s.firstDmg += 0.8; } },
  { id: 'lastword', name: 'Last Word', icon: '🔚', rar: 0, desc: 'Save the best for last.', good: ['Last bullet in the mag: +100% damage'], bad: [], fx: s => { s.lastDmg += 1; } },
  { id: 'skyace', name: 'Sky Ace', icon: '🛩️', rar: 0, desc: 'Shoot better with your feet off the ground.', good: ['+40% damage in the air'], bad: ['-10% HP'], fx: s => { s.airDmg += 0.4; s.maxhp *= 0.9; } },
  { id: 'concuss', name: 'Concussion', icon: '💫', rar: 0, desc: 'Ring their bell.', good: ['Hits stun for 0.4s'], bad: ['-10% damage'], fx: s => { s.stun += 0.4; s.dmg *= 0.9; } },
  { id: 'snowball', name: 'Snowball', icon: '⛄', rar: 0, desc: 'Bullets roll up bigger as they fly.', good: ['Bullets grow and hit harder in flight'], bad: ['-25% bullet speed'], fx: s => { s.grow += 10; s.bspeed *= 0.75; } },
  { id: 'wiggle', name: 'Wiggle Shot', icon: '〰️', rar: 0, desc: 'Bullets snake through the air.', good: ['Snaking bullets', '+15% damage'], bad: ['Harder to aim'], fx: s => { s.wave += 1; s.dmg *= 1.15; } },
  { id: 'rocketjump', name: 'Rocket Jump', icon: '🚀', rar: 0, desc: 'Every shot kicks you back. Aim down to fly.', good: ['Shooting launches you'], bad: [], fx: s => { s.recoil += 3; } },
  { id: 'dashblock', name: 'Dash Block', icon: '💨', rar: 0, desc: 'Blocking dashes you where you aim.', good: ['Block: dash'], bad: ['+0.3s block cooldown'], fx: s => { s.dash = Math.max(s.dash, 900); s.blockCd += 0.3; } },
  { id: 'longguard', name: 'Long Guard', icon: '🧱', rar: 0, desc: 'Hold the line.', good: ['Blocks last 60% longer'], bad: ['+0.4s block cooldown'], fx: s => { s.blockDur *= 1.6; s.blockCd += 0.4; } },
  { id: 'reflexes', name: 'Reflexes', icon: '🐇', rar: 0, desc: 'Block again sooner.', good: ['-1s block cooldown'], bad: ['-10% HP'], fx: s => { s.blockCd -= 1; s.maxhp *= 0.9; } },
  { id: 'vitamins', name: 'Vitamins', icon: '💊', rar: 0, desc: 'Eat your greens.', good: ['+30% HP'], bad: [], fx: s => { s.maxhp *= 1.3; } },
  { id: 'prickly', name: 'Prickly', icon: '🌵', rar: 0, desc: 'Shooting you hurts.', good: ['Attackers take 10 damage'], bad: [], fx: s => { s.thorns += 10; } },
  { id: 'adrenaline', name: 'Adrenaline', icon: '💓', rar: 0, desc: 'Run faster the more you bleed.', good: ['Up to +50% speed when hurt'], bad: [], fx: s => { s.adren += 0.5; } },
  { id: 'trophy', name: 'Trophy', icon: '🏆', rar: 0, desc: 'Knockouts patch you up.', good: ['Knockouts heal 40 HP'], bad: [], fx: s => { s.killHeal += 40; } },
  { id: 'heavy', name: 'Heavy Rounds', icon: '🏋️', rar: 0, desc: 'Lead, and lots of it.', good: ['+35% damage', '+50% knockback'], bad: ['Bullets drop more'], fx: s => { s.dmg *= 1.35; s.knock *= 1.5; s.bgrav *= 1.8; } },
  { id: 'hotbarrel', name: 'Hot Barrel', icon: '🌡️', rar: 0, desc: 'Keep it glowing.', good: ['+25% fire rate'], bad: ['-10% bullet speed'], fx: s => { s.rate *= 0.75; s.bspeed *= 0.9; } },
  // ---- uncommon ----
  { id: 'piercer', name: 'Piercer', icon: '📌', rar: 1, desc: 'Straight through, onto the next one.', good: ['Bullets pass through 1 player'], bad: ['-10% damage'], fx: s => { s.pierce += 1; s.dmg *= 0.9; } },
  { id: 'executioner', name: 'Executioner', icon: '🪓', rar: 1, desc: 'Finish them.', good: ['+60% damage to enemies under 35% HP'], bad: [], fx: s => { s.execute += 0.6; } },
  { id: 'bankshot', name: 'Bank Shot', icon: '🎱', rar: 1, desc: 'Every bounce makes it meaner.', good: ['+2 bounces', 'Each bounce +25% damage'], bad: ['-10% damage'], fx: s => { s.bounces += 2; s.bounceDmg += 0.25; s.dmg *= 0.9; } },
  { id: 'rocketrounds', name: 'Rocket Rounds', icon: '🧨', rar: 1, desc: 'Starts slow. Ends very fast.', good: ['Bullets speed up in flight', '+20% damage'], bad: ['Slow start'], fx: s => { s.bspeed *= 0.5; s.accel += 1.6; s.dmg *= 1.2; s.bgrav *= 0.3; } },
  { id: 'bubble', name: 'Bubble Shield', icon: '🫧', rar: 1, desc: 'The first hit each round just pops a bubble.', good: ['Ignore the first hit each round'], bad: ['-10% HP'], fx: s => { s.bubble += 1; s.maxhp *= 0.9; } },
  { id: 'thornmail', name: 'Thornmail', icon: '🦔', rar: 1, desc: 'Spiky armor.', good: ['Attackers take 20 damage', 'Take 10% less damage'], bad: ['-15% move speed'], fx: s => { s.thorns += 20; s.armor += 0.1; s.speed *= 0.85; } },
  { id: 'twin', name: 'Twin Barrel', icon: '👯', rar: 1, desc: 'Double the barrels, double the fun.', good: ['+1 bullet per shot'], bad: ['-20% damage', '+0.2s reload'], fx: s => { s.shots += 1; s.dmg *= 0.8; s.reload += 0.2; } },
  { id: 'fangs', name: 'Vampire Fangs', icon: '🧛', rar: 1, desc: 'A little bite.', good: ['Heal 25% of damage dealt', 'Knockouts heal 30 HP'], bad: ['-10% HP'], fx: s => { s.lifesteal += 0.25; s.killHeal += 30; s.maxhp *= 0.9; } },
  { id: 'shadowstep', name: 'Shadow Step', icon: '🥷', rar: 1, desc: 'Was that even you?', good: ['15% chance to dodge bullets'], bad: ['-10% HP'], fx: s => { s.dodge += 0.15; s.maxhp *= 0.9; } },
  { id: 'luckycoin', name: 'Lucky Coin', icon: '🪙', rar: 1, desc: 'Heads, you lose.', good: ['15% critical hit chance'], bad: ['-10% fire rate'], fx: s => { s.crit += 0.15; s.rate *= 1.1; } },
  { id: 'fury', name: 'Fury', icon: '😤', rar: 1, desc: 'Angrier the lower you get.', good: ['Up to +45% damage when hurt'], bad: ['-10% HP'], fx: s => { s.rage += 0.45; s.maxhp *= 0.9; } },
  { id: 'cluster', name: 'Cluster Rounds', icon: '🧩', rar: 1, desc: 'Pieces everywhere.', good: ['Split into 2 on walls', '+1 bounce'], bad: ['-20% damage'], fx: s => { s.split += 2; s.bounces += 1; s.dmg *= 0.8; } },
  { id: 'tar', name: 'Tar Rounds', icon: '🛢️', rar: 1, desc: 'Sticky situation.', good: ['Hits slow by 30%', 'Hits stun for 0.2s'], bad: ['-20% bullet speed'], fx: s => { s.slow = Math.min(0.7, s.slow + 0.3); s.stun += 0.2; s.bspeed *= 0.8; } },
  { id: 'jetpack', name: 'Jetpack', icon: '🎒', rar: 1, desc: 'Short bursts of flight.', good: ['+2 air jumps'], bad: ['-10% HP'], fx: s => { s.airJumps += 2; s.maxhp *= 0.9; } },
  { id: 'trollblood', name: 'Troll Blood', icon: '🧌', rar: 1, desc: 'Heals while you watch.', good: ['+12 HP per second'], bad: ['-10% move speed'], fx: s => { s.regen += 12; s.speed *= 0.9; } },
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
  { id: 'phantom', name: 'Phantom', icon: '👻', rar: 2, desc: 'Bullets pass through walls.', good: ['Shoot through walls'], bad: ['-20% damage', 'Each wall halves damage'], fx: s => { s.ghost = 1; s.dmg *= 0.8; } },
  { id: 'splitter', name: 'Splitter', icon: '✨', rar: 2, desc: 'Bullets shatter into three on walls.', good: ['Split into 3 on impact'], bad: ['-10% damage'], fx: s => { s.split += 3; s.dmg *= 0.9; } },
  { id: 'overclock', name: 'Overclock', icon: '🌪️', rar: 2, desc: 'Become a bullet hose.', good: ['+5 ammo', '+150% fire rate'], bad: ['-55% damage', 'Wild spread'], fx: s => { s.ammo += 5; s.rate *= 0.4; s.dmg *= 0.45; s.spread += 0.12; } },
  { id: 'titan', name: 'Titan', icon: '🗿', rar: 2, desc: 'Absolute unit.', good: ['+150% HP', '+20% damage'], bad: ['+60% size', '-25% speed'], fx: s => { s.maxhp *= 2.5; s.dmg *= 1.2; s.size *= 1.6; s.speed *= 0.75; } },
  { id: 'railbarrel', name: 'Rail Barrel', icon: '🛤️', rar: 2, desc: 'Magnetically accelerated nonsense.', good: ['Pierce 2 players', '+120% bullet speed', '+30% damage'], bad: ['-35% fire rate', '+0.4s reload'], fx: s => { s.pierce += 2; s.bspeed *= 2.2; s.dmg *= 1.3; s.rate *= 1.35; s.reload += 0.4; s.bgrav = 0; } },
  { id: 'cryocore', name: 'Cryo Core', icon: '🧊', rar: 2, desc: 'Freeze them where they stand.', good: ['Hits slow by 60%', 'Hits stun for 0.5s'], bad: ['-20% damage'], fx: s => { s.slow = Math.max(s.slow, 0.6); s.stun += 0.5; s.dmg *= 0.8; } },
  { id: 'swarm', name: 'Swarm', icon: '🐝', rar: 2, desc: 'A buzzing cloud of tiny bullets.', good: ['+4 bullets per shot', 'Homing, snaking bullets'], bad: ['-65% damage'], fx: s => { s.shots += 4; s.homing += 0.6; s.wave += 0.6; s.dmg *= 0.35; s.bsize *= 0.8; } },
  { id: 'avalanche', name: 'Avalanche', icon: '🏔️', rar: 2, desc: 'Bullets that snowball into boulders.', good: ['Bullets grow huge', '+2 bounces'], bad: ['-30% bullet speed'], fx: s => { s.grow += 22; s.bounces += 2; s.bspeed *= 0.7; } },
  { id: 'ninelives', name: 'Nine Lives', icon: '🐈', rar: 2, desc: 'Two free hits every round.', good: ['Ignore the first 2 hits each round'], bad: ['-15% damage'], fx: s => { s.bubble += 2; s.dmg *= 0.85; } },
  { id: 'bloodrage', name: 'Bloodrage', icon: '🩸', rar: 2, desc: 'Pain is fuel.', good: ['Up to +70% damage when hurt', 'Heal 30% of damage'], bad: ['-25% HP'], fx: s => { s.rage += 0.7; s.lifesteal += 0.3; s.maxhp *= 0.75; } },
  { id: 'gambit', name: "Gambler's Gambit", icon: '🎲', rar: 2, desc: 'Big risks, bigger crits.', good: ['35% critical hit chance', '10% dodge chance'], bad: ['-20% damage'], fx: s => { s.crit += 0.35; s.dodge += 0.1; s.dmg *= 0.8; } },
  { id: 'cannonball', name: 'Human Cannonball', icon: '🎪', rar: 2, desc: 'You are the ammo now.', good: ['Shooting launches you', 'Ramming: 25 dmg'], bad: ['-20% HP'], fx: s => { s.recoil += 5; s.ram += 25; s.maxhp *= 0.8; } },
  { id: 'echo', name: 'Echo', icon: '🔊', rar: 2, desc: 'Every shot fires twice.', good: ['2-round burst', '+2 ammo'], bad: ['-30% damage'], fx: s => { s.burst += 1; s.ammo += 2; s.dmg *= 0.7; } },
  { id: 'warpath', name: 'Warpath', icon: '🐗', rar: 2, desc: 'Run them over.', good: ['Ramming: 30 dmg', 'Block: dash', '+20% HP'], bad: ['-15% fire rate'], fx: s => { s.ram += 30; s.dash = Math.max(s.dash, 950); s.maxhp *= 1.2; s.rate *= 1.15; } },
  { id: 'deadeye', name: 'Dead Eye', icon: '👁️', rar: 2, desc: 'Every finishing shot lands hard.', good: ['+100% damage to enemies under 35% HP', 'Pierce 1 player'], bad: ['-1 ammo'], fx: s => { s.execute += 1; s.pierce += 1; s.ammo = Math.max(1, s.ammo - 1); } },
  { id: 'cactus', name: 'Cactus Suit', icon: '🌵', rar: 2, desc: 'Nobody wants to touch you.', good: ['Attackers take 35 damage', '+20% HP'], bad: ['-15% damage'], fx: s => { s.thorns += 35; s.maxhp *= 1.2; s.dmg *= 0.85; } },
  { id: 'sidewinder', name: 'Sidewinder', icon: '🐍', rar: 2, desc: 'Venomous, wriggling bullets.', good: ['Snaking bullets', 'Poison: +60% dmg over 3s'], bad: ['-10% damage'], fx: s => { s.wave += 1.2; s.poison += 0.6; s.dmg *= 0.9; } },
  // ---- legendary ----
  { id: 'thunder', name: 'Thunder God', icon: '🌩️', rar: 3, desc: 'Every shot calls lightning down on the nearest enemy.', good: ['Lightning: 40 dmg', '+20% damage'], bad: [], fx: s => { s.thunder += 1; s.dmg *= 1.2; } },
  { id: 'singularity', name: 'Singularity', icon: '🕳️', rar: 3, desc: 'Bullets tear open black holes that swallow anyone nearby.', good: ['Black holes on impact', '+15% damage'], bad: [], fx: s => { s.hole += 1; s.dmg *= 1.15; } },
  { id: 'wings', name: 'Seraph Wings', icon: '🪽', rar: 3, desc: 'Hold jump in the air to fly.', good: ['Flight', '+40% HP', '+15% speed'], bad: [], fx: s => { s.fly += 1; s.maxhp *= 1.4; s.speed *= 1.15; } },
  { id: 'jugg', name: 'Juggernaut', icon: '🛡️', rar: 3, desc: 'Unstoppable. Run into people to crush them.', good: ['-45% damage taken', 'Ramming: 35 dmg', '+60% HP'], bad: [], fx: s => { s.armor = Math.max(s.armor, 0.45); s.ram += 35; s.maxhp *= 1.6; s.size *= 1.15; } },
  { id: 'drone', name: 'War Drone', icon: '🛸', rar: 3, desc: 'A loyal drone circles you and shoots on its own.', good: ['Auto-firing drone'], bad: [], fx: s => { s.drone += 1; } },
  { id: 'infinity', name: 'Infinity Gun', icon: '♾️', rar: 3, desc: 'Never reload again.', good: ['Infinite ammo', '+80% fire rate', '+15% damage'], bad: [], fx: s => { s.infinite = 1; s.rate *= 0.55; s.dmg *= 1.15; } },
  { id: 'nova', name: 'Supernova', icon: '☀️', rar: 3, desc: 'Blocking unleashes a blinding nova.', good: ['Block: 50 dmg nova', 'Block heals 25 HP'], bad: [], fx: s => { s.nova += 1; } },
  { id: 'railgun', name: 'Railgun', icon: '⚡', rar: 3, desc: 'One shot goes through everything and everyone.', good: ['Pierce 3 players', '+150% bullet speed', '+60% damage'], bad: [], fx: s => { s.pierce += 3; s.bspeed *= 2.5; s.dmg *= 1.6; s.bsize *= 1.3; s.bgrav = 0; } },
  { id: 'hydra', name: 'Hydra', icon: '🐉', rar: 3, desc: 'Cut one bullet down, five more grow back.', good: ['+2 bullets per shot', 'Split into 5 on walls', '+2 bounces'], bad: [], fx: s => { s.shots += 2; s.split += 5; s.bounces += 2; } },
  { id: 'vamplord', name: 'Vampire Lord', icon: '🦇', rar: 3, desc: 'Feast on everyone.', good: ['Heal 60% of damage dealt', 'Knockouts heal fully', '+30% HP'], bad: [], fx: s => { s.lifesteal += 0.6; s.killHeal += 999; s.maxhp *= 1.3; } },
  { id: 'aegis', name: 'Aegis', icon: '🔰', rar: 3, desc: 'Three bubbles, and they bite back.', good: ['Ignore the first 3 hits each round', 'Attackers take 25 damage', 'Take 20% less damage'], bad: [], fx: s => { s.bubble += 3; s.thorns += 25; s.armor += 0.2; } },
  { id: 'overdrive', name: 'Overdrive', icon: '🏎️', rar: 3, desc: 'Everything, faster.', good: ['+50% move speed', '+2 air jumps', 'Block: dash', '+35% fire rate'], bad: [], fx: s => { s.speed *= 1.5; s.airJumps += 2; s.dash = Math.max(s.dash, 1100); s.adren += 0.4; s.rate *= 0.65; } },
  { id: 'blizzard', name: 'Blizzard', icon: '🌨️', rar: 3, desc: 'Frozen explosions.', good: ['Bullets explode', 'Hits slow by 60% and stun', '+20% damage'], bad: [], fx: s => { s.explode += 70; s.slow = Math.max(s.slow, 0.6); s.stun += 0.4; s.dmg *= 1.2; } },
];
const CARD_BY_ID = Object.fromEntries(CARDS.map(c => [c.id, c]));
const RARITY = [
  { name: 'Common', w: 60, color: '#e8e2d4' },
  { name: 'Uncommon', w: 30, color: '#4fe0c0' },
  { name: 'Rare', w: 10, color: '#ffc845' },
  { name: 'Legendary', w: 5, color: '#ff5cf0' },
];

// build: the player's skill tree (skills.js), applied before the cards
// pp = prestige points: every skill point ever cashed in by the Prestige button adds a little base HP, damage and speed.
function prestigeBonus(pp) {
  const n = Math.max(0, Math.min(TUNE.prestCap, +pp || 0));
  return { hp: n * TUNE.prestHp, dmg: n * TUNE.prestDmg, speed: n * TUNE.prestSpeed };
}
function computeStats(cardIds, build, pp) {
  const s = { ...BASE_STATS };
  if (pp > 0) { const b = prestigeBonus(pp); s.maxhp *= 1 + b.hp; s.dmg *= 1 + b.dmg; s.speed *= 1 + b.speed; }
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
  if (s.power !== 1) { s.dmg *= s.power; s.ram *= s.power; s.thorns *= s.power; s.blockBlast *= s.power; s.meleeDmg *= s.power; }
  if (s.meleeKb > 0) s.blockCd = Math.max(TUNE.meleeMinCd, s.blockCd); // melee blasts recharge slowly too
  if (s.blockBlast > 0) s.blockCd = Math.max(TUNE.burstMinCd, s.blockCd); // Shield Burst recharges slowly (and starts each round charging)
  s.pierce = Math.min(5, s.pierce); s.bubble = Math.min(5, s.bubble); s.stun = Math.min(0.8, s.stun);
  s.wave = Math.min(2.5, s.wave); s.accel = Math.min(3, s.accel); s.grow = Math.min(40, s.grow); s.recoil = Math.min(9, s.recoil);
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
