'use strict';
// Menus, lobby, card picking, results, levels and hats.
const COLORS = ['#ff8a3d', '#3dd6ff', '#ff4f9a', '#9be15d', '#ffd23f', '#a07bff'];
const HATS = [['none', 'No hat', 1], ['cap', 'Cap', 2], ['bow', 'Bow', 3], ['horns', 'Horns', 4], ['crown', 'Crown', 5], ['halo', 'Halo', 6], ['tophat', 'Top hat', 7], ['propeller', 'Propeller', 8], ['antenna', 'Antenna', 9], ['party', 'Party hat', 10], ['chef', 'Chef hat', 12]];
const BOT_NAMES = [['Bolt Jr.', 'Sprocket', 'Fuse'], ['Botto', 'Gizmo', 'Rivet'], ['MEGABOT', 'TITANIUM', 'OMEGA']];
const BOT_HATS = ['none', 'antenna', 'crown'];
const xpNeed = l => 100 + (l - 1) * 60;
const $ = id => document.getElementById(id);

const UI = (() => {
  const NAMES = ['Blob', 'Pip', 'Bonk', 'Squish', 'Mochi', 'Zap', 'Pebble', 'Noodle', 'Gumdrop', 'Biscuit'];
  let prof = load();
  let botLevel = +(localStorage.getItem('scr_diff') || 1);
  let botCount = +(localStorage.getItem('scr_bots') || 1);
  let duos = localStorage.getItem('scr_duos') === '1';
  // online duos: 0 off, then the three ways to split four seats into two pairs
  let duoMode = 0;
  const GIFTS = { BIRDDOG50: { id: 'bd50', sp: 50 } };
  const PAIRINGS = [null, [0, 0, 1, 1], [0, 1, 0, 1], [0, 1, 1, 0]];
  let screen = 'menu';
  let seats = [];             // lobby: [{ owner, name, color, hat, bl }]
  let hand = [], handOwner = -1, handLive = false, pickedLocal = false;

  function load() {
    let p = null;
    try { p = JSON.parse(localStorage.getItem('scr_profile')); } catch (e) {}
    const out = Object.assign({ name: NAMES[randi(NAMES.length)] + randi(100), color: COLORS[0], hat: 'none', xp: 0, lvl: 1, wins: 0, losses: 0, streak: 0, best: 0 }, p || {});
    // skill points arrived after some people had already levelled up: give them 1 per level so far
    if (out.sp === undefined) { out.sp = out.lvl - 1; out.build = null; }
    // prestige used to keep your level: anyone who prestiged back then goes back to level 1 once
    if (out.prest > 0 && !out.prLvl) { out.lvl = 1; out.xp = 0; out.prLvl = 1; }
    // builds over the subclass limit (or with old skills) lose the extras: hand those points back once
    const raw = out.build, clean = cleanBuild(raw);
    const back = raw && clean ? buildSpent(raw) - buildSpent(clean) : 0;
    out.build = clean;
    if (back > 0) { out.sp += back; out.refund = back; localStorage.setItem('scr_profile', JSON.stringify(out)); }
    return out;
  }
  function save() { localStorage.setItem('scr_profile', JSON.stringify(prof)); }
  const unlocked = h => (HATS.find(x => x[0] === h) || [0, 0, 99])[2] <= prof.lvl;
  const myProfile = () => ({ name: prof.name, color: prof.color, hat: unlocked(prof.hat) ? prof.hat : 'none', lvl: prof.lvl, sk: prof.build, pp: prof.prest || 0 });
  const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function toast(msg, ms = 2600) {
    const t = $('toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), ms);
  }
  function show(name) {
    if (name === 'menu' || name === 'lobby') Tune.useLocal(); // back to your own numbers (online guests borrow the host's)
    screen = name;
    ['menu', 'lobby', 'results', 'skills', 'practice'].forEach(s => $(s).classList.toggle('hidden', s !== name));
    $('ingame').classList.toggle('hidden', name !== 'game' && name !== 'results');
    $('testbar').classList.toggle('hidden', name !== 'test');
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
    $('diff').addEventListener('click', e => {
      const d = e.target.dataset.d, n = e.target.dataset.n, duo = e.target.dataset.duo;
      if (d !== undefined) { botLevel = +d; localStorage.setItem('scr_diff', d); }
      if (n !== undefined) { botCount = +n; localStorage.setItem('scr_bots', n); }
      if (duo !== undefined) { // duos needs four players, so it brings in three bots
        duos = !(duos && botCount === 3); if (duos) { botCount = 3; localStorage.setItem('scr_bots', '3'); }
        localStorage.setItem('scr_duos', duos ? '1' : '0');
        if (duos) toast('👥 Duos: you and a bot vs two bots');
      }
      if (d !== undefined || n !== undefined || duo !== undefined) { SFX.init(); SFX.click(); refreshProfile(); }
    });
    $('btnOnline').onclick = () => { SFX.init(); SFX.click(); hostRoom(); };
    $('btnBot').onclick = () => { SFX.init(); SFX.click(); startBot(); };
    practiceEvents();
    // test range panel (buttons let go of focus so Space still blocks)
    $('tbCard').innerHTML = RARITY.map((r, k) => `<optgroup label="${r.name}">` + CARDS.filter(c => c.rar === k).map(c => `<option value="${c.id}">${c.icon} ${escapeHtml(c.name)}</option>`).join('') + '</optgroup>').join('');
    const tb = (id, fn) => { $(id).onclick = e => { fn(); SFX.click(); e.currentTarget.blur(); }; };
    tb('tbSpawn', () => spawnDummy());
    tb('tbClear', () => clearDummies());
    tb('tbGive', () => { testGiveCard($('tbCard').value); toast(CARD_BY_ID[$('tbCard').value].name + ' added'); });
    tb('tbNoCards', () => testClearCards());
    tb('tbSetup', () => { G.mode = 'none'; G.players = []; G.bullets = []; openPractice(); });
    document.querySelectorAll('#testbar .tb-sw').forEach(b => { b.onclick = () => { if (!G.prc) return; G.prc[b.dataset.sw] = !G.prc[b.dataset.sw]; if (prc) { prc[b.dataset.sw] = G.prc[b.dataset.sw]; prSave(); } syncTestbar(); SFX.click(); b.blur(); }; });
    $('tbCard').addEventListener('change', e => e.target.blur());
    $('btnSkills').onclick = () => { SFX.init(); SFX.click(); openSkills(); };
    $('skClose').onclick = () => { SFX.click(); show('menu'); refreshProfile(); };
    $('skReset').onclick = resetTree;
    $('skPrestige').onclick = prestige;
    // join a room someone else made: type its code, or paste the whole link
    const tryJoin = () => {
      const raw = $('joinCode').value.trim(), m = raw.match(/join=([A-Za-z0-9]+)/);
      const code = (m ? m[1] : raw).toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (code.length !== 5) { const el = $('joinCode'); el.classList.remove('bad'); void el.offsetWidth; el.classList.add('bad'); toast('Room codes are 5 letters, like G5A7N'); el.focus(); return; }
      SFX.init(); SFX.click(); $('joinCode').value = ''; $('joinCode').blur(); joinRoom(code);
    };
    $('btnJoin').onclick = tryJoin;
    $('joinCode').addEventListener('keydown', e => { if (e.key === 'Enter') tryJoin(); });
    $('btnCancel').onclick = () => { SFX.click(); toMenu(); };
    $('btnCopy').onclick = copyLink;
    $('btnAddBot').onclick = () => { SFX.click(); addBotSeat(); };
    $('btnStart').onclick = () => { SFX.click(); hostStart(); };
    $('btnDuoMode').onclick = () => { if (seats.length !== 4) return; SFX.click(); duoMode = (duoMode + 1) % 4; broadcastSeats(); };
    $('btnRematch').onclick = rematch;
    $('btnLobby').onclick = () => { SFX.click(); hostBackToLobby(); };
    $('btnMenu').onclick = () => { SFX.click(); toMenu(); };
    $('btnMute').onclick = () => { const m = SFX.toggle(); $('btnMute').textContent = m ? '🔇' : '🔊'; };
    $('btnMute').textContent = SFX.muted ? '🔇' : '🔊';
    $('btnLeave').onclick = () => { if (confirm('Leave this match?')) toMenu(); };
    addEventListener('keydown', e => {
      if (e.target.tagName === 'INPUT') return;
      if (e.code === 'KeyM') $('btnMute').click();
      if (e.target.tagName === 'SELECT') return;
      if (e.code === 'Escape' && (screen === 'game' || screen === 'test')) $('btnLeave').click();
      if (e.code === 'KeyF' && screen === 'test' && !e.repeat) spawnDummy();
      if (e.code === 'Escape' && screen === 'skills') $('skClose').click();
      if (e.code === 'Escape' && screen === 'practice') $('prBack').click();
    });
    addEventListener('pointerdown', () => SFX.init(), { once: true });
  }
  function refreshProfile() {
    $('winN').textContent = TUNE.winRounds + ' round' + (TUNE.winRounds === 1 ? '' : 's');
    const tn = Tune.changed(Tune.load()); $('tuneN').textContent = tn + ' changed'; $('tuneN').classList.toggle('hidden', !tn);
    $('lvl').textContent = 'LV ' + prof.lvl;
    $('xpfill').style.width = (100 * prof.xp / xpNeed(prof.lvl)) + '%';
    $('swatches').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.c === prof.color));
    const h = HATS.find(x => x[0] === prof.hat);
    $('hatName').textContent = h ? h[1] : 'No hat';
    $('diff').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.duo !== undefined ? duos && botCount === 3 : b.dataset.d !== undefined ? +b.dataset.d === botLevel : +b.dataset.n === botCount));
    $('stWins').textContent = prof.wins; $('stStreak').textContent = prof.streak; $('stBest').textContent = prof.best;
    $('skBadge').textContent = prof.sp; $('skBadge').classList.toggle('hidden', !prof.sp);
    $('skCls').textContent = (prof.prest ? '⭐' + prof.prest + ' ' : '') + (prof.build ? buildLabel(prof.build) : 'pick a class!');
  }
  let previewBounce = 0, lastMX = 0, lastMY = 0;
  addEventListener('mousemove', e => { lastMX = e.clientX; lastMY = e.clientY; });
  function drawPreview(t) {
    const c = $('preview'); if (!c || screen !== 'menu') return;
    const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
    g.scale(2, 2);
    previewBounce = Math.max(0, previewBounce - 0.03);
    const hop = Math.abs(Math.sin(t * 2.2)) * 14 + previewBounce * 20;
    const sq = 1 + Math.sin(t * 4.4) * 0.05;
    const r = c.getBoundingClientRect();
    const aim = Math.atan2(lastMY - (r.top + r.height / 2), lastMX - (r.left + r.width / 2));
    g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(85, 132, 34 - hop * 0.6, 7, 0, 0, TAU); g.fill();
    drawAvatar(g, 85, 96 - hop, 34, prof.color, prof.hat, aim, t, prof.build, { sqx: 1 / sq, sqy: sq, blink: (t % 3.5) < 0.12 });
  }

  // the menu background: a few bots brawling
  function attract() {
    const n = 2 + randi(3), cols = COLORS.slice().sort(() => Math.random() - 0.5);
    const players = [];
    for (let i = 0; i < n; i++) { const c = CLASSES[randi(CLASSES.length)]; players.push({ name: 'Bot', color: cols[i], hat: HATS[randi(HATS.length)][0], owner: 'b', bl: 1, sk: { c: c.id, s: Math.random() < 0.7 ? c.subs[randi(2)].id : '', n: {} } }); }
    startGame('attract', { players });
  }
  function toMenu() {
    Net.close();
    if (location.search.includes('join=')) { const q = new URLSearchParams(location.search); q.delete('join'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '')); }
    seats = [];
    $('results').classList.add('hidden');
    show('menu'); refreshProfile(); attract();
  }

  // ------------------------------------------------ bots
  function botSeat(k, level, taken) {
    const color = COLORS.find(c => !taken.includes(c)) || COLORS[k % COLORS.length];
    return { owner: 'b', name: BOT_NAMES[level][k % 3], color, hat: BOT_HATS[level], bl: level };
  }
  function startBot() {
    const me = Object.assign({ owner: 0 }, myProfile());
    const list = [me];
    for (let k = 0; k < botCount; k++) list.push(botSeat(k, botLevel, list.map(s => s.color)));
    if (duos && list.length === 4) list.forEach((s, k) => { s.tm = PAIRINGS[1][k]; });
    show('game');
    startGame('bot', { botLevel, players: list });
  }

  // ------------------------------------------------ practice room
  // setup (saved in this browser): map, switches, and a loadout for each bot
  let prc = null, prTab = 0;
  function prLoad() {
    let c = null; try { c = JSON.parse(localStorage.getItem('scr_practice')); } catch (e) {}
    c = Object.assign({ map: 'test', move: false, shoot: false, block: false, level: 1, bots: [] }, c || {});
    if (!Array.isArray(c.bots) || !c.bots.length) c.bots = [defaultPracticeBot()];
    c.bots = c.bots.slice(0, PRACTICE_MAX).map(b => Object.assign(defaultPracticeBot(), b));
    if (c.map !== 'test' && !MAPS[c.map]) c.map = 'test';
    return c;
  }
  const prSave = () => localStorage.setItem('scr_practice', JSON.stringify(prc));
  const prColor = k => DUMMY_COLORS[k % DUMMY_COLORS.length];
  function openPractice() {
    prc = prc || prLoad(); prTab = Math.min(prTab, prc.bots.length - 1);
    show('practice'); renderPractice();
  }
  function renderPractice() {
    const maps = [['test', TEST_MAP]].concat(MAPS.map((m, i) => [i, m]));
    $('prMaps').innerHTML = maps.map(([i, m]) => `<button data-map="${i}" class="${String(prc.map) === String(i) ? 'on' : ''}" style="background:linear-gradient(135deg,${m.bg[0]},${m.bg[1]})">${i === 'test' ? '🎯 ' : ''}${escapeHtml(m.name)}</button>`).join('');
    $('prCount').textContent = prc.bots.length;
    document.querySelectorAll('#practice .pr-sw').forEach(b => b.classList.toggle('on', !!prc[b.dataset.sw]));
    $('prLevel').querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.l === prc.level));
    const can = [prc.move && 'move', prc.shoot && 'shoot', prc.block && 'block'].filter(Boolean);
    $('prNote').textContent = can.length ? 'The bots will ' + can.join(', ').replace(/, ([^,]*)$/, ' and $1') + '. They come back a moment after you knock them out, and so do you.'
      : 'All switches off: the bots are training dummies that stand still and watch you. Each shows the damage it takes.';
    $('prTabs').innerHTML = prc.bots.map((b, k) => `<button data-tab="${k}" class="${k === prTab ? 'on' : ''}" style="--c:${prColor(k)}">🤖 Bot ${k + 1}${b.c ? ' · ' + CLASS_BY_ID[b.c].icon : ''}</button>`).join('');
    renderBotEditor();
  }
  function renderBotEditor() {
    const b = prc.bots[prTab], cls = b.c && CLASS_BY_ID[b.c];
    const subs = cls ? [b.s, ...(b.x || [])].filter(Boolean) : [];
    let h = `<div class="pr-top"><canvas id="prAvatar" width="168" height="168"></canvas><div>
      <div class="pr-hp">❤️ Health <input type="number" id="prHp" min="1" max="100000" step="10" value="${b.hp}"> <small style="opacity:.6">(players have ${BASE_STATS.maxhp})</small></div>
      <div style="margin-top:8px;display:flex;gap:6px"><button class="pr-mini" id="prCopy">📋 Copy this bot to all bots</button><button class="pr-mini" id="prReset">↺ Reset this bot</button></div></div></div>`;
    h += `<div class="pr-sec">Class <small>sets its strengths, weaknesses and look</small></div><div class="pr-chips">`
      + `<button class="pr-chip ${cls ? '' : 'on'}" data-cls="">⚪ No class</button>`
      + CLASSES.map(c => `<button class="pr-chip ${b.c === c.id ? 'on' : ''}" data-cls="${c.id}" title="${escapeHtml(c.pros.concat(c.cons).join(' · '))}">${c.icon} ${escapeHtml(c.name)}</button>`).join('') + '</div>';
    if (cls) {
      h += `<div class="pr-sec">Subclasses <small>pick up to ${MAX_SUBS}; the first one sets its look</small></div><div class="pr-chips">`
        + cls.subs.map(sb => `<button class="pr-chip ${subs.includes(sb.id) ? 'on' : ''}" data-sub="${sb.id}" title="${escapeHtml(sb.sig.name + ': ' + sb.sig.desc)}">${sb.icon} ${escapeHtml(sb.name)}${subs.indexOf(sb.id) === 0 && subs.length > 1 ? ' ①' : ''}</button>`).join('') + '</div>';
      const nodes = cls.nodes.concat(...subs.map(id => cls.subs.find(sb => sb.id === id).nodes));
      h += `<div class="pr-sec">Skills <small>hover a name to see what it does</small><span class="pr-mini" style="margin-left:auto;cursor:pointer" id="prMax">⬆ Max all</span><span class="pr-mini" style="cursor:pointer" id="prZero">0 all</span></div><div class="pr-nodes">`
        + nodes.map(nd => { const r = (b.n || {})[nd.id] || 0; return `<div class="pr-node ${r ? 'on' : ''}"><span class="nm" title="${escapeHtml(nd.desc)}">${nd.icon} ${escapeHtml(nd.name)}</span><button data-dn="${nd.id}" data-d="-1">−</button><b>${r}/${nd.max}</b><button data-dn="${nd.id}" data-d="1">+</button></div>`; }).join('') + '</div>';
    }
    const opts = RARITY.map((r, k) => `<optgroup label="${r.name}">` + CARDS.filter(c => c.rar === k).map(c => `<option value="${c.id}">${c.icon} ${escapeHtml(c.name)}</option>`).join('') + '</optgroup>').join('');
    h += `<div class="pr-sec">Cards <small>${b.cards.length ? b.cards.length + ' card' + (b.cards.length > 1 ? 's' : '') : 'none yet'}</small></div>
      <div style="display:flex;gap:6px"><select id="prCardSel">${opts}</select><button class="pr-mini" id="prAddCard">🃏 Give card</button>${b.cards.length ? '<button class="pr-mini" id="prNoCards">Remove all</button>' : ''}</div>
      <div class="pr-cards">${b.cards.map((id, k) => { const c = CARD_BY_ID[id]; return c ? `<span class="pr-card" style="--c:${RARITY[c.rar].color}" title="${escapeHtml(c.good.concat(c.bad).join(' · '))}">${c.icon} ${escapeHtml(c.name)}<button data-rmcard="${k}">✕</button></span>` : ''; }).join('')}</div>`;
    $('prEdit').innerHTML = h;
    if (prc.lastCard && CARD_BY_ID[prc.lastCard]) $('prCardSel').value = prc.lastCard;
    const cv = $('prAvatar'), g = cv.getContext('2d'); g.scale(2, 2);
    drawAvatar(g, 42, 46, 28, prColor(prTab), 'none', 0, 0, b.c ? { c: b.c, s: b.s || '', x: b.x || [], n: b.n || {} } : null, {});
  }
  function practiceEvents() {
    const changed = (all) => { prSave(); all ? renderPractice() : renderBotEditor(); };
    $('btnTest').onclick = () => { SFX.init(); SFX.click(); openPractice(); };
    $('prBack').onclick = () => { SFX.click(); toMenu(); };
    $('prStart').onclick = () => { SFX.click(); prSave(); startPracticeRoom(); };
    $('prLess').onclick = () => { if (prc.bots.length > 1) { prc.bots.pop(); prTab = Math.min(prTab, prc.bots.length - 1); SFX.click(); changed(true); } };
    $('prMore').onclick = () => { if (prc.bots.length < PRACTICE_MAX) { prc.bots.push(JSON.parse(JSON.stringify(prc.bots[prc.bots.length - 1]))); prTab = prc.bots.length - 1; SFX.click(); changed(true); } else toast('Up to ' + PRACTICE_MAX + ' bots'); };
    $('practice').addEventListener('click', e => {
      const t = e.target.closest('button,[id]'); if (!t) return;
      const b = prc.bots[prTab], d = t.dataset;
      if (d.map !== undefined) { prc.map = d.map === 'test' ? 'test' : +d.map; SFX.click(); changed(true); }
      else if (d.sw) { prc[d.sw] = !prc[d.sw]; SFX.click(); changed(true); }
      else if (d.l !== undefined) { prc.level = +d.l; SFX.click(); changed(true); }
      else if (d.tab !== undefined) { prTab = +d.tab; SFX.click(); renderPractice(); }
      else if (d.cls !== undefined) { if (b.c !== d.cls) { b.c = d.cls; b.s = ''; b.x = []; b.n = {}; } SFX.click(); changed(true); }
      else if (d.sub) {
        let subs = [b.s, ...(b.x || [])].filter(Boolean);
        if (subs.includes(d.sub)) {
          subs = subs.filter(id => id !== d.sub);
          for (const nd of CLASS_BY_ID[b.c].subs.find(sb => sb.id === d.sub).nodes) delete b.n[nd.id];
        } else if (subs.length < MAX_SUBS) subs.push(d.sub);
        else { toast('A bot can have ' + MAX_SUBS + ' subclasses at most (change that on the Tuning page)'); return; }
        b.s = subs[0] || ''; b.x = subs.slice(1); SFX.click(); changed(false);
      }
      else if (d.dn) {
        const cls = CLASS_BY_ID[b.c], nd = cls.nodes.concat(...cls.subs.map(sb => sb.nodes)).find(x => x.id === d.dn);
        const r = clamp(((b.n || {})[d.dn] || 0) + +d.d, 0, nd.max); b.n = b.n || {}; if (r) b.n[d.dn] = r; else delete b.n[d.dn];
        SFX.tick(r); changed(false);
      }
      else if (t.id === 'prMax' || t.id === 'prZero') {
        const cls = CLASS_BY_ID[b.c], subs = [b.s, ...(b.x || [])].filter(Boolean);
        b.n = {}; if (t.id === 'prMax') for (const nd of cls.nodes.concat(...subs.map(id => cls.subs.find(sb => sb.id === id).nodes))) b.n[nd.id] = nd.max;
        SFX.click(); changed(false);
      }
      else if (t.id === 'prAddCard') { const id = $('prCardSel').value; prc.lastCard = id; b.cards.push(id); SFX.click(); changed(false); }
      else if (t.id === 'prNoCards') { b.cards = []; SFX.click(); changed(false); }
      else if (d.rmcard !== undefined) { b.cards.splice(+d.rmcard, 1); SFX.click(); changed(false); }
      else if (t.id === 'prCopy') { prc.bots = prc.bots.map(() => JSON.parse(JSON.stringify(b))); SFX.click(); toast('Every bot now matches Bot ' + (prTab + 1)); changed(true); }
      else if (t.id === 'prReset') { prc.bots[prTab] = defaultPracticeBot(); SFX.click(); changed(true); }
    });
    $('practice').addEventListener('change', e => {
      if (e.target.id === 'prHp') { const v = Math.round(+e.target.value); prc.bots[prTab].hp = v >= 1 ? Math.min(100000, v) : TUNE.dummyHp; changed(false); }
    });
  }
  function startPracticeRoom() {
    show('test'); $('ingame').classList.remove('hidden');
    startPractice(Object.assign({ owner: 0 }, myProfile()), JSON.parse(JSON.stringify(prc)));
    syncTestbar();
  }
  function syncTestbar() { document.querySelectorAll('#testbar .tb-sw').forEach(b => b.classList.toggle('on', !!(G.prc && G.prc[b.dataset.sw]))); }


  // ------------------------------------------------ online: lobby
  function linkFor(code) {
    const q = new URLSearchParams(location.search); q.delete('join'); q.set('join', code);
    return location.origin + location.pathname + '?' + q.toString();
  }
  function lobby(title, text, opts = {}) {
    show('lobby');
    $('lobbyTitle').textContent = title; $('lobbyText').textContent = text;
    $('linkbox').classList.toggle('hidden', !opts.link); $('lobbyCodeWrap').classList.toggle('hidden', !opts.code);
    $('lobbyDots').classList.toggle('hidden', !!opts.err || !!opts.seats);
    $('seats').classList.toggle('hidden', !opts.seats);
    $('lobbyErr').classList.toggle('hidden', !opts.err); $('lobbyErr').textContent = opts.err || '';
    if (opts.code) $('lobbyCode').textContent = opts.code;
    if (opts.link) $('lobbyLink').value = opts.link;
    const host = Net.role === 'host' && opts.seats;
    $('btnAddBot').classList.toggle('hidden', !host); $('btnStart').classList.toggle('hidden', !host); $('btnDuoMode').classList.toggle('hidden', !host);
    $('btnCancel').textContent = opts.seats ? 'Leave' : 'Back';
    if (opts.seats) renderSeats();
  }
  let shownSeats = new Set();
  function renderSeats() {
    const host = Net.role === 'host';
    const keyOf = s => s.owner + ':' + s.name + ':' + s.color, now = new Set(seats.map(keyOf));
    let html = '';
    for (let k = 0; k < 4; k++) {
      const s = seats[k];
      if (!s) { html += `<div class="seat empty"><div class="blob"></div>${host ? 'Waiting for a friend…' : 'Open seat'}</div>`; continue; }
      const tag = s.owner === 'b' ? 'BOT · ' + ['EASY', 'NORMAL', 'HARD'][s.bl] : s.owner === 0 ? 'HOST' : 'PLAYER';
      const you = (host && s.owner === 0) || (!host && s.owner === Net.myId);
      const tm = seatTeams() ? TEAMS[seatTeams()[k]] : null;
      html += `<div class="seat${shownSeats.has(keyOf(s)) ? '' : ' new'}" style="border-color:${s.color}${tm ? ';box-shadow:0 0 0 3px ' + tm.color : ''}">${tm ? `<div class="team" style="background:${tm.color}">${tm.name}</div>` : ''}<div class="blob" style="background:${s.color}"></div><div class="nm" style="color:${s.color}">${escapeHtml(s.name)}</div><div class="tag">${you ? 'YOU · ' : ''}${tag}</div>${s.sk && cleanBuild(s.sk) ? `<div class="bl">${escapeHtml(buildLabel(s.sk))}</div>` : ''}${host && s.owner !== 0 ? `<button class="kick" data-k="${k}" title="Remove">✕</button>` : ''}</div>`;
    }
    $('seats').innerHTML = html; shownSeats = now;
    $('seats').querySelectorAll('.kick').forEach(b => b.onclick = () => { SFX.click(); kickSeat(+b.dataset.k); });
    if (host) {
      $('btnStart').disabled = seats.length < 2; $('btnStart').style.opacity = seats.length < 2 ? 0.5 : 1;
      $('btnAddBot').disabled = seats.length >= 4; $('btnAddBot').style.opacity = seats.length >= 4 ? 0.5 : 1;
      const dm = $('btnDuoMode'), on = !!seatTeams();
      dm.disabled = seats.length !== 4; dm.classList.toggle('on', on);
      dm.textContent = seats.length !== 4 ? '👥 Duos (needs 4)' : on ? '👥 Duos: ' + ['', '1+2 vs 3+4', '1+3 vs 2+4', '1+4 vs 2+3'][duoMode] : '👥 Duos: off';
      $('lobbyText').textContent = seats.length < 2 ? 'Send this link to up to 3 friends (or add bots), then start.' : `${seats.length} players ready. Start whenever you like — more can still join.`;
    }
  }
  // teams for the seats as they stand (duos only with exactly four)
  function seatTeams() { return seats.length === 4 && duoMode ? PAIRINGS[duoMode] : null; }
  function broadcastSeats() { Net.send({ t: 'lobby', seats, duo: duoMode }); renderSeats(); }
  function freeColor(want) { const taken = seats.map(s => s.color); return taken.includes(want) ? (COLORS.find(c => !taken.includes(c)) || want) : want; }
  function addBotSeat() {
    if (seats.length >= 4) return;
    const k = seats.filter(s => s.owner === 'b').length;
    seats.push(botSeat(k, botLevel, seats.map(s => s.color)));
    broadcastSeats();
  }
  function kickSeat(k) {
    const s = seats[k]; if (!s || s.owner === 0) return;
    seats.splice(k, 1);
    if (s.owner !== 'b') Net.kick(s.owner);
    broadcastSeats();
  }
  function copyLink() {
    const v = $('lobbyLink').value; SFX.click();
    const done = () => { $('btnCopy').textContent = 'Copied!'; setTimeout(() => $('btnCopy').textContent = 'Copy', 1500); };
    if (navigator.clipboard) navigator.clipboard.writeText(v).then(done, () => { $('lobbyLink').select(); document.execCommand('copy'); done(); });
    else { $('lobbyLink').select(); document.execCommand('copy'); done(); }
  }
  function hostLobbyScreen() {
    lobby('Room ready!', '', { code: Net.code, link: linkFor(Net.code), seats: true });
  }
  function hostRoom() {
    lobby('Opening a room…', 'Talking to the matchmaking server.', {});
    wireNet();
    seats = [Object.assign({ owner: 0 }, myProfile())]; duoMode = 0;
    Net.accepting = () => screen === 'lobby' && seats.length < 4;
    Net.onReady = () => hostLobbyScreen();
    Net.host(Net.makeCode());
  }
  function joinRoom(code) {
    lobby('Joining room ' + code + '…', 'Connecting to your friend.', {});
    wireNet();
    Net.join(code);
  }
  function wireNet() {
    // guest: connected to the host
    Net.onOpen = () => {
      SFX.init();
      Net.send({ t: 'hello', p: myProfile() });
      lobby('You\'re in!', 'Waiting for the host to start the match…', { seats: true });
    };
    Net.onClose = reason => { if (screen === 'menu') return; toast(reason || 'The host left', 3500); toMenu(); };
    Net.onError = msg => { lobby('Could not connect', '', { err: msg }); };
    Net.onStatus = t => { if (screen === 'lobby' && !Net.connected) $('lobbyText').textContent = t; };
    // host: guests coming and going
    Net.onPeerJoin = () => {};
    Net.onPeerLeave = id => {
      const k = seats.findIndex(s => s.owner === id);
      if (k >= 0) { const s = seats[k]; seats.splice(k, 1); if (screen === 'lobby') { broadcastSeats(); toast(s.name + ' left'); } }
      if (G.mode === 'online') { const p = G.players.find(q => q.owner === id && !q.gone); if (p) dispatch({ t: 'left', i: p.i }); }
    };
  }
  function onNet(m, from) {
    if (m.t === 'hello' && Net.role === 'host') {
      if (seats.some(s => s.owner === from)) return;
      if (seats.length >= 4 || screen !== 'lobby') { Net.kick(from); return; }
      const s = Object.assign({ owner: from }, m.p, { color: freeColor(m.p.color) });
      seats.push(s); broadcastSeats(); SFX.point(); toast(s.name + ' joined!');
    } else if (m.t === 'lobby' && Net.role === 'guest') {
      seats = m.seats; duoMode = m.duo || 0;
      if (screen === 'lobby') renderSeats();
    } else if (m.t === 'lobbyback' && Net.role === 'guest') {
      G.mode = 'none'; lobby('Back in the lobby', 'Waiting for the host to start the next match…', { seats: true });
      attract();
    }
  }
  function hostStart() {
    if (seats.length < 2) return;
    show('game');
    const tms = seatTeams();
    startGame('online', { role: 'host', myId: 0, players: seats.map((s, k) => ({ name: s.name, color: s.color, hat: s.hat, owner: s.owner, bl: s.bl, sk: s.sk, pp: s.pp, tm: tms ? tms[k] : undefined })) });
  }
  // guest: the host started a match
  function enterMatch() {
    if (G.mode === 'online' && screen !== 'lobby') return;
    show('game');
    startGame('online', { role: 'guest', myId: Net.myId });
    toast('Here we go!');
  }
  function hostBackToLobby() {
    // keep the people still here, drop anyone who left
    seats = seats.filter(s => s.owner === 0 || s.owner === 'b' || G.players.some(p => p.owner === s.owner && !p.gone));
    Net.send({ t: 'lobbyback' });
    G.tasks = [];
    hostLobbyScreen();
    broadcastSeats();
    attract(); G.mode = 'attract';
  }
  function rematch() {
    SFX.click();
    if (G.mode === 'bot') { $('results').classList.add('hidden'); startBot(); return; }
    if (Net.role === 'host') { show('game'); hostStartMatch(); }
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
  // Everyone who lost the round picks at once. You see your own hand; if you won, you watch the
  // only picker's hand (two players) or a row of who is still choosing.
  function showPick(hands) {
    const pickers = Object.keys(hands).map(Number);
    const me = G.players[G.me];
    $('cards').classList.remove('hidden');
    $('hand').innerHTML = ''; hand = []; handOwner = -1;
    if (me && me.ctrl === 'human' && hands[me.i]) dealHand(hands[me.i], me, true);
    else if (pickers.length === 1) dealHand(hands[pickers[0]], G.players[pickers[0]], false);
    else { $('cardsTitle').textContent = 'PICKING CARDS…'; $('cardsTitle').style.color = '#ffe9a8'; $('cardsSub').textContent = 'Everyone who lost that round gets an upgrade. Watch out…'; }
    renderPills();
  }
  function dealHand(ids, picker, interactive) {
    pickedLocal = false; handOwner = picker.i; handLive = interactive;
    $('cardsTitle').textContent = interactive ? 'PICK A CARD' : (picker.name.toUpperCase() + ' IS PICKING…');
    $('cardsTitle').style.color = picker.color;
    $('cardsSub').textContent = interactive ? 'You lost that round. Choose an upgrade and get your revenge.' : 'They lost the round, so they get an upgrade. Watch out…';
    const h = $('hand');
    hand = ids.map((id, i) => {
      const d = document.createElement('div');
      d.className = 'card r' + CARD_BY_ID[id].rar + (interactive ? ' live' : '');
      d.style.setProperty('--rc', RARITY[CARD_BY_ID[id].rar].color);
      d.style.setProperty('--pc', picker.color);
      d.style.setProperty('--d', (-i * 0.4) + 's');
      d.style.setProperty('--rz', (i - 2) * 12 + 'deg');
      d.innerHTML = cardHTML(id);
      h.appendChild(d);
      const legend = CARD_BY_ID[id].rar === 3;
      setTimeout(() => { d.classList.add('dealt'); SFX.flip(); if (legend) { SFX.legendary(); toast('✨ A LEGENDARY card appeared!', 2200); } }, 120 + i * 110 + (legend ? 450 : 0));
      if (interactive) {
        d.addEventListener('mousemove', e => {
          const r = d.getBoundingClientRect();
          d.style.setProperty('--ry', ((e.clientX - r.left) / r.width - 0.5) * 22 + 'deg');
          d.style.setProperty('--rx', -((e.clientY - r.top) / r.height - 0.5) * 22 + 'deg');
        });
        d.addEventListener('mouseleave', () => { d.style.setProperty('--rx', '0deg'); d.style.setProperty('--ry', '0deg'); });
        d.addEventListener('mouseenter', () => { if (pickedLocal) return; SFX.hover(); if (G.pending && G.pending.size === 1) send({ t: 'hov', i }); });
        d.addEventListener('click', () => {
          if (pickedLocal || !d.classList.contains('dealt')) return;
          pickedLocal = true; localPick(picker.i, id);
        });
      }
      return d;
    });
  }
  function renderPills() {
    const el = $('pickWait');
    const pickers = G.hands ? Object.keys(G.hands).map(Number) : [];
    if (pickers.length < 2) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    el.innerHTML = pickers.map(i => {
      const p = G.players[i]; if (!p) return '';
      const done = !G.pending.has(i), last = done && p.cards.length ? CARD_BY_ID[p.cards[p.cards.length - 1]] : null;
      const st = p.gone ? 'left' : done ? (last ? `${last.icon} ${last.name}` : 'done') : '<span class="thinking">choosing…</span>';
      return `<div class="pill${done ? ' done' : ''}" style="--pc:${p.color}"><i></i>${escapeHtml(p.name)} <span class="st">${st}</span></div>`;
    }).join('');
  }
  function remoteHover(i) {
    if (handLive) return;
    hand.forEach((d, k) => d.classList.toggle('peek', k === i));
    if (hand[i]) SFX.hover();
  }
  function onGrant(who, c) {
    if (who >= 0 && who === handOwner && hand.length) {
      animatePick(c, G.players[who]);
      if (handLive && G.pending.size > 0) setTimeout(() => { if (G.phase === 'pick') { $('cardsTitle').textContent = 'WAITING FOR THE OTHERS…'; $('cardsSub').textContent = 'Nice pick. Let\'s see what they take.'; } }, 1300);
    } else if (who >= 0) SFX.flip();
    renderPills();
  }
  function animatePick(id, p) {
    const idx = (G.hands[p.i] || []).indexOf(id);
    SFX.pick();
    const N = G.players.length, stage = $('stage').getBoundingClientRect();
    hand.forEach((d, k) => {
      d.classList.remove('peek', 'live');
      if (k === idx) {
        d.classList.add('chosen');
        const r = d.getBoundingClientRect(), hr = $('hand').getBoundingClientRect();
        const dx = (hr.left + hr.width / 2 - (r.left + r.width / 2)) / stageScale;
        d.style.transform = `translate(${dx}px, -30px) scale(1.25)`;
        // then fly down to this player's card row
        const tx = ((W / N) * (p.i + 0.5)) - ((r.left - stage.left) / stageScale + r.width / stageScale / 2);
        const ty = (H - 28) - ((r.top - stage.top) / stageScale + r.height / stageScale / 2);
        setTimeout(() => { d.classList.add('fly'); d.style.transform = `translate(${tx}px, ${ty}px) scale(.15) rotate(${tx < 0 ? -40 : 40}deg)`; }, 1100);
      } else setTimeout(() => d.classList.add('discard'), k * 50);
    });
    const col = RARITY[CARD_BY_ID[id].rar].color;
    setTimeout(() => {
      const w = screenToWorld((W / N) * (p.i + 0.5), H - 40);
      burst(w.x, w.y, 30, [p.color, '#ffffff', col], 700, { angle: -Math.PI / 2, arc: 0.9, type: 'spark', lmin: 0.3, lmax: 0.7 });
      ring(w.x, w.y, 10, 120, col, 0.5, 6);
    }, 1500);
  }
  function hideCards() { $('cards').classList.add('hidden'); $('pickWait').classList.add('hidden'); hand = []; handOwner = -1; handLive = false; }

  // ------------------------------------------------ results & progression
  function showResults(w) {
    const me = G.players[G.me], meWon = w >= 0 && !!me && me.ctrl === 'human' && (w === G.me || (!!G.teams && G.teams[w] === G.teams[G.me]));
    const online = G.mode === 'online', N = G.players.length;
    const myScore = G.scores[G.me] || 0;
    const winBase = online ? 150 : [60, 100, 160][G.botLevel] * (1 + 0.35 * (N - 2));
    const gain = Math.round((meWon ? winBase : (online ? 60 : 30)) + myScore * (online ? 25 : 15) + (G.stats.dmg[G.me] || 0) / 20);
    if (meWon) { prof.wins++; prof.streak++; prof.best = Math.max(prof.best, prof.streak); } else { prof.losses++; prof.streak = 0; }
    const startLvl = prof.lvl, startXp = prof.xp;
    prof.xp += gain;
    while (prof.xp >= xpNeed(prof.lvl)) { prof.xp -= xpNeed(prof.lvl); prof.lvl++; }
    // skill points: one per level gained, multiplied by the win streak (after this match), up to x5
    const levels = prof.lvl - startLvl, mult = Math.min(STREAK_CAP, Math.max(1, prof.streak)), pts = levels * mult;
    prof.sp += pts;
    save();
    setTimeout(() => {
      show('results');
      const winner = G.players[w];
      $('resTitle').textContent = meWon ? 'VICTORY!' : (w < 0 ? 'MATCH OVER' : 'DEFEAT');
      $('resTitle').style.color = meWon ? me.color : '#ff8a9e';
      if (G.teams) {
        const tw = w >= 0 ? G.teams[w] : -1;
        $('resScore').innerHTML = (tw >= 0 ? `<div style="color:${TEAMS[tw].color}">${TEAMS[tw].name} TEAM WINS!</div>` : '') + `<div class="res-teams">${[0, 1].map(t => {
          const mem = G.players.filter(p => G.teams[p.i] === t), sc = Math.max(...mem.map(p => G.scores[p.i]));
          return `<div class="${t === tw ? 'won' : ''}" style="--tc:${TEAMS[t].color}"><div class="tn"><span>${TEAMS[t].name}</span><span>${sc}</span></div>${mem.map(p => `<div class="mem ${p.gone ? 'gone' : ''}" style="color:${p.color}">${escapeHtml(p.name)}${p.i === G.me && p.ctrl === 'human' ? ' (you)' : ''}</div>`).join('')}</div>`;
        }).join('')}</div>`;
      } else if (N === 2 && me) {
        const opp = G.players[1 - G.me];
        $('resScore').innerHTML = `<span style="color:${me.color}">${myScore}</span> – <span style="color:${opp.color}">${G.scores[1 - G.me]}</span> &nbsp;vs ${escapeHtml(opp.name)}`;
      } else {
        const order = G.players.slice().sort((a, b) => (G.scores[b.i] - G.scores[a.i]) || (a.i === w ? -1 : b.i === w ? 1 : 0));
        $('resScore').innerHTML = (winner && !meWon ? `<div style="color:${winner.color}">${escapeHtml(winner.name)} wins!</div>` : '') +
          `<div class="ranks">${order.map((p, k) => `<div class="${p.gone ? 'gone' : ''}" style="color:${p.color}"><span>${k + 1}. ${escapeHtml(p.name)}${p.i === G.me && p.ctrl === 'human' ? ' (you)' : ''}</span><span>${G.scores[p.i]}</span></div>`).join('')}</div>`;
      }
      $('resStreak').innerHTML = meWon && prof.streak >= 2 ? `<div class="streak">🔥 ${prof.streak} win streak!</div>` : '';
      const acc = G.stats.shots[G.me] ? Math.round(100 * Math.min(1, G.stats.hits[G.me] / G.stats.shots[G.me])) : 0;
      $('resStats').innerHTML = `<div><b>${Math.round(G.stats.dmg[G.me] || 0)}</b>damage dealt</div><div><b>${acc}%</b>volleys landed</div><div><b>${G.stats.kills[G.me] || 0}</b>knockouts</div><div><b>${me ? me.cards.length : 0}</b>cards picked</div>`;
      const guest = online && Net.role === 'guest';
      $('btnRematch').classList.toggle('hidden', guest); $('btnLobby').classList.toggle('hidden', !online || guest);
      $('resWait').classList.toggle('hidden', !guest);
      $('btnRematch').textContent = 'Rematch'; $('btnMenu').textContent = online ? 'Leave' : 'Menu';
      $('resUnlock').innerHTML = ''; $('resSkill').innerHTML = '';
      animateXp(startLvl, startXp, gain);
      if (pts) setTimeout(() => {
        if (screen !== 'results') return;
        $('resSkill').innerHTML = `<div class="lvlup" style="font-size:24px;margin-top:6px">⭐ +${pts} skill point${pts > 1 ? 's' : ''}${mult > 1 ? ` <span style="color:#ff8a3d">(${levels} level${levels > 1 ? 's' : ''} × ${mult} streak)</span>` : ''}</div><div style="font-size:13px;font-weight:800;opacity:.75">Spend ${pts > 1 ? 'them' : 'it'} in the 🌳 skill tree on the menu.</div>`;
        SFX.pick();
      }, 600 + Math.min(gain, 60) * 22 + 400);
    }, 1200);
    if (meWon) {
      SFX.win();
      for (let k = 0; k < 160; k++) setTimeout(() => { const p = screenToWorld(rand(0, W), -20); part({ x: p.x, y: p.y, vx: rand(-80, 80), vy: rand(100, 400), life: 3, max: 3, size: rand(8, 14), color: [me.color, '#ffd23f', '#ffffff', '#4fe0c0', '#ff4f9a'][randi(5)], type: 'confetti', grav: 200, drag: 0.99, vr: rand(-10, 10) }); }, k * 12);
    } else SFX.lose();
  }
  function animateXp(lvl, xp, gain) {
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

  // ------------------------------------------------ skill tree
  function openSkills() { show('skills'); renderSkills(); }
  function setPts(bump) {
    $('skPts').textContent = prof.sp; syncPrestigeBtn();
    if (bump) { const b = $('skPts'); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }
    const m = Math.min(STREAK_CAP, Math.max(1, prof.streak + 1));
    $('skMult').innerHTML = `Level up to earn points. Your <b>win streak</b> multiplies them (up to <span class="x">×${STREAK_CAP}</span>).<br>` +
      `Streak now: <b>${prof.streak}</b> — win your next match and each level gives <span class="x">×${m}</span>.`;
  }
  function floatAt(el, text) {
    const r = el.getBoundingClientRect(), w = $('skills').getBoundingClientRect(), k = w.width / W;
    const f = document.createElement('div'); f.className = 'sk-float'; f.textContent = text;
    f.style.left = ((r.left - w.left + r.width / 2) / k - 20) + 'px'; f.style.top = ((r.top - w.top) / k) + 'px';
    $('skills').appendChild(f); setTimeout(() => f.remove(), 800);
  }
  function nodeHTML(n, rank, can, locked, cc, delay) {
    const cls = rank >= n.max ? 'maxed' : can ? 'can' : locked ? 'locked' : '';
    return `<button class="sk-node ${cls}" data-node="${n.id}" style="--cc:${cc};animation-delay:${delay}s"><div class="ni">${n.icon}</div><div class="nn">${n.name}</div>` +
      `<div class="nd">${n.desc}${n.max > 1 ? ' per rank' : ''}</div><div class="pips">${Array.from({ length: n.max }, (_, k) => `<i class="${k < rank ? 'on' : ''}"></i>`).join('')}</div></button>`;
  }
  function renderSkills(boughtId) {
    setPts();
    const b = prof.build, body = $('skBody');
    if (!b) {
      body.innerHTML = `<div class="sk-classes">${CLASSES.map((c, k) => `<div class="sk-class" data-cls="${c.id}" style="--cc:${c.color};animation-delay:${k * 0.08}s">
        <div class="top"><canvas class="sk-av sm" width="240" height="180" data-c="${c.id}"></canvas><div><h3>${c.icon} ${c.name}</h3><div class="tg">${c.tag}</div></div></div>
        <ul class="sk-list">${c.pros.map(x => `<li class="good">${x}</li>`).join('')}${c.cons.map(x => `<li class="bad">${x}</li>`).join('')}</ul>
        <div class="subs">${c.subs.map(sb => `<div title="${sb.name} — ${sb.sig.name}: ${sb.sig.desc}">${sb.icon}</div>`).join('')}</div>
        <div class="pick">Choose</div></div>`).join('')}</div>`;
      body.querySelectorAll('.sk-class').forEach(el => {
        el.onmouseenter = () => SFX.hover();
        el.onclick = () => { prof.build = { c: el.dataset.cls, s: '', n: {} }; save(); SFX.levelUp(); toast(CLASS_BY_ID[el.dataset.cls].icon + ' You are now a ' + CLASS_BY_ID[el.dataset.cls].name + '!'); renderSkills(); };
      });
      $('skStats').innerHTML = prestigeLine();
      $('skReset').classList.add('hidden');
      return;
    }
    $('skReset').classList.remove('hidden');
    const c = CLASS_BY_ID[b.c], cp = classPoints(b), open = cp >= SUB_UNLOCK, subs = subsOf(b), sub = subs[0], more = canAddSub(b);
    const rank = id => b.n[id] || 0;
    let delay = 0; const d = () => (delay += 0.03);
    body.innerHTML = `<div class="sk-tree" style="--cc:${c.color}">
      <div class="sk-info"><canvas class="sk-av big" width="400" height="300" data-c="${c.id}" data-s="${b.s}" data-n="1"></canvas><h3>${c.icon} ${c.name}</h3><div class="tg">${c.tag}</div>
        <ul class="sk-list">${c.pros.map(x => `<li class="good">${x}</li>`).join('')}${c.cons.map(x => `<li class="bad">${x}</li>`).join('')}</ul>
        ${subs.map(sb => `<div class="sub-tag">${sb.icon} ${sb.name}${subMaxed(b, sb) ? ' ✓' : ''}</div>`).join('')}
        <div class="hint">Reset to change class: every point comes back.</div></div>
      <div class="sk-main">
        <div class="sk-row">${c.nodes.map(n => nodeHTML(n, rank(n.id), prof.sp > 0 && rank(n.id) < n.max, false, c.color, d())).join('')}</div>
        <div class="sk-gate"><i style="width:${Math.min(100, 100 * cp / SUB_UNLOCK)}%"></i><span>${open ? (!sub ? '🔓 Subclass unlocked — choose one below!' : more ? ('⭐ Maxed out! Add a second subclass') : subs.length >= MAX_SUBS ? (subs.every(x => subMaxed(b, x)) ? '👑 Both subclasses mastered' : '🔓 ' + subs.map(x => x.name).join(' + ') + ` (most you can have: ${MAX_SUBS})`) : '🔓 ' + subs.map(x => x.name).join(' + ') + ' — max it out to add another subclass') : `🔒 Spend ${SUB_UNLOCK} points on ${c.name} skills to unlock a subclass (${cp}/${SUB_UNLOCK})`}</span></div>
        <div class="sk-subs n${subs.length}">${subs.map(sb => `<div class="sk-sub chosen">
            <div class="sh"><span class="si">${sb.icon}</span><div><b>${sb.name}</b><small>${sb.tag}</small></div></div>
            <div class="sk-sig"><b>★ ${sb.sig.name}</b>${sb.sig.desc}</div>
            <div class="sk-row">${sb.nodes.map(n => nodeHTML(n, rank(n.id), prof.sp > 0 && rank(n.id) < n.max, false, c.color, d())).join('')}</div></div>`).join('')}
          <div class="sk-pool">${c.subs.filter(sb => !subs.includes(sb)).map(sb => {
            const can = more && prof.sp >= SUB_COST, full = subs.length >= MAX_SUBS;
            return `<div class="sk-sub mini ${sub && !more ? 'other' : ''}" style="animation-delay:${d()}s">
              <div class="sh"><span class="si">${sb.icon}</span><div><b>${sb.name}</b><small>${sb.tag}</small></div></div>
              <div class="sk-sig"><b>★ ${sb.sig.name}</b>${sb.sig.desc}</div>
              <div class="mn">${sb.nodes.map(n => `<span title="${n.name}: ${n.desc}${n.max > 1 ? ' per rank' : ''} (max ${n.max})">${n.icon}</span>`).join('')}</div>
              ${full ? '' : `<button class="choose" data-sub="${sb.id}" ${can ? '' : 'disabled'}>${!open ? '🔒 Locked' : sub && !more ? '🔒 Max yours first' : `${sub ? 'Add' : 'Choose'} · ${SUB_COST} ★`}</button>`}</div>`;
          }).join('')}</div></div>
      </div></div>`;
    body.querySelectorAll('.sk-node').forEach(el => {
      if (el.dataset.node === boughtId) { el.classList.add('bought'); el.style.animationDelay = '0s'; }
      if (!boughtId) return;
      el.style.animation = el.dataset.node === boughtId ? '' : 'none';
    });
    body.querySelectorAll('.sk-node.can').forEach(el => {
      el.onmouseenter = () => SFX.hover();
      el.onclick = () => {
        if (prof.sp <= 0) return;
        const id = el.dataset.node, before = classPoints(b), couldAdd = canAddSub(b);
        prof.sp--; b.n[id] = (b.n[id] || 0) + 1; prof.build = cleanBuild(b); save();
        SFX.point(); floatAt(el, '+1');
        renderSkills(id); setPts(true);
        if (before < SUB_UNLOCK && classPoints(prof.build) >= SUB_UNLOCK) { SFX.levelUp(); toast('🔓 Subclasses unlocked!'); }
        else if (!couldAdd && subsOf(prof.build).length && canAddSub(prof.build)) { SFX.levelUp(); toast('⭐ Subclass maxed! You can add a second one'); }
      };
    });
    body.querySelectorAll('.choose:not([disabled])').forEach(el => {
      el.onclick = () => {
        if (prof.sp < SUB_COST) return;
        if (!canAddSub(b)) return;
        prof.sp -= SUB_COST; if (b.s) b.x = [...(b.x || []), el.dataset.sub]; else b.s = el.dataset.sub;
        prof.build = cleanBuild(b); save();
        const sb = c.subs.find(x => x.id === el.dataset.sub);
        SFX.levelUp(); toast(sb.icon + ' ' + sb.name + ': ' + sb.sig.name + ' unlocked!');
        renderSkills(); setPts(true);
      };
    });
    renderSkillStats();
  }
  // what the build does to your stats, compared with no build
  function renderSkillStats() {
    const s0 = computeStats([]), s1 = computeStats([], prof.build, prof.prest || 0);
    const row = (label, a, b2, fmt, higherBetter = true) => {
      if (Math.abs(a - b2) < 1e-6) return `<span>${label} ${fmt(b2)}</span>`;
      const good = (b2 > a) === higherBetter;
      return `<span class="${good ? 'up' : 'dn'}">${label} ${fmt(b2)} ${b2 > a ? '▲' : '▼'}</span>`;
    };
    const i = v => Math.round(v), pct = v => Math.round(v * 100) + '%', f1 = v => v.toFixed(1);
    const parts = [
      row('HP', s0.maxhp, s1.maxhp, i), row('Speed', s0.speed, s1.speed, i), row('Damage', s0.dmg, s1.dmg, i),
      row('Shots/s', 1 / s0.rate, 1 / s1.rate, f1), row('Ammo', s0.ammo, s1.ammo, i), row('Reload', s0.reload, s1.reload, v => v.toFixed(2) + 's', false),
      row('Bullet speed', s0.bspeed, s1.bspeed, i), row('Block cooldown', s0.blockCd, s1.blockCd, v => v.toFixed(1) + 's', false),
    ];
    const extra = [['Armor', 'armor', pct], ['Dodge', 'dodge', pct], ['Crit', 'crit', pct], ['Lifesteal', 'lifesteal', pct], ['Bounces', 'bounces', i], ['Explosions', 'explode', i], ['Air jumps', 'airJumps', i], ['Regen/s', 'regen', i], ['Splits', 'split', i], ['Block blast', 'blockBlast', i], ['Thorns', 'thorns', i], ['Bubbles', 'bubble', i], ['Revives', 'revives', i], ['KO heal', 'killHeal', i], ['Execute', 'execute', pct], ['Air damage', 'airDmg', pct], ['Stun', 'stun', v => v.toFixed(2) + 's'], ['Ramming', 'ram', i], ['Pierce', 'pierce', i]];
    for (const [l, k, fmt] of extra) if (s1[k] !== s0[k]) parts.push(row(l, s0[k], s1[k], fmt));
    if (s1.homing > s0.homing) parts.push('<span class="up">Homing ▲</span>');
    if (s1.poison > s0.poison) parts.push(`<span class="up">Poison ${pct(s1.poison)} ▲</span>`);
    if (s1.slow > s0.slow) parts.push(`<span class="up">Slow ${pct(s1.slow)} ▲</span>`);
    for (const [l, k] of [['Reflect', 'reflect'], ['Blink', 'blink'], ['Shockwave', 'shock'], ['Ghost rounds', 'ghost'], ['Drone', 'drone'], ['Dash', 'dash']]) if (s1[k] && !s0[k]) parts.push(`<span class="up">${l} ✓</span>`);
    $('skStats').innerHTML = prestigeLine() + parts.join('');
  }
  // ------------------------------------------------ prestige
  // Cash in every skill point (unspent + spent in the tree) for permanent base stats. The tree resets.
  const pct1 = v => (Math.round(v * 1000) / 10) + '%';
  function prestigeLine() {
    const pp = prof.prest || 0; if (!pp) return '';
    const b = prestigeBonus(pp);
    return `<span class="up pr">⭐ Prestige ${pp}${pp > TUNE.prestCap ? ' (max ' + TUNE.prestCap + ' count)' : ''}: +${pct1(b.hp)} HP · +${pct1(b.dmg)} damage · +${pct1(b.speed)} speed</span>`;
  }
  function prestigeGain() { return (prof.sp || 0) + buildSpent(prof.build); }
  function syncPrestigeBtn() {
    const n = prestigeGain(), el = $('skPrestige');
    el.textContent = '⭐ Prestige' + (n ? ' +' + n : '');
    el.disabled = !n; el.classList.toggle('off', !n);
  }
  function prestige() {
    const n = prestigeGain();
    if (!n) { toast('No skill points to prestige yet'); return; }
    const after = prestigeBonus((prof.prest || 0) + n);
    if (!confirm(`Prestige?\n\nAll ${n} of your skill points (spent and unspent) turn into ${n} prestige points. Your skill tree resets and you go back to level 1.\n\nYour permanent bonus becomes +${pct1(after.hp)} HP, +${pct1(after.dmg)} damage and +${pct1(after.speed)} speed.`)) return;
    prof.prest = (prof.prest || 0) + n; prof.sp = 0; prof.build = null; prof.lvl = 1; prof.xp = 0; prof.prLvl = 1; save();
    SFX.levelUp(); toast('⭐ Prestige ' + prof.prest + '!'); renderSkills(); setPts(true); refreshProfile();
  }
  // your blob wearing each class (class cards) or your current build (tree)
  function drawSkillAvatars(t) {
    if (screen !== 'skills') return;
    document.querySelectorAll('.sk-av').forEach((cv, k) => {
      const g = cv.getContext('2d'), w = cv.width, h = cv.height, r = h * 0.24;
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
      const hover = cv.closest('.sk-class, .sk-info').matches(':hover'), tt = t + k * 0.7;
      const hop = Math.abs(Math.sin(tt * (hover ? 5 : 2.2))) * h * (hover ? 0.1 : 0.06);
      const build = { c: cv.dataset.c, s: cv.dataset.s || '', n: {} };
      const aim = hover || cv.dataset.n ? Math.sin(tt * 1.3) * 0.5 - 0.15 : -0.25 + Math.sin(tt * 0.8) * 0.2;
      g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(w / 2, h * 0.86, r - hop * 0.4, r * 0.2, 0, 0, TAU); g.fill();
      drawAvatar(g, w / 2 - r * 0.35, h * 0.86 - r * 1.05 - hop, r, prof.color, unlocked(prof.hat) ? prof.hat : 'none', aim, tt, build, { blink: (tt % 3.5) < 0.12 });
    });
  }
  function resetTree() {
    if (!prof.build) return;
    if (!confirm('Reset your skill tree? You get all ' + buildSpent(prof.build) + ' points back and can pick a new class.')) return;
    prof.sp += buildSpent(prof.build); prof.build = null; save();
    SFX.flip(); renderSkills(); setPts(true);
  }

  function init() {
    buildMenu(); refreshProfile();
    const q = new URLSearchParams(location.search);
    const code = (q.get('join') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    // a gift link (?gift=CODE) adds skill points once per browser
    const gift = GIFTS[(q.get('gift') || '').toUpperCase()];
    if (q.has('gift')) { q.delete('gift'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '')); }
    prof.gifts = prof.gifts || [];
    if (gift && !prof.gifts.includes(gift.id)) {
      prof.gifts.push(gift.id); prof.sp += gift.sp; save(); refreshProfile();
      setTimeout(() => { SFX.levelUp(); toast('🎁 +' + gift.sp + ' skill points! Spend them in the skill tree.', 5000); }, 600);
    }
    if (prof.refund) { const n = prof.refund; delete prof.refund; save(); setTimeout(() => toast('↩️ You can have 2 subclasses now: ' + n + ' skill points came back.', 6000), 700); }
    attract();
    if (code) joinRoom(code); else show('menu');
    if (matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches) toast('SCRAPPERS plays best on a computer with a mouse (or a gamepad).', 6000);
    const loop = t => { drawPreview(t / 1000); drawSkillAvatars(t / 1000); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }
  return { init, showPick, onGrant, remoteHover, hideCards, showResults, hideResults, onNet, enterMatch, toast, openSkills, get screen() { return screen; }, prof: () => prof };
})();
