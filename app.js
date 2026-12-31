{
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const typing = () => /INPUT|TEXTAREA/.test(document.activeElement?.tagName || '');
const cash = n => (n < 0 ? '−$' : '$') + Math.abs(n).toLocaleString('en-US');
const clone = o => JSON.parse(JSON.stringify(o));
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pic = id => window.picUrl ? window.picUrl(id) : '/_blob/' + id;      // the party website keeps photos on this computer
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
const me = Math.random().toString(36).slice(2, 10);       // this open copy of the game

/* ---------- Saving: this browser at once, the page's database when there is one. Newest wins. ---------- */
const mem = {}, writing = {}, timers = {};
let db = null, assets = null, remote = null;               // remote: what the TV is showing, for the host's phone
const read = k => {
  if (!mem[k]) try { mem[k] = JSON.parse(localStorage.getItem('bp:' + k)); } catch { /* storage off */ }
  return mem[k]?.v;
};
const put = async (k, doc) => {                            // one write at a time per document; the newest one waiting wins
  if (!db) return;
  const w = writing[k] ??= {}; w.next = doc;
  if (w.busy) return;
  w.busy = true;
  while (w.next) { const d = w.next; w.next = null; try { await db.doc('kv/' + k).set(clone(d)); } catch (e) { console.warn('not saved online', k, e?.code || e); } }
  w.busy = false;
};
const keepLocal = k => { try { localStorage.setItem('bp:' + k, JSON.stringify(mem[k])); } catch { /* storage off */ } };
const save = (k, v, t) => {
  mem[k] = { v, t: t || Math.max(Date.now(), (mem[k]?.t || 0) + 1) }; keepLocal(k);
  clearTimeout(timers[k]); timers[k] = setTimeout(() => put(k, mem[k]), k === 'game' ? 0 : 350);      // scores go at once, typing waits for a pause
  window.Cloud?.changed();
};
const adopt = (k, doc) => {
  if (!doc || typeof doc !== 'object' || !doc.v || (mem[k]?.t || 0) >= (doc.t || 0)) return false;
  mem[k] = clone(doc); keepLocal(k); return true;
};

/* ---------- Data ---------- */
const all = CATS.flatMap(c => c.clues.map((q, i) => ({ ...q, id: c.id + '-' + VALUES[c.round][i], cat: c, value: VALUES[c.round][i] })));
const inRound = r => all.filter(c => c.cat.round === r), catsOf = r => CATS.filter(c => c.round === r);
const base = id => id === 'final' ? { ...FINAL, id } : all.find(c => c.id === id);
const clueOf = id => ({ ...base(id), ...(read('c-' + id) || {}) });
const catName = c => read('n-' + c.id)?.name || c.name;
const answerOf = c => c.a?.trim() || c.live || 'Ask the room!';
const setup = () => ({ theme: 'crime', teams: ['Team Bonnie', 'Team Clyde'], timer: 30, answer: 5, sound: true, music: true, bed: 'all', pack: 'theme', kit: 'studio', len: 'full', voice: true, read: false, chat: true, ...(read('setup') || {}) });
const tweak = o => save('setup', { ...setup(), ...o });
const theme = () => THEMES.find(t => t.id === setup().theme) || THEMES[1];
const game = () => { const g = clone(read('game') || {}); g.round ||= 1; g.tiles ||= {}; g.adj ||= []; g.dd ||= []; g.final = { bets: {}, marks: {}, in: {}, sheets: {}, ...(g.final || {}) }; return g; };
const plain = (i, g = game()) => { let s = g.adj[i] || 0; for (const [id, t] of Object.entries(g.tiles)) s += (t.marks?.[i] || 0) * (t.bet ?? base(id)?.value ?? 0); return s; };
const score = (i, g = game()) => plain(i, g) + (g.final.marks[i] || 0) * (g.final.bets[i] || 0);
const started = (g = game()) => g.round > 1 || Object.keys(g.tiles).length > 0 || g.adj.some(Boolean);
const top = r => VALUES[r][4];
const full = () => setup().len !== 'quick';
// Daily Doubles hide somewhere new every game: one in round one, two in round two (two in a one-round game).
// As on TV, never two in one category; never in the cheapest row.
const hide = g => {
  const pick = (r, n) => shuffle(catsOf(r)).map(c => shuffle(VALUES[r].slice(1).map(v => c.id + '-' + v).filter(id => !g.tiles[id]?.used))[0]).filter(Boolean).slice(0, n);
  g.dd = full() ? [...pick(1, 1), ...pick(2, 2)] : pick(1, 2);
};
const trailing = g => { const s = setup().teams.map((_, i) => score(i, g)); return s.indexOf(Math.min(...s)); };
const past = [];                                           // the clues played so far and who was picking, for undo

/* ---------- What is on screen ---------- */
let view = { n: 'setup' }, paused = null, presenting = false, sayId, lastScores = [];   // paused: where the show was when the host left for another screen
const SHOW = ['intro', 'cats', 'board', 'dd', 'clue', 'chat', 'round', 'final', 'scores'];
const later = [], soon = (f, ms) => later.push(setTimeout(f, ms)), hush = () => { later.splice(0).forEach(clearTimeout); };
const say = (t, ms = 3200) => { $('#say').textContent = t; clearTimeout(sayId); sayId = setTimeout(() => { $('#say').textContent = ''; }, ms); };
const btn = (act, label, extra = '') => `<button type="button" data-act="${act}" ${extra}>${label}</button>`;
const ICON = {
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  mute: '<path d="M9 18V9m0-4 11-2v13M3 3l18 18"/><circle cx="6" cy="18" r="3"/><path d="M14.6 14.2A3 3 0 1 0 19 18"/>',
  full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>', stop: '<path d="M7 6h10v12H7z" fill="currentColor"/>'
};
const svg = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;
const ico = (act, n, label, extra = '') => `<button type="button" class="ico" data-act="${act}" aria-label="${label}" title="${label}" ${extra}>${svg(n)}</button>`;
const seg = (act, now, list) => `<div class="seg">${list.map(([v, label]) => btn(act, label, `data-v="${v}" aria-pressed="${String(now) === String(v)}"`)).join('')}</div>`;
const packs = (act, now, list) => `<div class="packs" style="--c:${list.length > 5 ? 4 : 5}">${list.map(([v, name, about]) => btn(act, `${name}<small>${about}</small>`, `data-v="${v}" aria-pressed="${now === v}"`)).join('')}</div>`;
const size = t => t.length > 150 ? 'xs' : t.length > 95 ? 's' : t.length > 48 ? 'm' : '';

// Two clocks: time left to ring in (it pauses while a team answers), and small one-off delays
const clock = {
  id: 0, left: 0, total: 1, until: 0, done: null,
  start(sec, done) { this.stop(); this.total = this.left = sec * 1000; this.done = done; this.run(); },
  run(atLeast = 0) { if (!this.done) return; this.left = Math.max(this.left, atLeast); this.total = Math.max(this.total, this.left); this.until = performance.now() + this.left; clearTimeout(this.id); this.id = setTimeout(() => { const f = this.done; this.stop(); f(); }, this.left); this.paint(true); },
  hold() { if (!this.done) return; clearTimeout(this.id); this.left = Math.max(0, this.until - performance.now()); this.paint(false); },
  stop() { clearTimeout(this.id); this.done = null; },
  paint(moving) { const bar = $('.time i'); if (!bar) return; const left = moving ? this.until - performance.now() : this.left; bar.style.transition = 'none'; bar.style.transform = `scaleX(${left / this.total})`; if (moving) { void bar.offsetWidth; bar.style.transition = `transform ${left}ms linear`; bar.style.transform = 'scaleX(0)'; } }
};

/* ---------- Music follows what is on screen ---------- */
const tune = () => {
  const s = setup(), v = view;
  if (v.n === 'setup' && v.hear && s.music) return Sound.play(v.hear);
  if (!s.music) return Sound.stop();
  if (v.n === 'intro' || v.n === 'scores') return Sound.play('open', { level: v.n === 'intro' && s.voice ? .7 : .9 });
  if (v.n === 'clue' && s.bed === 'all' && !v.solo && ((v.stage === 'open' && !v.up) || v.stage === 'ring')) return v.stage === 'open' && Sound.play('bed', { loop: true, level: .7, resume: true });
  if (v.n === 'final' && v.stage === 'frun') return Sound.play('think', { level: 1 });
  Sound.stop();
};

/* ---------- Pieces ---------- */
// The one obvious next step on each screen: the big button, the space bar and the host's phone all use it
const media = () => { if (view.n !== 'clue' || view.stage !== 'answer') return ''; const c = clueOf(view.id); return c.p && pic(c.p) ? c.k === 'video' ? 'video' : 'photo' : ''; };
const primary = () => {
  const g = game(), v = view;
  switch (v.n) {
    case 'intro': return ['next', v.step > setup().teams.length ? 'Meet the categories' : 'Skip the intro'];
    case 'cats': return ['next', v.i < 5 ? 'Next category' : 'Show the board'];
    case 'board': return inRound(g.round).every(c => g.tiles[c.id]?.used) ? ['next', 'Finish the round'] : null;
    case 'dd': return v.team == null ? null : ['next', 'Show the clue'];
    case 'clue': return v.stage === 'read' ? ['next', v.solo ? 'Ready' : 'Open the buzzers'] : v.stage === 'open' ? ['next', 'Show the answer'] : v.stage === 'answer' ? ['next', media() === 'video' && !v.med && !v.again ? 'Play the video' : 'Back to the board'] : null;
    case 'chat': return ['next', v.i < setup().teams.length - 1 ? 'Next team' : 'Back to the game'];
    case 'round': return ['next', g.round === 1 && full() ? 'Start round two' : 'Go to the final round'];
    case 'final': return { fcat: ['next', v.sure ? 'Show the clue anyway' : 'Show the clue'], fclue: ['next', 'Start the 30 seconds'], frun: null, fpens: ['next', 'See the answers'], freveal: v.step === 'done' ? ['next', v.k < g.final.order.length - 1 ? 'Next team' : 'Crown the winner'] : null }[v.stage];
    default: return null;
  }
};
const musicBtn = () => ico('music', setup().music ? 'music' : 'mute', setup().music ? 'Music is on (M)' : 'Music is off (M)', `aria-pressed="${!!setup().music}"`);
const menu = () => {
  const g = game(), m = [];
  if (media()) m.push(['big', view.big ? `Show the answer again (B)` : `Show the ${media()} big (B)`]);
  if (view.n === 'clue') m.push(['undo', 'Wrong tile? Put it back']);
  if (view.n === 'board') {
    if (past.length) m.push(['undo', 'Undo the last clue']);
    m.push(['fix', view.fix ? 'Done fixing scores' : 'Fix scores']); m.push(['chat', 'Contestant chat']);
    if (g.round === 1 && full()) m.push(['round2', 'Skip to round two']);
    m.push(['final', 'Skip to the final round']);
  }
  if (['final', 'chat', 'round', 'dd'].includes(view.n)) m.push([view.n === 'dd' ? 'undo' : 'back', view.n === 'dd' ? 'Wrong tile? Put it back' : 'Back to the board']);
  if (window.Buzz) m.push(['join', 'Phone buzzers']);
  m.push(['sounds', 'Music and sounds'], ['how', 'How to play'], ['setup', 'Start screen']);
  return `<div class="menu" role="menu">${m.map(([a, l]) => btn(a, l, 'role="menuitem"')).join('')}</div>`;
};
const cluster = () => { const p = primary(); return `<div class="ctl">${p ? btn(p[0], p[1], 'class="go" data-main') : ''}<div class="icons">${musicBtn()}${ico('full', 'full', 'Full screen (F)')}${ico('menu', 'menu', 'Menu', `aria-expanded="${!!view.menu}"`)}</div>${view.menu ? menu() : ''}</div>`; };
const pods = () => {
  const s = setup(), g = game(), v = view, t = v.n === 'clue' ? g.tiles[v.id] || {} : {}, worth = v.n === 'clue' ? t.bet ?? base(v.id).value : 0, clue = v.n === 'clue';
  return `<div class="pods" style="--n:${s.teams.length};--s:${s.answer || 0}">${s.teams.map((name, i) => {
    const n = score(i, g), m = t.marks?.[i], on = clue && v.stage === 'ring' && v.ring === i, can = clue && ['read', 'open'].includes(v.stage) && !v.solo && !m;
    const cls = [on && 'on', on && v.over && 'over', on && (!s.answer || v.solo) && 'steady', m > 0 && 'won', m < 0 && 'lost', v.n === 'board' && g.ctl === i && 'pick', clue && v.solo && t.team !== i && 'dim'].filter(Boolean).join(' ');
    const act = can ? 'ring' : v.n === 'board' && !v.fix ? 'control' : '';
    const face = `<span class="num ${n < 0 ? 'neg' : ''}" data-score="${i}">${cash(n)}</span><b class="who">${clue && v.stage !== 'answer' && !v.solo ? `<kbd>${i + 1}</kbd>` : ''}${esc(name)}</b>`;
    return `<div class="pod ${cls}"><div class="lights" aria-hidden="true">${[1, 2, 3, 4, 5, 4, 3, 2, 1].map(k => `<i style="--k:${k}"></i>`).join('')}</div>${v.n === 'board' && g.ctl === i ? `<em>${inRound(g.round).some(c => g.tiles[c.id]?.used) ? 'Picks next' : 'Picks first'}</em>` : tagOf(i, g) ? `<em>${tagOf(i, g)}</em>` : ''}${
      act ? `<button type="button" class="face" data-act="${act}" data-i="${i}" ${act === 'ring' ? `aria-label="${esc(name)} rang in"` : `aria-label="${esc(name)}, ${cash(n)}. Give them the next pick"`}>${face}</button>` : `<div class="face">${face}</div>`}${
      on ? `<div class="judge">${btn('right', 'Right', 'class="yes"')}${btn('wrong', 'Wrong', 'class="no"')}</div>` : ''}${
      clue && v.stage === 'answer' && (!v.solo || t.team === i) ? `<div class="judge small">${btn('mark', '+' + cash(worth), `class="yes" data-i="${i}" data-m="1" aria-pressed="${m === 1}" aria-label="${esc(name)} was right"`)}${btn('mark', '−' + cash(worth), `class="no" data-i="${i}" data-m="-1" aria-pressed="${m === -1}" aria-label="${esc(name)} was wrong"`)}</div>` : ''}${
      v.fix ? `<div class="judge small">${btn('adj', '−$100', `data-i="${i}" data-m="-100"`)}${btn('adj', '+$100', `data-i="${i}" data-m="100"`)}</div>` : ''}</div>`;
  }).join('')}</div>`;
};
const floor = () => `<div class="floor">${pods()}${cluster()}</div>`;
const art = podiums => { const t = theme(); return t.id === 'classic' ? `<div class="art">${Scene.studio(podiums)}</div>` : `<div class="art" ${t.id === 'disco' ? 'data-ball' : ''} role="img" aria-label="${t.alt}" style="--img:url(${t.big}),url(${t.img})"></div>`; };
const note = v => { const t = setup().teams; return v.stage === 'read' ? v.solo ? `${esc(t[v.team])}, this one is all yours` : 'Wait for the lights' : v.stage === 'open' ? v.up ? "Time's up" : 'Ring in!' : v.stage === 'ring' ? v.over ? "Time's up" : v.who ? `<b class="star">${esc(v.who)}</b> for ${esc(t[v.ring])}: what's your answer?` : `${esc(t[v.ring])}, what's your answer?` : ''; };

const joined = () => setup().teams.map((t, i) => { const p = Buzz.team(i); return `<div><b class="who">${esc(t)}</b><p>${p.length ? p.map(g => `<span class="${g.away ? 'away' : ''}">${esc(g.name)}</span>`).join('') : '<small>Nobody yet</small>'}</p></div>`; }).join('');
const phones = () => window.Buzz ? Buzz.active().length : 0;
const NICE = { direct: 'Direct', 'broker.hivemq.com': 'Backup 1', 'broker.emqx.io': 'Backup 2', 'test.mosquitto.org': 'Backup 3', 'public.cloud.shiftr.io': 'Backup 4' };
const check = () => `<div class="check"><p>${Buzz.names().map(w => `<span class="${w.up ? 'up' : ''}">${NICE[w.name] || esc(w.name)} ${w.up ? 'on' : 'off'}</span>`).join('')}<span class="${offlineCopy === 'ready' ? 'up' : ''}">Offline copy ${offlineCopy === 'ready' ? 'saved' : offlineCopy === 'saving' ? 'saving...' : 'off'}</span></p><p>${[...Buzz.guests.values()].map(g => `<span class="${g.away ? '' : 'up'}">${esc(g.name)} ${g.away ? 'away' : `${Math.max(1, g.lag)} ms`}</span>`).join('')}</p></div>`;
const wires = () => Buzz.wires.length ? `${phones()} ${phones() === 1 ? 'phone' : 'phones'} connected. ${Buzz.wires.length} of ${Buzz.routes} connection routes working.` : 'Connecting... Phones need the internet to join.';

/* ---------- Screens ---------- */
const V = {
  setup() {
    const s = setup(), t = theme(), g = game(), blank = [...all.map(c => clueOf(c.id)), clueOf('final')].filter(c => !c.a?.trim()).length, on = started(g) || !!paused;
    const speak = s.read ? 'all' : s.voice ? 'intro' : 'off', tunes = !s.music ? 'off' : s.bed;
    return `<div class="setup"><div class="form">
      ${window.Buzz ? '<div class="phone"><p>Here to play? The game runs on the laptop. Your phone is your buzzer.</p><a class="go" href="buzz.html">Get my buzzer</a></div>' : `<div class="phone"><p>On your phone? See the answers in private and run the show from your hand.</p>${btn('host', 'Use this phone as the host card', 'class="go"')}</div>`}
      <header><h1>Bach-Pardy!</h1><p class="lede">${t.tag}<small>${esc(PARTY)}</small></p></header>
      <section class="two"><div><h2>Teams</h2><div class="teams">${s.teams.map((n, i) => `<div><input id="team-${i}" data-team="${i}" value="${esc(n)}" maxlength="24" aria-label="Team ${i + 1} name">${s.teams.length > 2 ? btn('drop', '×', `data-i="${i}" aria-label="Remove team ${i + 1}"`) : ''}</div>`).join('')}${s.teams.length < 6 ? btn('add', 'Add a team') : ''}</div></div>
        <div><h2>Show length</h2>${seg('len', s.len, [['full', 'Full show<small>2 rounds, about an hour</small>'], ['quick', 'Quick game<small>1 round, about 30 minutes</small>']])}</div></section>
      <div class="more"><details id="look" ${view.look ? 'open' : ''}><summary>Theme: ${esc(t.name)}</summary><div class="opts wide"><div><div class="themes">${THEMES.map(x => btn('theme', `<img src="${x.img}" alt=""><span>${x.name}</span>`, `data-id="${x.id}" aria-pressed="${x.id === t.id}"`)).join('')}</div><div class="listen"><button type="button" class="hear" data-act="hear" aria-pressed="${!!view.hear}">${svg(view.hear ? 'stop' : 'play')}${view.hear ? 'Stop the music' : 'Hear the music'}</button></div></div></div></details>
      <details id="rules" ${view.rules ? 'open' : ''}><summary>Rules</summary><div class="opts">
        <div><h3>Time to ring in</h3>${seg('timer', s.timer, [[15, '15 sec'], [30, '30 sec'], [60, '60 sec'], [0, 'No limit']])}</div>
        <div><h3>Time to answer</h3>${seg('secs', s.answer, [[5, '5 sec (TV)'], [10, '10 sec'], [0, 'No limit']])}</div>
        <div><h3>Contestant chat halfway through round one</h3>${seg('chatty', s.chat, [[true, 'On'], [false, 'Off']])}</div></div></details>
      <details id="sounds" ${view.sounds ? 'open' : ''}><summary>Music and sounds</summary><div class="opts wide">
        <div><h3>Music style</h3>${packs('pack', s.pack, PACKS)}
          ${s.pack === 'own' ? `<div class="own">${MOMENTS.map(([k, name]) => `<div><b>${name}</b><span ${Sound.own[k] ? 'class="set"' : ''}>${Sound.own[k] ? esc(Sound.own[k].name) : "The theme's tune, until you choose a file"}</span><label class="file">${Sound.own[k] ? 'Change' : 'Choose a file'}<input type="file" id="own-${k}" accept="audio/*,.mp3,.m4a,.wav,.aac,.ogg" data-own="${k}"></label>${Sound.own[k] ? btn('disown', 'Remove', `data-v="${k}"`) : ''}</div>`).join('')}<p class="note">${window.Cloud?.on ? 'Your files go to all your devices.' : "Your files stay in this browser on this computer, so choose them on the laptop you'll present from."} The final plays the first 30 seconds.</p></div>` : ''}
          <div class="listen"><span>Listen</span>${MOMENTS.map(([k, name]) => `<button type="button" data-act="listen" data-v="${k}" aria-pressed="${view.hear === k}">${svg(view.hear === k ? 'stop' : 'play')}${name}</button>`).join('')}</div></div>
        <div><h3>Sound effects</h3>${packs('kit', s.sound ? s.kit : 'off', KITS)}
          ${s.sound ? `<div class="listen"><span>Listen</span>${NOISES.map(([k, name]) => btn('noise', name, `data-v="${k}" ${Sound.silent(k) ? 'disabled' : ''}`)).join('')}</div>` : ''}</div>
        <div class="pair"><div><h3>When the music plays</h3>${seg('tunes', tunes, [['all', 'Every clue'], ['final', 'Final round only'], ['off', 'Off']])}</div>
        <div><h3>Announcer</h3>${seg('speak', speak, [['intro', 'Intro only'], ['all', 'Intro and clues'], ['off', 'Off']])}</div></div></div></details></div>
      <div class="cta">${on ? btn('resume', 'Resume the show', 'class="go"') + btn('start', view.sure ? 'Tap again to clear the scores' : 'New game') : btn('start', 'Start the show', 'class="go"')}${window.Buzz ? btn('join', `Phone buzzers<b class="n">${phones() || ''}</b>`) : ''}${btn('edit', 'Clues and answers')}${btn('host', 'Host card')}${btn('how', 'How to play')}<claude-share></claude-share></div>
      <p class="note">${view.hear && s.music ? "Playing now. Can't hear it? Turn up the volume, and check that this tab isn't muted." : blank ? `${blank} answers are still blank. Those clues still work: the right person answers out loud.` : 'Every clue has an answer.'}${window.Cloud?.on ? ` <span class="cloud-say">${esc(cloudText())}</span>` : window.Backup && !HOST_KEY && !small && fresh() ? ` Already set it up on another computer? ${btn('copyin', 'Get it from there', 'class="link"')}` : ''}</p>
    </div>${art()}</div>`;
  },
  join() {
    const s = setup(), on = started() || paused, B = Buzz;
    return `<div class="play joining"><div class="scan">${B.qr(B.url)}<p>Scan with your phone's camera, or go to</p><p class="link">${esc(B.plain)}</p><p class="code" aria-label="Code ${B.code.split('').join(' ')}">${B.code}</p></div>
      <div class="crew"><h1>Grab your buzzer</h1><div class="joined">${joined()}</div></div>
      <div class="checks">${view.check ? check() : ''}</div><div class="floor bare"><p class="note wires">${wires()}</p>${btn('check', view.check ? 'Hide details' : 'Connection details', 'class="quiet"')}${btn('newcode', 'New code', 'class="quiet"')}${btn('setup', 'Start screen')}${btn(on ? 'resume' : 'start', on ? 'Back to the game' : 'Start the show', 'class="go" data-main')}</div></div>`;
  },
  how() {
    const steps = ["Split into mixed teams: half Cat's crew, half Zach's crew.", 'The team in charge picks a category and an amount.', 'Wait for the lights, then ring in. Too early locks you out! Answer as a question: "What is...?"', 'Right: you win the money and pick next. Wrong: you lose it, and the others can steal.', 'Find a Daily Double and only your team plays. Bet as much as you dare.', 'In the final round, every team bets in secret and writes down one answer.'];
    return `<div class="play"><h1 class="title">How to play</h1><ol class="steps">${steps.map((x, i) => `<li><span class="num">${i + 1}</span><p>${esc(x)}</p></li>`).join('')}</ol><div class="foot">${btn(started() || paused ? 'resume' : 'start', started() || paused ? 'Back to the game' : 'Start the show', 'class="go" data-main')}${btn('setup', 'Start screen')}</div></div>`;
  },
  intro() {
    const s = setup();
    return `<div class="play intro ${view.step > s.teams.length ? 'done' : ''}" data-step="${view.step}">${art(false)}<div class="shade"></div>
      <div class="logo"><p>From Malvern, Ohio</p><h1>Bach-Pardy!</h1></div>
      <div class="cast"><p>Tonight's contestants</p><div class="pods" style="--n:${s.teams.length}">${s.teams.map((t, i) => `<div class="pod" data-at="${i + 1}"><div class="lights">${'<i></i>'.repeat(9)}</div><div class="face"><span class="num">$0</span><b class="who">${esc(t)}</b></div></div>`).join('')}</div></div>
      <div class="stars"><p>And the stars of the show</p><h1>Cat & Zach</h1></div><div class="floor bare">${cluster()}</div></div>`;
  },
  cats() {
    const g = game();
    return `<div class="play cats"><p class="kick">${g.round === 1 ? "Tonight's categories" : 'Double Bach-Pardy!'}</p><div class="view"><div class="reel" style="--i:${view.i}">${catsOf(g.round).map((c, i) => `<div class="mon ${i <= view.i ? 'on' : ''}"><div class="flip"><h2 class="logo">Bach-Pardy!</h2><h2 class="cat">${esc(catName(c))}</h2></div></div>`).join('')}</div></div><div class="floor bare"><div class="dots" aria-hidden="true">${catsOf(g.round).map((_, i) => `<i class="${i <= view.i ? 'on' : ''}"></i>`).join('')}</div>${cluster()}</div></div>`;
  },
  board() {
    const g = game(), order = shuffle([...Array(30).keys()]), cs = catsOf(g.round);
    return `<div class="play"><div class="board ${view.fill ? 'fill' : ''}">${cs.map(c => `<h2><span>${esc(catName(c))}</span></h2>`).join('')}${VALUES[g.round].map((v, r) => cs.map((c, i) => {
      const id = c.id + '-' + v, used = g.tiles[id]?.used, d = `style="--d:${order[r * 6 + i]}"`;
      return used ? view.fix ? btn('reopen', 'Reopen', `data-id="${id}" class="again"`) : `<button type="button" class="used" disabled aria-label="${esc(catName(c))} $${v}, played"></button>` : btn('open', `<span>$${v}</span>`, `data-id="${id}" ${d} aria-label="${esc(catName(c))}, $${v}"`);
    }).join('')).join('')}</div>${floor()}</div>`;
  },
  dd() {
    const s = setup(), g = game(), i = view.team, max = i == null ? 0 : Math.max(top(g.round), score(i)), mine = i == null ? 0 : score(i), start = view.bet ?? Math.min(max, top(g.round) / 2);
    return `<div class="play"><div class="dd ${s.teams.length > 4 ? 'many' : ''}">${art(false)}<div class="box"><h1><span>Daily</span> <span>Double!</span></h1>
      <div class="who-row" role="group" aria-label="Which team found it?">${s.teams.map((t, n) => btn('ddteam', esc(t), `data-i="${n}" aria-pressed="${n === i}"`)).join('')}</div>
      ${i == null ? '<p>Which team found it?</p>' : `<p>${esc(s.teams[i])} ${mine > 0 ? `has ${cash(mine)} and` : ''} can bet up to ${cash(max)}</p><div class="bet"><input id="ddbet" type="number" inputmode="numeric" min="5" max="${max}" step="100" value="${start}" aria-label="Bet">${mine > top(g.round) ? btn('ddset', 'True Daily Double', `data-bet="${mine}"`) : btn('ddset', 'All in', `data-bet="${max}"`)}</div>`}</div></div>${floor()}</div>`;
  },
  clue() {
    const c = clueOf(view.id), g = game(), t = g.tiles[view.id] || {}, s = setup(), ans = view.stage === 'answer', text = ans ? answerOf(c) : c.q, shot = ans && c.p && pic(c.p);
    return `<div class="play"><div class="card ${ans ? 'ans' : ''} ${view.stage} ${view.up ? 'up' : ''} ${shot ? 'pic' : ''} ${shot && view.big ? 'whole' : ''}"><p class="tag"><b>${esc(catName(c.cat))}</b><span class="num">${cash(t.bet ?? c.value)}</span></p>
      <div class="txt">${ans ? `<p class="was">${esc(c.q)}</p>` : ''}<p class="big ${size(text)}">${esc(text)}</p></div>${shot ? c.k === 'video' ? `<video id="clip" src="${esc(shot)}" preload="auto" playsinline data-act="media" data-m="toggle"></video>` : `<img id="clip" src="${esc(shot)}" alt="" data-act="media" data-m="big">` : ''}
      <p class="cue">${note(view)}</p>${!ans && s.timer && !view.solo ? '<div class="time"><i></i></div>' : ''}</div>${floor()}</div>`;
  },
  chat() {
    const s = setup();
    return `<div class="play"><div class="card chat"><p class="tag"><b>Contestant chat</b></p><div class="txt"><p class="who">${esc(s.teams[view.i])}</p><p class="big m">${esc(CHAT[view.q[view.i % view.q.length]])}</p><p class="was">Pick one person to answer.</p></div></div><div class="floor bare">${btn('chatq', 'Different question')}${cluster()}</div></div>`;
  },
  round() {
    const g = game(), s = setup(), two = g.round === 1 && full(), low = trailing(g);
    return `<div class="play"><div class="card round"><p class="tag"><b>${two ? 'End of round one' : 'The board is done'}</b></p><div class="txt"><p class="big">${two ? 'Double Bach-Pardy!' : 'The final round'}</p><p class="was">${two ? `Everything is worth twice as much, and two Daily Doubles are hidden. ${esc(s.teams[low])} is behind, so they pick first.` : 'One clue. One secret bet. Everybody plays.'}</p></div></div>${floor()}</div>`;
  },
  final() {
    const c = clueOf('final'), g = game(), s = setup(), v = view;
    if (v.stage === 'freveal') {
      const i = (g.final.order?.length ? g.final.order : finalists(g))[v.k] ?? 0, had = plain(i, g), max = had > 0 ? had : top(1), m = g.final.marks[i], w = sheetOf(i, g), wrote = !!(w.cap || w.text);
      return `<div class="play"><div class="card reveal"><p class="tag"><b>Final round</b><span>${v.shown ? esc(answerOf(c)) : btn('fshow', 'Show the right answer')}</span></p><div class="txt"><p class="who">${esc(s.teams[i])}</p>${
        v.step === 'hold' ? `<p class="was">${m > 0 ? 'Right!' : 'Not this time.'} And they bet...</p>`
        : v.step === 'ask' ? `<p class="was">had ${cash(had)}${wrote ? ' and wrote' : '. What did they write?'}</p>${wrote ? `<p class="big wrote ${w.text?.length > 48 ? 's' : 'm'}">${w.text ? `“${esc(w.text)}”` : 'Nothing at all'}</p>` : ''}<div class="foot">${btn('fjudge', "They're right", 'class="yes" data-m="1"')}${btn('fjudge', "They're wrong", 'class="no" data-m="-1"')}</div>`
        : v.step === 'bet' ? `<p class="was">${m > 0 ? 'Right!' : 'Not this time.'} And how much did they bet?</p><div class="bet"><input id="fbet" type="number" inputmode="numeric" min="0" max="${max}" step="100" value="${v.bet ?? ''}" placeholder="0" aria-label="Their bet">${btn('fall', 'All of it', `data-bet="${max}"`)}${btn('fbet', 'Show the score', 'class="go" data-main')}</div>`
        : `<p class="was">bet ${cash(g.final.bets[i] || 0)} and ${m > 0 ? 'won it' : 'lost it'}</p><p class="big num" data-final="${i}" data-from="${had}">${cash(score(i, g))}</p>${btn('fredo', 'Fix this one', 'class="quiet"')}`}</div></div>${floor()}</div>`;
    }
    const outs = s.teams.map((_, i) => i).filter(i => plain(i, g) <= 0), nobody = outs.length === s.teams.length;
    const body = v.stage === 'fcat' ? `<p class="was">The final category is</p><p class="big">${esc(c.name)}</p><p class="was">${phones() ? 'Every team: pick a captain and bet on their phone. No phone? Write it down.' : 'Every team: write down your bet, up to everything you have.'}</p>${outs.length && !nobody ? `<div class="outs">${outs.map(i => g.final.in[i] ? `<span>${esc(s.teams[i])} is in, and can bet up to ${cash(top(1))}</span>` : `<span>${esc(s.teams[i])} is at ${cash(plain(i, g))}, so on TV they'd sit out.</span>${btn('flet', 'Let them play', `data-i="${i}"`)}`).join('')}</div>` : ''}` : `<p class="big ${size(c.q)}">${esc(c.q)}</p>`;
    return `<div class="play"><div class="card final ${v.stage}"><p class="tag"><b>Final round</b>${v.stage === 'fcat' ? '' : `<span>${esc(c.name)}</span>`}</p><div class="txt">${body}</div><p class="cue">${{ fclue: phones() ? 'Captains, get ready to write' : 'Get your pens ready', frun: 'Write it as a question', fpens: 'Pens down!' }[v.stage] || ''}</p>${v.stage === 'fcat' ? '' : `<div class="time"><i ${v.stage === 'fpens' ? 'style="transform:scaleX(0)"' : ''}></i></div>`}</div>${floor()}</div>`;
  },
  scores() {
    const list = setup().teams.map((t, i) => ({ t, s: score(i) })).sort((a, b) => b.s - a.s), hi = list[0].s, lo = Math.min(0, list.at(-1).s), span = hi - lo || 1, wins = list.filter(x => x.s === hi);
    return `<div class="play win">${art(false)}<div class="shade"></div><h1 class="title">${wins.length > 1 ? "It's a tie!" : esc(wins[0].t) + ' wins!'}</h1><div class="podium" style="--n:${list.length}">${list.map(x => `<div class="${x.s === hi ? 'first' : ''}" style="--h:${38 + 62 * (x.s - lo) / span}%"><b class="who">${esc(x.t)}</b><span class="num">${cash(x.s)}</span></div>`).join('')}</div>
      <div class="floor bare">${btn('back', 'Back to the board')}${btn('setup', 'Start screen')}${cluster()}</div><div class="bits" aria-hidden="true">${Array.from({ length: 70 }, (_, i) => `<i style="--x:${(i * 37) % 101};--k:${['var(--num)', 'var(--pop)', 'var(--ink)', 'var(--hot)'][i % 4]};--d:${3.6 + i % 6 * .55}s;--w:-${(i * 7) % 9}s;--t:${(i * 53) % 360}deg"></i>`).join('')}</div></div>`;
  },
  edit() {
    const tab = view.tab || CATS[0].id, c = CATS.find(x => x.id === tab), rows = c ? VALUES[c.round].map(v => c.id + '-' + v) : ['final'];
    const tabs = r => catsOf(r).map(x => btn('tab', esc(catName(x)), `data-id="${x.id}" aria-pressed="${x.id === tab}"`)).join('');
    return `<div class="edit"><div class="lead"><h1>Clues and answers</h1>${btn('setup', 'Done', 'class="go"')}</div><p class="note">Everything saves as you type${window.Cloud?.on ? ' and goes to all your devices' : window.Backup ? ', in this browser on this computer' : ''}. Leave an answer blank and that clue is answered out loud instead.</p>
      ${window.Cloud ? cloudBox() : ''}${window.Backup && !HOST_KEY ? !window.Cloud || copying || view.load ? backupBox() : `<details class="move" id="other" ${view.other ? 'open' : ''}><summary>Copy with a code, or keep a backup file</summary>${backupBox()}</details>` : ''}
      <details class="move" ${view.text ? 'open' : ''}><summary>Move clues between copies of the game</summary><div><p>Copies every clue, answer and category name you've changed, and the team names. Photos and videos don't move, so add those again.</p>${btn('copyall', 'Copy my clues')}<label>Paste clues from another copy<textarea id="move" rows="2" placeholder="BACHPARDY ...">${esc(view.text || '')}</textarea></label></div></details>
      <div class="tabs"><span>Round one</span>${tabs(1)}<span>Round two</span>${tabs(2)}<span>Final</span>${btn('tab', 'Final round', `data-id="final" aria-pressed="${tab === 'final'}"`)}</div>
      <section>${c ? `<label>Category name<input id="name-${c.id}" data-name="${c.id}" value="${esc(catName(c))}" maxlength="28"></label>` : `<label>Final category<input id="f-name" data-clue="final" data-f="name" value="${esc(clueOf('final').name)}" maxlength="50"></label>`}
      ${rows.map(id => { const q = clueOf(id); return `<div class="q"><span class="num">${id === 'final' ? 'Final' : '$' + q.value}</span><label>Clue<textarea id="q-${id}" data-clue="${id}" data-f="q">${esc(q.q)}</textarea></label><label>Answer<textarea id="a-${id}" data-clue="${id}" data-f="a" placeholder="${esc(q.hint || q.live || 'What is ...?')}" >${esc(q.a)}</textarea></label>
        <div class="pic">${id === 'final' ? '' : `${q.p ? pic(q.p) ? q.k === 'video' ? `<video src="${esc(pic(q.p))}" controls playsinline preload="metadata" aria-label="Video for this answer"></video>` : `<img src="${esc(pic(q.p))}" alt="Photo for this answer">` : `<p class="note">${window.Cloud?.on ? `The ${q.k === 'video' ? 'video' : 'photo'} is on its way...` : `The ${q.k === 'video' ? 'video' : 'photo'} is saved on the laptop.`}</p>` : ''}${assets ? `<label class="file">${q.p ? 'Change it' : 'Add a photo or video'}<input type="file" accept="image/*,video/*,.heic,.heif,.mov,.mp4,.m4v" id="p-${id}" data-photo="${id}"></label>` : ''}${q.p ? btn('nopic', q.k === 'video' ? 'Remove video' : 'Remove photo', `data-id="${id}"`) : ''}`}${read('c-' + id) ? btn('reset', 'Undo my changes', `data-id="${id}"`) : ''}</div></div>`; }).join('')}</section></div>`;
  },
  host() { return hostCard(); }
};

/* ---------- One file with everything, to move to another computer or keep as a backup (party website only) ---------- */
const everything = () => { const o = {}; for (const k of ['setup', 'game', ...all.map(c => 'c-' + c.id), 'c-final', ...CATS.map(c => 'n-' + c.id)]) { const v = read(k); if (v) o[k] = v; } return o; };
const when = t => new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }), some = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const savedAt = () => { try { return +localStorage.getItem('bz:saved') || 0; } catch { return 0; } };
const inside = m => { const n = k => m.list.filter(x => x.kind === k).length, clues = Object.entries(m.docs || {}).filter(([k, v]) => k.startsWith('c-') && (v.a?.trim() || v.q || v.p)).length; return [some(clues, 'clue'), n('photo') && some(n('photo'), 'photo'), n('video') && some(n('video'), 'video'), n('music') && some(n('music'), 'music file')].filter(Boolean).join(', '); };
// Put clues, settings and scores that came from elsewhere into this game. A copy says when each clue was last changed (ts), and then the newer one wins.
const takeIn = m => {
  const D = m.docs || {}, ts = m.ts, has = new Set(m.list.map(x => x.id)), busy = started(), str = (x, n) => typeof x === 'string' ? x.slice(0, n) : undefined; let newer = 0;
  for (const [k, d] of Object.entries(D)) {
    const id = k.slice(2), clue = k.startsWith('c-') && base(id); if (!d || typeof d !== 'object' || !(clue || (k.startsWith('n-') && CATS.some(c => c.id === id)))) continue; const mine = read(k); if (ts && mine && mem[k].t > ts[k]) { newer += clue ? 1 : 0; continue; }
    if (!clue) { if (str(d.name, 28)) save(k, { name: str(d.name, 28) }, ts?.[k]); continue; }
    const o = { ...(mine || {}) }; for (const f of ['q', 'a', 'name']) if (str(d[f], 600) !== undefined) o[f] = str(d[f], 600); if (d.p && has.has(d.p)) { o.p = String(d.p); o.k = d.k === 'video' ? 'video' : ''; } else if (ts && !d.p) o.p = o.k = ''; save(k, o, ts?.[k]);
  }
  const s = D.setup; if (s && !busy) { const t = Array.isArray(s.teams) ? s.teams.filter(x => typeof x === 'string' && x.trim()).slice(0, 6).map(x => x.slice(0, 24)) : []; tweak({ ...s, teams: t.length >= 2 ? t : setup().teams }); } else if (s) { const { teams, len, ...rest } = s; tweak(rest); }
  if (D.game && !busy && typeof D.game.tiles === 'object' && Array.isArray(D.game.adj || [])) { save('game', D.game); lastScores = []; past.length = 0; paused = null; }
  try { localStorage.removeItem(SPOT); } catch { /* storage off */ } useSound(); return { newer, stayed: busy && !!(D.game || s) };
};
const noRoom = err => /quota/i.test(err?.name + err?.message);

/* ---------- The same game on every device, through the owner's private GitHub repository (party website only) ---------- */
const noteTune = (slot, name) => { if (window.Cloud) save('m-' + slot, name ? { p: Cloud.music(slot, true), name: String(name).slice(0, 80) } : { p: Cloud.music(slot, false) }); };
const cloudText = () => { const c = window.Cloud, p = c.part; return p ? `${c.text}: ${share({ got: Math.min(p.got, p.total), total: p.total })}${p.left > 1 ? `, then ${p.left - 1} more` : ''}.` : c.broken && view.n === 'setup' ? 'Saving to your other devices has stopped. Open Clues and answers to fix it.' : c.text === 'Saved.' ? `Saved to all your devices${c.at ? ', ' + when(c.at) : ''}.` : c.text; };
const cloudBar = () => { const p = window.Cloud?.part; return p ? `<i style="--p:${Math.min(1, p.got / (p.total || 1))}"></i>` : ''; };
const cloudSay = () => { for (const t of $$('.cloud-say')) t.textContent = cloudText(); const b = $('.cloud-bar'); if (b) { b.innerHTML = cloudBar(); b.hidden = !window.Cloud.part; } if (view.n === 'edit' && window.Cloud.on && window.Cloud.broken !== !!$('#cloudkey') && !typing() && !view.busy) keep(); };
const cloudBox = () => {
  const c = window.Cloud, away = 'target="_blank" rel="noopener"', name = c.repo.split('/')[1];
  const steps = `<ol><li>Make a <b>private</b> repository called <b>${esc(name)}</b> on GitHub. <a ${away} href="https://github.com/new?name=${esc(name)}&visibility=private">Open GitHub</a></li><li>Make an access key. <a ${away} href="https://github.com/settings/personal-access-tokens/new?name=Bach-Pardy+saves&description=Lets+the+party+game+save+to+${esc(name)}&expires_in=90&contents=write">Open the key page</a><br>Under <b>Repository access</b>, choose <b>Only select repositories</b> and pick <b>${esc(name)}</b>. Press <b>Generate token</b>, then copy the key.</li><li>Paste the key here:</li></ol><div class="row"><input id="cloudkey" aria-label="Access key" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="github_pat_..." ${view.busy ? 'disabled' : ''}>${btn('cloudgo', view.busy ? 'Checking...' : 'Connect', `class="go" ${view.busy ? 'disabled' : ''}`)}${c.on ? '' : btn('cloudset', 'Cancel')}</div><p class="cloud-err" role="status">${esc(view.cloudErr || '')}</p>`;
  if (!c.on) return `<section class="backup"><h2>Have it on all your devices</h2>${view.cloud ? steps : `<p class="note">Save once, and your clues, photos, videos and settings show up on every device you link. No password. It takes about five minutes to set up.</p><div class="row">${btn('cloudset', 'Set it up', 'class="go"')}</div>`}</section>`;
  return `<section class="backup"><h2>On all your devices</h2><p class="cloud-say" role="status">${esc(cloudText())}</p><div class="copy-bar cloud-bar" ${c.part ? '' : 'hidden'}>${cloudBar()}</div>${c.broken ? steps : ''}
    ${view.link ? `<div class="linkbox">${Buzz.qr(c.link())}<div><p><b>Open this once on each device.</b> Scan it with a phone, or copy the link and send it to yourself.</p><p class="note">Anyone with it can see and change your answers, so don't send it to players.</p><div class="row">${btn('cloudcopy', 'Copy the private link', 'class="go"')}${btn('cloudlink', 'Hide')}</div></div></div>` : `<div class="row">${btn('cloudlink', 'Add another device', 'class="go"')}${btn('cloudoff', view.sureoff ? 'Tap again to turn it off here' : 'Turn off on this device')}</div>`}</section>`;
};

/* ---------- Copy straight to another computer, or keep a file (party website only) ---------- */
let copying = null; const share = e => e.total > 1e6 ? `${Math.floor(e.got / 1e6)} of ${Math.ceil(e.total / 1e6)} MB` : `${Math.floor(e.got / (e.total || 1) * 100)}%`;
const bar = () => copying?.part ? `<i style="--p:${Math.min(1, copying.part.got / (copying.part.total || 1))}"></i>` : '';
const copySay = () => { const t = $('.copy-say'), b = $('.copy-bar'); if (t) t.textContent = copying?.text || ''; if (b) { b.innerHTML = bar(); b.hidden = !copying?.part; } };
const fresh = () => !started() && !Object.keys(everything()).some(k => /^[cn]-/.test(k));
const backupBox = () => {
  const m = view.load, at = savedAt(), newer = at && Object.keys(everything()).some(k => k !== 'game' && k !== 'setup' && mem[k]?.t > at), c = copying, where = location.href.replace(/^https?:\/\//, '').replace(/[?#].*$/, '').replace(/(index\.html|\/)$/, '').replace(/\/$/, ''), told = `<p class="copy-say" role="status">${esc(c?.text || '')}</p><div class="copy-bar" ${c?.part ? '' : 'hidden'}>${bar()}</div>`;
  if (c?.way === 'out') return `<section class="backup"><h2>Copy to another computer</h2>${c.code ? `<ol><li>On the other computer, open <b>${esc(where)}</b></li><li>Press <b>Clues and answers</b>, then <b>Get it from another computer</b></li><li>Type this code:</li></ol><p class="copy-code" aria-label="Code ${c.code.split('').join(' ')}">${c.code}</p>` : ''}${told}<div class="row">${btn('copystop', c.done ? 'Close' : 'Stop', c.done ? 'class="go"' : '')}</div></section>`;
  if (c?.way === 'in') return `<section class="backup"><h2>Get it from another computer</h2><p class="note">On the computer that has your game, open <b>Clues and answers</b> and press <b>Copy to another computer</b>. Then type the code it shows.</p><div class="row"><input id="copycode" aria-label="Code from the other computer" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCDEF" value="${esc(c.code)}" ${c.busy ? 'disabled' : ''}>${c.busy ? '' : btn('copygo', c.done ? 'Get it again' : 'Get it', c.done ? '' : 'class="go"')}${btn('copystop', c.done ? 'Close' : 'Cancel', c.done ? 'class="go"' : '')}</div>${told}</section>`;
  return `<section class="backup"><h2>${m ? 'Load a saved file' : 'Use this game on another computer'}</h2>${m ? `<p><b>This file has ${inside(m)}.</b> Saved ${esc(when(m.at))}.</p><p class="note">Clues in it replace the same clues here. Anything else you've added on this computer stays. Teams, theme and sounds come from the file${m.docs?.game ? started() ? ". You have a game going here, so its scores won't change" : ', and so do its scores' : ''}.</p><div class="row">${btn('loadgo', 'Load it', 'class="go"')}${btn('loadno', 'Cancel')}</div>`
    : `<p class="note">Copies everything straight across: clues, answers, photos, videos, teams, settings and scores. Have the game open on both computers.</p><div class="row">${btn('copyout', 'Copy to another computer', 'class="go"')}${btn('copyin', 'Get it from another computer')}</div>
      <details class="asfile" id="asfile" ${view.asfile ? 'open' : ''}><summary>Or keep a backup file</summary><div class="row">${btn('saveall', 'Save everything to a file')}<label class="file">Load a saved file<input type="file" id="loadall" data-load="1"></label></div>${at ? `<p class="note">Last saved ${esc(when(at))}.${newer ? " <b>You've changed clues since then.</b>" : ''}</p>` : ''}</details>`}</section>`;
};

/* ---------- The host's own card: answers in private, and the whole show from a phone ---------- */
const spot = v => v?.n === 'intro' ? 'intro' : [v?.n, v?.id, v?.stage, v?.i, v?.k, v?.step].map(x => x ?? '').join('|');   // where the show is
const outbox = []; const draft = {}; let sent = null;
const send = (act, d = {}) => {
  const id = sent = Date.now() + '-' + Math.random().toString(36).slice(2, 7);
  outbox.push({ id, to: remote?.by || '', at: spot(remote), act, d }); if (outbox.length > 40) outbox.shift();
  put('cmd', { q: outbox, t: Date.now() });
  app.classList.add('sending'); setTimeout(() => { if (view.n === 'host' && sent === id && remote?.ack !== id) { app.classList.remove('sending'); say("The TV didn't answer. Is the game still open on the laptop?"); } }, 5000);
};
const hostCard = () => {
  const L = remote, s = setup(), g = game(), go2 = (act, label, extra = '') => `<button type="button" data-send="${act}" ${extra}>${label}</button>`, wrap = (body, main = L?.p) => `<div class="host"><header><b>Host card</b><span>${L && SHOW.includes(L.n) && db ? btn('hfix', view.fix ? 'Done' : 'Fix scores', `aria-pressed="${!!view.fix}"`) : ''}${btn('setup', 'Leave')}</span></header>${body}${main ? go2('next', main[1], 'class="go"') : ''}</div>`;
  if (window.Buzz && !HOST_KEY) return wrap(`<div class="wait"><h2 class="call">Your phone is the host card</h2>${view.show ? `${Buzz.qr(Buzz.hostUrl)}<p>Scan this with your own phone, then press <b>Start the show</b> here.</p>` : `<p>Your phone shows every answer in private and runs the whole show.</p><p>Anyone who scans this code can see the answers, so do it before the TV is connected.</p>${btn('hostcode', 'Show my private code', 'class="go"')}`}</div>`, null);
  if (!db) return wrap(window.Buzz ? '<p class="wait">Connecting to the laptop...</p>' : '<p class="wait">Connecting... This card needs the internet, and you need to be signed in to the same Claude account as the laptop.</p>', null);
  if ((!L || !SHOW.includes(L.n)) && innerWidth > 700) return wrap('<div class="wait"><h2 class="call">Your phone is the host card</h2><ol><li>On your phone, open this same page, signed in to the same Claude account as here.</li><li>Tap <b>Use this phone as the host card</b>.</li><li>Come back here and press <b>Start the show</b>.</li></ol><p>Your phone shows every answer in private and runs the whole show, so you can stand up front and never touch the laptop.</p></div>', null);
  if (!L || !SHOW.includes(L.n)) return wrap('<p class="wait">Press <b>Start the show</b> on the laptop. This card wakes up by itself, and only you see the answers.</p>', null);
  const team = i => esc(s.teams[i]), line = s.teams.map((t, i) => `<span class="${g.ctl === i ? 'pick' : ''}">${esc(t)} <b>${cash(score(i, g))}</b></span>`).join('');
  const strip = `<div class="strip">${line}</div>`;
  if (view.fix) {
    const played = catsOf(g.round).some(c => VALUES[g.round].some(v => g.tiles[c.id + '-' + v]?.used));
    return wrap(`<div class="fixes">${s.teams.map((t, i) => `<div><b>${esc(t)}</b><span class="num">${cash(score(i, g))}</span>${go2('adj', '−$100', `data-i="${i}" data-m="-100"`)}${go2('adj', '+$100', `data-i="${i}" data-m="100"`)}<label>Set to<input id="h-set-${i}" inputmode="numeric" autocomplete="off" value="${esc(draft['h-set-' + i] ?? '')}" placeholder="${score(i, g)}" aria-label="New score for ${esc(t)}"></label>${btn('hsign', '+/−', `data-i="${i}" aria-label="Make it negative or positive"`)}${btn('hset', 'Set', `data-i="${i}"`)}</div>`).join('')}</div>
      ${L.n === 'board' ? `${L.un ? go2('undo', 'Undo the last clue') : ''}${played ? `<p class="note">Ruled a clue wrong? Tap it to change who got it. The TV shows that clue's answer while you do.</p><div class="mini">${catsOf(g.round).map(c => `<h2>${esc(catName(c))}</h2>`).join('')}${VALUES[g.round].map(v => catsOf(g.round).map(c => { const id = c.id + '-' + v; return g.tiles[id]?.used ? go2('reopen', '$' + v, `data-id="${id}" aria-label="Change ${esc(catName(c))} $${v}"`) : '<i></i>'; }).join('')).join('')}</div>` : ''}` : '<p class="note">To change the ruling on an earlier clue, go back to the board first, then open this again.</p>'}`, null);
  }
  if (L.n === 'board') return wrap(`${strip}<p class="note">${g.ctl == null ? 'Tap the tile they pick.' : `${team(g.ctl)} picks. Tap their tile.`}</p><div class="mini">${catsOf(g.round).map(c => `<h2>${esc(catName(c))}</h2>`).join('')}${VALUES[g.round].map(v => catsOf(g.round).map(c => { const id = c.id + '-' + v; return g.tiles[id]?.used ? '<i></i>' : go2('open', '$' + v, `data-id="${id}" class="${g.dd.includes(id) ? 'dbl' : ''}" aria-label="${esc(catName(c))} $${v}"`); }).join('')).join('')}</div>${g.dd.some(id => base(id)?.cat.round === g.round && !g.tiles[id]?.used) ? '<p class="note">Only you can see it: the outlined tile is a Daily Double.</p>' : ''}`);
  if (L.n === 'dd') { const i = L.team, max = i == null ? 0 : Math.max(top(g.round), score(i, g)); return wrap(`${strip}<h2 class="call">Daily Double!</h2><div class="who-row">${s.teams.map((t, n) => go2('ddteam', esc(t), `data-i="${n}" aria-pressed="${n === i}"`)).join('')}</div>${i == null ? '' : `<label>${team(i)} can bet up to ${cash(max)}<input id="h-bet" type="number" inputmode="numeric" min="5" max="${max}" value="${esc(draft['h-bet'] ?? '')}" placeholder="${max / 2}"></label>${go2('ddgo', 'Show the clue', 'class="go" data-from="h-bet"')}`}`, null); }
  if (L.n === 'clue') {
    const c = clueOf(L.id), t = g.tiles[L.id] || {}, worth = cash(t.bet ?? c.value);
    const judge = L.stage === 'ring' ? `<h2 class="call">${L.who ? `${esc(L.who)}, ${team(L.ring)}` : `${team(L.ring)} is answering`}</h2><div class="judge">${go2('right', `Right<small>+${worth}</small>`, 'class="yes"')}${go2('wrong', `Wrong<small>−${worth}</small>`, 'class="no"')}</div>` : ['read', 'open'].includes(L.stage) && !L.solo ? `<p class="note">${L.stage === 'read' ? 'Read it out loud, then open the buzzers.' : L.up ? 'Time is up.' : 'Buzzers are open. Who rang in first?'}</p><div class="who-row">${s.teams.map((n, i) => t.marks?.[i] ? '' : go2('ring', esc(n), `data-i="${i}"`)).join('')}</div>` : '';
    const show = L.stage !== 'answer' || !L.med ? '' : `<div class="who-row">${L.med === 'video' ? go2('media', L.ms === 'playing' || L.ms === 'soon' ? 'Pause' : 'Play', 'data-m="toggle"') + go2('media', 'From the start', 'data-m="again"') : ''}${go2('media', L.big ? 'Show the answer again' : 'Show it big', 'data-m="big"')}</div>`;
    const rule = L.stage === 'answer' ? `<p class="note">Who got it? Tap to change.</p><div class="rules">${s.teams.map((n, i) => L.solo && t.team !== i ? '' : `<div><b>${esc(n)}</b>${go2('mark', `+${worth}`, `class="yes" data-i="${i}" data-m="1" aria-pressed="${t.marks?.[i] === 1}"`)}${go2('mark', `−${worth}`, `class="no" data-i="${i}" data-m="-1" aria-pressed="${t.marks?.[i] === -1}"`)}</div>`).join('')}</div>` : '';
    return wrap(`${strip}<p class="tag"><b>${esc(catName(c.cat))}</b> ${worth}</p><p class="ask">${esc(c.q)}</p><div class="key"><small>The answer, for your eyes only</small>${c.a?.trim() ? esc(c.a) : `Not filled in. ${esc(c.live || 'Let the room decide.')}`}</div>${judge}${show}${rule}${L.stage !== 'answer' ? go2('undo', 'Wrong tile? Put it back', 'class="quiet"') : ''}`);
  }
  if (L.n === 'final') {
    const c = clueOf('final'), key = `<div class="key"><small>The answer, for your eyes only</small>${c.a?.trim() ? esc(c.a) : esc(c.live)}</div>`;
    if (L.stage === 'freveal') { const i = (g.final.order || finalists(g))[L.k] ?? 0, had = plain(i, g), max = had > 0 ? had : top(1); return wrap(`${strip}${key}<h2 class="call">${team(i)}</h2>${L.step === 'ask' ? `${sheetOf(i, g).cap ? `<div class="key"><small>They wrote</small>${esc(sheetOf(i, g).text || 'Nothing at all')}</div>` : '<p class="note">Read out what they wrote.</p>'}<div class="judge">${go2('fjudge', 'Right', 'class="yes" data-m="1"')}${go2('fjudge', 'Wrong', 'class="no" data-m="-1"')}</div>` : L.step === 'bet' ? `<label>Their bet, up to ${cash(max)}<input id="h-fbet" type="number" inputmode="numeric" min="0" max="${max}" value="${esc(draft['h-fbet'] ?? '')}" placeholder="0"></label>${go2('fbet', 'Show the score', 'class="go" data-from="h-fbet"')}` : L.step === 'done' ? `<p class="note">Bet ${cash(g.final.bets[i] || 0)} and ${g.final.marks[i] > 0 ? 'won it' : 'lost it'}.</p>${go2('fredo', 'Fix this one', 'class="quiet"')}` : ''}`, L.step === 'done' ? L.p : null); }
    return wrap(`${strip}<p class="tag"><b>Final round</b> ${esc(c.name)}</p><p class="ask">${L.stage === 'fcat' ? 'Every team makes a bet. Then show the clue.' : esc(c.q)}</p>${L.note ? `<p class="note">${esc(L.note)}</p>` : ''}${L.stage === 'fcat' ? '' : key}${L.stage === 'frun' ? '<p class="note">The music is playing. 30 seconds.</p>' : ''}`);
  }
  if (L.n === 'chat') return wrap(`${strip}<p class="tag"><b>Contestant chat</b></p><p class="ask">${team(L.i)}: ${esc(CHAT[L.q?.[L.i % L.q.length] ?? 0])}</p>${go2('chatq', 'Different question')}`);
  return wrap(`${strip}<h2 class="call">${{ intro: 'Rolling the intro', cats: esc(catName(catsOf(g.round)[L.i || 0])), round: g.round === 1 && full() ? 'Round one is over' : 'Time for the final', scores: "That's the show!" }[L.n]}</h2>`);
};

/* ---------- Drawing ---------- */
let ack = null;                                            // the last tap from the phone that this screen has dealt with
const publish = () => { if (db && presenting && SHOW.includes(view.n)) { const v = view, doc = { n: v.n, id: v.id || null, stage: v.stage || null, ring: v.ring ?? null, solo: !!v.solo, team: v.team ?? null, up: !!v.up, i: v.i ?? null, k: v.k ?? null, q: v.q || null, step: v.step ?? null, who: v.who || '', med: media(), ms: v.med || '', big: !!v.big, note: finalNote(), un: v.n === 'board' && past.length > 0, p: primary(), ack }, j = JSON.stringify(doc); if (j !== publish.last) { publish.last = j; put('live', { ...doc, by: me, at: Date.now() }); } } else if (db && presenting && view.n === 'setup' && publish.last !== 'off') { publish.last = 'off'; put('live', { n: 'setup', by: me, at: Date.now() }); } };
const roll = (el, from, to, ms = 900) => { if (calm() || from === to) { el.textContent = cash(to); return; } const t0 = performance.now(), step = t => { const k = Math.min(1, (t - t0) / ms), e = 1 - (1 - k) ** 3; el.textContent = cash(k === 1 ? to : Math.round((from + (to - from) * e) / 10) * 10); if (k < 1 && el.isConnected) requestAnimationFrame(step); }; requestAnimationFrame(step); };
const countPods = () => { const g = game(); for (const el of $$('[data-score]')) { const i = +el.dataset.score, now = score(i, g); if (lastScores[i] != null && lastScores[i] !== now) roll(el, lastScores[i], now); lastScores[i] = now; } };
const count = () => { countPods(); const g = game(), f = $('[data-final]'); if (f) roll(f, +f.dataset.from, score(+f.dataset.final, g), 1300); };
const SPOT = 'bach:spot', remind = () => { try { if (SHOW.includes(view.n)) localStorage.setItem(SPOT, JSON.stringify({ at: Date.now(), view: { ...view, keys: undefined, menu: false } })); } catch { /* storage off */ } };
const after = () => { remind(); count(); tune(); publish(); window.Buzz?.show(phoneState()); if (window.Buzz && view.n === 'final') { const now = view.stage + view.k + view.step + JSON.stringify(game().final.in); if (now !== after.last) { after.last = now; setup().teams.forEach((_, i) => sendSheet(i)); } } else after.last = ''; };
function render() {
  document.body.dataset.t = theme().id; document.body.dataset.v = view.n;
  app.innerHTML = V[view.n]();
  Scene.set(['host', 'edit'].includes(view.n) ? '' : theme().id, $('[data-ball]'));
  if (clock.done) clock.paint(true);
  (app.querySelector('[data-focus]') || app.querySelector('[data-main]'))?.focus({ preventScroll: true });
  after();
}
// Small changes redraw only the podiums and the cue, so the clue, the clock and any animation keep going
const patch = () => {
  const f = $('.floor'), card = $('.card'); if (!f || view.n !== 'clue' || view.stage === 'answer') return render();
  f.outerHTML = floor(); card.className = `card ${view.stage} ${view.up ? 'up' : ''}`; const cue = $('.cue'); if (cue) cue.innerHTML = note(view);
  $('[data-main]')?.focus({ preventScroll: true }); after();
};
const go = (n, more = {}) => { app.classList.remove('still', 'sending'); $('#say').textContent = ''; hush(); clock.stop(); Voice.stop(); if (SHOW.includes(n)) paused = null; else if (SHOW.includes(view.n)) paused = view; view = { n, ...more }; if (n !== 'edit' && copying) { copying = null; Move.close(); } if (SHOW.includes(n)) presenting = true; render(); if (!SHOW.includes(n)) scrollTo(0, 0); };
const rescore = () => {
  if (['board', 'scores', 'round'].includes(view.n)) return keep(); if ($('.floor .pods')) { $('.floor').outerHTML = floor(); countPods(); }
  const f = $('[data-final]'); if (f) f.textContent = cash(score(+f.dataset.final)); publish(); window.Buzz?.show(phoneState());
};
const keep = () => {
  const y = scrollY, f = document.activeElement, d = f?.dataset || {}, same = d.act ? `[data-act="${d.act}"]` + ['v', 'id', 'i', 'm'].filter(k => d[k] != null).map(k => `[data-${k}="${CSS.escape(d[k])}"]`).join('') : '';
  app.classList.add('still'); render(); if (same && document.activeElement === document.body) $(same)?.focus({ preventScroll: true }); scrollTo(0, y);
};   // same screen, so its entrance does not play again
// Pick a screen up again: a running clock is not restarted, so the host decides when to move on
const restore = v => {
  go(v.n === 'intro' ? 'cats' : v.n, v.n === 'intro' ? { i: 0 } : { ...v, menu: false, fill: false, hear: false, sure: false, ...(v.n === 'clue' && v.stage !== 'answer' ? { stage: v.solo ? 'ring' : 'open', ring: v.solo ? v.team : null, who: '', by: '', up: true, held: true, over: false, opened: 0, rang: 0, since: 0, med: '', big: false } : v.n === 'clue' ? { med: '', big: false } : v.stage === 'frun' ? { stage: 'fpens', pens: 0 } : v.step === 'hold' ? { step: 'ask' } : {}) });
};
// Hold the screen on during the show, and while guests are joining
let lock = null; const awake = async () => { try { if (navigator.wakeLock && !document.hidden && (!lock || lock.released)) lock = await navigator.wakeLock.request('screen'); } catch { /* not offered here, or the battery is low */ } };
const zoom = from => { const c = $('.card'); if (!c || !from || calm() || !c.animate) return; const r = c.getBoundingClientRect(); c.animate([{ transformOrigin: '0 0', transform: `translate(${from.x - r.x}px,${from.y - r.y}px) scale(${from.w / r.width},${from.h / r.height})` }, { transformOrigin: '0 0', transform: 'none' }], { duration: 460, easing: 'cubic-bezier(.2,.8,.25,1)' }); };

/* ---------- Playing a clue, the way the show does ---------- */
// The lights come on after a random 4 to 10 seconds, so nobody can guess the moment; a long clue is never cut off before it can be read out
const readTime = t => 400 + t.split(/\s+/).length * 360, between = (a, b) => a + Math.random() * (b - a);
const lightsIn = t => { const least = Math.max(4000, readTime(t)); return between(least, Math.max(10000, least + 2000)); };
const openTile = id => {
  const g = game(); if (view.n !== 'board' || !base(id) || g.tiles[id]?.used) return;
  const r = $(`[data-id="${id}"]`)?.getBoundingClientRect(), from = r && { x: r.x, y: r.y, w: r.width, h: r.height };
  past.push({ id, ctl: g.ctl });
  if (g.dd.includes(id)) { Sound.fx('double'); return go('dd', { id, team: g.ctl ?? null }); }
  Sound.fx('pick'); showClue(id, from);
};
const showClue = (id, from) => {
  const g = game(), t = g.tiles[id] = { ...g.tiles[id], used: true }, solo = t.bet != null; save('game', g);
  go('clue', { id, stage: 'read', solo, team: solo ? t.team : undefined }); zoom(from);
  const q = clueOf(id).q, ready = () => { if (view.n === 'clue' && view.id === id && view.stage === 'read') buzzers(true); };
  setup().read ? Voice.say(q).then(() => { if (view.n === 'clue' && view.id === id) soon(ready, solo ? 0 : between(500, 4000)); }) : soon(ready, solo ? readTime(q) : lightsIn(q));
};
const buzzers = auto => {
  hush(); Voice.stop(); view.since = performance.now(); view.auto = auto === true;
  if (view.solo) { view.stage = 'ring'; view.ring = view.team; return patch(); }
  view.stage = 'open'; view.opened = performance.now(); patch(); const s = setup().timer; if (s) clock.start(s, timeUp);
};
const timeUp = () => { view.up = true; Sound.fx('time'); patch(); };
// Phones: collect presses for a moment, so the earliest press wins even if its signal took longer to arrive
let pool = [], picking = 0;
// Too early costs a second, then two, then four on the same clue. Tapping on before the lights starts the wait over, so tapping away never pays; once the lights are on, taps change nothing.
const lockOut = (w, at) => { if (w.on !== view) { w.on = view; w.n = 0; w.until = 0; } if (at >= w.until) w.n++; return w.until = Math.max(w.until, at + [1000, 2000, 4000][Math.min(w.n, 3) - 1]); };
const locked = (w, at) => w.on === view && at < w.until;
// Before the lights, or while another team is answering. Whoever just lost the race gets a second's grace.
const tooSoon = at => view.stage === 'read' || ((view.stage === 'ring' || (view.stage === 'open' && at < (view.opened || 0))) && at > (view.rang || 0) + 1000);
const onPress = (g, at, k) => {
  if (k && (view.n !== 'clue' || k !== view.id + ':' + Object.keys(game().tiles[view.id]?.marks || {}).length)) return;      // meant for an earlier moment
  if (view.n !== 'clue' || view.solo || g.team < 0 || g.team >= setup().teams.length) return;
  if (view.ring === g.team || game().tiles[view.id]?.marks?.[g.team]) return;
  const w = g.wait ??= {};
  if (tooSoon(at)) return { what: 'early', until: lockOut(w, at) };
  if (view.stage !== 'open' || at < (view.opened || 0) || (view.up && !view.held)) return;
  if (locked(w, at)) return { what: 'early', until: w.until };
  pool.push({ g, at }); if (picking) return;
  const id = view.id; picking = setTimeout(() => { picking = 0; const all = pool.sort((a, b) => a.at - b.at); pool = []; if (view.id === id && view.stage === 'open') ringIn(all[0].g.team, all[0].g); }, Buzz.slack());
};
const phoneState = () => {
  const v = view, s = setup(), g = game(), clue = v.n === 'clue', t = clue ? g.tiles[v.id] || {} : {}, m = t.marks || {}, c = clue ? base(v.id) : null, won = Object.keys(m).find(k => m[k] > 0);
  return { v: clue ? v.stage : v.n, theme: s.theme, teams: s.teams, on: s.teams.map((_, i) => Buzz.team(i).filter(p => !p.away).map(p => p.name).slice(0, 8)), sc: s.teams.map((_, i) => score(i, g)), pick: g.ctl, out: Object.keys(m).filter(k => m[k] < 0).map(Number), won: won == null ? null : +won, ring: v.ring ?? null, who: v.who || '', by: v.by || '',
    solo: clue ? v.solo ? v.team : null : v.n === 'dd' ? v.team ?? null : null, live: clue && v.stage === 'open' && (!v.up || !!v.held), cat: c ? catName(c.cat) : '', val: c ? t.bet ?? c.value : 0, k: clue ? v.id + ':' + Object.keys(m).length : '',
    ...(v.n === 'final' ? { st: v.stage, fcat: clueOf('final').name, fq: v.stage === 'fcat' ? '' : clueOf('final').q, ends: v.stage === 'frun' && clock.done ? clock.until : 0, rv: v.stage === 'freveal' ? g.final.order?.[v.k] ?? null : null } : {}) };
};
const ringIn = (i, g) => {
  if (view.n !== 'clue' || !['read', 'open'].includes(view.stage) || view.solo || i >= setup().teams.length || game().tiles[view.id]?.marks?.[i]) return;
  hush(); Voice.stop(); clock.hold(); Sound.duck(true);
  view.stage = 'ring'; view.ring = i; view.rang = performance.now(); view.who = g?.name || ''; view.by = g?.id || ''; view.over = false; Sound.fx('ring'); patch();
  const s = setup().answer; if (s) soon(() => { view.over = true; Sound.fx('time'); patch(); }, s * 1000);
};
const judge = ok => {
  if (view.n !== 'clue' || view.stage !== 'ring') return;
  hush(); const g = game(), t = g.tiles[view.id], i = view.ring; (t.marks ??= {})[i] = ok ? 1 : -1; if (ok) g.ctl = i; save('game', g);
  if (ok) { reveal(); Sound.fx('right'); if (view.solo) soon(() => Sound.fx('clap', .8), 300); return; }
  Sound.fx('wrong'); view.ring = null; view.who = view.by = ''; view.over = false;
  if (view.solo || setup().teams.every((_, n) => t.marks[n])) { view.up = true; view.stage = 'open'; clock.stop(); patch(); return soon(reveal, 1300); }
  view.stage = 'open'; view.opened = performance.now(); Sound.duck(false); patch();
  if (setup().timer && !view.up) clock.done ? clock.run(5000) : clock.start(setup().timer, timeUp);
};
const reveal = () => { hush(); clock.stop(); Voice.stop(); view.stage = 'answer'; view.ring = null; view.since = performance.now(); view.auto = false; if (media() === 'video') { const v = view; v.med = 'soon'; soon(() => { if (view === v && v.med === 'soon') A.media({ m: 'play' }); }, 700); } render(); };
const back = () => {
  const g = game(), mine = inRound(g.round), done = mine.filter(c => g.tiles[c.id]?.used).length;
  if (done === mine.length) return go('round');
  if (setup().chat && !g.chat && g.round === 1 && done >= 15) { g.chat = 1; save('game', g); return go('chat', { i: 0, q: shuffle([...CHAT.keys()]) }); }
  go('board');
};
const showCats = () => { go('cats', { i: 0 }); Sound.fx('cat'); };
const intro = () => {
  go('intro', { step: 0 }); const s = setup(), n = s.teams.length, words = ["From Malvern, Ohio, this is Batch, Pardy!", ...s.teams.map((t, i) => (i ? '' : "Let's meet tonight's contestants. ") + t + '.'), 'And the stars of the show: Cat, and Zach!'];
  const beat = k => {
    if (view.n !== 'intro') return; view.step = k; $('.intro').dataset.step = k; $('.intro').classList.toggle('done', k > n); for (const p of $$('.intro [data-at]')) p.classList.toggle('on', +p.dataset.at <= k); if (k > n) $('.ctl [data-main]').textContent = primary()[1]; publish();
    Promise.all([s.voice ? Voice.say(words[k]) : 0, new Promise(ok => soon(ok, k ? 1700 : 4300))]).then(() => { if (view.n === 'intro' && view.step === k && k <= n) beat(k + 1); });
  };
  beat(0);
};
// The final round
const plays = g => { const t = setup().teams.map((_, i) => i), able = t.filter(i => plain(i, g) > 0 || g.final.in[i]); return able.length ? able : t; };
const finalists = g => plays(g).sort((a, b) => plain(a, g) - plain(b, g));
const most = (i, g) => { const had = plain(i, g); return had > 0 ? had : top(1); };

/* ---------- The final on phones: one captain per team writes, their teammates watch, nobody else sees a thing until the reveal ---------- */
const sheetOf = (i, g) => g.final.sheets[i] || {}, onPhones = i => !!window.Buzz && Buzz.team(i).some(p => !p.away);
const sendSheet = (i, g = game(), only) => {
  const s = sheetOf(i, g), cap = s.cap && Buzz.guests.get(s.cap), m = { t: 'sheet', team: i, cap: s.cap || '', capName: s.name || '', gone: !!s.cap && (!cap || cap.away || cap.team !== i), bet: s.bet ?? null, locked: !!s.locked, text: s.text || '', can: plays(g).includes(i), max: most(i, g) };
  for (const p of Buzz.team(i)) if (!only || p.id === only) Buzz.to(p.id, m);
};
const onPaper = (p, m) => {
  const g = game(), i = p.team; if (view.n !== 'final' || view.stage === 'freveal' || !plays(g).includes(i)) return; const s = g.final.sheets[i] ??= {};
  if (m.t === 'cap') { s.cap = p.id; s.name = p.name; }
  if (m.t === 'sheet') {
    if (s.cap !== p.id || (s.from === p.id && m.n <= s.n)) return; s.from = p.id; s.n = m.n;      // only the captain writes, and only the latest version counts
    if (m.f === 'bet' && view.stage === 'fcat') { const v = Math.round(+m.v); s.bet = m.v === '' || m.v == null || !Number.isFinite(v) ? null : Math.min(most(i, g), Math.max(0, v)); s.locked = !!m.lock && s.bet != null; }
    else if (m.f === 'text' && (view.stage === 'frun' || (view.stage === 'fpens' && view.pens && performance.now() - view.pens < 2500))) s.text = String(m.v ?? '').slice(0, 90);
    else return;
  }
  save('game', g); sendSheet(i, g); const f = $('.floor'); if (f) f.outerHTML = floor(); publish();
};
const tagOf = (i, g) => {                                  // what the podiums say about each team, never what they wrote
  if (view.n !== 'final' || view.stage === 'freveal' || !phones()) return ''; const s = sheetOf(i, g); if (!plays(g).includes(i)) return 'Sitting out'; if (!s.cap && !onPhones(i)) return 'On paper';
  return view.stage === 'fcat' ? s.locked ? 'Bet is in' : 'Betting...' : view.stage === 'frun' ? s.text ? 'Writing...' : 'Thinking...' : view.stage === 'fpens' ? s.text ? 'Answer is in' : 'No answer' : '';
};
const undecided = g => view.n === 'final' && view.stage === 'fcat' && window.Buzz ? plays(g).filter(i => onPhones(i) && !sheetOf(i, g).locked) : [];
const finalNote = () => { if (view.n !== 'final' || !phones()) return ''; const g = game(), late = undecided(g), t = setup().teams; return view.stage === 'fcat' ? late.length ? 'Still betting: ' + late.map(i => t[i]).join(', ') : 'Every bet is in.' : ''; };
const runFinal = () => { view.stage = 'frun'; render(); clock.start(30, () => { view.stage = 'fpens'; view.pens = performance.now(); if (!setup().music) Sound.fx('time'); render(); }); window.Buzz?.show(phoneState()); };

const settle = bet => { const g = game(), i = g.final.order[view.k]; g.final.bets[i] = Math.min(most(i, g), Math.max(0, Math.round(+bet || 0))); save('game', g); view.step = 'done'; lastScores[i] = plain(i, g); render(); if (g.final.marks[i] > 0) Sound.fx('clap'); };
const hearOff = () => { view.hear = ''; if (!typing()) return keep(); tune(); const b = $('.hear'); if (b) { b.setAttribute('aria-pressed', 'false'); b.innerHTML = svg('play') + 'Hear the music'; } for (const x of $$('[data-act=listen]')) { x.setAttribute('aria-pressed', 'false'); $('svg', x).outerHTML = svg('play'); } };
// Play a moment of the chosen music on the start screen; picking the same one again stops it
const listen = (kind, ms) => { hush(); view.hear = kind; if (kind && !setup().music) tweak({ music: true }); if (kind) soon(hearOff, ms); keep(); };
const useSound = () => { const s = setup(); Sound.set({ theme: s.theme, pack: s.pack, kit: s.kit, fx: s.sound }); };

const A = {
  // Start screen
  theme: d => { const s = setup(); tweak({ theme: d.id }); useSound(); if (s.music && ['theme', 'own'].includes(s.pack)) listen('open', 9000); else keep(); },
  hear: () => listen(view.hear ? '' : 'open', 24000),
  pack: d => { tweak({ pack: d.v }); useSound(); listen('open', 9000); },
  listen: d => listen(view.hear === d.v ? '' : d.v, 70000),
  kit: d => {                                              // picking a set plays a little of it
    tweak(d.v === 'off' ? { sound: false } : { sound: true, kit: d.v }); useSound(); listen('');
    if (d.v !== 'off') (d.v === 'quiet' ? ['time', 'double'] : ['ring', 'right', 'wrong']).forEach((n, i) => soon(() => Sound.fx(n), 60 + i * 1250));
  },
  noise: d => { if (view.hear) listen(''); hush(); Sound.fx(d.v); },
  disown: async d => { await Sound.dropOwn(d.v); noteTune(d.v); listen(''); say("Removed. The theme's tune plays there again."); },
  sounds: () => { go('setup', { sounds: true }); $('#sounds')?.scrollIntoView({ block: 'nearest' }); },
  len: d => { paused = null; tweak({ len: d.v }); const g = game(); if (started(g)) { hide(g); save('game', g); } keep(); },
  timer: d => { tweak({ timer: +d.v }); keep(); }, secs: d => { tweak({ answer: +d.v }); keep(); },
  tunes: d => { tweak(d.v === 'off' ? { music: false } : { music: true, bed: d.v }); listen(d.v === 'off' ? '' : d.v === 'final' ? 'think' : 'bed', 6000); },
  speak: d => { tweak({ voice: d.v !== 'off', read: d.v === 'all' }); keep(); if (d.v !== 'off') Voice.say(d.v === 'all' ? "I'll read the clues, too." : 'This is Batch, Pardy!'); },
  chatty: d => { tweak({ chat: d.v === 'true' }); keep(); },
  add: () => { const s = setup(); s.teams = [...s.teams, 'Team ' + (s.teams.length + 1)]; tweak({ teams: s.teams }); keep(); $('#team-' + (s.teams.length - 1))?.select(); },
  drop: d => {
    const s = setup(), g = game(), i = +d.i, shift = o => Object.fromEntries(Object.entries(o || {}).filter(([k]) => +k !== i).map(([k, v]) => [+k > i ? k - 1 : +k, v]));
    g.adj.splice(i, 1); g.final = { ...g.final, bets: shift(g.final.bets), marks: shift(g.final.marks), in: shift(g.final.in), sheets: shift(g.final.sheets), order: undefined };
    for (const t of Object.values(g.tiles)) { t.marks = shift(t.marks); if (t.team > i) t.team--; else if (t.team === i) delete t.team; }
    if (g.ctl === i) g.ctl = null; else if (g.ctl > i) g.ctl--;
    window.Buzz?.dropTeam(i); tweak({ teams: s.teams.filter((_, n) => n !== i) }); save('game', g); lastScores = []; past.length = 0; paused = null; keep();
  },
  start: () => {
    if (started() && !view.sure && view.n === 'setup') { view.sure = true; return keep(); }
    const g = { round: 1, tiles: {}, adj: [], final: { bets: {}, marks: {}, in: {} }, ctl: Math.floor(Math.random() * setup().teams.length) }; hide(g); save('game', g); past.length = 0; paused = null; lastScores = []; useSound(); awake(); intro();
  },
  resume: () => { const g = game(); if (!g.dd.length) { hide(g); save('game', g); } useSound(); awake(); lastScores = []; paused ? restore(paused) : go('board'); },
  big: () => A.media({ m: 'big' }),
  hfix: () => { view.fix = !view.fix; for (const k in draft) if (k.startsWith('h-set-')) delete draft[k]; keep(); },
  hsign: d => { const e = $('#h-set-' + d.i), v = e.value.trim() || e.placeholder; e.value = draft[e.id] = /^[-−]/.test(v) ? v.slice(1) : '-' + v; e.focus(); },
  hset: d => { const e = $('#h-set-' + d.i), v = +e.value.replace('−', '-').replace(/[$,\s]/g, ''); if (!e.value.trim() || !Number.isFinite(v)) { e.focus(); return say('Type the new score first.'); } delete draft[e.id]; e.value = ''; e.blur(); send('setscore', { i: d.i, v }); },
  join: () => { awake(); go('join'); }, newcode: () => { if (!view.sure) { view.sure = true; return say('This disconnects every phone. Tap again for a new code.'); } view.sure = false; Buzz.newCode(); keep(); },
  setup: () => go('setup'), how: () => go('how'), edit: () => go('edit'), host: () => go('host'), back: () => go('board'),
  // Moving the show along
  next: () => {
    const v = view, g = game();
    if (v.n === 'intro') return showCats();
    if (v.n === 'cats') { if (v.i < 5) { v.i++; $('.reel').style.setProperty('--i', v.i); $$('.mon')[v.i].classList.add('on'); $$('.dots i')[v.i]?.classList.add('on'); $('.ctl [data-main]').textContent = primary()[1]; Sound.fx('cat', .8); return publish(); } go('board', { fill: true }); Sound.fx('fill', .8); return; }
    if (v.n === 'board') return go('round');
    if (v.n === 'dd') return A.ddgo({});
    if (v.n === 'clue') { if (v.stage === 'read') return buzzers(); if (performance.now() - (v.since || 0) < (v.auto ? 1000 : 450)) return; return v.stage === 'open' ? reveal() : v.stage === 'answer' ? media() === 'video' && !v.med && !v.again ? A.media({ m: 'play' }) : back() : undefined; }
    if (v.n === 'chat') { if (v.i < setup().teams.length - 1) { v.i++; return render(); } return go('board'); }
    if (v.n === 'round') return g.round === 1 && full() ? A.round2() : A.final();
    if (v.n === 'final') {
      if (v.stage === 'fcat') { const late = undecided(g); if (late.length && !v.sure) { v.sure = true; keep(); return say(`${late.map(i => setup().teams[i]).join(' and ')} ${late.length > 1 ? 'are' : 'is'} still betting. Press again to go on.`); } Sound.fx('cat'); return go('final', { stage: 'fclue' }); }
      if (v.stage === 'fclue') return runFinal();
      if (v.stage === 'fpens') { g.final.order = finalists(g); g.final.marks = {}; g.final.bets = {}; save('game', g); return go('final', { stage: 'freveal', k: 0, step: 'ask' }); }
      if (v.stage === 'freveal' && v.step === 'done') { if (v.k < g.final.order.length - 1) return go('final', { stage: 'freveal', k: v.k + 1, step: 'ask', shown: v.shown }); go('scores'); Sound.fx('cheer'); }
    }
  },
  round2: () => { const g = game(); g.round = 2; g.ctl = trailing(g); if (!g.dd.some(id => base(id)?.cat.round === 2)) hide(g); save('game', g); past.length = 0; showCats(); },
  final: () => { const g = game(); if (['marks', 'bets', 'sheets'].some(k => Object.keys(g.final[k]).length)) { g.final.marks = {}; g.final.bets = {}; g.final.sheets = {}; save('game', g); lastScores = []; } go('final', { stage: 'fcat' }); Sound.fx('cat'); },
  // Board
  open: d => openTile(d.id),
  reopen: d => view.n === 'board' && game().tiles[d.id]?.used && go('clue', { id: d.id, stage: 'answer', again: true, solo: game().tiles[d.id].bet != null, team: game().tiles[d.id].team }),
  control: d => { const g = game(); g.ctl = +d.i; save('game', g); keep(); },
  fix: () => { view.fix = !view.fix; view.menu = false; keep(); },
  adj: d => { const g = game(); for (let n = 0; n <= +d.i; n++) g.adj[n] ??= 0; g.adj[d.i] += Math.round(+d.m) || 0; save('game', g); rescore(); },
  setscore: d => { const g = game(), i = +d.i, v = Math.round(+d.v); if (!Number.isFinite(v) || !(i >= 0 && i < setup().teams.length)) return; for (let n = 0; n <= i; n++) g.adj[n] ??= 0; g.adj[i] += Math.max(-1e6, Math.min(1e6, v)) - score(i, g); save('game', g); rescore(); },
  undo: () => {                                            // takes back one clue: this one, or the last one from the board
    const id = view.id || past.at(-1)?.id; if (!id) return;
    const g = game(), k = past.findIndex(p => p.id === id), was = past[k];
    delete g.tiles[id]; if (was && !view.again) g.ctl = was.ctl; if (k >= 0) past.splice(k, 1);
    save('game', g); go('board'); say('Done. That tile is back on the board.');
  },
  check: () => { view.check = !view.check; keep(); },
  hostcode: () => { view.show = true; keep(); },
  chat: () => go('chat', { i: 0, q: shuffle([...CHAT.keys()]) }),
  chatq: () => { view.q = [...view.q.slice(1), view.q[0]]; render(); },
  // Daily Double
  ddteam: d => { view.team = +d.i; view.bet = undefined; keep(); $('#ddbet')?.select(); },
  ddset: d => { $('#ddbet').value = d.bet; $('.ctl [data-main]')?.focus(); },
  ddgo: d => { if (view.n !== 'dd' || view.team == null) return; const g = game(), max = Math.max(top(g.round), score(view.team, g)), n = Math.round(+(d.bet || $('#ddbet')?.value) || 0); g.tiles[view.id] = { used: true, team: view.team, bet: Math.min(max, Math.max(5, n)), marks: {} }; g.ctl = view.team; save('game', g); showClue(view.id); },
  // Clue
  ring: d => ringIn(+d.i), right: () => judge(true), wrong: () => judge(false),
  mark: d => { if (view.n !== 'clue' || view.stage !== 'answer') return; const g = game(), t = g.tiles[view.id], m = +d.m, on = (t.marks ??= {})[d.i] !== m; if (on) t.marks[d.i] = m; else delete t.marks[d.i]; if (on && m > 0) g.ctl = +d.i; save('game', g); if (on) Sound.fx(m > 0 ? 'right' : 'wrong'); const f = $('.floor'); f.outerHTML = floor(); after(); },
  // m: play, toggle and again for a video; big for either
  media: d => {
    const e = $('#clip'), kind = media(), v = view; if (!e || !kind) return; const show = () => { $('.card')?.classList.toggle('whole', !!v.big); const f = $('.floor'); if (f) f.outerHTML = floor(); $('[data-main]')?.focus({ preventScroll: true }); publish(); }, set = s => { if (view !== v || v.med === s) return; v.med = s; show(); };
    if (d.m === 'big') { v.big = !v.big; v.menu = false; return show(); } if (kind === 'photo') return;
    e.onended = () => set('done'); e.onpause = () => { if (!e.ended) set('paused'); }; e.onplay = () => set('playing'); if (d.m === 'again') e.currentTime = 0; Voice.stop(); Sound.stop();
    if (d.m === 'toggle' && !e.paused) e.pause(); else e.play().catch(err => { if (err.name !== 'AbortError') { set('paused'); say('Click the video on the laptop to start it.'); } });
  },
  // Final round
  flet: d => { const g = game(); g.final.in[d.i] = true; save('game', g); keep(); },
  fshow: () => { view.shown = true; keep(); },
  fjudge: d => {
    if (view.stage !== 'freveal' || view.step === 'hold') return; const g = game(), i = g.final.order[view.k], bet = sheetOf(i, g).bet; g.final.marks[i] = +d.m; delete g.final.bets[i]; save('game', g); view.step = bet == null ? 'bet' : 'hold'; draft['h-fbet'] = ''; Sound.fx(+d.m > 0 ? 'right' : 'wrong', .8); render(); $('#fbet')?.focus();
    if (bet != null) { const v = view; soon(() => { if (view === v && v.step === 'hold') settle(bet); }, 1800); }        // the bet came from their phone: a beat of suspense, then the score
  },
  fall: d => { $('#fbet').value = d.bet; },
  fbet: d => { if (view.step === 'bet') settle(d.bet ?? $('#fbet')?.value); },
  fredo: () => { if (view.stage !== 'freveal' || view.step !== 'done') return; const g = game(), i = g.final.order[view.k]; delete g.final.marks[i]; delete g.final.bets[i]; save('game', g); view.step = 'ask'; lastScores = []; render(); },
  // Everywhere
  menu: () => { view.menu = !view.menu; $('.ctl').outerHTML = cluster(); if (view.menu) $('.menu button')?.focus(); },
  music: () => {
    const on = !setup().music; tweak({ music: on }); if (!on) Sound.stop();
    for (const b of $$('[data-act=music]')) b.outerHTML = musicBtn();
    tune(); if (on && !Sound.now) { Sound.play('bed', { level: .8 }); say('Music is on. It plays while teams think.'); soon(() => tune(), 5000); }   // a taste, so it is clear that it works
  },
  full: () => { const e = document.documentElement; (document.fullscreenElement ? document.exitFullscreen() : e.requestFullscreen ? e.requestFullscreen() : Promise.reject(new Error('no'))).catch(() => say("Full screen isn't available here. Try Control-Command-F.")); },
  // Editor
  saveall: async () => {
    say('Packing everything...', 60000);
    try {
      const { file, list, lost } = await Backup.pack(everything()), a = document.createElement('a'), d = new Date(), two = n => String(n).padStart(2, '0'); a.href = URL.createObjectURL(file); a.download = `Bach-Pardy ${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}${two(d.getMinutes())}.bachpardy`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 600000);
      try { localStorage.setItem('bz:saved', Date.now()); } catch { /* storage off */ } view.asfile = true; keep(); say(`Saved to your Downloads folder: ${inside({ list, docs: everything() })}, ${Math.max(1, Math.round(file.size / 1e6))} MB.${lost ? ` ${some(lost, 'photo or video', 'photos or videos')} could not be found and ${lost === 1 ? 'is' : 'are'} not in it.` : ''}`, 9000);
    } catch (err) { console.warn(err); say("That didn't work. Free up some space on this computer and try again.", 7000); }
  },
  loadno: () => { view.load = null; keep(); },
  loadgo: async () => {
    const m = view.load; if (!m || view.busy) return; view.busy = true; const v = view;
    try {
      await Backup.unpack(m, (i, n) => say(`Loading ${i} of ${n}. Keep this page open...`, 120000)); takeIn(m); for (const x of m.list) if (x.kind === 'music') noteTune(x.slot, x.name);
      try { localStorage.setItem('bz:saved', Date.now()); } catch { /* storage off */ } v.load = null; if (view.n === 'edit') keep(); say(`Done. ${inside(m)} loaded.`, 6000);
    } catch (err) { console.warn(err); say(noRoom(err) ? 'There is not enough room on this computer for those videos. Nothing was changed.' : "That didn't work. Nothing was changed.", 8000); } finally { v.busy = false; }
  },
  cloudset: () => { view.cloud = !view.cloud; view.cloudErr = ''; keep(); $('#cloudkey')?.focus(); },
  cloudgo: async () => {
    const v = view, k = $('#cloudkey')?.value || ''; if (v.busy) return; v.busy = true; v.cloudErr = ''; keep();
    try { await Cloud.connect(k); v.cloud = false; for (const o of await Sound.ownFiles()) if (!Cloud.hasTune(o.kind)) noteTune(o.kind, o.name); say('Connected. Saving everything now.', 5000); } catch (err) { v.cloudErr = err.message; } v.busy = false; if (view === v) { keep(); if (v.cloudErr) $('#cloudkey')?.focus(); }
  },
  cloudlink: () => { view.link = !view.link; keep(); },
  cloudcopy: async () => { try { await navigator.clipboard.writeText(Cloud.link()); say('Copied. Open it once on your other device.', 5000); } catch { say("Couldn't copy it. Scan the code instead."); } },
  cloudoff: () => { if (!view.sureoff) { view.sureoff = true; keep(); const v = view; setTimeout(() => { if (view === v && v.sureoff) { v.sureoff = false; if (!typing()) keep(); } }, 4000); return; } view.sureoff = false; Cloud.off(); keep(); say('Turned off here. This device keeps its copy.', 5000); },
  copyout: async () => {
    const c = copying = { way: 'out', code: '', text: 'Getting a code...' }; keep(); awake();
    const code = await Move.give(() => { const docs = everything(); return { docs, ts: Object.fromEntries(Object.keys(docs).map(k => [k, mem[k].t])) }; }, e => { if (copying !== c) return; if (e.s === 'done') { c.done = true; c.part = null; c.text = e.missing ? 'The clues are across, but some photos or videos are not. See the other computer.' : "Done. It's all on the other computer."; if (!typing()) return keep(); } else { c.done = false; if (e.s === 'files') c.part = e; c.text = e.s === 'files' ? `Copying photos and videos: ${share(e)}. Keep both computers open.` : 'Found the other computer. Copying...'; } copySay(); }).catch(err => { console.warn(err); return null; });
    if (copying !== c) return; if (!code) { copying = null; keep(); return say("That didn't work. Check the internet, then try again."); } c.code = code; c.text = 'Waiting for the other computer...'; keep();
  },
  copyin: () => { copying = { way: 'in', code: '', text: '' }; if (view.n === 'edit') keep(); else go('edit'); $('#copycode')?.focus(); },
  copygo: async () => {
    const c = copying; if (c?.way !== 'in' || c.busy) return; const code = Move.clean(c.code); if (code.length !== 6) { c.text = 'The code has six letters.'; return copySay(); }
    c.busy = true; c.done = false; c.part = null; c.text = 'Looking for the other computer...'; keep(); awake();
    try {
      const { m, missing } = await Move.take(code, e => { if (copying !== c) return; c.part = e; c.text = `Copying photos and videos: ${share(e)}. Keep both computers open.`; copySay(); });
      await Backup.unpack(m); for (const x of m.list) if (x.kind === 'music') noteTune(x.slot, x.name); const { newer, stayed } = takeIn(m); c.done = !missing; c.text = `${missing ? 'Almost.' : 'Done.'} Copied ${inside(m)}.${newer ? ` ${some(newer, 'clue was', 'clues were')} newer here, so ${newer === 1 ? 'it' : 'they'} stayed.` : ''}${stayed ? ' You have a game going here, so its teams and scores stayed.' : ''}${missing ? ` ${some(missing, 'photo or video', 'photos or videos')} didn't make it, because the computers couldn't connect directly. Put both on the same Wi-Fi, then press Get it once more.` : ''}`; await Move.done(missing);
    } catch (err) { if (err.stopped) return; console.warn(err); Move.close(); c.text = err.message === 'nobody' ? "Couldn't find that code. Check the letters, and that the other computer still shows them." : noRoom(err) ? 'There is not enough room on this computer for those videos.' : "That didn't work. Try again."; }
    c.busy = false; c.part = null; if (copying === c && view.n === 'edit') keep();
  },
  copystop: () => { copying = null; Move.close(); keep(); },
  copyall: async () => {
    const out = {}; for (const c of [...all, { id: 'final' }]) { const v = read('c-' + c.id); if (v) { const { p, k, ...rest } = v; out['c-' + c.id] = rest; } } for (const c of CATS) { const v = read('n-' + c.id); if (v) out['n-' + c.id] = v; }
    const text = 'BACHPARDY ' + JSON.stringify({ v: 1, docs: out, teams: setup().teams });
    try { await navigator.clipboard.writeText(text); say('Copied. Open the other copy, come to this page there, and paste.'); } catch { view.text = text; keep(); $('#move')?.select(); say('Copy the selected text.'); }
  },
  tab: d => go('edit', { tab: d.id }),
  nopic: d => { save('c-' + d.id, { ...(read('c-' + d.id) || {}), p: '', k: '' }); keep(); },
  reset: d => { const b = base(d.id); save('c-' + d.id, { q: b.q, a: b.a, p: '', k: '', ...(d.id === 'final' ? { name: b.name } : {}) }); keep(); say('Back to the original clue'); }
};
const REMOTE = ['next', 'open', 'ring', 'right', 'wrong', 'undo', 'ddteam', 'ddgo', 'fjudge', 'fbet', 'fredo', 'chatq', 'adj', 'setscore', 'mark', 'reopen', 'media'];

// Find out now, not at the party, whether this browser can show the video
const canPlay = f => new Promise((ok, no) => {
  const v = document.createElement('video'), url = URL.createObjectURL(f), bad = () => { clearTimeout(t); URL.revokeObjectURL(url); no(new Error("This browser can't play that video. Save it as an MP4 and try again.")); }, t = setTimeout(bad, 20000);
  v.muted = true; v.preload = 'auto'; v.onerror = bad; v.onloadeddata = () => { if (!v.videoWidth) return bad(); clearTimeout(t); URL.revokeObjectURL(url); ok(); }; v.src = url;
});
const moveIn = text => {
  const at = text.indexOf('{'); if (!/^\s*BACHPARDY/.test(text) || at < 0) return; let m; try { m = JSON.parse(text.slice(at)); } catch { return; }
  const str = x => typeof x === 'string' ? x.slice(0, 600) : undefined; let n = 0;
  for (const [k, v] of Object.entries(m.docs || {})) {
    const id = k.slice(2); if (!v || typeof v !== 'object') continue;
    if (k.startsWith('c-') && base(id)) { const o = { ...(read(k) || {}) }; for (const f of ['q', 'a', 'name']) if (str(v[f]) !== undefined) o[f] = str(v[f]); save(k, o); n++; } else if (k.startsWith('n-') && CATS.some(c => c.id === id) && str(v.name)) { save(k, { name: str(v.name).slice(0, 28) }); n++; }
  }
  if (Array.isArray(m.teams) && !started() && m.teams.length >= 2 && m.teams.length <= 6 && m.teams.every(str)) tweak({ teams: m.teams.map(t => t.slice(0, 24)) });
  keep(); say(n ? `Done. ${n} ${n === 1 ? 'change' : 'changes'} brought in.` : 'Nothing to bring in: that copy has no changes yet.');
};
app.addEventListener('click', e => {
  const s = e.target.closest('[data-send]'), b = e.target.closest('[data-act]');
  if (s?.dataset.send === 'reopen' || s?.dataset.send === 'undo') view.fix = false;
  if (s && !s.disabled) { const d = { ...s.dataset }; if (d.from) { d.bet = $('#' + d.from).value; delete draft[d.from]; } delete d.send; delete d.from; return send(s.dataset.send, d); }
  if (view.menu && !e.target.closest('.ctl')) { view.menu = false; const c = $('.ctl'); if (c) c.outerHTML = cluster(); }
  if (b && !b.disabled) A[b.dataset.act](b.dataset);
});
app.addEventListener('focusout', () => setTimeout(() => { if (view.n === 'host' && view.stale && !typing()) { view.stale = false; render(); } }, 450));
app.addEventListener('toggle', e => { const d = e.target; if (d.matches?.('.edit details[id]')) { view[d.id] = d.open; return; } if (!d.matches?.('.setup details')) return; const was = view[d.id]; view[d.id] = d.open; if (d.open && !was) d.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' }); }, true);
app.addEventListener('input', e => {
  const d = e.target.dataset, v = e.target.value;
  if (d.team != null) { const s = setup(); tweak({ teams: s.teams.map((t, i) => i === +d.team ? v : t) }); }
  if (d.name) save('n-' + d.name, { name: v });
  if (e.target.id === 'move' && !view.text) return moveIn(v);
  if (d.clue) save('c-' + d.clue, { ...(read('c-' + d.clue) || {}), [d.f]: v });
  if (e.target.id === 'ddbet' || e.target.id === 'fbet') view.bet = v;
  if (e.target.id === 'copycode' && copying) { copying.code = e.target.value = Move.clean(v); }
  if (e.target.id.startsWith('h-')) draft[e.target.id] = v;
});
app.addEventListener('change', async e => {
  const d = e.target.dataset;
  if (d.team != null && !e.target.value.trim()) { e.target.value = 'Team ' + (+d.team + 1); e.target.dispatchEvent(new Event('input', { bubbles: true })); }
  const f = (d.photo || d.own || d.load) && e.target.files[0]; if (!f) return;
  if (d.load) { try { view.load = await Backup.look(f); keep(); } catch (err) { console.warn(err); e.target.value = ''; say(err.message, 7000); } return; }
  if (d.own) {
    try { const kept = await Sound.keepOwn(d.own, f); noteTune(d.own, f.name); useSound(); say(kept ? 'Got it. Playing your file.' : "Playing your file. This browser can't keep it, so choose it again next time."); listen(d.own, 9000); } catch { keep(); say("That file doesn't play here. Try an MP3."); }
    return;
  }
  const video = /^video\//.test(f.type) || /\.(mov|mp4|m4v|webm)$/i.test(f.name), id = 'c-' + d.photo, put = async (blob, k) => { const up = await assets.upload(blob); save(id, { ...(read(id) || {}), p: up.id, k }); if (view.n === 'edit') keep(); };
  e.target.disabled = true; clearTimeout(sayId); $('#say').textContent = video ? 'Adding the video. Keep this page open...' : 'Adding the photo...';
  try {
    if (video) {
      if (f.size > 500e6) throw new Error('That video is over 500 MB. Trim it to the best part and try again.');
      await canPlay(f); await put(f, 'video'); return say('Video added. It plays by itself when the answer comes up.');
    }
    let im; try { im = await createImageBitmap(f); } catch { im = await createImageBitmap(await window.fromHeic(f)); }      // iPhone photos need converting first
    const k = Math.min(1, 1800 / Math.max(im.width, im.height)), cv = document.createElement('canvas'); cv.width = im.width * k; cv.height = im.height * k; cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
    await put(await new Promise(r => cv.toBlob(r, 'image/jpeg', .87)), ''); say('Photo added');
  } catch (err) { console.warn(err); e.target.disabled = false; e.target.value = ''; say(/quota/i.test(err?.name + err?.message) ? 'There is no room left for that. Remove another video, or trim this one.' : video ? err?.message || "That video didn't work. Try an MP4." : "That photo didn't work. Try a JPG or PNG.", 7000); }
});
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const field = /INPUT|TEXTAREA/.test(e.target.tagName), k = e.key.toLowerCase();
  if (field) { if (e.key === 'Enter' && e.target.id === 'copycode') A.copygo(); if (e.key === 'Enter' && e.target.id === 'cloudkey') A.cloudgo(); if (e.key === 'Enter' && e.target.id === 'ddbet') A.next(); if (e.key === 'Enter' && e.target.id === 'fbet') A.fbet({}); return; }
  if (view.n === 'host' || e.repeat) return;
  if (k === 'escape') { if (view.menu) return A.menu(); if (['how', 'edit'].includes(view.n)) return go('setup'); return; }
  if (k === 'p' && media()) return A.media({ m: media() === 'photo' ? 'big' : 'toggle' });
  if (k === 'b' && media()) return A.media({ m: 'big' });
  if (k === 'm') return A.music(); if (k === 'f' && SHOW.includes(view.n)) return A.full();
  if (!SHOW.includes(view.n)) return;
  // Number keys are the players' buzzers, so ringing in before the lights is locked out, like on TV. The host's click always counts.
  if (/^[1-6]$/.test(k) && view.n === 'clue') {
    const i = k - 1, at = performance.now(), w = (view.keys ??= {})[i] ??= {}; if (view.solo || i >= setup().teams.length || view.ring === i || game().tiles[view.id]?.marks?.[i]) return;
    const soon = tooSoon(at); if (soon) lockOut(w, at);
    if (soon || locked(w, at)) { const p = $$('.pod')[i]; if (p) { p.classList.remove('early'); void p.offsetWidth; p.classList.add('early'); } return; }
    return ringIn(i);
  }
  if (view.stage === 'ring' && view.n === 'clue') { if (k === 'y' || k === 'arrowright') return judge(true); if (k === 'n' || k === 'arrowleft') return judge(false); }
  if (k === ' ' || k === 'enter') { const b = e.target.closest?.('button'); if (b && !b.matches('[data-main]')) return; e.preventDefault(); if (primary()) A.next(); }
});
const stayOn = () => { if (['join', 'host'].includes(view.n) || (presenting && SHOW.includes(view.n))) awake(); };
document.addEventListener('visibilitychange', stayOn); document.addEventListener('pointerdown', stayOn); setInterval(stayOn, 30000);
// The pointer hides itself when it is not being used, so it does not sit on the TV
let idle; const moved = () => { document.body.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => { if (SHOW.includes(view.n) || view.n === 'join') document.body.classList.add('idle'); }, 2500); };
for (const n of ['pointermove', 'pointerdown']) document.addEventListener(n, moved);

/* ---------- Start ---------- */
Sound.onblock(b => { $('#blocked').hidden = !b; });
Sound.onend = () => { if (view.n === 'setup' && view.hear) hearOff(); };
Sound.onfail = () => { if (view.hear) hearOff(); say("The music didn't load. Check the Wi-Fi, then try again."); };
if (innerWidth > 700) useSound(); else Sound.set({ fx: setup().sound, kit: setup().kit, pack: setup().pack, theme: setup().theme, quietly: true });   // a phone is usually the host card, so it downloads no music
Sound.findOwn().then(n => { if (n && view.n === 'setup' && !typing()) keep(); }).catch(() => {});
addEventListener('load', () => setTimeout(() => { for (const t of THEMES) if (t.big && t.id !== 'disco') new Image().src = t.big; }, 1200));
const boot = d => {
  if (d?.view && V[d.view.n]) restore(d.view); else render();
  if (d?.paused && !SHOW.includes(view.n)) { paused = d.paused; render(); }
  if (!d?.view && !paused && view.n === 'setup' && started()) try { const s = JSON.parse(localStorage.getItem(SPOT)); if (s && Date.now() - s.at < 6 * 36e5 && SHOW.includes(s.view?.n) && (!s.view.id || base(s.view.id))) paused = s.view; } catch { /* nothing kept */ }
};
if (window.Buzz) {
  Buzz.onpress = onPress; Buzz.onpaper = onPaper; Buzz.onhi = p => { if (view.n === 'final') sendSheet(p.team, game(), p.id); };
  let crew = 0; Buzz.onchange = () => { const all = phones(); if (all > crew && view.n === 'join') Sound.fx('pick'); if (all !== crew || view.n === 'join' || view.n === 'setup') { crew = all; Buzz.show(phoneState()); } const j = $('.joined'), w = $('.wires'), n = $('.cta .n'), c = $('.checks'); if (j) j.innerHTML = joined(); if (c && view.check) c.innerHTML = check(); if (w) w.textContent = wires(); if (n) n.textContent = phones() || ''; };
  Buzz.onlost = lost => { $('#lost').hidden = !lost; };
  Buzz.onmoved = () => { $('#moved').hidden = false; Sound.stop(0); Voice.stop(); hush(); clock.stop(); $('#moved button').onclick = () => location.reload(); $('#moved button').focus(); };
  if (HOST_KEY) { view = { n: 'host' }; awake(); }                     // this phone scanned the laptop's private code
}
// Clues from other devices come in quietly; teams, settings and scores never change under a show that is going on
if (window.Cloud) {
  const KEYS = ['setup', 'game', ...all.map(c => 'c-' + c.id), 'c-final', ...CATS.map(c => 'n-' + c.id), 'm-open', 'm-bed', 'm-think'];
  const playing = () => SHOW.includes(view.n) || !!paused || (started() && Date.now() - (mem.game?.t || 0) < 12 * 36e5), redraw = () => { if (!typing() && ['setup', 'edit', 'board'].includes(view.n)) { lastScores = []; keep(); } };
  Cloud.start({
    playing, show: cloudSay, all: () => { const o = {}; for (const k of KEYS) { read(k); if (mem[k]?.v && mem[k].t > 0) o[k] = mem[k]; } return o; },
    take: docs => {
      const hold = playing(); let any = false, look = false; for (const k of KEYS) { const d = docs[k]; if (!d?.v || typeof d.v !== 'object' || (hold && (k === 'setup' || k === 'game'))) continue; read(k); if (!adopt(k, d)) continue; any = true; put(k, mem[k]); if (k === 'setup') look = true; if (k === 'game') past.length = 0; }
      if (look) useSound(); if (any) redraw();
    },
    arrived: () => { if (view.n === 'edit') redraw(); else if (view.n === 'clue' && view.stage === 'answer' && clueOf(view.id).p && !$('#clip')) keep(); }
  });
}
window.claude?.hot?.snapshot(() => ({ view, paused }));
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data);

(async () => {
  if (!window.claude?.use) return;
  window.claude.use('assets').then(a => { assets = a; if (a && (view.n === 'edit' || (view.n === 'clue' && view.stage === 'answer' && clueOf(view.id).p && !$('#clip'))) && !typing()) keep(); }).catch(() => {});
  window.claude.use('tts').then(t => { Voice.claude = t; }).catch(() => {});
  try { db = await window.claude.use('db'); } catch { db = null; }
  if (!db) return;
  let first = true; const done = new Set();
  db.collection('kv').onSnapshot(snap => {
    const seen = {}; let changed = false, moved = false;
    for (const doc of snap.docs) {
      const v = doc.data(); seen[doc.id] = v?.t || 0;
      if (doc.id === 'live') { if (v.by !== me && JSON.stringify(v) !== JSON.stringify(remote)) { remote = clone(v); moved = true; app.classList.toggle('sending', !!sent && v.ack !== sent && app.classList.contains('sending')); } }
      else if (doc.id === 'cmd') { for (const c of v.q || []) { if (done.has(c.id)) continue; done.add(c.id); if (first || c.to !== me || !SHOW.includes(view.n)) continue; ack = c.id; if (REMOTE.includes(c.act) && (!['next', 'undo'].includes(c.act) || c.at === spot(view))) A[c.act](c.d || {}); publish(); } }
      else if (adopt(doc.id, v)) changed = true;
    }
    if (first && !snap.metadata?.fromCache) {               // send up anything this browser saved while it was offline
      first = false; publish.last = ''; publish();
      try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k?.startsWith('bp:')) { const id = k.slice(3); read(id); if (mem[id] && mem[id].t > (seen[id] || 0)) put(id, mem[id]); } } } catch { /* storage off */ }
    }
    if (view.n === 'host') { if (moved || changed) { const a = document.activeElement?.id || ''; if (a.startsWith('h-') && view.at === spot(remote)) view.stale = true; else { view.at = spot(remote); view.stale = false; render(); } } }
    else if (changed && !typing() && (['setup', 'edit', 'board'].includes(view.n))) { lastScores = []; keep(); }
  }, err => console.warn('live saving is off', err));
  if (view.n === 'host') render();
})();
}
