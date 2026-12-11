// Peer-to-peer links between up to four browsers. The host opens a room; friends join it with the
// room code from the link. Every guest connects to the host, and the host passes messages on
// between guests. Uses WebRTC through PeerJS (its free public signaling server), so no game
// server is needed and the game can live on GitHub Pages.
// Backup: if the direct link can't be made (blocked server, blocked WebRTC), messages go through
// public MQTT brokers over secure WebSockets instead (relay.js). The host listens both ways.
//   ?net=local          -> BroadcastChannel between tabs of the same browser (for testing)
//   ?lag=80             -> add 80 ms to every incoming message (for testing)
//   ?ph=host&pp=port&ppath=/&psecure=0 -> use another PeerJS server
//   ?net=relay          -> skip the direct link and use only the backup relay
//
// Peers are numbered: the host is 0, guests get 1, 2, 3... in the order they join.
//   Net.send(m)          host: to every guest; guest: to the host
//   Net.sendTo(id, m)    host only
//   Net.sendExcept(id,m) host only: to every guest but one (used to pass messages on)
//   Net.onMessage(m, fromId), Net.onPeerJoin(id), Net.onPeerLeave(id)  (host)
//   Net.onOpen(), Net.onClose(reason)                                   (guest: link to host)
const Net = (() => {
  const q = new URLSearchParams(location.search);
  const LOCAL = q.get('net') === 'local';
  const RELAY_ONLY = q.get('net') === 'relay';
  const LAG = +q.get('lag') || 0;
  const PREFIX = 'scrappers-v2-';
  const api = {
    role: null, code: null, connected: false, myId: 0, viaRelay: false,
    accepting: () => true,
    onMessage: null, onOpen: null, onClose: null, onError: null, onReady: null, onPeerJoin: null, onPeerLeave: null, onStatus: null,
  };
  let peer = null, bc = null, helloTimer = null, watchdog = null, closed = false, nextId = 1;
  let buses = [], timers = [], readySent = false;
  const later = (ms, fn) => timers.push(setTimeout(fn, ms));
  const topic = (code, who) => 'scrappers/v2/' + code + '/' + who;
  const status = t => api.onStatus && api.onStatus(t);
  const links = new Map(); // id -> { send(m), close(), last, key }
  let hostLink = null;     // guest side

  function peerOpts() {
    const o = { debug: 0 };
    if (q.get('ph')) { o.host = q.get('ph'); o.port = +q.get('pp') || 9000; o.path = q.get('ppath') || '/'; o.secure = q.get('psecure') === '1'; }
    return o;
  }
  function deliver(m, from) {
    if (m && m.t === '__hb') return;
    if (LAG) setTimeout(() => api.onMessage && api.onMessage(m, from), LAG);
    else api.onMessage && api.onMessage(m, from);
  }
  function startWatchdog() {
    clearInterval(watchdog);
    watchdog = setInterval(() => {
      const now = performance.now();
      if (api.role === 'host') {
        for (const [id, l] of links) { l.send({ t: '__hb' }); if (now - l.last > 9000) dropPeer(id); }
      } else if (hostLink) {
        hostLink.send({ t: '__hb' });
        if (now - hostLink.last > 9000) lost('Connection timed out');
      }
    }, 1000);
  }
  // host: a guest link opened
  function addPeer(link) {
    if (!api.accepting() || links.size >= 3) { link.send({ t: '__full' }); setTimeout(() => link.close(), 400); return null; }
    const id = nextId++;
    link.last = performance.now(); links.set(id, link);
    link.send({ t: '__welcome', id });
    api.onPeerJoin && api.onPeerJoin(id);
    return id;
  }
  function dropPeer(id) {
    const l = links.get(id); if (!l) return;
    links.delete(id); try { l.close(); } catch (e) {}
    api.onPeerLeave && api.onPeerLeave(id);
  }
  // guest: link to host is gone
  function lost(reason) {
    if (closed && !api.connected) return;
    const was = api.connected;
    api.connected = false; closed = true; hostLink = null;
    clearInterval(watchdog); clearInterval(helloTimer);
    if (was) api.onClose && api.onClose(reason || 'The host left the match');
  }
  function fail(msg) { clearInterval(helloTimer); if (!api.connected) api.onError && api.onError(msg); }
  function guestGot(m) {
    if (hostLink) hostLink.last = performance.now();
    if (m && m.t === '__full') { fail('That room is full or the match already started.'); return; }
    if (m && m.t === '__welcome') { api.myId = m.id; if (!api.connected) { api.connected = true; startWatchdog(); api.onOpen && api.onOpen(); } return; }
    if (api.connected) deliver(m, 0);
  }

  api.makeCode = () => {
    const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    let s = ''; for (let i = 0; i < 5; i++) s += A[Math.floor(Math.random() * A.length)];
    return s;
  };
  api.peerCount = () => links.size;

  // host side of a message bus (tab channel or relay broker): guests say hello with a random key
  function hostBus(post, relay) {
    const byKey = new Map();
    return m => {
      if (!m || m.to !== 'h') return;
      if (m.hello) {
        if (byKey.has(m.from)) return;
        for (const l of links.values()) if (l.key === m.from) return; // already joined another way
        const key = m.from;
        const link = { send: d => post(key, { from: 'h', to: key, d }), close: () => post(key, { from: 'h', to: key, bye: true }), key, relay };
        const id = addPeer(link); if (id) { byKey.set(key, id); if (relay) api.viaRelay = true; }
        return;
      }
      const id = byKey.get(m.from); if (!id) return;
      if (m.bye) { byKey.delete(m.from); dropPeer(id); return; }
      const l = links.get(id); if (l) { l.last = performance.now(); deliver(m.d, id); }
    };
  }
  function ready(code) { if (readySent || closed) return; readySent = true; api.onReady && api.onReady(code); }
  function hostRelay(code) {
    for (const b of Relay.BROKERS) {
      const bus = Relay.open(b.url, b);
      const onm = hostBus((key, m) => bus.pub(topic(code, key), m), true);
      bus.sub(topic(code, 'h'));
      bus.onmsg = (t, m) => onm(m);
      bus.onopen = () => ready(code);
      buses.push(bus);
    }
  }

  api.host = (code) => {
    api.close(); closed = false; nextId = 1; readySent = false;
    api.role = 'host'; api.code = code; api.myId = 0; api.connected = true; api.viaRelay = false;
    startWatchdog();
    if (LOCAL) {
      bc = new BroadcastChannel(PREFIX + code);
      const onm = hostBus((key, m) => bc && bc.postMessage(m), false);
      bc.onmessage = e => onm(e.data);
      setTimeout(() => ready(code), 50);
      return;
    }
    if (typeof Relay !== 'undefined') hostRelay(code);
    later(12000, () => { if (!readySent) fail('Could not open a room: the matchmaking server and the backup relays are all unreachable from this network. Try a phone hotspot or another network.'); });
    if (RELAY_ONLY) return;
    if (typeof Peer === 'undefined') return;
    peer = new Peer(PREFIX + code, peerOpts());
    let opened = false;
    peer.on('open', () => { opened = true; ready(code); });
    peer.on('connection', c => {
      let id = 0;
      c.on('data', d => {
        // the guest introduces itself with its key, so a guest who also tried the relay is not let in twice
        if (!id && d && d.t === '__hi') { if ([...links.values()].some(l => l.key === d.key)) { c.close(); return; } id = addPeer({ send: x => { if (c.open) c.send(x); }, close: () => c.close(), key: d.key }) || 0; return; }
        const l = links.get(id); if (!l) return; l.last = performance.now(); deliver(d, id);
      });
      c.on('close', () => { if (id) dropPeer(id); });
      c.on('error', () => { if (id) dropPeer(id); });
      c.on('iceStateChanged', s => { if ((s === 'failed' || s === 'closed') && id) dropPeer(id); });
    });
    peer.on('disconnected', () => { if (opened && !closed && peer && !peer.destroyed) try { peer.reconnect(); } catch (e) {} });
    peer.on('error', e => {
      if (e.type === 'unavailable-id') { api.host(api.makeCode()); return; }
      // anything else: the backup relay still takes guests, so only give up if it is down too
    
    });
  };

  api.join = (code) => {
    api.close(); closed = false;
    api.role = 'guest'; api.code = code; api.myId = 0;
    if (LOCAL) {
      const key = Math.random().toString(36).slice(2);
      bc = new BroadcastChannel(PREFIX + code);
      hostLink = { send: d => bc && bc.postMessage({ from: key, to: 'h', d }), close: () => bc && bc.postMessage({ from: key, to: 'h', bye: true }), last: performance.now() };
      bc.onmessage = e => {
        const m = e.data; if (!m || m.from !== 'h' || (m.to !== key && m.to !== '*')) return;
        if (m.bye) { lost(); return; }
        if (m.d) guestGot(m.d);
      };
      const hello = () => { if (!api.connected && bc) bc.postMessage({ from: key, to: 'h', hello: true }); else clearInterval(helloTimer); };
      hello(); helloTimer = setInterval(hello, 300);
      setTimeout(() => { if (!api.connected && !closed) fail('Room not found. Ask your friend for a fresh link.'); }, 8000);
      return;
    }
    const key = Math.random().toString(36).slice(2);
    let relayStarted = false, notFound = false;
    // plan B: the relay. Say hello on every broker that answers; use the one the host answers on.
    const startRelay = () => {
      if (relayStarted || api.connected || closed || typeof Relay === 'undefined') return;
      relayStarted = true;
      status('Direct connection blocked — trying the backup relay…');
      if (peer) { try { peer.destroy(); } catch (e) {} peer = null; hostLink = null; }
      for (const b of Relay.BROKERS) {
        const bus = Relay.open(b.url, b);
        bus.sub(topic(code, key));
        bus.onmsg = (t, m) => {
          if (!m || m.from !== 'h' || m.to !== key) return;
          if (!api.connected && m.d && m.d.t === '__welcome') {
            hostLink = { send: d => bus.pub(topic(code, 'h'), { from: key, to: 'h', d }), close: () => bus.pub(topic(code, 'h'), { from: key, to: 'h', bye: true }), last: performance.now(), bus };
            api.viaRelay = true;
            for (const o of buses) if (o !== bus) o.close();
            buses = [bus];
          }
          if (!hostLink || hostLink.bus !== bus) { if (m.d && m.d.t === '__full') guestGot(m.d); return; }
          if (m.bye) { lost(); return; }
          if (m.d) guestGot(m.d);
        };
        bus.onclose = () => { if (hostLink && hostLink.bus === bus) lost('Lost the relay connection'); };
        buses.push(bus);
      }
      const hello = () => { if (api.connected || closed) return; for (const bus of buses) bus.pub(topic(code, 'h'), { from: key, to: 'h', hello: true }); };
      hello(); helloTimer = setInterval(hello, 600);
      later(14000, () => {
        if (api.connected || closed) return;
        if (!buses.some(b => b.ready)) fail('Could not connect: this network blocks both direct connections and the backup relays. Try a phone hotspot or another network.');
        else fail(notFound ? 'Room not found. The host may have closed it — ask for a fresh link.' : 'Room not found, or the host is on a network that blocks games. Ask for a fresh link and try again.');
      });
    };
    if (RELAY_ONLY || typeof Peer === 'undefined') { startRelay(); return; }
    status('Connecting to your friend…');
    peer = new Peer(peerOpts());
    peer.on('open', () => {
      const c = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
      hostLink = { send: d => { if (c.open) c.send(d); }, close: () => c.close(), last: performance.now() };
      c.on('open', () => c.send({ t: '__hi', key }));
      c.on('data', d => guestGot(d));
      c.on('close', () => { if (api.connected) lost(); else startRelay(); });
      c.on('error', () => { if (api.connected) lost('Connection error'); else startRelay(); });
      c.on('iceStateChanged', s => { if (s === 'failed' || s === 'closed') { if (api.connected) lost('Connection lost'); else startRelay(); } });
    });
    peer.on('error', e => {
      if (api.connected) return;
      if (e.type === 'peer-unavailable') notFound = true; // the host may still be reachable over the relay
      startRelay();
    });
    // direct links normally open in a second or two; after 6 s, assume something is blocking them
    later(6000, startRelay);
  };

  api.send = (m) => {
    try {
      if (api.role === 'host') { for (const l of links.values()) l.send(m); }
      else if (hostLink && api.connected) hostLink.send(m);
    } catch (e) { /* ignore */ }
  };
  api.sendTo = (id, m) => { const l = links.get(id); if (l) try { l.send(m); } catch (e) {} };
  api.sendExcept = (id, m) => { for (const [k, l] of links) if (k !== id) try { l.send(m); } catch (e) {} };
  api.kick = (id) => dropPeer(id);

  api.close = () => {
    closed = true;
    clearInterval(watchdog); clearInterval(helloTimer);
    timers.forEach(clearTimeout); timers = [];
    try {
      if (api.role === 'host') { for (const l of links.values()) l.close(); if (bc) bc.postMessage({ from: 'h', to: '*', bye: true }); }
      else if (hostLink) hostLink.close();
    } catch (e) {}
    links.clear(); hostLink = null;
    try { if (bc) bc.close(); } catch (e) {}
    try { if (peer) peer.destroy(); } catch (e) {}
    setTimeout(((bs) => () => bs.forEach(b => b.close()))(buses), 300); // let the goodbye go out first
    buses = [];
    bc = null; peer = null; api.connected = false; api.viaRelay = false;
  };
  window.addEventListener('beforeunload', () => api.close());
  return api;
})();
