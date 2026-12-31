// A guest's phone: join, pick a team, one big button.
{
const $ = s => document.querySelector(s), app = $('#app'), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const cash = n => (n < 0 ? '−$' : '$') + Math.abs(n).toLocaleString('en-US');
const mem = { get: k => { try { return localStorage.getItem('bz:' + k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('bz:' + k, v); } catch { /* private window */ } } };
const clean = s => String(s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6);
let code = clean(location.hash.slice(1)) || clean(mem.get('joined')), name = mem.get('name') || '', team = mem.get('team') === null ? null : +mem.get('team'), pick = 0, inGame = false;
let link = null, S = null, heard = 0, offset = null, lag = 0, samples = [], sentFor = '', earlyId = 0, waitId = 0, wasUp = false;

// This phone keeps its identity through a reload, so a captain stays captain
let myId; try { myId = sessionStorage.getItem('bz:me'); if (!myId) sessionStorage.setItem('bz:me', myId = Link.rnd(8)); } catch { myId = Link.rnd(8); }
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
  if (m.t === 'sheet' && inGame && m.team === team) gotSheet(m);
  if (m.t === 'say' && m.what === 'early') early(m.until);
};
const seat = i => { P = null; if (i < 0) { team = null; inGame = false; } else { team = i; mem.set('team', i); } draw(); };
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
  try { link = await Link.open({ code, role: 'phone', me: myId, onmsg, onwire: w => { if (w.length) ping(); } }); } catch (e) { console.warn(e); code = ''; return draw("This browser can't connect. Try Safari or Chrome."); }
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
  if (S.v === 'scores') { const hi = Math.max(...S.sc); return { say: S.sc[team] === hi ? 'Your team wins!' : `${t(S.sc.indexOf(hi))} wins!`, word: S.sc[team] === hi ? 'Champs' : 'The end', cls: S.sc[team] === hi ? 'mine' : '' }; }
  return { say: "You're in! Keep this page open and watch the TV.", word: 'Ready' };
};
const face = () => {
  if (!inGame) return; const f = now(), isEarly = left() > 0; document.body.className = isEarly ? 'early' : f.cls || '';
  $('#say').textContent = isEarly ? S?.v === 'open' ? 'Locked out for buzzing early...' : 'Too early! Stop tapping to unlock.' : f.say; $('#buzz span').textContent = isEarly ? Math.ceil(left() / 1000) : f.word; $('#change').style.visibility = ['read', 'open', 'ring', 'dd'].includes(S?.v) ? 'hidden' : ''; $('#sc').textContent = S ? cash(S.sc[team] || 0) : ''; $('#tm').textContent = S?.teams[team] || '';
};
const press = e => {
  e?.preventDefault(); const f = now(); $('#buzz').classList.add('down'); setTimeout(() => $('#buzz')?.classList.remove('down'), 140);
  if (!f.live || !S) return;
  if (left() > 0) { if (S.v !== 'open' && Link.now() - lastTap > 200) { lastTap = Link.now(); link.tell({ t: 'buzz', name, team, pick, lag, boot: S.boot, k: S.k, at: offset == null ? null : lastTap + offset }, 160, 4); } return; }
  if (sentFor === spot()) return; const at = Link.now() + (offset ?? 0); navigator.vibrate?.(25);
  const mine = sentFor = spot(); link.tell({ t: 'buzz', name, team, pick, lag, boot: S.boot, k: S.k, at: offset == null ? null : at }, 160, 20).then(ok => { if (sentFor !== mine) return; clearTimeout(waitId); waitId = setTimeout(() => { if (sentFor === mine) { sentFor = ''; face(); } }, ok ? 800 : 0); }); face();
};
/* ---------- The final round: the captain writes, teammates follow along ---------- */
let P = null, bet = '', text = '', seq = Date.now(), typed = 0, sure = 0, drawn = '', pushId = 0, wasCap = false;
const isCap = () => !!P && P.cap === myId, who = () => ({ name, team, pick, lag });
const push = (f, o = {}) => { clearTimeout(pushId); const m = { t: 'sheet', ...who(), f, v: f === 'bet' ? bet : text, n: ++seq, ...o }; return o.lock != null || o.firm ? link.tell(m, 250, 16) : link.send(m); };
const soonPush = f => { typed = Link.now(); clearTimeout(pushId); pushId = setTimeout(() => push(f), 220); };
const gotSheet = m => {
  P = m; heard = Link.now(); if (isCap() && !wasCap) { bet = m.bet ?? ''; text = m.text; drawn = ''; } wasCap = isCap();      // a new captain carries on from what was there
  if (isCap() && S?.v === 'final' && Link.now() - typed > 900) { if (S.st === 'frun' && m.text !== text) push('text', { firm: true }); if (S.st === 'fcat' && !m.locked && String(m.bet ?? '') !== String(bet)) push('bet', { firm: true }); }      // something got lost on the way: send it again
  if (S?.v === 'final') paper();
};
const takeOver = () => { sure = 0; link.tell({ t: 'cap', ...who() }, 250, 16); };
const paper = () => {
  const st = S.st, me = isCap(), mate = P && P.cap && !me, ready = P && P.team === team, key = [st, team, ready, P?.can, me, mate && P.capName, P?.gone, me && P.locked, sure > Link.now(), S.fq].join('|');
  document.body.className = 'final'; if (key !== drawn || !$('.paper')) {
    drawn = key; const focus = document.activeElement?.id, max = P?.max || 0, write = ['frun', 'fpens'].includes(st);
    const captain = `<button type="button" class="go" id="cap">I'll write for the team</button><p class="hint">Huddle up and pick one person. Everyone on your team sees what they write.</p>`;
    const follow = mate ? `<p class="hint">${esc(P.capName)} ${P.gone ? 'lost their connection' : st === 'fcat' ? 'is betting for your team' : 'is writing for your team'}</p><div class="live" id="live"></div>${st === 'freveal' ? '' : `<button type="button" class="${P.gone ? 'go' : 'quiet'}" id="take">${sure > Link.now() ? `Tap again to take over from ${esc(P.capName)}` : 'Take over'}</button>`}` : '';
    const body = !ready ? '<p class="hint">Getting your team ready...</p>' : !P.can ? `<p class="hint">Your team is at ${cash(S.sc[team] || 0)}, so you're sitting this one out. Cheer for somebody!</p>`
      : st === 'freveal' ? `<p class="hint">${S.rv === team ? "It's your team's turn. Watch the TV!" : 'Time to see the answers. Watch the TV!'}</p><div class="live" id="live"></div>`
      : st === 'fcat' ? me ? P.locked ? `<div class="live" id="live"></div><button type="button" class="quiet" id="change-bet">Change the bet</button><p class="hint">You can change it until the clue comes up.</p>`
          : `<form id="betting"><label>Your bet, up to ${cash(max)}<input id="bet" inputmode="numeric" autocomplete="off" enterkeyhint="done" value="${esc(bet)}" placeholder="0"></label><div class="row"><button type="button" data-bet="${Math.round(max / 2)}">Half</button><button type="button" data-bet="${max}">All of it</button></div><button class="go" id="lock">Lock in the bet</button></form>` : follow || captain
      : st === 'fclue' ? `<p class="hint">Listen to the clue. ${me ? 'You can write when the music starts.' : ''}</p>${me ? '' : follow || captain}`
      : st === 'frun' ? me ? `<label>Your answer<textarea id="answer" maxlength="90" rows="3" enterkeyhint="done" autocomplete="off" placeholder="Who is...?">${esc(text)}</textarea></label>` : follow || captain
      : `<p class="hint">Pens down!</p><div class="live" id="live"></div>`;
    app.className = 'play paper'; app.innerHTML = `<div class="top"><b><span>${esc(name)}</span><small>${esc(S.teams[team] || '')}</small></b><span class="sc">${cash(S.sc[team] || 0)}</span></div><p class="kick">${st === 'fcat' ? 'The final category is' : esc(S.fcat)}</p><h2>${esc(st === 'fcat' ? S.fcat : S.fq)}</h2>${write ? `<div class="tick"><i id="tick"></i></div><p id="secs" aria-hidden="true"></p>` : ''}${body}`;
    const on = (id, f) => { const e = $(id); if (e) e.onclick = f; };
    on('#cap', takeOver); on('#take', () => { if (P.gone || sure > Link.now()) return takeOver(); sure = Link.now() + 4000; paper(); setTimeout(() => S?.v === 'final' && paper(), 4100); }); on('#change-bet', () => { bet = P.bet ?? bet; push('bet', { lock: false }); });
    for (const b of app.querySelectorAll('[data-bet]')) b.onclick = () => { bet = $('#bet').value = b.dataset.bet; soonPush('bet'); };
    const B = $('#bet'), A = $('#answer'); if (B) { B.oninput = () => { bet = B.value = B.value.replace(/\D/g, '').slice(0, 7); if (+bet > max) bet = B.value = String(max); soonPush('bet'); }; $('#betting').onsubmit = e => { e.preventDefault(); if (bet === '') { B.focus(); return; } B.blur(); push('bet', { lock: true }); }; }
    if (A) { A.oninput = () => { text = A.value; soonPush('text'); }; A.onblur = () => push('text', { firm: true }); A.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); A.blur(); } }; } if (focus && /^(bet|answer)$/.test(focus)) $('#' + focus)?.focus();
  }
  const L = $('#live'); if (L) { const b = P.bet != null ? `${P.locked || st !== 'fcat' ? 'Bet' : 'Thinking about'} ${cash(P.bet)}` : st === 'fcat' ? 'No bet yet' : '', a = st === 'fcat' || st === 'fclue' ? '' : P.text ? `“${P.text}”` : st === 'frun' ? '...' : 'No answer'; L.innerHTML = `${b ? `<b>${esc(b)}</b>` : ''}${a ? `<p>${esc(a)}</p>` : ''}`; } tick();
};
const tick = () => { const t = $('#tick'); if (!t || S?.v !== 'final') return; const s = S.st === 'frun' && S.ends ? Math.max(0, (S.ends - (Link.now() + (offset ?? 0))) / 1000) : 0; t.style.transform = `scaleX(${Math.min(1, s / 30)})`; $('#secs').textContent = S.st === 'frun' ? `${Math.ceil(s)} seconds` : ''; };
setInterval(tick, 200);
const draw = msg => {
  if (S) document.body.dataset.t = S.theme;
  if (inGame && S?.v === 'final') { if (S.st === 'fpens' && isCap() && P.text !== text) push('text', { firm: true }); return paper(); }
  if (inGame && S) {
    if (!$('#buzz')) {
      drawn = ''; app.className = 'play'; app.innerHTML = `<div class="top"><b><span id="nm"></span><small id="tm"></small></b><span class="sc" id="sc"></span></div><p id="say" aria-live="polite"></p><button type="button" id="buzz"><span></span></button><button type="button" class="quiet" id="change">Change name or team</button>`;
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
  // Teams fill up while people are still typing their names, so change the words and leave the field alone
  const crew = i => { const p = S.on?.[i] || []; return p.length ? p.join(', ') : 'Nobody yet'; }, btns = [...app.querySelectorAll('.teams [data-i]')];
  if ($('#name') && btns.length === S.teams.length) { btns.forEach((b, i) => { b.querySelector('span').textContent = S.teams[i]; b.querySelector('small').textContent = crew(i); }); return; }
  const typed = $('#name')?.value ?? name, focus = document.activeElement?.id === 'name';
  app.innerHTML = `<form class="join"><h1>Bach-Pardy!</h1><label>Your name<input id="name" maxlength="14" autocomplete="given-name" value="${esc(typed)}"></label><div><p style="margin-bottom:8px;font-weight:700">Your team</p><div class="teams">${S.teams.map((t, i) => `<button type="button" data-i="${i}" aria-pressed="${i === team}"><span>${esc(t)}</span><small>${esc(crew(i))}</small></button>`).join('')}</div></div><button class="go" ${team == null ? 'disabled' : ''}>Get my buzzer</button></form>`;
  if (focus) { $('#name').focus(); $('#name').setSelectionRange(99, 99); }
  for (const b of app.querySelectorAll('[data-i]')) b.onclick = () => { team = +b.dataset.i; for (const x of app.querySelectorAll('[data-i]')) x.setAttribute('aria-pressed', x === b); $('.go').disabled = false; };
  $('form').onsubmit = e => {
    e.preventDefault(); if (team == null) return; name = $('#name').value.trim() || 'Player'; pick = Date.now(); inGame = true; mem.set('name', name); mem.set('team', team); mem.set('joined', code);
    ping(); setTimeout(ping, 300); setTimeout(ping, 900); awake(); draw();
  };
};
let lock = null; const awake = async () => { try { if (navigator.wakeLock && !document.hidden && (!lock || lock.released)) lock = await navigator.wakeLock.request('screen'); } catch { /* not offered here, or the battery is low */ } };
document.addEventListener('pointerdown', () => { if (inGame) awake(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && inGame) { samples = []; offset = null; ping(); awake(); setTimeout(ping, 400); setTimeout(ping, 1500); } });
addEventListener('pagehide', () => { if (inGame) link?.send({ t: 'bye' }); });
addEventListener('pageshow', e => { if (e.persisted) ping(); });
addEventListener('hashchange', () => { const c = clean(location.hash.slice(1)); if (c.length === 6 && c !== code) { inGame = false; connect(c); } });
if (code.length === 6) connect(code); else { code = ''; draw(); }
}
