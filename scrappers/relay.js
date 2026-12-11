// Backup connection for networks that block peer-to-peer (WebRTC) games or the PeerJS server.
// Messages go through free public MQTT brokers over secure WebSockets instead. This file is a
// tiny MQTT 3.1.1 client (QoS 0 only: connect, subscribe, publish, ping) so no library is needed.
//
// Relay.open(url, opts) -> bus with .sub(topic), .pub(topic, obj), .close(), and callbacks
// .onopen(), .onmsg(topic, obj), .onclose(). Brokers are public: anyone who knows a room code
// could read its game traffic, which is fine for a game but nothing private should go through it.
const Relay = (() => {
  const enc = new TextEncoder(), dec = new TextDecoder();
  const str = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
  const varLen = n => { const out = []; do { let d = n % 128; n = Math.floor(n / 128); if (n > 0) d |= 128; out.push(d); } while (n > 0); return out; };
  const packet = (type, body) => new Uint8Array([type, ...varLen(body.length), ...body]);

  function open(url, opts = {}) {
    const bus = { url, ready: false, onopen: null, onmsg: null, onclose: null };
    let ws, buf = new Uint8Array(0), pid = 1, ping = null, dead = false;
    const subs = new Set();
    const raw = p => { if (ws && ws.readyState === 1) ws.send(p); };
    const subscribe = t => { pid = (pid % 65000) + 1; raw(packet(0x82, [pid >> 8, pid & 255, ...str(t), 0])); };
    bus.sub = t => { subs.add(t); if (bus.ready) subscribe(t); };
    bus.pub = (t, obj) => {
      if (!bus.ready) return;
      const topic = str(t), payload = enc.encode(JSON.stringify(obj));
      const body = new Uint8Array(topic.length + payload.length); body.set(topic); body.set(payload, topic.length);
      const head = [0x30, ...varLen(body.length)], p = new Uint8Array(head.length + body.length);
      p.set(head); p.set(body, head.length); raw(p);
    };
    bus.close = () => {
      if (dead) return; dead = true; clearInterval(ping);
      try { raw(new Uint8Array([0xe0, 0])); ws.close(); } catch (e) {}
      bus.ready = false;
    };
    const gone = () => { if (dead && !bus.ready) return; const was = bus.ready; dead = true; bus.ready = false; clearInterval(ping); if (bus.onclose) bus.onclose(was); };
    try { ws = new WebSocket(url, 'mqtt'); } catch (e) { setTimeout(gone, 0); return bus; }
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => {
      const id = 'scr' + Math.random().toString(36).slice(2, 12);
      let flags = 0x02, tail = [...str(id)];
      if (opts.user) { flags |= 0x80; tail.push(...str(opts.user)); }
      if (opts.pass) { flags |= 0x40; tail.push(...str(opts.pass)); }
      raw(packet(0x10, [...str('MQTT'), 4, flags, 0, 30, ...tail]));
    };
    ws.onmessage = e => {
      const add = new Uint8Array(e.data), nb = new Uint8Array(buf.length + add.length);
      nb.set(buf); nb.set(add, buf.length); buf = nb;
      for (;;) {
        if (buf.length < 2) return;
        let len = 0, mul = 1, i = 1, byte;
        do { if (i >= buf.length) return; byte = buf[i++]; len += (byte & 127) * mul; mul *= 128; } while (byte & 128);
        if (buf.length < i + len) return;
        const type = buf[0] >> 4, body = buf.subarray(i, i + len);
        buf = buf.slice(i + len);
        if (type === 2) { // CONNACK
          if (body[1] !== 0) { bus.close(); gone(); return; }
          bus.ready = true;
          for (const t of subs) subscribe(t);
          ping = setInterval(() => raw(new Uint8Array([0xc0, 0])), 20000);
          if (bus.onopen) bus.onopen();
        } else if (type === 3) { // PUBLISH (QoS 0)
          const tl = (body[0] << 8) | body[1], topic = dec.decode(body.subarray(2, 2 + tl));
          let obj = null; try { obj = JSON.parse(dec.decode(body.subarray(2 + tl))); } catch (err) {}
          if (obj && bus.onmsg) bus.onmsg(topic, obj);
        }
      }
    };
    ws.onerror = () => {};
    ws.onclose = gone;
    return bus;
  }

  // Free public brokers with secure WebSocket access. Both players try all of them at once and use
  // whichever answers; the host listens on every one that connects.
  // ?relay=ws://host:port/path (repeatable, comma separated) replaces the list, for testing.
  const q = new URLSearchParams(location.search);
  const BROKERS = q.get('relay') ? q.get('relay').split(',').map(url => ({ url })) : [
    { url: 'wss://broker.emqx.io:8084/mqtt' },
    { url: 'wss://broker.hivemq.com:8884/mqtt' },
    { url: 'wss://test.mosquitto.org:8081/mqtt' },
    { url: 'wss://demo.tbmq.io:443/mqtt', user: 'demo' },
  ];
  return { open, BROKERS };
})();
