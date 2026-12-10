// SCRAPPERS: menu, a bot match with a card pick, every card in play, and an online match between two
// tabs (over the same-browser test link, ?net=local, so no matchmaking server is needed).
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

  // ---- bot match
  const ctx = await browser.newContext();
  const pg = await open(ctx, BASE);
  check('menu shows', await pg.isVisible('#btnOnline') && await pg.isVisible('#btnBot'));
  await pg.click('#btnBot');
  check('bot match starts', await until(pg, `G.mode==='bot' && G.phase==='countdown'`));
  check('fight begins after the countdown', await until(pg, `G.phase==='fight'`, 4000));
  await pg.evaluate(`killLocal(G.players[0], 1)`);
  check('loser gets five cards', await until(pg, `G.phase==='pick' && document.querySelectorAll('.card.live').length===5`, 5000));
  await pg.waitForTimeout(900);
  await pg.click('.card.live >> nth=0');
  check('picked card is applied and the next round starts', await until(pg, `G.players[0].cards.length===1 && G.round===2`, 5000));
  check('every card fits its frame', await pg.evaluate(`(()=>{ handleFlow({t:'pick',who:1,cards:['boom','titan','buckshot','overclock','mortar']});
    return [...document.querySelectorAll('.card')].length===5; })()`) && await (async () => { await pg.waitForTimeout(1200); return pg.evaluate(`[...document.querySelectorAll('.card')].every(c=>c.querySelector('.cstats').getBoundingClientRect().bottom<=c.querySelector('.face').getBoundingClientRect().bottom)`); })());
  // ---- every card in play (bots)
  await pg.evaluate(`(()=>{ UI.hideCards(); startGame('attract',{profiles:[{name:'A',color:'#ff8a3d'},{name:'B',color:'#3dd6ff'}]});
    const ids=CARDS.map(c=>c.id); G.players[0].cards=ids.slice(0,16); G.players[1].cards=ids.slice(16); G.tasks=[]; beginRound(0,1); })()`);
  await pg.waitForTimeout(8000);
  check('all cards together run without errors', pg.errors.length === 0, pg.errors.join(' | '));

  // ---- online between two tabs
  const host = await open(ctx, BASE + '?net=local');
  await host.click('#btnOnline');
  check('host gets a link', await until(host, `document.getElementById('lobbyLink').value.includes('join=')`));
  const link = await host.evaluate(`document.getElementById('lobbyLink').value`);
  const guest = await open(ctx, link);
  check('both tabs connect and start', await until(host, `G.mode==='online' && G.phase==='countdown'`) && await until(guest, `G.mode==='online' && G.players.length===2`));
  check('same arena on both', await until(guest, `G.mapIdx===${await host.evaluate('G.mapIdx')} && G.round===1`));
  check('colors differ', await guest.evaluate(`G.players[0].color!==G.players[1].color`));
  await until(host, `G.phase==='fight'`); await until(guest, `G.phase==='fight'`);
  await host.evaluate(`(()=>{const me=G.players[0],o=G.players[1];me.x=o.x-170;me.y=o.y;me.vx=me.vy=0;})()`);
  await host.waitForTimeout(200);
  await host.evaluate(`(()=>{const me=G.players[0],o=G.players[1];me.aim=Math.atan2(o.y-me.y,o.x-me.x);fireVolley(me);})()`);
  check("host's bullet hurts the guest on both screens", await until(guest, `G.players[1].hp < G.players[1].st.maxhp`, 3000) && await until(host, `G.players[1].hp < G.players[1].st.maxhp`, 3000));
  await guest.evaluate(`killLocal(G.players[1], 0)`);
  check('the guest picks a card, the host watches', await until(guest, `document.querySelectorAll('.card.live').length===5`, 6000) && await until(host, `G.phase==='pick' && document.querySelectorAll('.card.live').length===0`));
  await guest.bringToFront(); await guest.waitForTimeout(900);
  await guest.click('.card.live >> nth=1');
  check('the pick reaches both and round 2 starts', await until(host, `G.players[1].cards.length===1 && G.round===2`, 5000) && await until(guest, `G.players[1].cards.length===1 && G.round===2`, 3000));
  await guest.close();
  check('host returns to the menu when the guest leaves', await until(host, `UI.screen==='menu'`, 12000));
  check('no page errors', !host.errors.length && !guest.errors.length, [...host.errors, ...guest.errors].join(' | '));

  await browser.close(); server.close();
  let fails = 0;
  for (const r of results) { if (!r.ok) fails++; console.log((r.ok ? 'PASS ' : 'FAIL ') + r.name + (r.ok || !r.detail ? '' : '  — ' + r.detail)); }
  console.log(fails ? `${fails} failed` : 'all passed');
  process.exit(fails ? 1 : 0);
})();
