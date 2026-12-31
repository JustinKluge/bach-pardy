// Music and effects. The tunes are original, recorded for this game.
// Music goes through an ordinary <audio> player, effects through Web Audio (with <audio> as the backup).
const Sound = (() => {
  const FX = ['ring', 'right', 'wrong', 'cat', 'pick', 'fill', 'double', 'time', 'clap', 'cheer'];
  const HUSH = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQAAAAA=';
  const got = {}, buf = {}, place = {}, asked = {}, own = {}, bgm = new Audio();
  let ctx = null, now = null, vol = 1, duck = 1, fader = 0, held = null, told = () => {};
  let use = { theme: 'crime', pack: 'theme', kit: 'studio', fx: true };
  // Which recording plays: the chosen style, the look's own tune, or the host's file
  const tuneId = kind => use.pack === 'own' && own[kind] ? 'own-' + kind : `${kind}-${['theme', 'own'].includes(use.pack) ? use.theme : use.pack}`;
  const fxId = n => ['clap', 'cheer'].includes(n) || use.kit === 'studio' ? n : use.kit === 'quiet' ? (['ring', 'right', 'wrong'].includes(n) ? null : 'synth-' + n) : `${use.kit}-${n}`;
  const file = n => n.startsWith('own-') ? own[n.slice(4)].url : got[n] || `audio/${n}.mp3`;
  // Keep the chosen sounds in memory, so losing the Wi-Fi mid-show can't silence them
  const load = n => asked[n] ??= fetch(`audio/${n}.mp3`).then(r => { if (!r.ok) throw new Error(r.status); return r.blob(); }).then(b => { got[n] = URL.createObjectURL(b); return b; }).catch(() => { delete asked[n]; });
  const ready = () => { if (ctx) for (const n of FX) { const id = fxId(n); if (id && !buf[id]) load(id)?.then(b => b?.arrayBuffer()).then(a => a && ctx.decodeAudioData(a)).then(d => { if (d) buf[id] = d; }).catch(() => {}); } };
  const apply = () => { bgm.volume = Math.max(0, Math.min(1, vol * duck * (now?.vol ?? 1))); };
  const slide = (get, set, to, ms, then) => { clearInterval(fader); const from = get(), t0 = performance.now(); fader = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / ms); set(from + (to - from) * k); apply(); if (k === 1) { clearInterval(fader); then?.(); } }, 40); };
  const go = () => bgm.play().then(() => { if (held) { held = null; told(false); } }).catch(e => { if (e.name === 'NotAllowedError' && now) { held = now; told(true); } });
  // Browsers only allow sound after a click or a key, so the first one switches everything on
  const wake = () => {
    if (!ctx && window.AudioContext) { ctx = new AudioContext(); ready(); }
    if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
    if (held) go(); else if (!bgm.src) { bgm.src = HUSH; bgm.play().catch(() => {}); }
  };
  for (const e of ['mousedown', 'touchend', 'click', 'keydown']) document.addEventListener(e, wake, true);
  // If a file won't play, try the next best one: a fresh download, then the look's own tune; if that fails too, say so
  bgm.addEventListener('error', () => {
    if (!now) return; const id = now.id;
    if (id.startsWith('own-')) { const kind = id.slice(4); delete own[kind]; now.id = tuneId(kind); } else if (got[id]) { delete got[id]; delete asked[id]; } else { now = null; Sound.onfail?.(); return; }
    bgm.src = file(now.id); go();
  });
  bgm.addEventListener('ended', () => { if (now) { now = null; Sound.onend?.(); } });
  // The host's own files stay in this browser, on this computer
  const shelf = (mode, f) => new Promise((ok, no) => {
    const o = indexedDB.open('bach-pardy', 1); o.onupgradeneeded = () => o.result.createObjectStore('audio'); o.onerror = () => no(o.error);
    o.onsuccess = () => { const db = o.result, t = db.transaction('audio', mode), q = f(t.objectStore('audio')); t.oncomplete = () => { db.close(); ok(q.result); }; t.onabort = t.onerror = () => { db.close(); no(t.error); }; };
  });
  const length = url => new Promise((ok, no) => { const a = new Audio(); a.preload = 'metadata'; a.onloadedmetadata = () => ok(a.duration); a.onerror = () => no(new Error('not a sound file')); a.src = url; });
  return {
    bgm, own, get now() { return now?.id || null; }, get ctx() { return ctx; },
    onblock: f => { told = f; }, onend: null, onfail: null,
    // theme: the look; pack: the music style; kit: the effect set; fx: effects on or off
    set(o) { use = { ...use, ...o }; if (o.quietly) return; for (const k of ['bed', 'open', 'think']) { const id = tuneId(k); if (!id.startsWith('own-')) load(id); } ready(); },
    silent: n => !fxId(n),
    async keepOwn(kind, f) { const url = URL.createObjectURL(f); await length(url); own[kind] = { name: f.name, url }; return shelf('readwrite', s => s.put({ name: f.name, file: f }, kind)).then(() => true, () => false); },
    async dropOwn(kind) { delete own[kind]; await shelf('readwrite', s => s.delete(kind)).catch(() => {}); },
    async ownFiles() { const out = []; for (const kind of ['open', 'bed', 'think']) { const v = await shelf('readonly', s => s.get(kind)).catch(() => null); if (v?.file) out.push({ kind, name: v.name, file: v.file }); } return out; },
    async findOwn() { for (const kind of ['open', 'bed', 'think']) { const v = await shelf('readonly', s => s.get(kind)); if (v?.file && !own[kind]) own[kind] = { name: v.name, url: URL.createObjectURL(v.file) }; } return Object.keys(own).length; },
    // kind: open (the theme tune), bed (while teams think), think (the final 30 seconds)
    play(kind, { loop = false, level = .85, resume = false } = {}) {
      const id = tuneId(kind);
      if (now?.id === id) return;
      this.stop(0); clearInterval(fader);
      now = { id, vol: level }; vol = 1; duck = 1; bgm.loop = loop; bgm.src = file(id);
      if (resume && place[id]) bgm.currentTime = place[id];
      apply(); go();
    },
    stop(ms = 450) {
      if (!now) return;
      const was = now; place[was.id] = bgm.currentTime; now = null; held = null; told(false);
      if (ms) slide(() => vol, v => { vol = v; bgm.volume = Math.max(0, Math.min(1, v * duck * was.vol)); }, 0, ms, () => { if (!now) bgm.pause(); }); else bgm.pause();
    },
    duck(on) { if (now) slide(() => duck, v => { duck = v; }, on ? .22 : 1, 220); },
    fx(name, level = 1) {
      const id = fxId(name); if (!use.fx || !id) return;
      if (ctx?.state === 'running' && buf[id]) { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf[id]; g.gain.value = level; s.connect(g).connect(ctx.destination); s.start(); }
      else { const a = new Audio(file(id)); a.volume = Math.min(1, level); a.play().catch(() => {}); }
    }
  };
})();

// The announcer: a Claude voice where the page offers one, the computer's own voice otherwise
const Voice = {
  claude: null, turn: 0,
  say(text) {
    this.stop(); if (!text) return Promise.resolve();
    const mine = ++this.turn; Sound.duck(true);
    const own = () => new Promise((ok, no) => {
      const all = window.speechSynthesis?.getVoices() || []; if (!all.length || mine !== this.turn) return no(new Error('no voice'));
      const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.rate = .96;
      u.voice = all.find(v => /en.US/.test(v.lang) && /(premium|enhanced|natural|samantha|alex|google us)/i.test(v.name)) || all.find(v => /^en/.test(v.lang)) || all[0];
      u.onend = ok; u.onerror = no; speechSynthesis.speak(u);
    });
    const talk = this.claude ? this.claude.speak(text, { language: 'en' }).catch(own) : own();
    // Never let a silent voice hold up the show
    return Promise.race([talk, new Promise(ok => setTimeout(ok, 3000 + text.length * 95))]).catch(() => {}).then(() => { if (mine === this.turn) Sound.duck(false); });
  },
  stop() { this.turn++; try { this.claude?.stop(); } catch { /* nothing playing */ } try { window.speechSynthesis?.cancel(); } catch { /* no voice */ } }
};
try { window.speechSynthesis?.getVoices(); } catch { /* no voice */ }          // browsers load their voices on the first ask
