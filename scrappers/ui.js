'use strict';
// Menus, lobby, card picking, results, levels and hats.
const COLORS = ['#ff8a3d', '#3dd6ff', '#ff4f9a', '#9be15d', '#ffd23f', '#a07bff'];
const HATS = [['none', 'No hat', 1], ['cap', 'Cap', 2], ['bow', 'Bow', 3], ['horns', 'Horns', 4], ['crown', 'Crown', 5], ['halo', 'Halo', 6], ['tophat', 'Top hat', 7], ['propeller', 'Propeller', 8], ['antenna', 'Antenna', 9], ['party', 'Party hat', 10], ['chef', 'Chef hat', 12]];
const BOT_NAMES = ['Bolt Jr.', 'Botto', 'MEGABOT'];
const xpNeed = l => 100 + (l - 1) * 60;
const $ = id => document.getElementById(id);

const UI = (() => {
  const NAMES = ['Blob', 'Pip', 'Bonk', 'Squish', 'Mochi', 'Zap', 'Pebble', 'Noodle', 'Gumdrop', 'Biscuit'];
  let prof = load();
  let botLevel = +(localStorage.getItem('scr_diff') || 1);
  let screen = 'menu', rematchMe = false, rematchThem = false, guestProfile = null, joinCode = null;
  let hand = [], pickedLocal = false;

  function load() {
    let p = null;
    try { p = JSON.parse(localStorage.getItem('scr_profile')); } catch (e) {}
    return Object.assign({ name: NAMES[randi(NAMES.length)] + randi(100), color: COLORS[0], hat: 'none', xp: 0, lvl: 1, wins: 0, losses: 0, streak: 0, best: 0 }, p || {});
  }
  function save() { localStorage.setItem('scr_profile', JSON.stringify(prof)); }
  const unlocked = h => (HATS.find(x => x[0] === h) || [0, 0, 99])[2] <= prof.lvl;

  function toast(msg, ms = 2600) {
    const t = $('toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), ms);
  }
  function show(name) {
    screen = name;
    ['menu', 'lobby', 'results'].forEach(s => $(s).classList.toggle('hidden', s !== name));
    $('ingame').classList.toggle('hidden', name !== 'game' && name !== 'results');
    if (name !== 'game') hideCards();
  }

  // ------------------------------------------------ menu
  function buildMenu() {
    const word = 'SCRAPPERS', cols = ['#ff8a3d', '#ffd23f', '#9be15d', '#4fe0c0', '#3dd6ff', '#a07bff', '#ff4f9a', '#ff4f6a', '#ffd23f'];
    $('logo').innerHTML = [...word].map((ch, i) => `<span style="color:${cols[i]};animation-delay:${-i * 0.18}s">${ch}</span>`).join('');
    $('logo').querySelectorAll('span').forEach(s => s.addEventListener('mouseenter', () => { SFX.init(); SFX.tick(randi(6)); }));
    $('swatches').innerHTML = COLORS.map(c => `<button data-c="${c}" style="background:${c}"></button>`).join('');
    $('swatches').addEventListener('click', e => { const c = e.target.dataset.c; if (!c) return; prof.color = c; save(); SFX.init(); SFX.click(); refreshProfile(); });
    $('name').value = prof.name;
    $('name').addEventListener('input', () => { prof.name = $('name').value.trim().slice(0, 14) || 'Blob'; save(); });
    const cycle = d => {
      let i = HATS.findIndex(h => h[0] === prof.hat);
      for (let k = 0; k < HATS.length; k++) { i = (i + d + HATS.length) % HATS.length; if (unlocked(HATS[i][0])) break; }
      prof.hat = HATS[i][0]; save(); SFX.init(); SFX.click(); previewBounce = 1; refreshProfile();
    };
    $('hatPrev').onclick = () => cycle(-1); $('hatNext').onclick = () => cycle(1);
    $('diff').addEventListener('click', e => { const d = e.target.dataset.d; if (d === undefined) return; botLevel = +d; localStorage.setItem('scr_diff', d); SFX.click(); refreshProfile(); });
    $('btnOnline').onclick = () => { SFX.init(); SFX.click(); hostRoom(); };
    $('btnBot').onclick = () => { SFX.init(); SFX.click(); startBot(); };
    $('btnCancel').onclick = () => { SFX.click(); toMenu(); };
    $('btnCopy').onclick = copyLink;
    $('btnRematch').onclick = rematch;
    $('btnMenu').onclick = () => { SFX.click(); toMenu(); };
    $('btnMute').onclick = () => { const m = SFX.toggle(); $('btnMute').textContent = m ? '🔇' : '🔊'; };
    $('btnMute').textContent = SFX.muted ? '🔇' : '🔊';
    $('btnLeave').onclick = () => { if (confirm('Leave this match?')) toMenu(); };
    addEventListener('keydown', e => {
      if (e.target.tagName === 'INPUT') return;
      if (e.code === 'KeyM') $('btnMute').click();
      if (e.code === 'Escape' && (screen === 'game')) $('btnLeave').click();
    });
    addEventListener('pointerdown', () => SFX.init(), { once: true });
  }
  function refreshProfile() {
    $('lvl').textContent = 'LV ' + prof.lvl;
    $('xpfill').style.width = (100 * prof.xp / xpNeed(prof.lvl)) + '%';
    $('swatches').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.c === prof.color));
    const h = HATS.find(x => x[0] === prof.hat);
    $('hatName').textContent = h ? h[1] : 'No hat';
    $('diff').querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.d === botLevel));
    $('stWins').textContent = prof.wins; $('stStreak').textContent = prof.streak; $('stBest').textContent = prof.best;
  }
  let previewBounce = 0;
  function drawPreview(t) {
    const c = $('preview'); if (!c || screen !== 'menu') return;
    const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
    g.scale(2, 2);
    previewBounce = Math.max(0, previewBounce - 0.03);
    const hop = Math.abs(Math.sin(t * 2.2)) * 14 + previewBounce * 20;
    const sq = 1 + Math.sin(t * 4.4) * 0.05;
    const r = c.getBoundingClientRect();
    const aim = Math.atan2((lastMY - (r.top + r.height / 2)), lastMX - (r.left + r.width / 2));
    g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(85, 132, 34 - hop * 0.6, 7, 0, 0, TAU); g.fill();
    drawBlob(g, 85, 96 - hop, 34, prof.color, prof.hat, aim, t, { sqx: 1 / sq, sqy: sq, blink: (t % 3.5) < 0.12 });
  }
  let lastMX = 0, lastMY = 0;
  addEventListener('mousemove', e => { lastMX = e.clientX; lastMY = e.clientY; });

  function attract() {
    const a = COLORS.filter(c => c !== prof.color);
    const c1 = a[randi(a.length)], c2 = a.filter(c => c !== c1)[randi(a.length - 1)];
    startGame('attract', { profiles: [{ name: 'A', color: c1, hat: HATS[randi(HATS.length)][0] }, { name: 'B', color: c2, hat: HATS[randi(HATS.length)][0] }] });
  }
  function toMenu() {
    Net.close();
    if (location.search.includes('join=')) { const q = new URLSearchParams(location.search); q.delete('join'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '')); }
    joinCode = null; rematchMe = rematchThem = false;
    $('results').classList.add('hidden');
    show('menu'); refreshProfile(); attract();
  }

  // ------------------------------------------------ bot
  function startBot() {
    const bc = COLORS.filter(c => c !== prof.color)[randi(COLORS.length - 1)];
    show('game');
    startGame('bot', { botLevel, profiles: [myProfile(), { name: BOT_NAMES[botLevel], color: bc, hat: ['none', 'antenna', 'crown'][botLevel] }] });
  }
  const myProfile = () => ({ name: prof.name, color: prof.color, hat: unlocked(prof.hat) ? prof.hat : 'none', lvl: prof.lvl });

  // ------------------------------------------------ online
  function linkFor(code) {
    const q = new URLSearchParams(location.search); q.delete('join'); q.set('join', code);
    return location.origin + location.pathname + '?' + q.toString();
  }
  function lobby(title, text, opts = {}) {
    show('lobby');
    $('lobbyTitle').textContent = title; $('lobbyText').textContent = text;
    $('linkbox').classList.toggle('hidden', !opts.link); $('lobbyCodeWrap').classList.toggle('hidden', !opts.code);
    $('lobbyDots').classList.toggle('hidden', !!opts.err);
    $('lobbyErr').classList.toggle('hidden', !opts.err); $('lobbyErr').textContent = opts.err || '';
    if (opts.code) $('lobbyCode').textContent = opts.code;
    if (opts.link) $('lobbyLink').value = opts.link;
  }
  function copyLink() {
    const v = $('lobbyLink').value; SFX.click();
    const done = () => { $('btnCopy').textContent = 'Copied!'; setTimeout(() => $('btnCopy').textContent = 'Copy', 1500); };
    if (navigator.clipboard) navigator.clipboard.writeText(v).then(done, () => { $('lobbyLink').select(); document.execCommand('copy'); done(); });
    else { $('lobbyLink').select(); document.execCommand('copy'); done(); }
  }
  function hostRoom() {
    lobby('Opening a room…', 'Talking to the matchmaking server.', {});
    wireNet();
    Net.onReady = code => {
      lobby('Room ready!', 'Send this link to a friend. The match starts the moment they open it.', { code, link: linkFor(code) });
    };
    Net.host(Net.makeCode());
  }
  function joinRoom(code) {
    joinCode = code;
    lobby('Joining room ' + code + '…', 'Connecting to your friend.', {});
    wireNet();
    Net.join(code);
  }
  function wireNet() {
    rematchMe = rematchThem = false;
    Net.onOpen = () => {
      SFX.init();
      Net.send({ t: 'hello', p: myProfile() });
      if (Net.role === 'guest') {
        // players exist right away; the host's 'match' message fills in names and colors
        show('game');
        startGame('online', { role: 'guest', me: 1, profiles: [{ name: 'Host', color: '#ffffff', hat: 'none' }, myProfile()] });
        toast('Connected! Get ready…');
      } else lobby('Friend found!', 'Starting…', {});
    };
    Net.onClose = reason => { if (screen === 'menu') return; toast(reason || 'Opponent left the match', 3500); toMenu(); };
    Net.onError = msg => { lobby('Could not connect', '', { err: msg }); };
  }
  function onNet(m) {
    if (m.t === 'hello' && Net.role === 'host' && G.mode !== 'online') {
      guestProfile = m.p;
      const mine = myProfile();
      if (guestProfile.color === mine.color) guestProfile.color = COLORS.find(c => c !== mine.color);
      show('game');
      startGame('online', { role: 'host', me: 0, profiles: [mine, guestProfile] });
      toast(guestProfile.name + ' joined!');
    } else if (m.t === 'rematch') {
      rematchThem = true; toast('Opponent wants a rematch!');
      if (Net.role === 'host' && rematchMe) doRematch();
      else $('btnRematch').textContent = 'Rematch! (they\'re ready)';
    }
  }
  function rematch() {
    SFX.click();
    if (G.mode === 'bot') { $('results').classList.add('hidden'); startBot(); return; }
    if (rematchMe) return;
    rematchMe = true; $('btnRematch').textContent = 'Waiting…';
    Net.send({ t: 'rematch' });
    if (Net.role === 'host' && rematchThem) doRematch();
  }
  function doRematch() {
    rematchMe = rematchThem = false;
    hostStartMatch();
  }

  // ------------------------------------------------ cards
  function cardHTML(id) {
    const c = CARD_BY_ID[id], rc = RARITY[c.rar];
    return `<div class="tilt"><div class="bob"><div class="face"><div class="shine"></div>
      <div class="rar">${rc.name.toUpperCase()}</div><div class="ic">${c.icon}</div><div class="cname">${c.name}</div>
      <div class="cdesc">${c.desc}</div>
      <ul class="cstats">${c.good.map(s => `<li class="good">${s}</li>`).join('')}${c.bad.map(s => `<li class="bad">${s}</li>`).join('')}</ul>
      </div><div class="back">S</div></div></div>`;
  }
  function showCards(ids, picker, interactive) {
    pickedLocal = false;
    const el = $('cards'); el.classList.remove('hidden');
    $('cardsTitle').textContent = interactive ? 'PICK A CARD' : (picker.name.toUpperCase() + ' IS PICKING…');
    $('cardsTitle').style.color = picker.color;
    $('cardsSub').textContent = interactive ? 'You lost that round. Choose an upgrade and get your revenge.' : 'They lost the round, so they get an upgrade. Watch out…';
    const h = $('hand'); h.innerHTML = '';
    hand = ids.map((id, i) => {
      const d = document.createElement('div');
      d.className = 'card r' + CARD_BY_ID[id].rar + (interactive ? ' live' : '');
      d.style.setProperty('--rc', RARITY[CARD_BY_ID[id].rar].color);
      d.style.setProperty('--pc', picker.color);
      d.style.setProperty('--d', (-i * 0.4) + 's');
      d.style.setProperty('--rz', (i - 2) * 12 + 'deg');
      d.innerHTML = cardHTML(id);
      h.appendChild(d);
      setTimeout(() => { d.classList.add('dealt'); if (G.mode !== 'attract') SFX.flip(); }, 120 + i * 110);
      if (interactive) {
        d.addEventListener('mousemove', e => {
          const r = d.getBoundingClientRect();
          d.style.setProperty('--ry', ((e.clientX - r.left) / r.width - 0.5) * 22 + 'deg');
          d.style.setProperty('--rx', -((e.clientY - r.top) / r.height - 0.5) * 22 + 'deg');
        });
        d.addEventListener('mouseleave', () => { d.style.setProperty('--rx', '0deg'); d.style.setProperty('--ry', '0deg'); });
        d.addEventListener('mouseenter', () => { if (pickedLocal) return; SFX.hover(); send({ t: 'hov', i }); });
        d.addEventListener('click', () => {
          if (pickedLocal || !d.classList.contains('dealt')) return;
          pickedLocal = true; localPick(id);
        });
      }
      return d;
    });
  }
  function remoteHover(i) {
    hand.forEach((d, k) => d.classList.toggle('peek', k === i));
    if (hand[i]) SFX.hover();
  }
  function animatePick(id, p) {
    if (!hand.length) return;
    const ids = hand.map(d => d);
    const idx = G.pickCards ? G.pickCards.indexOf(id) : -1;
    SFX.pick();
    hand.forEach((d, k) => {
      d.classList.remove('peek', 'live');
      if (k === idx) {
        d.classList.add('chosen');
        const r = d.getBoundingClientRect(), hr = $('hand').getBoundingClientRect();
        const dx = (hr.left + hr.width / 2 - (r.left + r.width / 2)) / stageScale;
        d.style.transform = `translate(${dx}px, -30px) scale(1.25)`;
        setTimeout(() => {
          d.classList.add('fly');
          d.style.transform = `translate(${dx + (p.i === 0 ? -700 : 700)}px, 260px) scale(.2) rotate(${p.i === 0 ? -40 : 40}deg)`;
        }, 1100);
      } else setTimeout(() => d.classList.add('discard'), k * 50);
    });
    // burst on the arena behind the overlay
    const x = p.i === 0 ? 120 : W - 120;
    setTimeout(() => {
      burst(x, H - 40, 30, [p.color, '#ffffff', RARITY[CARD_BY_ID[id].rar].color], 700, { angle: -Math.PI / 2, arc: 0.9, type: 'spark', lmin: 0.3, lmax: 0.7 });
      ring(x, H - 40, 10, 120, RARITY[CARD_BY_ID[id].rar].color, 0.5, 6);
    }, 1500);
    void ids;
  }
  function hideCards() { $('cards').classList.add('hidden'); hand = []; }

  // ------------------------------------------------ results & progression
  function showResults(w) {
    const meWon = w === G.me;
    const opp = G.players[1 - G.me], me = G.players[G.me];
    const myScore = G.scores[G.me], oppScore = G.scores[1 - G.me];
    // xp
    const online = G.mode === 'online';
    let gain = (meWon ? (online ? 150 : [60, 100, 160][G.botLevel]) : (online ? 60 : 30)) + myScore * (online ? 25 : 15) + Math.round((G.stats.dmg[G.me] || 0) / 20);
    if (meWon) { prof.wins++; prof.streak++; prof.best = Math.max(prof.best, prof.streak); } else { prof.losses++; prof.streak = 0; }
    const startLvl = prof.lvl, startXp = prof.xp;
    prof.xp += gain; const unlocks = [];
    while (prof.xp >= xpNeed(prof.lvl)) { prof.xp -= xpNeed(prof.lvl); prof.lvl++; HATS.filter(h => h[2] === prof.lvl).forEach(h => unlocks.push(h[1])); }
    save();
    // screen
    setTimeout(() => {
      show('results');
      $('resTitle').textContent = meWon ? 'VICTORY!' : 'DEFEAT';
      $('resTitle').style.color = meWon ? me.color : '#ff8a9e';
      $('resScore').innerHTML = `<span style="color:${me.color}">${myScore}</span> – <span style="color:${opp.color}">${oppScore}</span> &nbsp;vs ${escapeHtml(opp.name)}`;
      $('resStreak').innerHTML = meWon && prof.streak >= 2 ? `<div class="streak">🔥 ${prof.streak} win streak!</div>` : '';
      const acc = G.stats.shots[G.me] ? Math.round(100 * Math.min(1, G.stats.hits[G.me] / G.stats.shots[G.me])) : 0;
      $('resStats').innerHTML = `<div><b>${Math.round(G.stats.dmg[G.me])}</b>damage dealt</div><div><b>${acc}%</b>volleys landed</div><div><b>${G.stats.kills[G.me]}</b>knockouts</div><div><b>${me.cards.length}</b>cards picked</div>`;
      $('btnRematch').textContent = 'Rematch';
      $('resUnlock').innerHTML = '';
      animateXp(startLvl, startXp, gain, unlocks);
    }, 1200);
    if (meWon) {
      SFX.win();
      for (let k = 0; k < 160; k++) setTimeout(() => part({ x: rand(0, W), y: -20, vx: rand(-80, 80), vy: rand(100, 400), life: 3, max: 3, size: rand(8, 14), color: [me.color, '#ffd23f', '#ffffff', '#4fe0c0', '#ff4f9a'][randi(5)], type: 'confetti', grav: 200, drag: 0.99, vr: rand(-10, 10) }), k * 12);
    } else SFX.lose();
  }
  function animateXp(lvl, xp, gain, unlocks) {
    let shown = 0, l = lvl, x = xp;
    $('resLvl').textContent = 'Level ' + l;
    const tick = () => {
      if (screen !== 'results') return;
      const stepN = Math.max(1, Math.ceil(gain / 60));
      const s = Math.min(stepN, gain - shown); shown += s; x += s;
      if (x >= xpNeed(l)) {
        x -= xpNeed(l); l++;
        $('resLvl').innerHTML = `<span class="lvlup">LEVEL ${l}!</span>`; SFX.levelUp();
        const hats = HATS.filter(h => h[2] === l).map(h => h[1]);
        if (hats.length) $('resUnlock').innerHTML = `<div class="lvlup" style="font-size:22px;margin-top:8px">🎩 New hat unlocked: ${hats.join(', ')}!</div>`;
      }
      $('resXp').textContent = '+' + shown + ' XP';
      $('resXpFill').style.width = (100 * x / xpNeed(l)) + '%';
      if (shown % 3 === 0) SFX.xp();
      if (shown < gain) setTimeout(tick, 22);
    };
    $('resXpFill').style.width = (100 * x / xpNeed(l)) + '%';
    setTimeout(tick, 600);
  }
  function hideResults() { if (screen === 'results') show('game'); }
  const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function init() {
    buildMenu(); refreshProfile();
    const q = new URLSearchParams(location.search);
    const code = (q.get('join') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    attract();
    if (code) joinRoom(code); else show('menu');
    if (matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches) toast('SCRAPPERS plays best on a computer with a mouse (or a gamepad).', 6000);
    const loop = t => { drawPreview(t / 1000); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }
  return { init, showCards, remoteHover, animatePick, hideCards, showResults, hideResults, onNet, toast, get screen() { return screen; }, prof: () => prof };
})();
