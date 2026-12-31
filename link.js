// The connection between the laptop and the phones. Messages go through several free public relays and, where the
// Wi-Fi allows it, straight from phone to laptop, all at the same time; the first copy to arrive counts.
// Everything is encrypted with a key made from the game code, so the relays only ever carry noise.
const Link = (() => {
  const SET = window.LINK_SETUP || {
    relays: ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt', 'wss://test.mosquitto.org:8081/mqtt', { url: 'wss://public.cloud.shiftr.io:443/', username: 'public', password: 'public' }],
    peer: {}
  };
  const VER = '6';                                          // raised when laptop and phones must run the same page
  const enc = new TextEncoder(), dec = new TextDecoder(), now = () => performance.now();
  const rnd = (n, abc = 'abcdefghijklmnopqrstuvwxyz0123456789') => [...crypto.getRandomValues(new Uint8Array(n))].map(x => abc[x % abc.length]).join('');
  const keys = async code => {
    const base = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('bach-pardy buzzers 1'), iterations: 120000 }, base, 384));
    return { key: await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']), room: [...bits.slice(32)].map(x => x.toString(16).padStart(2, '0')).join('') };
  };
  // role: 'laptop' hears every phone; 'phone' hears the laptop
  const open = async ({ code, role, onmsg, onwire = () => {}, me = rnd(8) }) => {
    const { key, room } = await keys(code), laptop = role === 'laptop', seen = new Set(), waiting = new Map(), wires = [];
    const hear = `bach-pardy/${room}/${laptop ? 'up' : 'down'}`, say = `bach-pardy/${room}/${laptop ? 'down' : 'up'}`;
    let shut = false, heard = 0, born = now(), kicked = now(), calm = 10000;
    const got = async (raw, wire) => {
      let m; try { const b = new Uint8Array(raw); m = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12)))); } catch { return; }   // not ours
      if (shut || !m.id) return; heard = now(); wire.last = heard; calm = 10000;
      if (seen.has(m.id)) return; seen.add(m.id); if (seen.size > 3000) for (const x of [...seen].slice(0, 1500)) seen.delete(x);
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
    const relay = spec => {
      const { url, ...login } = typeof spec === 'string' ? { url: spec } : spec, w = { name: url.split('/')[2].split(':')[0], up: false, last: 0 }; let c, timer, wait = 1000;
      const drop = () => { if (w.up) { w.up = false; onwire(status()); } }, later = () => { clearTimeout(timer); if (!shut) timer = setTimeout(make, wait * (.8 + Math.random() * .4)); wait = Math.min(30000, wait * 2); };
      const make = () => {
        clearTimeout(timer); const old = c; c = null; try { old?.end(true); } catch { /* already gone */ } drop();
        const x = c = mqtt.connect(url, { ...login, clientId: 'bp_' + rnd(14), keepalive: 15, reconnectPeriod: 0, connectTimeout: 7000, clean: true, queueQoSZero: false });
        x.on('connect', () => x.subscribe(hear, e => { if (x !== c || e) return; w.up = true; wait = 1000; onwire(status()); }));
        x.on('close', () => { if (x !== c) return; drop(); later(); }); x.on('error', () => {}); x.on('message', (_, b) => { if (x === c) got(b, w); });
      };
      w.send = b => { if (w.up && c?.connected) c.publish(say, b); }; w.kick = () => { wait = 1000; make(); }; w.close = () => { clearTimeout(timer); try { c?.end(true); } catch { /* gone */ } }; make(); return w;
    };
    const direct = () => {
      const w = { name: 'direct', up: false, ready: false, last: 0 }, id = 'bachpardy-' + room, conns = new Set(); let peer, timer, wait = 3000, apart = 0;
      const sync = () => { const up = conns.size > 0, ready = laptop && !!peer?.open && !peer.disconnected; if (up !== w.up || ready !== w.ready) { w.up = up; w.ready = ready; onwire(status()); } };
      const later = ms => { clearTimeout(timer); if (!shut) timer = setTimeout(start, ms); };
      const add = c => {
        c.seen = now(); c.on('open', () => { conns.add(c); c.seen = now(); wait = 3000; sync(); }); c.on('data', b => { c.seen = now(); got(b, w); });
        const off = () => { if (c.gone) return; c.gone = true; conns.delete(c); try { c.close(); } catch { /* closed */ } sync(); if (!laptop) { later(wait); wait = Math.min(20000, wait * 1.6); } }; c.on('close', off); c.on('error', off); c.off2 = off;
      };
      const start = () => {
        clearTimeout(timer); const old = peer; peer = null; for (const c of conns) c.gone = true; conns.clear(); try { old?.destroy(); } catch { /* already gone */ }
        const p = peer = laptop ? new Peer(id, { debug: 0, ...SET.peer }) : new Peer({ debug: 0, ...SET.peer }); apart = 0;
        p.on('open', () => { if (p !== peer) return; apart = 0; sync(); if (!laptop && !conns.size) add(p.connect(id, { serialization: 'raw', reliable: true })); }); p.on('connection', c => { if (p === peer) add(c); });
        p.on('disconnected', () => { if (p !== peer) return; apart ||= now(); sync(); }); p.on('error', () => { if (p !== peer) return; sync(); if (!conns.size) { later(wait); wait = Math.min(20000, wait * 1.6); } });
      };
      // The matchmaking service only introduces the two sides, so losing it does not hurt phones that are already connected
      w.tick = () => {
        const t = now(); for (const c of [...conns]) if (t - c.seen > 13000 || !c.open) c.off2();
        if (peer?.destroyed) { if (!conns.size) start(); } else if (peer?.disconnected && t - apart > 2500) { apart = t; try { peer.reconnect(); } catch { if (!conns.size) start(); } } sync();
      };
      w.send = b => { for (const c of conns) try { if (c.open) c.send(b); } catch { /* closing */ } }; w.kick = () => { wait = 3000; start(); }; w.close = () => { clearTimeout(timer); try { peer?.destroy(); } catch { /* gone */ } }; start(); return w;
    };
    const status = () => wires.filter(w => w.up || w.ready).map(w => w.name);
    for (const u of SET.relays) try { wires.push(relay(u)); } catch (e) { console.warn('relay', u, e.message); }
    if (window.Peer && SET.peer !== null) try { wires.push(direct()); } catch (e) { console.warn('direct', e.message); }
    // Every phone hears from the laptop every three seconds, and the other way round. If it goes quiet, the links are dead whatever they claim: start them over.
    const kick = () => { kicked = now(); for (const w of wires) w.kick(); };
    const quiet = () => now() - Math.max(heard, born), missing = () => laptop ? heard && quiet() < 60000 : true;
    const tick = setInterval(() => { for (const w of wires) w.tick?.(); if (missing() && quiet() > 9000 && now() - kicked > calm) { calm = Math.min(60000, calm * 1.7); kick(); } }, 2000);
    const wake = () => { if (document.hidden || shut) return; calm = 10000; if (missing() && quiet() > 5000 && now() - kicked > 2500) kick(); };
    const ev = [[document, 'visibilitychange'], [document, 'resume'], [window, 'online'], [window, 'pageshow'], [window, 'focus']]; for (const [t, n] of ev) t.addEventListener(n, wake); navigator.connection?.addEventListener?.('change', wake);
    return { me, send, tell, status, quiet, kick, names: () => wires.map(w => ({ name: w.name, up: w.up || !!w.ready })), routes: wires.length, close() { shut = true; clearInterval(tick); for (const w of waiting.values()) clearInterval(w.timer); wires.forEach(w => w.close()); for (const [t, n] of ev) t.removeEventListener(n, wake); navigator.connection?.removeEventListener?.('change', wake); } };
  };
  return { open, now, rnd, VER, peer: SET.peer };
})();
