// A guest's phone: join, pick a team, one big button.
{
const $ = s => document.querySelector(s), app = $('#app'), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const cash = n => (n < 0 ? '−$' : '$') + Math.abs(n).toLocaleString('en-US');
const mem = { get: k => { try { return localStorage.getItem('bz:' + k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('bz:' + k, v); } catch { /* private window */ } } };
const clean = s => String(s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6);
let code = clean(location.hash.slice(1)) || clean(mem.get('joined')), name = mem.get('name') || '', team = mem.get('team') === null ? null : +mem.get('team'), pick = 0, inGame = false;
let link = null, S = null, heard = 0, offset = null, lag = 0, samples = [], sentFor = '', earlyId = 0, waitId = 0, wasUp = false;

const ping = () => { if (link && !inGame) return link.send({ t: 'here' }); if (link) link.send({ t: 'hi', name, team, pick, lag, c: Link.now() }); };
const onmsg = m => {
  if (m.t === 'st') {
    if (m.ver && m.ver !== Link.VER) { let was; try { was = sessionStorage.getItem('bz:ver'); sessionStorage.setItem('bz:ver', m.ver); } catch { was = m.ver; } if (was !== m.ver) return location.reload(); }      // this page is out of date
    if (S && m.boot === S.boot && m.n < S.n) return; const first = !S, news = !S || m.boot !== S.boot || m.n !== S.n; if (S && m.boot !== S.boot) { samples = []; offset = null; ping(); setTimeout(ping, 400); }      // the laptop started over, and so did its clock
    S = m; heard = Link.now(); net();
    if (inGame && team >= S.teams.length) setTimeout(() => { if (inGame && team >= S.teams.length) seat(-1); }, 3000);      // a team was removed: the laptop says where this player sits now
    if (first && name && team != null && team < S.teams.length && mem.get('joined') === code) { inGame = true; pick = Date.now(); ping(); setTimeout(ping, 500); }   // back after a reload
    if (first || news) draw();
  }
  if (m.t === 'yo') {                         // whose clock says what: keep the quickest recent answer
    if (S && m.boot !== S.boot) return; heard = Link.now(); const rtt = heard - m.c; if (rtt < 0 || rtt > 6000) return ping(); const one = { rtt, off: m.h + rtt / 2 - heard }, fits = x => Math.abs(x.off - one.off) <= (x.rtt + rtt) / 2 + 40;
    samples = samples.filter(fits); samples.push(one); if (samples.length > 8) samples.shift();      // answers that disagree come from before a sleep, when a clock stood still
    const best = samples.reduce((a, b) => b.rtt < a.rtt ? b : a); offset = best.off; lag = Math.round(best.rtt / 2);
    if (m.team !== team && inGame) seat(m.team); net();
  }
  if (m.t === 'seat' && inGame) seat(m.team);
  if (m.t === 'say' && m.what === 'early') early(m.until);
};
const seat = i => { if (i < 0) { team = null; inGame = false; } else { team = i; mem.set('team', i); } draw(); };
const spot = () => S.k + '|' + S.v;           // which moment a press belongs to
// Locked out: count the seconds down on the button. Tapping before the lights starts the wait over.
let lockEnd = -Infinity, lastTap = -Infinity; const left = () => lockEnd - Link.now();
const early = until => {
  sentFor = ''; clearTimeout(waitId); clearInterval(earlyId); lockEnd = Math.min(Link.now() + 4500, offset == null ? Link.now() + 1000 : until - offset); navigator.vibrate?.([60, 50, 60]); face();
  earlyId = setInterval(() => { face(); if (left() <= 0) clearInterval(earlyId); }, 80);
};
const net = () => {
  const gap = Link.now() - heard, ok = heard && gap < 9000, n = $('#net'), long = gap > 25000; n.hidden = !link || ok || !wasUp; if (ok) wasUp = true; if (n.hidden) return;
  const text = !navigator.onLine ? 'This phone is offline. Check your Wi-Fi or cell data.' : long ? 'Still trying. Switch between Wi-Fi and cell data, or tap here to reload.' : 'Reconnecting...'; if (n.textContent !== text) n.textContent = text;
};
$('#net').addEventListener('click', () => { if (Link.now() - heard > 9000) location.reload(); });
setInterval(ping, 4000); setInterval(net, 1000);

const connect = async c => {
  link?.close(); link = null; S = null; heard = 0; samples = []; offset = null; wasUp = false; code = c; draw('Finding the game...');
  try { link = await Link.open({ code, role: 'phone', onmsg, onwire: w => { if (w.length) ping(); } }); } catch (e) { console.warn(e); code = ''; return draw("This browser can't connect. Try Safari or Chrome."); }
  setTimeout(() => { if (!S && code === c) draw("Can't find that game yet. Check the code on the TV. If it's right, try switching between Wi-Fi and cell data."); }, 9000);
};
// What the button and the line above it say right now
const now = () => {
  if (!S) return { say: 'Finding the game...', word: 'Wait' };
  const t = i => S.teams[i], mineOut = S.out.includes(team);
  if (S.v === 'read') return { say: S.cat ? `${S.cat}, ${cash(S.val)}. Wait for the lights...` : 'Wait for the lights...', word: 'Wait', live: true };
  if (S.v === 'open') return mineOut ? { say: 'Your team missed this one. Another team can steal it.', word: 'Out' } : !S.live ? { say: "Time's up", word: 'Wait' } : { cls: 'open', say: S.out.length ? 'Steal it!' : 'Now! Buzz in!', word: sentFor === spot() ? '...' : 'BUZZ', live: true };
  if (S.v === 'ring' && S.solo == null) return S.by && S.by === link?.me ? { cls: 'mine', say: "You're first! Say your answer.", word: 'You!' } : S.ring === team ? { cls: 'team', say: S.who ? `${S.who} buzzed for your team` : 'Your team is up. Say your answer.', word: 'Your team' } : { say: S.who ? `${S.who} from ${t(S.ring)} was first` : `${t(S.ring)} was first`, word: 'Wait', live: !mineOut };
  if ((S.v === 'ring' || S.v === 'dd') && S.solo != null) return S.solo === team ? { cls: 'team', say: 'Daily Double! It belongs to your team.', word: 'Your team' } : { say: `Daily Double! Only ${t(S.solo)} plays this one.`, word: 'Wait' };
  if (S.v === 'answer') return { say: S.won == null ? 'Nobody got that one' : S.won === team ? 'Your team got it!' : `${t(S.won)} got it`, word: 'Wait', cls: S.won === team ? 'team' : '' };
  if (S.v === 'board') return { say: S.pick === team ? 'Your team picks the next clue' : S.pick == null ? 'Next clue coming up' : `${t(S.pick)} picks the next clue`, word: 'Ready' };
  if (S.v === 'final') return { say: 'The final round! Put your phone down and write your bet and answer on paper.', word: 'Paper!' };
  if (S.v === 'scores') { const hi = Math.max(...S.sc); return { say: S.sc[team] === hi ? 'Your team wins!' : `${t(S.sc.indexOf(hi))} wins!`, word: S.sc[team] === hi ? 'Champs' : 'The end', cls: S.sc[team] === hi ? 'mine' : '' }; }
  return { say: "You're in! Keep this page open and watch the TV.", word: 'Ready' };
};
const face = () => {
  if (!inGame) return; const f = now(), isEarly = left() > 0; document.body.className = isEarly ? 'early' : f.cls || '';
  $('#say').textContent = isEarly ? S?.v === 'open' ? 'Locked out for buzzing early...' : 'Too early! Stop tapping to unlock.' : f.say; $('#buzz span').textContent = isEarly ? Math.ceil(left() / 1000) : f.word; $('#sc').textContent = S ? cash(S.sc[team] || 0) : ''; $('#tm').textContent = S?.teams[team] || '';
};
const press = e => {
  e?.preventDefault(); const f = now(); $('#buzz').classList.add('down'); setTimeout(() => $('#buzz')?.classList.remove('down'), 140);
  if (!f.live || !S) return;
  if (left() > 0) { if (S.v !== 'open' && Link.now() - lastTap > 200) { lastTap = Link.now(); link.tell({ t: 'buzz', name, team, pick, lag, boot: S.boot, k: S.k, at: offset == null ? null : lastTap + offset }, 160, 4); } return; }
  if (sentFor === spot()) return; const at = Link.now() + (offset ?? 0); navigator.vibrate?.(25);
  const mine = sentFor = spot(); link.tell({ t: 'buzz', name, team, pick, lag, boot: S.boot, k: S.k, at: offset == null ? null : at }, 160, 20).then(ok => { if (sentFor !== mine) return; clearTimeout(waitId); waitId = setTimeout(() => { if (sentFor === mine) { sentFor = ''; face(); } }, ok ? 800 : 0); }); face();
};
const draw = msg => {
  if (S) document.body.dataset.t = S.theme;
  if (inGame && S) {
    if (!$('#buzz')) {
      app.className = 'play'; app.innerHTML = `<div class="top"><b><span id="nm"></span><small id="tm"></small></b><span class="sc" id="sc"></span></div><p id="say" aria-live="polite"></p><button type="button" id="buzz"><span></span></button><button type="button" class="quiet" id="change">Change name or team</button>`;
      $('#nm').textContent = name; $('#buzz').addEventListener('pointerdown', press); $('#buzz').addEventListener('keydown', e => { if (!e.repeat && (e.key === ' ' || e.key === 'Enter')) press(e); }); $('#buzz').addEventListener('contextmenu', e => e.preventDefault());
      $('#change').onclick = () => { inGame = false; draw(); };
    }
    return face();
  }
  document.body.className = ''; app.className = '';
  if (!code || !S) {
    if ($('#code') && document.activeElement === $('#code') && !msg) return;
    app.innerHTML = `<div class="join"><h1>Bach-Pardy!</h1>${msg ? `<p style="text-align:center" role="status">${esc(msg)}</p>` : ''}<form><label>Game code from the TV<input id="code" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="6" value="${esc(code)}"></label><p style="height:14px"></p><button class="go" style="width:100%">Join</button></form></div>`;
    $('form').onsubmit = e => { e.preventDefault(); const c = clean($('#code').value); if (c.length === 6) connect(c); else draw('The code has 6 letters.'); }; return;
  }
  const typed = $('#name')?.value ?? name, focus = document.activeElement?.id === 'name';
  app.innerHTML = `<form class="join"><h1>Bach-Pardy!</h1><label>Your name<input id="name" maxlength="14" autocomplete="given-name" value="${esc(typed)}"></label><div><p style="margin-bottom:8px;font-weight:700">Your team</p><div class="teams">${S.teams.map((t, i) => `<button type="button" data-i="${i}" aria-pressed="${i === team}">${esc(t)}</button>`).join('')}</div></div><button class="go" ${team == null ? 'disabled' : ''}>Get my buzzer</button></form>`;
  if (focus) { $('#name').focus(); $('#name').setSelectionRange(99, 99); }
  for (const b of app.querySelectorAll('[data-i]')) b.onclick = () => { team = +b.dataset.i; for (const x of app.querySelectorAll('[data-i]')) x.setAttribute('aria-pressed', x === b); $('.go').disabled = false; };
  $('form').onsubmit = e => {
    e.preventDefault(); if (team == null) return; name = $('#name').value.trim() || 'Player'; pick = Date.now(); inGame = true; mem.set('name', name); mem.set('team', team); mem.set('joined', code);
    ping(); setTimeout(ping, 300); setTimeout(ping, 900); awake(); draw();
  };
};
const awake = () => { try { navigator.wakeLock?.request('screen').catch(() => {}); } catch { /* not offered */ } };
document.addEventListener('visibilitychange', () => { if (!document.hidden && inGame) { samples = []; offset = null; ping(); awake(); setTimeout(ping, 400); setTimeout(ping, 1500); } });
addEventListener('pagehide', () => { if (inGame) link?.send({ t: 'bye' }); });
addEventListener('pageshow', e => { if (e.persisted) ping(); });
addEventListener('hashchange', () => { const c = clean(location.hash.slice(1)); if (c.length === 6 && c !== code) { inGame = false; connect(c); } });
if (code.length === 6) connect(code); else { code = ''; draw(); }
}
