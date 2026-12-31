// The connection between the laptop and the phones. Messages go through several free public relays and, where the
// Wi-Fi allows it, straight from phone to laptop, all at the same time; the first copy to arrive counts.
// Everything is encrypted with a key made from the game code, so the relays only ever carry noise.
const Link = (() => {
  const SET = window.LINK_SETUP || {
    relays: ['wss://mqtt.eclipseprojects.io:443/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt', 'wss://test.mosquitto.org:8081/mqtt'],
    peer: {}
  };
  const enc = new TextEncoder(), dec = new TextDecoder(), now = () => performance.now();
  const rnd = (n, abc = 'abcdefghijklmnopqrstuvwxyz0123456789') => [...crypto.getRandomValues(new Uint8Array(n))].map(x => abc[x % abc.length]).join('');
  const keys = async code => {
    const base = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('bach-pardy buzzers 1'), iterations: 120000 }, base, 384));
    return { key: await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']), room: [...bits.slice(32)].map(x => x.toString(16).padStart(2, '0')).join('') };
  };
  // role: 'laptop' hears every phone; 'phone' hears the laptop
  const open = async ({ code, role, onmsg, onwire = () => {} }) => {
    const { key, room } = await keys(code), laptop = role === 'laptop', me = rnd(8), seen = new Set(), waiting = new Map(), wires = [];
    const hear = `bach-pardy/${room}/${laptop ? 'up' : 'down'}`, say = `bach-pardy/${room}/${laptop ? 'down' : 'up'}`;
    let shut = false;
    const got = async raw => {
      let m; try { const b = new Uint8Array(raw); m = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12)))); } catch { return; }   // not ours
      if (shut || !m.id || seen.has(m.id)) return; seen.add(m.id); if (seen.size > 3000) for (const x of [...seen].slice(0, 1500)) seen.delete(x);
      if (m.to && m.to !== me) return;
      if (m.t === 'ack') { const w = waiting.get(m.of); if (w) { clearInterval(w.timer); waiting.delete(m.of); w.done(true); } return; }
      if (m.again) { if (seen.has(m.again)) { send({ t: 'ack', to: m.from, of: m.again }); return; } seen.add(m.again); }
      if (m.sure) send({ t: 'ack', to: m.from, of: m.sure });
      onmsg(m);
    };
    const send = async o => {
      const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify({ id: rnd(10), from: me, ...o })))), out = new Uint8Array(12 + c.length);
      out.set(iv); out.set(c, 12); for (const w of wires) w.send(out);
    };
    // For what must not get lost: repeat until the other side confirms, and only ever act on it once
    const tell = (o, every = 250, tries = 12) => new Promise(done => {
      const sure = rnd(10); let n = 0; const go = () => { if (n++ >= tries) { clearInterval(w.timer); waiting.delete(sure); return done(false); } send({ ...o, sure, again: sure }); }, w = { done, timer: setInterval(go, every) }; waiting.set(sure, w); go();
    });
    const relay = url => {
      const c = mqtt.connect(url, { clientId: 'bp_' + rnd(14), keepalive: 20, reconnectPeriod: 1500, connectTimeout: 7000, clean: true, queueQoSZero: false, resubscribe: false }), w = { name: url.split('/')[2], up: false, send: b => { if (w.up) c.publish(say, b); }, wake: () => { if (!w.up && !c.reconnecting) c.reconnect(); }, close: () => c.end(true) };
      c.on('connect', () => c.subscribe(hear, e => { w.up = !e; onwire(status()); })); c.on('close', () => { if (w.up) { w.up = false; onwire(status()); } }); c.on('error', () => {}); c.on('message', (_, b) => got(b)); return w;
    };
    const direct = () => {
      const w = { name: 'direct', up: false, send: () => {}, wake: () => {}, close: () => {} }, id = 'bachpardy-' + room, conns = new Set(); let peer, timer;
      const later = ms => { clearTimeout(timer); if (!shut) timer = setTimeout(start, ms); };
      const add = c => { c.on('open', () => { conns.add(c); w.up = true; onwire(status()); }); c.on('data', got); const off = () => { conns.delete(c); w.up = conns.size > 0; onwire(status()); if (!laptop) later(4000); }; c.on('close', off); c.on('error', off); };
      const start = () => {
        try { peer?.destroy(); } catch { /* already gone */ } conns.clear(); w.up = false;
        peer = laptop ? new Peer(id, { debug: 0, ...SET.peer }) : new Peer({ debug: 0, ...SET.peer });
        peer.on('open', () => { w.ready = laptop; onwire(status()); if (!laptop) add(peer.connect(id, { serialization: 'raw', reliable: true })); }); peer.on('connection', add);
        peer.on('disconnected', () => { w.ready = false; onwire(status()); if (!shut && !peer.destroyed) setTimeout(() => { try { if (!shut && peer.disconnected && !peer.destroyed) peer.reconnect(); } catch { later(5000); } }, 2500); });
        peer.on('error', e => { if (!conns.size) later(e.type === 'unavailable-id' ? 6000 : 9000); });
      };
      w.send = b => { for (const c of conns) try { if (c.open) c.send(b); } catch { /* closing */ } }; w.wake = () => { if (!laptop && !w.up) later(200); }; w.close = () => { clearTimeout(timer); try { peer?.destroy(); } catch { /* gone */ } }; start(); return w;
    };
    const status = () => wires.filter(w => w.up || w.ready).map(w => w.name);
    for (const u of SET.relays) try { wires.push(relay(u)); } catch (e) { console.warn('relay', u, e.message); }
    if (window.Peer && SET.peer !== null) try { wires.push(direct()); } catch (e) { console.warn('direct', e.message); }
    const wake = () => { if (!document.hidden) wires.forEach(w => w.wake()); };
    document.addEventListener('visibilitychange', wake); addEventListener('online', wake);
    return { me, send, tell, status, routes: wires.length, close() { shut = true; for (const w of waiting.values()) clearInterval(w.timer); wires.forEach(w => w.close()); document.removeEventListener('visibilitychange', wake); removeEventListener('online', wake); } };
  };
  return { open, now, rnd };
})();
