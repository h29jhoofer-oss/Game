// Peer-to-peer link between two browsers. The host opens a room, the friend joins it with the room code
// from the link. Uses WebRTC through PeerJS (its free public signaling server), so no game server is
// needed and the game can live on GitHub Pages.
//   ?net=local          -> BroadcastChannel between tabs of the same browser (for testing)
//   ?lag=80             -> add 80 ms to every incoming message (for testing)
//   ?ph=host&pp=port&ppath=/&psecure=0 -> use another PeerJS server
const Net = (() => {
  const q = new URLSearchParams(location.search);
  const LOCAL = q.get('net') === 'local';
  const LAG = +q.get('lag') || 0;
  const PREFIX = 'scrappers-v1-';
  const api = {
    role: null, code: null, connected: false,
    onMessage: null, onOpen: null, onClose: null, onError: null, onReady: null,
  };
  let peer = null, conn = null, bc = null, helloTimer = null, watchdog = null, lastRecv = 0, closed = false;

  function peerOpts() {
    const o = { debug: 0 };
    if (q.get('ph')) {
      o.host = q.get('ph'); o.port = +q.get('pp') || 9000; o.path = q.get('ppath') || '/';
      o.secure = q.get('psecure') === '1';
    }
    return o;
  }
  function deliver(m) {
    lastRecv = performance.now();
    if (m && m.t === '__hb') return;
    if (LAG) setTimeout(() => api.onMessage && api.onMessage(m), LAG);
    else api.onMessage && api.onMessage(m);
  }
  function opened() {
    if (api.connected) return;
    api.connected = true; lastRecv = performance.now();
    clearInterval(watchdog);
    watchdog = setInterval(() => {
      if (!api.connected) return;
      api.send({ t: '__hb' });
      if (performance.now() - lastRecv > 9000) lost('Connection timed out');
    }, 1000);
    api.onOpen && api.onOpen();
  }
  function lost(reason) {
    if (!api.connected && closed) return;
    const was = api.connected;
    api.connected = false; closed = true;
    clearInterval(watchdog); clearInterval(helloTimer);
    if (was) api.onClose && api.onClose(reason || 'Opponent disconnected');
  }
  function fail(msg) { clearInterval(helloTimer); api.onError && api.onError(msg); }

  api.makeCode = () => {
    const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    let s = ''; for (let i = 0; i < 5; i++) s += A[Math.floor(Math.random() * A.length)];
    return s;
  };

  api.host = (code) => {
    api.close(); closed = false;
    api.role = 'host'; api.code = code;
    if (LOCAL) {
      bc = new BroadcastChannel(PREFIX + code);
      bc.onmessage = e => {
        const m = e.data; if (!m || m.from !== 'g') return;
        if (m.hello) { if (!api.connected) { bc.postMessage({ from: 'h', welcome: true }); opened(); } return; }
        if (m.bye) { lost(); return; }
        if (api.connected) deliver(m.d);
      };
      setTimeout(() => api.onReady && api.onReady(code), 50);
      return;
    }
    if (typeof Peer === 'undefined') return fail('Network library failed to load. Check your connection.');
    peer = new Peer(PREFIX + code, peerOpts());
    peer.on('open', () => api.onReady && api.onReady(code));
    peer.on('connection', c => {
      if (conn && api.connected) { c.on('open', () => { c.send({ t: 'full' }); setTimeout(() => c.close(), 300); }); return; }
      wire(c);
    });
    peer.on('disconnected', () => { if (!closed && peer && !peer.destroyed) try { peer.reconnect(); } catch (e) {} });
    peer.on('error', e => {
      if (e.type === 'unavailable-id') { const nc = api.makeCode(); api.host(nc); return; }
      if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error' || e.type === 'socket-closed') {
        if (!api.connected) fail('Could not reach the matchmaking server. Check your internet and try again.');
        return;
      }
      if (!api.connected) fail('Network error: ' + e.type);
    });
  };

  api.join = (code) => {
    api.close(); closed = false;
    api.role = 'guest'; api.code = code;
    if (LOCAL) {
      bc = new BroadcastChannel(PREFIX + code);
      bc.onmessage = e => {
        const m = e.data; if (!m || m.from !== 'h') return;
        if (m.welcome) { clearInterval(helloTimer); opened(); return; }
        if (m.bye) { lost(); return; }
        if (api.connected) deliver(m.d);
      };
      const hello = () => bc && bc.postMessage({ from: 'g', hello: true });
      hello(); helloTimer = setInterval(hello, 300);
      setTimeout(() => { if (!api.connected && !closed) fail('Room not found. Ask your friend for a fresh link.'); }, 8000);
      return;
    }
    if (typeof Peer === 'undefined') return fail('Network library failed to load. Check your connection.');
    peer = new Peer(peerOpts());
    peer.on('open', () => {
      const c = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
      wire(c);
    });
    peer.on('error', e => {
      if (e.type === 'peer-unavailable') fail('Room not found. The host may have closed it — ask for a fresh link.');
      else if (!api.connected) fail('Could not connect (' + e.type + '). Try again, or try another network.');
    });
    setTimeout(() => { if (!api.connected && !closed) fail('Connection is taking too long. Some school or work networks block peer-to-peer games — try another network.'); }, 20000);
  };

  function wire(c) {
    conn = c;
    c.on('open', () => opened());
    c.on('data', d => { if (d && d.t === 'full') { fail('That room is already full.'); return; } deliver(d); });
    c.on('close', () => lost());
    c.on('error', () => lost('Connection error'));
    c.on('iceStateChanged', s => { if (s === 'failed' || s === 'closed') lost('Connection lost'); });
  }

  api.send = (m) => {
    if (!api.connected) return;
    try {
      if (bc) bc.postMessage({ from: api.role === 'host' ? 'h' : 'g', d: m });
      else if (conn && conn.open) conn.send(m);
    } catch (e) { /* ignore */ }
  };

  api.close = () => {
    closed = true;
    clearInterval(watchdog); clearInterval(helloTimer);
    try { if (bc) { bc.postMessage({ from: api.role === 'host' ? 'h' : 'g', bye: true }); bc.close(); } } catch (e) {}
    try { if (conn) conn.close(); } catch (e) {}
    try { if (peer) peer.destroy(); } catch (e) {}
    bc = null; conn = null; peer = null; api.connected = false;
  };
  window.addEventListener('beforeunload', () => api.close());
  return api;
})();
