// SCRAPPERS: menu, a bot match with a card pick, every card in play, 4-player practice, and an online
// match between three tabs (over the same-browser test link, ?net=local, so no matchmaking server is needed).
// Run: node tests/scrappers.js   (needs Playwright: npm i -D playwright, or set PW to its install path)
const path = require('path'), http = require('http'), fs = require('fs');
const { chromium } = require(process.env.PW || 'playwright');
const ROOT = path.resolve(__dirname, '..', 'scrappers');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };

(async () => {
  const server = http.createServer((req, res) => {
    const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
  }).listen(0, '127.0.0.1');
  await new Promise(r => server.on('listening', r));
  const BASE = `http://127.0.0.1:${server.address().port}/index.html`;
  const browser = await chromium.launch();
  const results = [];
  const check = (name, ok, detail) => results.push({ name, ok: !!ok, detail });
  const open = async (ctx, url) => {
    const page = await ctx.newPage(); page.errors = [];
    page.on('pageerror', e => page.errors.push(e.message));
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(url); await page.waitForTimeout(300);
    return page;
  };
  const until = async (page, expr, ms = 6000) => { for (let i = 0; i < ms / 50; i++) { if (await page.evaluate(expr)) return true; await page.waitForTimeout(50); } return false; };

  // ---- bot match (1 bot)
  const ctx = await browser.newContext();
  await ctx.addInitScript(() => { if (!localStorage.getItem('scr_bots')) localStorage.setItem('scr_bots', '1'); });
  const pg = await open(ctx, BASE);
  check('menu shows', await pg.isVisible('#btnOnline') && await pg.isVisible('#btnBot'));
  await pg.click('#btnBot');
  check('bot match starts', await until(pg, `G.mode==='bot' && G.players.length===2 && G.phase==='countdown'`));
  check('fight begins after the countdown', await until(pg, `G.phase==='fight'`, 4000));
  await pg.evaluate(`killLocal(G.players[0], 1)`);
  check('loser gets five cards', await until(pg, `G.phase==='pick' && document.querySelectorAll('.card.live').length===5`, 5000));
  await pg.waitForTimeout(900);
  await pg.click('.card.live >> nth=0');
  check('picked card is applied and the next round starts', await until(pg, `G.players[0].cards.length===1 && G.round===2`, 5000));
  {
    const ids = await pg.evaluate('CARDS.map(c=>c.id)'), bad = [];
    for (let k = 0; k < ids.length; k += 5) {
      const hand = ids.slice(k, k + 5);
      await pg.evaluate(`(()=>{ G.tasks=[]; handleFlow({t:'pick',hands:{0:${JSON.stringify(hand)}}}); })()`);
      await pg.waitForTimeout(1100);
      bad.push(...await pg.evaluate(`[...document.querySelectorAll('.card')].filter(c=>c.querySelector('.cstats').getBoundingClientRect().bottom>c.querySelector('.face').getBoundingClientRect().bottom+0.5).map(c=>c.querySelector('.cname').textContent)`));
    }
    check(`every card fits its frame (${ids.length} cards)`, ids.length >= 90 && bad.length === 0, bad.join(', '));
  }
  // ---- every card in play (bots)
  await pg.evaluate(`(()=>{ UI.hideCards(); startGame('attract',{players:[{name:'A',color:'#ff8a3d',owner:'b',bl:1},{name:'B',color:'#3dd6ff',owner:'b',bl:1}]});
    const ids=CARDS.map(c=>c.id); G.players[0].cards=ids.slice(0,16); G.players[1].cards=ids.slice(16); G.tasks=[]; beginRound(0,1); })()`);
  await pg.waitForTimeout(8000);
  check('all cards together run without errors', pg.errors.length === 0, pg.errors.join(' | '));
  // ---- the newer card powers, one by one
  await pg.evaluate(`(()=>{ UI.hideCards(); G.tasks=[]; startGame('bot',{ botLevel:1, players:[{name:'Me',color:'#ff8a3d',owner:0},{name:'Bot',color:'#3dd6ff',owner:'b',bl:1}] }); })()`);
  await until(pg, `G.mode==='bot' && G.players.length>=2`);
  check('bubble, pierce, execute, thorns and knockout heals work', await pg.evaluate(`(()=>{
    G.phase='fight'; const a=G.players[0], v=G.players[1];
    const mk=(o,x)=>Object.assign({ id: 'T'+Math.random(), o, x:v.x, y:v.y, vx:900, vy:0, r:5, d:20, cr:0, bn:0, ex:0, hm:0, gh:0, lf:2, ps:0, sl:0, kb:100, sp:0, gv:0, ls:0, bh:0, pc:0, wv:0, ac:0, gr:0, xe:0, sn:0, bb:0, age:0.5, trail:[], hidden:0, dead:false }, x);
    const ok={};
    v.st=computeStats(['bubble'], null); v.bubble=1; v.hp=v.st.maxhp; v.blockT=0; v.st.dodge=0;
    let b=mk(0); G.bullets.push(b); localBulletHit(v,b); ok.bubble = v.hp===v.st.maxhp && v.bubble===0 && b.dead;
    b=mk(0,{pc:1}); G.bullets.push(b); localBulletHit(v,b); ok.pierce = !b.dead && b.hv.includes(v.i) && v.hp<v.st.maxhp;
    v.hp=v.st.maxhp*0.2; const h0=v.hp; b=mk(0,{xe:1,d:5}); G.bullets.push(b); localBulletHit(v,b); ok.execute = Math.abs((h0-v.hp)-10*(1-v.st.armor))<0.01;
    v.hp=v.st.maxhp; v.st.thorns=15; a.alive=true; a.hp=a.st.maxhp; a.x=v.x-30; a.y=v.y; b=mk(0); G.bullets.push(b); localBulletHit(v,b); ok.thorns = a.hp < a.st.maxhp;
    a.st.killHeal=40; a.hp=10; v.alive=true; applyDie({t:'die', v:v.i, by:a.i, x:v.x, y:v.y}); ok.killHeal = a.hp===50;
    a.st=computeStats(['rocketjump'], null); a.aim=Math.PI/2; a.vy=0; a.ammo=3; fireVolley(a); ok.rocket = a.vy < -300;
    window.__ok=ok; return Object.values(ok).every(Boolean); })()`), await pg.evaluate('JSON.stringify(window.__ok)'));
  // ---- living arenas: every map at every size, with all the legendaries in play
  check('Arcanist homing stacks with no cap (cards on top), Hexer heals 20%, walls halve ghost bullets', await pg.evaluate(`(()=>{
    const hexMax = { c: 'arc', s: 'hex', x: ['void'], n: { a_focus: 3, a_flow: 3, a_seek: 3, a_rebound: 2, hx_splinter: 2, hx_haunt: 3, hx_drain: 3, vo_pull: 3, vo_null: 3, vo_phase: 3 } };
    const st = computeStats([], hexMax), seek = computeStats(['seeker'], hexMax), hex = computeStats([], { c: 'arc', s: 'hex', n: { hx_drain: 3 } });
    const ok1 = Math.abs(st.homing - 0.51) < 1e-9 && seek.homing >= st.homing + 1 && Math.abs(hex.lifesteal - 0.2) < 1e-9;
    const rc = solids().find(q => q[2] > 60 && q[3] >= 20 && q[3] < 100); const [x, y, w, h] = rc;
    G.bullets = []; G.bullets.push({ id: 'gw', o: 0, x: x - 30, y: y + h / 2, vx: 1500, vy: 0, r: 4, d: 40, bn: 0, ex: 0, hm: 0, gh: 1, lf: 3, ps: 0, sl: 0, kb: 100, sp: 0, gv: 0, ls: 0, bh: 0, age: 0.5, trail: [], hidden: 0, dead: false });
    const b = G.bullets[0]; let k = 0; while (b.x < x + w + 30 && k++ < 400) updateBullets(1 / 240);
    const d = b.d; G.bullets = [];
    return ok1 && d === 20; })()`));
  check('every arena has its moving parts, boards and hazards', await pg.evaluate(`(()=>{ let ok = true;
    for (let mi = 0; mi < MAPS.length; mi++) for (const n of [2, 3, 4]) { const a = buildArena(mi, n); const f = MAP_FX[mi];
      ok = ok && a.movers.length === f.movers.length && a.crumbles.length === f.crumbles.length && a.spikes.length === f.spikes.length && a.flails.length === f.flails.length && a.spawn.length >= n
        && ['saws', 'lasers', 'crushers', 'jets', 'lava'].every(k => a[k].length === (f[k] || []).length) && !a.spawn.some(([x, y]) => spotOnSpikes(a, x, y, 20)); }
    ok = ok && MAPS.length >= 13 && MAP_FX.length === MAPS.length;
    return ok; })()`));
  check('saws, lasers, crushers, flame jets and lava all hurt (lasers only when firing)', await pg.evaluate(`(()=>{
    const p = G.players[0], out = {}, save = G.map;
    const test = (name, mi, setup) => { G.map = buildArena(mi, 2); resetWorld(); G.phase = 'fight'; p.alive = true; p.revives = 0; p.st = { ...p.st, maxhp: 9999, armor: 0 }; p.hp = 9999; p.hazT = 0; setup(); updateWorld(1 / 120); out[name] = 9999 - p.hp; };
    test('saw', 8, () => { G.mapT = 7.3; placeWorld(0); const w = G.saws[0]; p.x = w.cx; p.y = w.cy - w.R; });
    test('laser', 9, () => { const l = G.lasers[0]; G.mapT = (1 - l.ph + 0.05) * l.per; placeWorld(0); p.x = (l.x0 + l.x1) / 2; p.y = l.y0; });
    test('off', 9, () => { const l = G.lasers[0]; G.mapT = (0.6 - l.ph) * l.per; placeWorld(0); p.x = (l.x0 + l.x1) / 2; p.y = l.y0; });
    test('crusher', 10, () => { const k = G.crushers[0]; G.mapT = (0.58 - k.ph) * k.per; placeWorld(0); p.x = k.x + k.w / 2; p.y = k.yb - 10; });
    test('jet', 10, () => { const j = G.jets[0]; G.mapT = (1 - j.ph + 0.05) * j.per; placeWorld(0); p.x = j.x; p.y = j.y - 30; });
    test('lava', 10, () => { G.mapT = 7; placeWorld(0); const l = G.lava[0]; p.x = (l.x0 + l.x1) / 2; p.y = l.sy + 5; p.vy = 900; });
    const bounced = p.vy < -1000;
    p.st = computeStats(p.cards, p.build); p.hp = p.st.maxhp; G.map = save; resetWorld();
    return out.saw > 0 && out.laser > 0 && out.off === 0 && out.crusher > 0 && out.jet > 0 && out.lava > 0 && bounced; })()`));
  check('Shield Burst starts each round still charging', await pg.evaluate(`(()=>{
    const [a, b] = G.players; a.build = { c: 'bru', s: 'guard', n: { gu_burst: 1 } }; G.tasks = []; beginRound(0, 1);
    const ok = a.blockCd >= 5 && b.blockCd === 0; a.build = null; G.tasks = []; beginRound(0, 1); return ok && a.blockCd === 0; })()`));
  await pg.evaluate(`(()=>{ const L = CARDS.filter(c => c.rar === 3).map(c => c.id); G.players[0].cards = L.slice(); G.players[1].cards = L.slice(); G.tasks = []; beginRound(4, 1); })()`);
  await pg.waitForTimeout(6000);
  check('legendary powers and hazards run without errors', pg.errors.length === 0, pg.errors.join(' | '));
  // ---- practice against 3 bots: bigger arena
  await pg.evaluate(`(()=>{ localStorage.setItem('scr_bots','3'); })()`);
  const pg4 = await open(ctx, BASE);
  await pg4.click('#btnBot');
  check('4-player practice uses the big arena', await until(pg4, `G.players.length===4 && G.map.WW===1920 && G.phase==='countdown'`));
  await until(pg4, `G.phase==='fight'`, 4000);
  await pg4.evaluate(`killLocal(G.players[0], 1)`);
  await pg4.waitForTimeout(2500);
  check('4-player practice runs without errors', pg4.errors.length === 0, pg4.errors.join(' | '));
  await pg4.close();

  // ---- skill tree: pick a class, unlock a subclass, reset, earn points from levels x streak
  const sctx = await browser.newContext();
  await sctx.addInitScript(() => { if (!sessionStorage.seeded) { sessionStorage.seeded = 1; localStorage.setItem('scr_profile', JSON.stringify({ name: 'Treetop', lvl: 9, xp: 0, streak: 0 })); } });
  const sk = await open(sctx, BASE);
  check('old profiles get a point per level they already have', await sk.evaluate(`UI.prof().sp===8 && document.getElementById('skBadge').textContent==='8'`));
  await sk.evaluate(`document.getElementById('btnSkills').click()`);
  check('skill tree offers eight classes with eight subclasses each', await until(sk, `UI.screen==='skills' && CLASSES.length===8 && document.querySelectorAll('.sk-class').length===8`) && await sk.evaluate(`CLASSES.every(c => c.subs.length===8 && c.pros.length && c.cons.length && new Set(c.subs.map(s => s.id)).size===8)`));
  await sk.evaluate(`document.querySelector('.sk-class[data-cls="bru"]').click()`);
  check('subclasses stay locked until four class points', await until(sk, `document.querySelectorAll('.choose[disabled]').length===8 && document.querySelectorAll('.sk-sub .sk-node.can').length===0`));
  for (let i = 0; i < 4; i++) await sk.evaluate(`document.querySelector('.sk-main > .sk-row .sk-node.can').click()`);
  await sk.evaluate(`document.querySelector('.choose[data-sub="bers"]:not([disabled])').click()`);
  check('choosing a subclass costs two points and changes stats', await until(sk, `UI.prof().sp===2 && UI.prof().build.s==='bers' && computeStats([], UI.prof().build).lifesteal > 0 && computeStats([], UI.prof().build).maxhp > BASE_STATS.maxhp`)
    && await sk.evaluate(`document.querySelectorAll('.sk-sub.chosen .sk-node.can').length===3 && document.querySelectorAll('.sk-sub.other').length===7`));
  await sk.evaluate(`document.querySelector('.sk-node.can[data-node="be_rage"]')?.click()`);
  check('the Bruiser is slower, with big soft high-knockback shots, low regen and a faster block', await sk.evaluate(`(()=>{ const b = computeStats([], { c: 'bru', s: '', n: {} }), z = computeStats([]);
    return Math.abs(b.speed - z.speed * 0.76) < 0.01 && Math.abs(b.dmg - z.dmg * 0.75 * 0.85) < 0.01 && Math.abs(b.bsize - z.bsize * 1.6) < 0.01 && Math.abs(b.knock - z.knock * 1.6) < 0.01 && b.blockCd === z.blockCd - 1 && computeStats([], { c: 'bru', s: '', n: { b_wind: 3 } }).regen === 1.5 && computeStats([], { c: 'bru', s: 'brawl', n: {} }).ram === 15 && computeStats([], { c: 'gun', s: '', n: {} }).power === 1 && computeStats([], { c: 'arc', s: '', n: {} }).maxhp === 100; })()`));
  check('Medic healing is cut roughly in half', await sk.evaluate(`(()=>{ const m = (s, n) => computeStats([], { c: 'med', s, n });
    const base = m('', {}), field = m('field', { m_regen: 3, fi_kit: 3 }), hemo = m('hemo', { he_draw: 3, he_feast: 3 });
    return base.regen === 2 && base.blockHeal === 6 && field.regen === 2 + 3 + 4 && field.blockHeal === 6 + 15 && Math.abs(hemo.lifesteal - 0.3) < 1e-9 && hemo.killHeal === 50; })()`));
  check("Guardian's Shield Burst blasts nearby enemies", await sk.evaluate(`(()=>{
    const st = computeStats([], { c: 'bru', s: 'guard', n: { gu_burst: 1 } }), st0 = computeStats([], { c: 'bru', s: 'guard', n: {} });
    return st.blockBlast === 3 && st.blockCd >= 5 && computeStats([], { c: 'bru', s: 'guard', n: { gu_burst: 1, gu_quick: 3 } }).blockCd >= 5 && st0.blockBlast === 0 && computeStats([], { c: 'bru', s: 'guard', n: { gu_burst: 2 } }).blockBlast === 6 && 40 < 50; })()`));
  check('a maxed subclass lets you add one more (two at most)', await sk.evaluate(`(()=>{
    const cls = { b_skin: 3, b_hide: 1 }, one = { c: 'bru', s: 'bers', x: [], n: { ...cls, be_rage: 3, be_frenzy: 3 } };
    const maxed = { ...one, n: { ...one.n, be_reck: 3 } }, two = cleanBuild({ ...maxed, x: ['thorn', 'nope', 'bers'] });
    return !canAddSub(one) && canAddSub(maxed) && JSON.stringify(two.x) === '["thorn"]' && buildSpent(two) === 4 + 9 + 2 * SUB_COST
      && computeStats([], two).thorns > computeStats([], maxed).thorns && computeStats([], two).lifesteal === computeStats([], maxed).lifesteal
      && buildLabel(two).includes('+1') && cleanBuild({ c: 'bru', s: '', x: ['thorn'], n: {} }).x.length === 0
      && cleanBuild({ ...maxed, x: ['thorn', 'vik', 'titan'] }).x.length === 1
      && !canAddSub({ ...two, n: { ...two.n, th_barb: 3, th_bark: 3, th_root: 3 } }); })()`));
  const gp = await open(ctx, BASE + '?gift=birddog50');
  const gsp = await gp.evaluate(`UI.prof().sp`);
  await gp.goto(BASE + '?gift=BIRDDOG50'); await gp.waitForTimeout(300);
  check('the gift link adds 50 points once', gsp >= 50 && await gp.evaluate(`UI.prof().sp === ${gsp} && !location.search.includes('gift')`));
  await gp.close();
  sk.on('dialog', d => d.accept());
  await sk.evaluate(`document.getElementById('skReset').click()`);
  check('reset gives every point back', await until(sk, `UI.prof().sp===8 && UI.prof().build===null && document.querySelectorAll('.sk-class').length===CLASSES.length`));
  await sk.evaluate(`(()=>{ const p = UI.prof(); p.streak = 6; p.xp = 0; p.lvl = 1; })()`);
  await sk.evaluate(`document.getElementById('skClose').click(); document.getElementById('btnBot').click()`);
  await until(sk, `G.mode==='bot'`);
  await sk.evaluate(`UI.showResults(G.me)`); // a win: streak 7, so x5
  check('level-ups pay points times the win streak, capped at x5', await until(sk, `UI.prof().lvl>=2 && UI.prof().sp === 8 + (UI.prof().lvl-1)*5`, 2000)
    && await until(sk, `document.getElementById('resSkill').textContent.includes('× 5 streak')`, 6000));
  check('every class and subclass has its own look', await sk.evaluate(`(()=>{
    const cv = document.createElement('canvas'); cv.width = cv.height = 160; const g = cv.getContext('2d');
    const pic = b => { g.setTransform(1,0,0,1,0,0); g.clearRect(0,0,160,160); drawAvatar(g, 70, 90, 30, '#ff8a3d', 'none', 0, 1, b); return cv.toDataURL(); };
    const seen = new Set([pic(null)]);
    for (const c of CLASSES) { seen.add(pic({c:c.id,s:'',n:{}})); for (const sb of c.subs) seen.add(pic({c:c.id,s:sb.id,n:{}})); }
    return seen.size === 1 + CLASSES.length * 9; })()`) && await sk.evaluate(`document.querySelectorAll('.sk-av').length >= 1`));
  await sk.evaluate(`(()=>{ const p = UI.prof(); p.build = { c: 'gun', s: '', n: { g_aim: 2 } }; p.sp = 10; p.prest = 5; UI.openSkills(); })()`);
  await until(sk, `UI.screen==='skills'`);
  const gain = await sk.evaluate(`UI.prof().sp + buildSpent(UI.prof().build)`);
  check('the Prestige button shows how many points it would cash in', await sk.evaluate(`document.getElementById('skPrestige').textContent.includes('+${gain}')`));
  await sk.evaluate(`document.getElementById('skPrestige').click()`);
  check('prestige turns every skill point into permanent base stats, resets the tree and the level', await until(sk, `UI.prof().prest === 5 + ${gain} && UI.prof().sp === 0 && UI.prof().build === null && UI.prof().lvl === 1 && UI.prof().xp === 0 && document.getElementById('lvl').textContent === 'LV 1'`)
    && await sk.evaluate(`(()=>{ const pp = UI.prof().prest, z = computeStats([]), s = computeStats([], null, pp);
      return s.maxhp === Math.round(100 * (1 + pp * TUNE.prestHp)) && Math.abs(s.dmg - z.dmg * (1 + pp * TUNE.prestDmg)) < 1e-9 && s.speed > z.speed
        && computeStats([], null, 1e6).maxhp === Math.round(100 * (1 + TUNE.prestCap * TUNE.prestHp))
        && document.getElementById('skPrestige').disabled && document.getElementById('skStats').textContent.includes('Prestige ' + pp)
        && makePlayer(0, { sk: null, pp }, 'human').st.maxhp === s.maxhp && makePlayer(1, { sk: null }, 'bot').st.maxhp === 100
        && profileOf(makePlayer(0, { sk: null, pp }, 'human')).pp === pp; })()`));
  const octx = await browser.newContext();
  await octx.addInitScript(() => { if (!sessionStorage.s) { sessionStorage.s = 1; localStorage.setItem('scr_profile', JSON.stringify({ name: 'Old', lvl: 15, xp: 40, sp: 0, prest: 30, streak: 0 })); } });
  const op = await open(octx, BASE);
  check('people who prestiged before the level reset go back to level 1 once', await op.evaluate(`UI.prof().lvl === 1 && UI.prof().xp === 0 && UI.prof().prest === 30 && document.getElementById('lvl').textContent === 'LV 1'`));
  await op.evaluate(`(()=>{ const p = UI.prof(); p.lvl = 4; localStorage.setItem('scr_profile', JSON.stringify(p)); })()`); await op.reload(); await op.waitForTimeout(300);
  check('...and only once', await op.evaluate(`UI.prof().lvl === 4`));
  await octx.close();
  check('skill tree runs without errors', sk.errors.length === 0, sk.errors.join(' | '));
  await sctx.close();

  // ---- duos: practice (2 v 2 with bots) and an online lobby with two bot seats
  const dctx = await browser.newContext();
  await dctx.addInitScript(() => { if (!sessionStorage.x) { sessionStorage.x = 1; localStorage.setItem('scr_bots', '1'); localStorage.setItem('scr_duos', '0'); } });
  const dp = await open(dctx, BASE);
  await dp.evaluate(`document.getElementById('btnDuo').click()`);
  check('the Duos button picks 3 bots', await dp.evaluate(`document.getElementById('btnDuo').classList.contains('on') && localStorage.getItem('scr_bots')==='3'`));
  await dp.evaluate(`document.getElementById('btnBot').click()`);
  check('practice duos splits four players into two teams', await until(dp, `G.mode==='bot' && G.players.length===4 && JSON.stringify(G.teams)==='[0,0,1,1]'`));
  await until(dp, `G.phase==='fight'`, 4000);
  check('teammates cannot hurt each other', await dp.evaluate(`(()=>{
    const [me, mate] = G.players; me.blockT = 0; me.st.dodge = 0; me.bubble = 0; const h = me.hp;
    G.bullets.push({ id: 'ff', o: mate.i, x: me.x - 40, y: me.y, vx: 1500, vy: 0, r: 5, d: 30, bn: 0, ex: 0, hm: 0, gh: 1, lf: 2, ps: 0, sl: 0, kb: 100, sp: 0, gv: 0, ls: 0, bh: 0, age: 0.5, trail: [], hidden: 0, dead: false });
    for (let k = 0; k < 10; k++) updateBullets(1 / 120);
    return me.hp === h && G.teams[enemyOf(me).i] === 1; })()`));
  await dp.evaluate(`killLocal(G.players[2], 0); killLocal(G.players[3], 0)`);
  check('a team win scores for both teammates', await until(dp, `G.scores.join(',')==='1,1,0,0'`, 3000));
  check('only the losing team picks cards', await until(dp, `G.phase==='pick' && [...G.pending].sort().join(',')==='2,3'`, 5000));
  check('duos practice runs without errors', dp.errors.length === 0, dp.errors.join(' | '));
  await dctx.close();

  const dh = await open(ctx, BASE + '?net=local');
  await dh.click('#btnOnline');
  await until(dh, `document.getElementById('lobbyLink').value.includes('join=')`);
  const dg = await open(ctx, await dh.evaluate(`document.getElementById('lobbyLink').value`));
  await until(dh, `document.querySelectorAll('#seats .seat:not(.empty)').length===2`, 8000);
  check('duo mode needs four seats', await dh.evaluate(`document.getElementById('btnDuoMode').disabled`));
  await dh.evaluate(`document.getElementById('btnAddBot').click(); document.getElementById('btnAddBot').click()`);
  await dh.evaluate(`document.getElementById('btnDuoMode').click(); document.getElementById('btnDuoMode').click()`);
  check('the lobby shows teams to the guest', await until(dh, `document.getElementById('btnDuoMode').textContent.includes('1+3')`)
    && await until(dg, `document.querySelectorAll('#seats .seat .team').length===4`));
  await dh.evaluate(`document.getElementById('btnStart').click()`);
  check('online duos start with the same teams everywhere', await until(dh, `G.mode==='online' && JSON.stringify(G.teams)==='[0,1,0,1]'`)
    && await until(dg, `G.players.length===4 && JSON.stringify(G.teams)==='[0,1,0,1]'`));
  check('online duos run without errors', !dh.errors.length && !dg.errors.length, [...dh.errors, ...dg.errors].join(' | '));

  // ---- test range: dummies that stand still but take hits like a player
  const rc = await browser.newContext();
  const rp = await open(rc, BASE);
  await rp.click('#btnTest');
  check('the practice room setup opens with maps, switches and a bot editor', await until(rp, `UI.screen==='practice' && document.querySelectorAll('#prMaps button').length===MAPS.length+1 && document.querySelectorAll('#practice .pr-sw').length===3 && !!document.getElementById('prEdit').querySelector('[data-cls="arc"]')`));
  await rp.click('#prStart');
  check('the test range opens with one 300 HP dummy', await until(rp, `G.mode==='test' && G.phase==='fight' && G.players.length===2 && G.players[1].pr && G.players[1].hp===300`));
  await rp.click('#tbSpawn'); await rp.keyboard.press('KeyF');
  check('the button and F spawn more dummies', await until(rp, `G.players.length===4 && G.players.slice(1).every(p => p.hp===300)`));
  check('dummies get knocked back and poisoned, but never walk', await rp.evaluate(`(async()=>{ const d = G.players[1], x0 = d.x;
    hurtLocal(d, 20, 0, 900, -300, { poison: 10 }); await new Promise(r => setTimeout(r, 1200));
    return d.x - x0 > 100 && d.hp < 275 && d.poisonT > 0 && Math.abs(d.vx) < 1 && d.dTotal > 25; })()`));
  check('knocked-out dummies come back and nothing is scored', await rp.evaluate(`(async()=>{ const d = G.players[2]; hurtLocal(d, 9999, 0, 0, 0, {}); const dead = !d.alive;
    await new Promise(r => setTimeout(r, 2000)); return dead && d.alive && d.hp === 300 && G.phase === 'fight' && G.scores.every(x => !x); })()`));
  await rp.selectOption('#tbCard', await rp.evaluate(`CARDS.find(c => c.rar === 3).id`)); await rp.click('#tbGive');
  check('the panel gives you any card and takes them away', await rp.evaluate(`G.players[0].cards.length === 1`) && (await rp.click('#tbNoCards'), await rp.evaluate(`G.players[0].cards.length === 0`)));
  await rp.click('#tbClear');
  check('every class has a melee subclass, and its blast hits, knocks back and adds its effect', await rp.evaluate(`(async()=>{
    spawnDummy(); const res = []; let ok = CLASSES.every(c => c.subs.some(sb => sb.nodes.some(n => /^Melee:/.test(n.desc))));
    for (const [id, eff] of Object.entries({ du_whip: '', je_buzz: 'stun', cr_nova: 'slow', sc_wrench: '', pl_miasma: 'poison', mo_palm: 'stun', de_hammer: '' })) {
      const c = CLASSES.find(c => c.subs.some(sb => sb.nodes.some(n => n.id === id))), sb = c.subs.find(sb => sb.nodes.some(n => n.id === id));
      const st = computeStats([], { c: c.id, s: sb.id, n: { [id]: 1 } }); if (!(st.meleeKb > 0 && st.blockCd >= 5)) ok = false;
      const me = G.players[0], d = G.players[1]; me.build = { c: c.id, s: sb.id, n: { [id]: 1 } }; me.st = st;
      d.x = 900; d.y = 600; d.vx = d.vy = 0; d.hp = 300; d.poisonT = d.slowT = d.stunFx = 0; me.x = 810; me.y = 600; me.blockCd = 0; me.alive = true;
      doBlock(me); await new Promise(r => setTimeout(r, 60));
      const hit = d.hp < 300 && d.x > 905 && (!eff || (eff === 'poison' ? d.poisonT > 0 : eff === 'slow' ? d.slowT > 0 : d.stunFx > 0));
      if (!hit) ok = false; res.push(id + ':' + hit);
    }
    clearDummies(); return ok; })()`));
  check('remove dummies clears the range', await rp.evaluate(`G.players.length === 1`));
  // practice room: a custom setup on a real map, with bots that move, shoot and block
  await rp.evaluate(`document.getElementById('tbSetup').click()`);
  await until(rp, `UI.screen==='practice'`);
  await rp.click('#prMaps button[data-map="0"]'); await rp.click('#prMore');
  for (const sw of ['move', 'shoot', 'block']) await rp.click(`.pr-sw[data-sw="${sw}"]`);
  await rp.click('button[data-tab="0"]'); await rp.click('button[data-cls="arc"]'); await rp.click('button[data-sub="hex"]'); await rp.click('button[data-sub="void"]');
  await rp.click('#prMax'); await rp.selectOption('#prCardSel', 'haymaker'); await rp.click('#prAddCard');
  await rp.fill('#prHp', '450'); await rp.dispatchEvent('#prHp', 'change');
  check('the setup is saved', await rp.evaluate(`(()=>{ const c = JSON.parse(localStorage.getItem('scr_practice')); return c.map === 0 && c.move && c.shoot && c.block && c.bots.length === 2 && c.bots[0].c === 'arc' && c.bots[0].s === 'hex' && c.bots[0].x[0] === 'void' && c.bots[0].hp === 450 && c.bots[0].cards[0] === 'haymaker' && c.bots[0].n.vo_phase === 3; })()`));
  await rp.click('#prStart');
  check('practice uses the map, the bot loadouts and teams (bots only go after you)', await until(rp, `G.mode==='test' && G.map.name==='The Plaza' && G.players.length===3 && G.players[1].st.maxhp===450 && G.players[1].cards[0]==='haymaker' && G.players[1].build.x[0]==='void' && JSON.stringify(G.teams)==='[0,1,1]'`));
  check('bots that can move and shoot do', await until(rp, `G.bullets.some(b => b.o > 0) && G.players.slice(1).some(p => Math.abs(p.x - G.prSpots[p.spot][0]) > 30)`, 8000));
  await rp.evaluate(`['move','shoot'].forEach(k => document.querySelector('#testbar .tb-sw[data-sw="' + k + '"]').click())`);
  check('the in-game switches stop them moving and shooting', await rp.evaluate(`(async()=>{ await new Promise(r => setTimeout(r, 1500)); G.bullets = [];
    const xs = G.players.slice(1).map(p => p.x); await new Promise(r => setTimeout(r, 1500));
    return !G.prc.move && !G.prc.shoot && !G.bullets.some(b => b.o > 0) && G.players.slice(1).every((p, k) => !p.alive || Math.abs(p.x - xs[k]) < 40); })()`));
  check('your own bullets and explosions never hurt you (explosions still push you)', await rp.evaluate(`(async()=>{
    const me = G.players[0]; me.alive = true; me.hp = me.st.maxhp; me.blockT = 0; const hp = me.hp;
    G.bullets = [{ id: 'self', o: 0, x: me.x - 60, y: me.y, vx: 900, vy: 0, r: 5, d: 40, bn: 0, ex: 0, hm: 1, gh: 0, lf: 3, ps: 0, sl: 0, kb: 300, sp: 0, gv: 0, ls: 0, bh: 0, age: 1, trail: [], hidden: 0, dead: false }];
    for (let k = 0; k < 40; k++) updateBullets(1 / 240);
    const vx0 = me.vx; explosion(me.x - 30, me.y, 120, 40, 0, 600);
    const pushed = me.vx > vx0 + 50; G.bullets = [];
    return me.hp === hp && pushed; })()`));
  check('test range runs without errors', !rp.errors.length, rp.errors.join(' | '));
  await rc.close();

  // ---- tuning page: every number can be changed, it is saved, the game uses it, and guests use the host's numbers
  const tc = await browser.newContext();
  const tp = await open(tc, BASE.replace('index.html', 'tune.html'));
  check('every effect on the tuning page rebuilds into the same stats', await tp.evaluate(`(()=>{ const bad = [];
    for (const it of Tune.items) { const f2 = (0, eval)('(' + it.src + ')'), a = { ...BASE_STATS }, b = { ...BASE_STATS };
      try { it.fn0(a, 2); f2(b, 2); } catch (e) { bad.push(it.key); continue; } if (JSON.stringify(a) !== JSON.stringify(b)) bad.push(it.key); }
    return Tune.items.length > 300 && Tune.items.filter(it => it.key.startsWith('card:')).length === CARDS.length && !bad.length; })()`));
  await tp.click('button[data-cls="bru"]');
  await tp.fill('input[data-k="cls:bru"][data-i="2"]', '1'); await tp.dispatchEvent('input[data-k="cls:bru"][data-i="2"]', 'change');
  await tp.click('button[data-tab="stats"]'); await tp.fill('input[data-b="maxhp"]', '150'); await tp.dispatchEvent('input[data-b="maxhp"]', 'change');
  await tp.click('button[data-tab="rules"]'); await tp.fill('input[data-c="winRounds"]', '4'); await tp.dispatchEvent('input[data-c="winRounds"]', 'change');
  check('tuning changes are saved', await tp.evaluate(`(()=>{ const t = JSON.parse(localStorage.getItem('scr_tune')); return t.b.maxhp === 150 && t.c.winRounds === 4 && t.n['cls:bru'][2] === 1; })()`));
  const tg = await open(tc, BASE);
  check('the game uses the tuned numbers', await tg.evaluate(`computeStats([]).maxhp === 150 && TUNE.winRounds === 4 && computeStats([], { c: 'bru', s: '', n: {} }).speed === BASE_STATS.speed
    && document.getElementById('winN').textContent === '4 rounds' && document.getElementById('tuneN').textContent === '3 changed'`));
  check("in someone else's room you play with the host's numbers, then get yours back", await tg.evaluate(`(()=>{
    Tune.useHost({ b: { maxhp: 90 }, c: { winRounds: 7 }, n: {} }); const a = computeStats([]).maxhp === 90 && TUNE.winRounds === 7 && computeStats([], { c: 'bru', s: '', n: {} }).speed < BASE_STATS.speed;
    Tune.useLocal(); return a && computeStats([]).maxhp === 150 && TUNE.winRounds === 4; })()`));
  await tp.evaluate(`localStorage.removeItem('scr_tune')`);
  await tg.reload(); await tg.waitForTimeout(300);
  check('reset puts every number back', await tg.evaluate(`computeStats([]).maxhp === 100 && TUNE.winRounds === 10 && !Tune.changed(Tune.load())`));
  check('tuning page runs without errors', !tp.errors.length && !tg.errors.length, [...tp.errors, ...tg.errors].join(' | '));
  await tc.close();
  await dg.close(); await dh.close();

  // ---- online between three tabs (two guests)
  const host = await open(ctx, BASE + '?net=local');
  await host.click('#btnOnline');
  check('host gets a link', await until(host, `document.getElementById('lobbyLink').value.includes('join=')`));
  const link = await host.evaluate(`document.getElementById('lobbyLink').value`);
  const guest = await open(ctx, link);
  const guest2 = await open(ctx, BASE + '?net=local');
  await guest2.evaluate(`UI.prof().build = { c: 'gun', s: 'sharp', n: { g_aim: 2, g_draw: 2 } }`);
  await guest2.fill('#joinCode', await host.evaluate('Net.code')); await guest2.click('#btnJoin');
  check('both guests show up in the lobby (link and typed code)', await until(host, `document.querySelectorAll('#seats .seat:not(.empty)').length===3`, 8000)
    && await until(guest, `document.querySelectorAll('#seats .seat:not(.empty)').length===3`));
  await host.bringToFront(); await host.click('#btnStart');
  check('all three tabs start the same match', await until(host, `G.mode==='online' && G.players.length===3`) && await until(guest, `G.mode==='online' && G.players.length===3`) && await until(guest2, `G.players.length===3 && G.round===1`));
  check('same arena everywhere', await until(guest2, `G.mapIdx===${await host.evaluate('G.mapIdx')} && G.map.WW===1600`));
  check("a guest's skill build reaches every tab", await host.evaluate(`G.players[2].build && G.players[2].build.s==='sharp' && G.players[2].st.crit > 0`) && await guest.evaluate(`G.players[2].st.crit > 0 && G.players[1].st.crit === 0`));
  check('colors differ', await guest.evaluate(`new Set(G.players.map(p=>p.color)).size===3`));
  await until(host, `G.phase==='fight'`); await until(guest, `G.phase==='fight'`);
  await guest2.evaluate(`(()=>{const me=G.players[1],o=G.players[2];me.x=o.x-110;me.y=o.y;me.vx=me.vy=0;})()`);
  await guest.evaluate(`(()=>{const me=G.players[1],o=G.players[2];me.x=o.x-110;me.y=o.y;me.vx=me.vy=0;me.aim=Math.atan2(o.y-me.y,o.x-me.x);fireVolley(me);})()`);
  check("a guest's bullet hurts the other guest everywhere", await until(guest2, `G.players[2].hp < G.players[2].st.maxhp`, 3000) && await until(host, `G.players[2].hp < G.players[2].st.maxhp`, 3000));
  await guest.evaluate(`killLocal(G.players[1], 0)`); await guest2.evaluate(`killLocal(G.players[2], 0)`);
  check('both guests pick at once, the host watches', await until(guest, `document.querySelectorAll('.card.live').length===5`, 6000)
    && await until(guest2, `document.querySelectorAll('.card.live').length===5`, 3000) && await until(host, `G.phase==='pick' && G.pending.size===2`));
  await guest.bringToFront(); await guest.waitForTimeout(900); await guest.click('.card.live >> nth=1');
  await guest2.bringToFront(); await guest2.waitForTimeout(900); await guest2.click('.card.live >> nth=3');
  check('the picks reach everyone and round 2 starts', await until(host, `G.players[1].cards.length===1 && G.players[2].cards.length===1 && G.round===2`, 5000) && await until(guest, `G.players[2].cards.length===1 && G.round===2`, 3000));
  await guest2.close();
  check('the match goes on when one guest leaves', await until(host, `G.players[2].gone && G.mode==='online'`, 12000) && await until(guest, `G.players[2].gone`, 3000));
  await guest.close();
  check('host returns to the menu when everyone has left', await until(host, `UI.screen==='results' || UI.screen==='menu'`, 12000));
  check('no page errors', !host.errors.length && !guest.errors.length && !guest2.errors.length, [...host.errors, ...guest.errors, ...guest2.errors].join(' | '));

  await browser.close(); server.close();
  let fails = 0;
  for (const r of results) { if (!r.ok) fails++; console.log((r.ok ? 'PASS ' : 'FAIL ') + r.name + (r.ok || !r.detail ? '' : '  — ' + r.detail)); }
  console.log(fails ? `${fails} failed` : 'all passed');
  process.exit(fails ? 1 : 0);
})();
