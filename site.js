// Only on the party website (not in the Claude copy): phone buzzers, the host's private phone, and photos kept on this computer.
const shelfOf = (name, store) => (mode, f) => new Promise((ok, no) => {
  const o = indexedDB.open(name, 1); o.onupgradeneeded = () => o.result.createObjectStore(store); o.onerror = () => no(o.error);
  o.onsuccess = () => { const db = o.result, t = db.transaction(store, mode), q = f(t.objectStore(store)); t.oncomplete = () => { db.close(); ok(q?.result); }; t.onabort = t.onerror = () => { db.close(); no(t.error); }; };
});
const HOST_KEY = location.hash.match(/^#host-([a-z0-9]{20})$/)?.[1] || null;      // this phone was let in by the laptop's private code
const small = matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 600;

const Buzz = (() => {
  const store = (k, make) => { try { let v = localStorage.getItem('bz:' + k); if (!v) localStorage.setItem('bz:' + k, v = make()); return v; } catch { return make(); } };
  const letters = () => Link.rnd(6, 'ABCDEFGHJKMNPQRSTVWXYZ'), base = location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, '');
  let code = store('code', letters); const key = store('host', () => Link.rnd(20)), boot = Link.rnd(6), guests = new Map();
  let link = null, state = null, last = '', n = 0, told = 0, wires = [];
  const changed = () => { clearTimeout(told); told = setTimeout(() => Buzz.onchange?.(), 60); };
  const cast = () => { if (link && state) link.send({ t: 'st', ver: Link.VER, boot, n, ...state }); };
  const heard = m => {
    const t = Link.now(); let g = guests.get(m.from);
    if (m.t === 'bye') { guests.delete(m.from); return changed(); }
    if (g?.away) { g.away = false; changed(); }
    if (!g && !['hi', 'buzz', 'cap', 'sheet'].includes(m.t)) return;      // a buzz introduces its phone too, in case the laptop has just reloaded
    if (m.t === 'hi' || !g) {
      const fresh = !g, pick = m.pick || 0;
      if (fresh) guests.set(m.from, g = { id: m.from, pick: -1 });
      const name = String(m.name || 'Player').trim().slice(0, 14) || 'Player', was = g.name + '|' + g.team;
      if (pick > g.pick) { g.pick = pick; g.team = Math.max(0, m.team | 0); } g.name = name; g.lag = Math.min(2000, Math.max(0, +m.lag || 0)); g.seen = t;
      if (m.t === 'hi') link.send({ t: 'yo', to: m.from, c: m.c, h: t, team: g.team, boot }); if (fresh) cast(); if (was !== g.name + '|' + g.team) changed(); if (m.t === 'hi') Buzz.onhi?.(g);
    }
    if (m.t === 'cap' || m.t === 'sheet') { g.seen = t; Buzz.onpaper?.(g, m); }
    // The phone says when the button went down, on the laptop's clock; never trust more than a second and a half of delay
    if (m.t === 'buzz') { g.seen = t; const said = Buzz.onpress?.(g, m.boot && m.boot !== boot ? t : Math.min(t, Math.max(+m.at || t, t - 1500)), m.k); if (said) link.send({ t: 'say', to: m.from, ...said }); }
  };
  const start = async () => { tabs?.postMessage(boot); link?.close(); guests.clear(); changed(); const c = code, l = await Link.open({ code, role: 'laptop', onmsg: heard, onwire: w => { wires = w; changed(); } }); if (c !== code) return l.close(); link = l; cast(); };
  // A phone that goes quiet keeps its place for three minutes, shown as away; most are back within seconds
  const active = () => [...guests.values()].filter(g => !g.away);
  setInterval(() => {
    cast(); const t = Link.now(); let any = false;
    for (const g of guests.values()) if (t - g.seen > 180000) { guests.delete(g.id); any = true; } else if (!g.away && t - g.seen > 11000) { g.away = true; any = true; }
    if (any) changed(); const lost = guests.size > 0 && !active().length; if (lost !== Buzz.lost) { Buzz.lost = lost; Buzz.onlost?.(lost); }
  }, 3000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) cast(); });
  // Only one tab runs the game: the newest. An older one lets go, so phones never hear two different games.
  const tabs = window.BroadcastChannel ? new BroadcastChannel('bach-pardy') : null;
  if (tabs) tabs.onmessage = e => { if (e.data !== boot && link) { link.close(); link = null; Buzz.onmoved?.(); } };
  const qr = text => { const q = qrcode(0, 'M'); q.addData(text); q.make(); const k = q.getModuleCount(); let d = ''; for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) if (q.isDark(y, x)) d += `M${x + 3} ${y + 3}h1v1h-1z`; return `<svg class="qr" viewBox="0 0 ${k + 6} ${k + 6}" shape-rendering="crispEdges" role="img" aria-label="QR code"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`; };
  return {
    start, guests, qr, active, lost: false, onpress: null, onchange: null, onlost: null, onmoved: null, onhi: null, onpaper: null, to: (id, m) => link?.send({ ...m, to: id }), key, names: () => link?.names() || [], kick: () => link?.kick(),
    get code() { return code; }, get wires() { return wires; }, get routes() { return link?.routes || 0; }, get url() { return `${base}buzz.html#${code}`; }, get plain() { return `${base}buzz.html`.replace(/^https?:\/\//, ''); }, get hostUrl() { return `${base}index.html#host-${key}`; },
    team: i => [...guests.values()].filter(g => g.team === i),
    show(s) { const j = JSON.stringify(s); if (j === last) return; last = j; state = s; n++; cast(); },
    // How long to wait for a slower phone that may have been pressed first
    slack: () => Math.min(350, Math.max(70, 40 + Math.max(0, ...active().map(g => g.lag || 0)))),
    newCode() { code = letters(); try { localStorage.setItem('bz:code', code); } catch { /* storage off */ } last = ''; start(); },
    // A removed team's players choose again; everyone else keeps their team, whose number may have changed
    dropTeam(i) { for (const g of guests.values()) if (g.team >= i) { g.team = g.team === i ? -1 : g.team - 1; link?.send({ t: 'seat', to: g.id, team: g.team }); } changed(); }
  };
})();

window.Buzz = Buzz;

// Photos for the answers, kept in this browser
const pics = new Map(), picShelf = shelfOf('bach-pardy-pics', 'pics');
window.picUrl = id => pics.get(id) || '';
const picsReady = picShelf('readonly', s => { const r = s.openCursor(); r.onsuccess = () => { const c = r.result; if (c) { pics.set(c.key, URL.createObjectURL(c.value)); c.continue(); } }; }).catch(() => {});

// iPhone photos (HEIC) are turned into ordinary ones; the converter is only fetched when it is needed
let heicTool = null;
window.fromHeic = async f => {
  heicTool ??= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/heic2any.min.js'; s.onload = ok; s.onerror = () => { heicTool = null; no(new Error('no converter')); }; document.head.append(s); });
  await heicTool; const out = await heic2any({ blob: f, toType: 'image/jpeg', quality: .9 }); return Array.isArray(out) ? out[0] : out;
};

// Everything in one file: a line saying what it is, a list of the contents, then the photos, videos and music one after another
const Backup = {
  MARK: 'BACH-PARDY BACKUP 1\n',
  // Every photo, video and music file the game uses, with a list describing them
  async gather(docs) {
    const parts = [], list = [], add = (what, blob) => { list.push({ ...what, type: blob.type || '', size: blob.size }); parts.push(blob); }; let lost = 0;
    for (const v of Object.values(docs)) if (v?.p) { const b = await picShelf('readonly', s => s.get(v.p)).catch(() => null); if (b) add({ id: v.p, kind: v.k === 'video' ? 'video' : 'photo' }, b); else lost++; }
    for (const o of await Sound.ownFiles()) add({ kind: 'music', slot: o.kind, name: o.name }, o.file);
    return { list, parts, lost };
  },
  async pack(docs) {
    const { list, parts, lost } = await this.gather(docs), head = new Blob([JSON.stringify({ v: 1, at: Date.now(), docs, list })]);
    return { file: new Blob([this.MARK, String(head.size).padStart(12, '0'), '\n', head, ...parts], { type: 'application/octet-stream' }), list, lost };
  },
  // Look inside without changing anything
  async look(f) {
    const n = this.MARK.length, start = await f.slice(0, n + 13).text(); if (!start.startsWith(this.MARK)) throw new Error("That isn't a Bach-Pardy backup. Pick the file that ends in .bachpardy.");
    const size = +start.slice(n, n + 12), from = n + 13; let m; try { m = JSON.parse(await f.slice(from, from + size).text()); } catch { throw new Error('That backup is damaged or incomplete. Copy it over again.'); }
    let at = from + size; for (const x of m.list) { x.blob = f.slice(at, at + x.size, x.type); at += x.size; } if (at !== f.size) throw new Error("That backup didn't copy over completely. Send it again, then try once more."); return m;
  },
  // The big files go in first: if there is no room, nothing else has been touched
  async unpack(m, step) {
    let i = 0; for (const x of m.list) { step?.(++i, m.list.length); if (!x.blob) continue; if (x.kind === 'music') { if (['open', 'bed', 'think'].includes(x.slot)) await Sound.keepOwn(x.slot, new File([await x.blob.arrayBuffer()], String(x.name || 'music').slice(0, 80), { type: x.type })).catch(() => {}); continue; }
      const id = String(x.id).slice(0, 40), copy = new Blob([await x.blob.arrayBuffer()], { type: x.type }); navigator.storage?.persist?.().catch(() => {}); await picShelf('readwrite', s => s.put(copy, id)); pics.set(id, URL.createObjectURL(copy)); }
  }
};
window.Backup = Backup;

// Straight from one computer to another: one shows a short code, the other types it. The words travel over the same links as the
// buzzers; photos, videos and music go directly between the two computers, and carry on from where they were if that is cut short.
window.Move = (() => {
  const LETTERS = 'ABCDEFGHJKMNPQRSTVWXYZ', PART = 5000, BITE = 60000, rest = ms => new Promise(r => setTimeout(r, ms));
  let turn = 0, link = null, door = null, beat = 0;
  const close = () => { turn++; clearInterval(beat); link?.close(); link = null; try { door?.destroy(); } catch { /* already gone */ } door = null; };
  const roomFor = (c, ch) => new Promise(ok => { const t = setInterval(() => { if (!c.open || ch.bufferedAmount < 1e6) end(); }, 300), end = () => { clearInterval(t); ch.removeEventListener('bufferedamountlow', end); ok(); }; ch.bufferedAmountLowThreshold = 1e6; ch.addEventListener('bufferedamountlow', end); });
  // The computer that has the game. all() gives the clues and settings as they are at that moment.
  const give = async (all, on) => {
    close(); const mine = turn, code = Link.rnd(6, LETTERS), id = 'bachpardy-copy-' + Link.rnd(20), jobs = new Map(), busy = new Set();
    const l = await Link.open({ code: 'copy:' + code, role: 'laptop', onmsg: async m => {
      if (mine !== turn) return; if (m.t === 'done') { busy.delete(m.from); return on({ s: 'done', missing: m.missing | 0 }); }
      if (m.t !== 'copy?' || busy.has(m.from)) return; busy.add(m.from); on({ s: 'start' });
      const { docs, ts } = all(), { list, parts } = await Backup.gather(docs); jobs.set(m.from, parts); const text = JSON.stringify({ at: Date.now(), docs, ts, list, door: id }), n = Math.ceil(text.length / PART), b = Link.rnd(6);
      const sent = await Promise.all(Array.from({ length: n }, (_, i) => l.tell({ t: 'part', to: m.from, b, i, n, s: text.slice(i * PART, (i + 1) * PART) }, 700, 20))); if (!sent.every(Boolean)) busy.delete(m.from);
    } });
    if (mine !== turn) { l.close(); return null; } link = l; beat = setInterval(() => l.send({ t: 'on' }), 3000);
    const serve = c => c.on('data', async raw => {
      let q; try { q = JSON.parse(raw); } catch { return; } const files = jobs.get(q.from), ch = c.dataChannel; if (!files) return c.close();
      const total = q.total; let sent = total - q.want.reduce((n, i) => n + files[i].size, 0) + q.skip;
      for (const i of q.want) for (let o = i === q.want[0] ? q.skip : 0; o < files[i].size; o += BITE * 16) {
        const big = await files[i].slice(o, o + BITE * 16).arrayBuffer(); for (let k = 0; k < big.byteLength; k += BITE) { if (ch.bufferedAmount > 4e6) await roomFor(c, ch); if (!c.open || mine !== turn) return; c.send(big.slice(k, k + BITE)); }
        sent += big.byteLength; on({ s: 'files', got: sent, total });
      }
    });
    const openDoor = () => {
      if (mine !== turn || !window.Peer || Link.peer === null) return; const p = door = new Peer(id, { debug: 0, ...Link.peer }); p.on('connection', serve);
      const again = async () => { if (p.waiting) return; p.waiting = true; await rest(2500); p.waiting = false; if (mine !== turn || door !== p || (p.open && !p.disconnected)) return; if (p.destroyed) openDoor(); else try { p.reconnect(); } catch { openDoor(); } }; p.on('disconnected', again); p.on('error', again);
    };
    openDoor(); return code;
  };
  // The computer that wants it. Comes back with everything that arrived; `missing` counts the files that could not.
  const take = async (code, on) => {
    close(); const mine = turn, stopped = () => mine !== turn, bail = () => { throw Object.assign(new Error('stopped'), { stopped: true }); }; let parts = [], batch = '', heard = 0, whole; const words = new Promise(ok => { whole = ok; });
    const l = await Link.open({ code: 'copy:' + code, role: 'phone', onmsg: m => { heard = Link.now(); if (m.t !== 'part') return; if (m.b !== batch) { batch = m.b; parts = []; } parts[m.i] = m.s; if (parts.filter(x => x != null).length === m.n) whole(JSON.parse(parts.join(''))); } });
    if (stopped()) { l.close(); bail(); } link = l; const from = Link.now(); let m = null; words.then(x => { m = x; });
    while (!m) { if (stopped()) bail(); if (Link.now() - (heard || from) > 25000) { close(); throw new Error('nobody'); } l.send({ t: 'copy?' }); await Promise.race([words, rest(1200)]); }
    for (const x of m.list) if (x.kind !== 'music') x.here = !!(await picShelf('readonly', s => s.getKey(String(x.id))).catch(() => null));      // copied earlier
    const need = m.list.map((_, i) => i).filter(i => !m.list[i].here), size = i => m.list[i].size, total = need.reduce((n, i) => n + size(i), 0), saves = []; let got = 0, tries = 0, met = false, bits = [], have = 0, loose = 0;      // what has arrived of the file on its way
    const some = () => new Promise(ok => {
      const p = new Peer({ debug: 0, ...Link.peer }); let last = Link.now(), over = false;
      const end = () => { if (over) return; over = true; clearInterval(watch); try { p.destroy(); } catch { /* already gone */ } ok(); }, watch = setInterval(() => { if (stopped() || Link.now() - last > 12000) end(); }, 500);
      p.on('error', end); p.on('open', () => {
        const c = p.connect(m.door, { serialization: 'raw', reliable: true }); c.on('open', () => { met = true; last = Link.now(); c.send(JSON.stringify({ from: l.me, want: need, skip: have, total })); }); c.on('close', end); c.on('error', end);
        c.on('data', b => {
          if (over || !need.length) return; last = Link.now(); bits.push(b); have += b.byteLength; loose += b.byteLength; got += b.byteLength; if (loose > 32e6) { bits = [new Blob(bits)]; loose = 0; }
          const x = m.list[need[0]]; if (have >= x.size) { const file = new Blob(bits, { type: x.type }); bits = []; have = loose = 0; need.shift(); if (x.kind === 'music') x.blob = file; else saves.push(picShelf('readwrite', s => s.put(file, String(x.id))).then(() => { x.here = true; pics.set(String(x.id), URL.createObjectURL(file)); })); }
          on({ s: 'files', got, total }); if (!need.length) end();
        });
      });
    });
    if (need.length) { navigator.storage?.persist?.().catch(() => {}); on({ s: 'files', got: 0, total }); }
    while (need.length && tries < (met ? 5 : 2) && window.Peer && Link.peer !== null) { const was = got; await some(); if (stopped()) bail(); tries = got > was ? 0 : tries + 1; if (need.length) await rest(700); }
    await Promise.all(saves); if (stopped()) bail(); const missing = need.length; m.list = m.list.filter(x => x.here || x.blob); return { m, missing };
  };
  const done = async missing => { const l = link, mine = turn; await l?.tell({ t: 'done', missing }, 400, 10); if (mine === turn) close(); };
  return { give, take, done, close, clean: s => String(s).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6) };
})();

// The same game on every device: everything is kept in the owner's own private GitHub repository. A device gets in with an access
// key, pasted once on the first one and carried by a private link to the others. For each clue the newest version wins.
window.Cloud = (() => {
  const owner = location.hostname.match(/^([a-z0-9-]+)\.github\.io$/i)?.[1], SET = window.CLOUD_SETUP || (owner && { api: 'https://api.github.com', repo: owner + '/bach-pardy-saves' });
  if (!SET || HOST_KEY) return null;
  const BITE = 8e6, EVERY = SET.every || 20000, REF = SET.branch ? '?ref=' + SET.branch : '', rest = ms => new Promise(r => setTimeout(r, ms));
  const look = k => { try { return localStorage.getItem('bz:' + k) || ''; } catch { return ''; } }, note = (k, v) => { try { if (v) localStorage.setItem('bz:' + k, v); else localStorage.removeItem('bz:' + k); } catch { /* storage off */ } };
  const linked = location.hash.match(/^#cloud-([\w-]{8,255})$/)?.[1]; if (linked) { note('cloud', linked); history.replaceState(null, '', location.pathname + location.search); }
  let key = linked || look('cloud'), game = null, turn = 0, timer = 0, running = false, again = false, due = true, known = false, fails = 0, clashes = 0;
  let sha = '', etag = '', theirs = { docs: {}, files: {} }, added = {}, lastPush = 0, gamePush = -1e9, names = null, up = null, down = null; const bad = new Set();
  let tunes = {}; try { tunes = JSON.parse(look('tunes')) || {}; } catch { /* none yet */ }
  const C = { on: !!key, text: key ? 'Checking for changes...' : '', part: null, broken: false, repo: SET.repo, at: +look('cloudat') || 0 };
  const show = (text, part = null) => { if (C.text === text && !part && !C.part) return; C.text = text; C.part = part; game?.show(); };
  const call = async (path, o = {}, fine = []) => {
    const r = await fetch(`${SET.api}/repos/${SET.repo}${path}`, { cache: 'no-store', ...o, headers: { Authorization: 'Bearer ' + key, Accept: 'application/vnd.github+json', ...o.headers } }); if (r.ok || fine.includes(r.status)) return r;
    const said = await r.json().catch(() => ({})); throw Object.assign(new Error(`GitHub said ${r.status}: ${said.message || ''}`), { status: r.status, slow: r.status === 429 || (r.status === 403 && (/rate limit|abuse/i.test(said.message) || r.headers.get('retry-after'))) });
  };
  const b64 = blob => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result.slice(f.result.indexOf(',') + 1)); f.onerror = () => no(f.error); f.readAsDataURL(blob); });
  const write = async (path, blob, message, old) => call('/contents/' + path, { method: 'PUT', body: JSON.stringify({ message, content: await b64(blob), ...(old ? { sha: old } : {}), ...(SET.branch ? { branch: SET.branch } : {}) }) }, [409, 422]);
  const pull = async () => {
    const r = await call('/contents/game.json' + REF, { headers: etag ? { 'If-None-Match': etag } : {} }, [304, 404]); if (r.status === 304) return; if (r.status === 404) { sha = etag = ''; theirs = { docs: {}, files: {} }; return; }
    const j = await r.json(), got = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(j.content.replace(/\s/g, '')), c => c.charCodeAt(0)))); sha = j.sha; etag = r.headers.get('etag') || ''; theirs = { docs: got.docs || {}, files: got.files || {} };
  };
  const push = async (docs, fresh) => {
    const next = { v: 1, at: Date.now(), docs: { ...theirs.docs }, files: { ...theirs.files, ...added } }; for (const k of fresh) next.docs[k] = JSON.parse(JSON.stringify(docs[k]));
    const r = await write('game.json', new Blob([JSON.stringify(next)]), 'Save the game', sha); if (!r.ok) { due = true; if (++clashes > 8) { clashes = 0; throw new Error('could not get a turn'); } await rest(200 + Math.random() * 800); return; }      // another device saved first: look again, then retry
    clashes = 0; sha = (await r.json()).content.sha; etag = ''; theirs = next; added = {}; lastPush = Link.now(); if (fresh.includes('game')) gamePush = lastPush;
  };
  const slot = k => k.startsWith('m-') ? k.slice(2) : '', here = (k, id) => slot(k) ? tunes[slot(k)] === id : pics.has(id), files = docs => Object.entries(docs).filter(([, d]) => d.v.p).map(([k, d]) => [k, String(d.v.p), d.v]);
  // Does the most urgent thing left to do; false when there is nothing
  const step = async () => {
    if (due || !known) { due = false; await pull(); known = true; game.take(theirs.docs); }
    const docs = game.all(), hold = game.playing(); let fresh = Object.keys(docs).filter(k => docs[k].t > (theirs.docs[k]?.t || 0)); if (hold && Link.now() - gamePush < EVERY * 1.5) fresh = fresh.filter(k => k !== 'game');
    if (fresh.length) { show('Saving...'); await push(docs, fresh); return true; }
    for (const s of Object.keys(tunes)) if (docs['m-' + s] && !docs['m-' + s].v.p) { await Sound.dropOwn(s); delete tunes[s]; note('tunes', JSON.stringify(tunes)); }
    const all = files(docs), out = all.filter(([k, id]) => !theirs.files[id] && !added[id] && here(k, id)), incoming = all.filter(([k, id]) => theirs.files[id] && !here(k, id) && !bad.has(id));
    if (Object.keys(added).length && (!out.length || Link.now() - lastPush > 8000)) { await push(docs, []); return true; }
    if (out.length) {
      const [k, id] = out[0]; if (up?.id !== id) { const f = slot(k) ? (await Sound.ownFiles()).find(o => o.kind === slot(k))?.file : await picShelf('readonly', s => s.get(id)); if (!f) { pics.delete(id); if (slot(k)) delete tunes[slot(k)]; return true; } up = { id, f, i: 0, n: Math.max(1, Math.ceil(f.size / BITE)) }; }
      if (!names) { const r = await call('/contents/media' + REF, {}, [404]), list = r.ok ? await r.json() : []; names = new Set(Array.isArray(list) ? list.map(x => x.name) : []); }
      show('Saving photos and videos', { got: up.i * BITE, total: up.f.size, left: out.length }); const name = `${id}-${up.i + 1}of${up.n}`;
      if (!names.has(name)) { const r = await write('media/' + name, up.f.slice(up.i * BITE, (up.i + 1) * BITE), 'Add a photo or video'); if (r.status === 409) { await rest(200 + Math.random() * 800); return true; } if (r.status === 422 && !/sha/i.test((await r.json()).message)) throw new Error('refused'); names.add(name); }
      if (++up.i === up.n) { added[id] = { type: up.f.type, size: up.f.size, n: up.n }; up = null; } return true;
    }
    if (incoming.length) {
      const [k, id, v] = incoming[0], f = theirs.files[id]; if (down?.id !== id) down = { id, bits: [] }; show('Getting photos and videos', { got: down.bits.length * BITE, total: f.size, left: incoming.length });
      const r = await call(`/contents/media/${id}-${down.bits.length + 1}of${f.n}${REF}`, { headers: { Accept: 'application/vnd.github.raw+json' } }, [404]); if (!r.ok) { bad.add(id); return true; } down.bits.push(await r.blob()); if (down.bits.length < f.n) return true;
      const blob = new Blob(down.bits, { type: f.type }); down = null; if (blob.size !== f.size) { bad.add(id); return true; }
      try { navigator.storage?.persist?.().catch(() => {}); if (slot(k)) { await Sound.keepOwn(slot(k), new File([blob], String(v.name || 'music').slice(0, 80), { type: f.type })); tunes[slot(k)] = id; note('tunes', JSON.stringify(tunes)); } else { await picShelf('readwrite', s => s.put(blob, id)); pics.set(id, URL.createObjectURL(blob)); } } catch (e) { console.warn(e); bad.add(id); C.full = /quota/i.test(e?.name + e?.message); }
      game.arrived(); return true;
    }
    const late = all.filter(([k, id]) => !here(k, id)).length; C.at = Date.now(); note('cloudat', C.at);
    show(C.full ? 'Saved, but this device has no room for all the videos.' : late ? `Saved. ${late === 1 ? 'One photo or video is' : late + ' photos or videos are'} still on the way from another device.` : 'Saved.'); return false;
  };
  const run = async () => {
    if (!key || !game) return; if (running) { again = true; return; } running = true; again = false; clearTimeout(timer); const mine = turn; let next = EVERY;
    try { while (mine === turn && await step()) { /* carry on */ } fails = 0; } catch (e) {
      if (mine === turn) {
        console.warn('saving online', e.message); known = false; etag = ''; next = e.slow ? 70000 : Math.min(60000, (SET.every || 4000) * 2 ** fails++); C.broken = [401, 403, 404].includes(e.status) && !e.slow;
        if (C.broken) next = 300000; show(!C.broken ? "Can't reach GitHub right now. It's safe on this device and will go up by itself." : e.status === 401 ? 'GitHub no longer accepts the key. It may have expired. Make a new one and paste it below.' : `The key can't save to ${SET.repo}. Make a new one with Contents set to "Read and write", and paste it below.`);
      }
    }
    running = false; if (mine !== turn) return run(); clearTimeout(timer); timer = setTimeout(() => { due = true; run(); }, again ? 1500 : next);
  };
  const wake = () => { if (!document.hidden && key && !running) { due = true; run(); } }; addEventListener('online', wake); addEventListener('focus', wake); document.addEventListener('visibilitychange', () => document.hidden ? run() : wake());
  const forget = () => { turn++; clearTimeout(timer); known = false; due = true; sha = etag = ''; theirs = { docs: {}, files: {} }; added = {}; names = up = down = null; bad.clear(); fails = clashes = 0; C.part = null; C.broken = C.full = false; };
  return Object.assign(C, {
    link: () => location.href.replace(/[?#].*$/, '').replace(/index\.html$/, '') + '#cloud-' + key,
    start(g) { game = g; picsReady.then(run); },
    changed() { if (!key) return; if (running) { again = true; return; } clearTimeout(timer); timer = setTimeout(run, SET.every ? 300 : 2000); },
    // A music file was chosen here (or taken away): it gets a name of its own, so other devices know it is a new one
    music(s, on) { const id = on ? 'm' + Link.rnd(10) : ''; if (on) tunes[s] = id; else delete tunes[s]; note('tunes', JSON.stringify(tunes)); return id; }, hasTune: s => !!tunes[s],
    async connect(k) {
      k = String(k).trim(); if (!/^[\w-]{20,255}$/.test(k)) throw new Error("That doesn't look like a key. It starts with github_pat_ and is quite long."); const old = key; key = k; let r, j;
      try { r = await call('', {}, [401, 403, 404]); j = await r.json(); } catch (e) { key = old; throw new Error("Couldn't reach GitHub. Check the internet, then try again."); }
      const no = r.status === 401 ? "GitHub didn't accept that key. Copy it again, all of it." : !r.ok ? `That key can't open ${SET.repo}. Check that the repository exists, and that you picked it for the key.` : !j.private ? 'That repository is public, so anyone could read the answers. Make it private on GitHub first.' : ''; if (no) { key = old; throw new Error(no); }
      forget(); note('cloud', key); C.on = true; C.text = 'Saving...'; run();
    },
    off() { forget(); key = ''; note('cloud', ''); note('cloudat', ''); C.on = false; C.text = ''; C.at = 0; }
  });
})();

// The saved game, shared between the laptop and the host's own phone over a second, private link
const boot = Link.rnd(6), docs = {}, revs = {}; let topRev = 0, tellApp = null, hostLink = null, theirBoot = '', theirTop = 0, synced = false;
const snap = () => ({ docs: Object.entries(docs).map(([id, v]) => ({ id, data: () => v })), metadata: { fromCache: false } });
const pass = k => { hostLink?.send({ t: 'kv', boot, docs: { [k]: docs[k] }, revs: { [k]: revs[k] } }); };
const laptopHears = m => {
  if (m.t === 'put') { docs[m.k] = m.v; revs[m.k] = ++topRev; pass(m.k); tellApp?.(snap()); }
  if (m.t === 'want') {                       // send what that phone has not seen yet, a few kilobytes at a time
    const from = m.boot === boot ? m.top : 0, list = Object.keys(docs).filter(k => revs[k] > from); let part = {}, r = {}, size = 0; const top = topRev, out = end => { hostLink.send({ t: 'kv', to: m.from, boot, docs: part, revs: r, ...(end ? { end: true, top } : {}) }); part = {}; r = {}; size = 0; };
    for (const k of list) { part[k] = docs[k]; r[k] = revs[k]; size += JSON.stringify(docs[k]).length; if (size > 5000) out(false); } out(true);
  }
};
const phoneHears = m => {
  if (m.t !== 'kv') return; if (m.boot !== theirBoot) { theirBoot = m.boot; theirTop = 0; for (const k in revs) delete revs[k]; }
  let any = false; for (const k in m.docs) if (!(revs[k] >= m.revs[k])) { docs[k] = m.docs[k]; revs[k] = m.revs[k]; any = true; }
  if (m.end) { theirTop = m.top; if (!synced) any = synced = true; } if (any && synced) tellApp?.(snap());
};
window.claude = {
  use: async n => {
    if (n === 'db' && HOST_KEY) {
      hostLink = await Link.open({ code: HOST_KEY, role: 'phone', onmsg: phoneHears, onwire: () => hostLink?.send({ t: 'want', boot: theirBoot, top: theirTop }) }); setInterval(() => hostLink.send({ t: 'want', boot: theirBoot, top: theirTop }), 3000);
      return { doc: p => ({ set: v => { const k = p.split('/')[1]; docs[k] = v; return hostLink.tell({ t: 'put', k, v }, 400, 25); } }), collection: () => ({ onSnapshot: f => { tellApp = f; if (synced) f(snap()); return () => {}; } }) };
    }
    if (n === 'db' && !small) {
      Buzz.start(); hostLink = await Link.open({ code: Buzz.key, role: 'laptop', onmsg: laptopHears });
      return { doc: p => ({ set: async v => { const k = p.split('/')[1]; docs[k] = v; revs[k] = ++topRev; pass(k); } }), collection: () => ({ onSnapshot: f => { tellApp = f; setTimeout(() => f(snap()), 0); return () => {}; } }) };
    }
    if (n === 'assets' && !HOST_KEY) { await picsReady; return { upload: async blob => { const id = 'p' + Link.rnd(10); navigator.storage?.persist?.().catch(() => {}); await picShelf('readwrite', s => s.put(blob, id)); pics.set(id, URL.createObjectURL(blob)); return { id }; } }; }
    return null;
  }
};

// Keep a full copy of the game on the laptop, so a reload works even without internet. Phones don't need one.
let offlineCopy = 'no';
if ('serviceWorker' in navigator && !small && !HOST_KEY && window.isSecureContext) addEventListener('load', () => setTimeout(async () => {
  try { offlineCopy = 'saving'; await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; const ask = () => navigator.serviceWorker.controller?.postMessage('ready?'); navigator.serviceWorker.addEventListener('message', e => { if (e.data?.ready != null) { offlineCopy = e.data.ready ? 'ready' : 'saving'; Buzz.onchange?.(); } }); ask(); setInterval(() => { if (offlineCopy !== 'ready') ask(); }, 4000); } catch { offlineCopy = 'no'; }
}, window.SW_WAIT ?? 4000));
