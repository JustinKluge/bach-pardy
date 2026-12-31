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
  async pack(docs) {
    const parts = [], list = [], add = (what, blob) => { list.push({ ...what, type: blob.type || '', size: blob.size }); parts.push(blob); }; let lost = 0;
    for (const v of Object.values(docs)) if (v?.p) { const b = await picShelf('readonly', s => s.get(v.p)).catch(() => null); if (b) add({ id: v.p, kind: v.k === 'video' ? 'video' : 'photo' }, b); else lost++; }
    for (const o of await Sound.ownFiles()) add({ kind: 'music', slot: o.kind, name: o.name }, o.file);
    const head = new Blob([JSON.stringify({ v: 1, at: Date.now(), docs, list })]);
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
    let i = 0; for (const x of m.list) { step?.(++i, m.list.length); if (x.kind === 'music') { if (['open', 'bed', 'think'].includes(x.slot)) await Sound.keepOwn(x.slot, new File([await x.blob.arrayBuffer()], String(x.name || 'music').slice(0, 80), { type: x.type })).catch(() => {}); continue; }
      const id = String(x.id).slice(0, 40), copy = new Blob([await x.blob.arrayBuffer()], { type: x.type }); navigator.storage?.persist?.().catch(() => {}); await picShelf('readwrite', s => s.put(copy, id)); pics.set(id, URL.createObjectURL(copy)); }
  }
};
window.Backup = Backup;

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
