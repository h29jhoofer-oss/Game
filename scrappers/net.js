// Peer-to-peer links between up to four browsers. The host opens a room; friends join it with the
// room code from the link. Every guest connects to the host, and the host passes messages on
// between guests. Uses WebRTC through PeerJS (its free public signaling server), so no game
// server is needed and the game can live on GitHub Pages.
//   ?net=local          -> BroadcastChannel between tabs of the same browser (for testing)
//   ?lag=80             -> add 80 ms to every incoming message (for testing)
//   ?ph=host&pp=port&ppath=/&psecure=0 -> use another PeerJS server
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
  const LAG = +q.get('lag') || 0;
  const PREFIX = 'scrappers-v2-';
  const api = {
    role: null, code: null, connected: false, myId: 0,
    accepting: () => true,
    onMessage: null, onOpen: null, onClose: null, onError: null, onReady: null, onPeerJoin: null, onPeerLeave: null,
  };
  let peer = null, bc = null, helloTimer = null, watchdog = null, closed = false, nextId = 1;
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

  api.host = (code) => {
    api.close(); closed = false; nextId = 1;
    api.role = 'host'; api.code = code; api.myId = 0; api.connected = true;
    startWatchdog();
    if (LOCAL) {
      bc = new BroadcastChannel(PREFIX + code);
      const byKey = new Map();
      bc.onmessage = e => {
        const m = e.data; if (!m || m.to !== 'h') return;
        if (m.hello) {
          if (byKey.has(m.from)) return;
          const key = m.from;
          const link = { send: d => bc && bc.postMessage({ from: 'h', to: key, d }), close: () => bc && bc.postMessage({ from: 'h', to: key, bye: true }), key };
          const id = addPeer(link); if (id) byKey.set(key, id);
          return;
        }
        const id = byKey.get(m.from); if (!id) return;
        if (m.bye) { byKey.delete(m.from); dropPeer(id); return; }
        const l = links.get(id); if (l) { l.last = performance.now(); deliver(m.d, id); }
      };
      setTimeout(() => api.onReady && api.onReady(code), 50);
      return;
    }
    if (typeof Peer === 'undefined') return fail('Network library failed to load. Check your connection.');
    peer = new Peer(PREFIX + code, peerOpts());
    peer.on('open', () => api.onReady && api.onReady(code));
    peer.on('connection', c => {
      let id = 0;
      c.on('open', () => { id = addPeer({ send: d => { if (c.open) c.send(d); }, close: () => c.close() }) || 0; });
      c.on('data', d => { const l = links.get(id); if (!l) return; l.last = performance.now(); deliver(d, id); });
      c.on('close', () => { if (id) dropPeer(id); });
      c.on('error', () => { if (id) dropPeer(id); });
      c.on('iceStateChanged', s => { if ((s === 'failed' || s === 'closed') && id) dropPeer(id); });
    });
    peer.on('disconnected', () => { if (!closed && peer && !peer.destroyed) try { peer.reconnect(); } catch (e) {} });
    peer.on('error', e => {
      if (e.type === 'unavailable-id') { api.host(api.makeCode()); return; }
      if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) {
        if (!links.size) fail('Could not reach the matchmaking server. Check your internet and try again.');
        return;
      }
      if (!links.size && e.type !== 'peer-unavailable') fail('Network error: ' + e.type);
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
    if (typeof Peer === 'undefined') return fail('Network library failed to load. Check your connection.');
    peer = new Peer(peerOpts());
    peer.on('open', () => {
      const c = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
      hostLink = { send: d => { if (c.open) c.send(d); }, close: () => c.close(), last: performance.now() };
      c.on('data', d => guestGot(d));
      c.on('close', () => lost());
      c.on('error', () => lost('Connection error'));
      c.on('iceStateChanged', s => { if (s === 'failed' || s === 'closed') lost('Connection lost'); });
    });
    peer.on('error', e => {
      if (e.type === 'peer-unavailable') fail('Room not found. The host may have closed it — ask for a fresh link.');
      else if (!api.connected) fail('Could not connect (' + e.type + '). Try again, or try another network.');
    });
    setTimeout(() => { if (!api.connected && !closed) fail('Connection is taking too long. Some school or work networks block peer-to-peer games — try another network.'); }, 20000);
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
    try {
      if (api.role === 'host') { for (const l of links.values()) l.close(); if (bc) bc.postMessage({ from: 'h', to: '*', bye: true }); }
      else if (hostLink) hostLink.close();
    } catch (e) {}
    links.clear(); hostLink = null;
    try { if (bc) bc.close(); } catch (e) {}
    try { if (peer) peer.destroy(); } catch (e) {}
    bc = null; peer = null; api.connected = false;
  };
  window.addEventListener('beforeunload', () => api.close());
  return api;
})();
