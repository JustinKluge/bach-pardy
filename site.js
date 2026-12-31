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
