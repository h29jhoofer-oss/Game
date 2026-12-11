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
  check('every card fits its frame', await pg.evaluate(`(()=>{ G.tasks=[]; handleFlow({t:'pick',hands:{0:['boom','titan','buckshot','overclock','mortar']}});
    return [...document.querySelectorAll('.card')].length===5; })()`) && await (async () => { await pg.waitForTimeout(1200); return pg.evaluate(`[...document.querySelectorAll('.card')].every(c=>c.querySelector('.cstats').getBoundingClientRect().bottom<=c.querySelector('.face').getBoundingClientRect().bottom)`); })());
  // ---- every card in play (bots)
  await pg.evaluate(`(()=>{ UI.hideCards(); startGame('attract',{players:[{name:'A',color:'#ff8a3d',owner:'b',bl:1},{name:'B',color:'#3dd6ff',owner:'b',bl:1}]});
    const ids=CARDS.map(c=>c.id); G.players[0].cards=ids.slice(0,16); G.players[1].cards=ids.slice(16); G.tasks=[]; beginRound(0,1); })()`);
  await pg.waitForTimeout(8000);
  check('all cards together run without errors', pg.errors.length === 0, pg.errors.join(' | '));
  // ---- living arenas: every map at every size, with all the legendaries in play
  check('every arena has its moving parts, boards and hazards', await pg.evaluate(`(()=>{ let ok = true;
    for (let mi = 0; mi < MAPS.length; mi++) for (const n of [2, 3, 4]) { const a = buildArena(mi, n); const f = MAP_FX[mi];
      ok = ok && a.movers.length === f.movers.length && a.crumbles.length === f.crumbles.length && a.spikes.length === f.spikes.length && a.flails.length === f.flails.length && a.spawn.length >= n; }
    return ok; })()`));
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

  // ---- online between three tabs (two guests)
  const host = await open(ctx, BASE + '?net=local');
  await host.click('#btnOnline');
  check('host gets a link', await until(host, `document.getElementById('lobbyLink').value.includes('join=')`));
  const link = await host.evaluate(`document.getElementById('lobbyLink').value`);
  const guest = await open(ctx, link);
  const guest2 = await open(ctx, BASE + '?net=local');
  await guest2.fill('#joinCode', await host.evaluate('Net.code')); await guest2.click('#btnJoin');
  check('both guests show up in the lobby (link and typed code)', await until(host, `document.querySelectorAll('#seats .seat:not(.empty)').length===3`, 8000)
    && await until(guest, `document.querySelectorAll('#seats .seat:not(.empty)').length===3`));
  await host.bringToFront(); await host.click('#btnStart');
  check('all three tabs start the same match', await until(host, `G.mode==='online' && G.players.length===3`) && await until(guest, `G.mode==='online' && G.players.length===3`) && await until(guest2, `G.players.length===3 && G.round===1`));
  check('same arena everywhere', await until(guest2, `G.mapIdx===${await host.evaluate('G.mapIdx')} && G.map.WW===1600`));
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
