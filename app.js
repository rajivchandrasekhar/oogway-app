// Oogway's screens. logic.js holds the rules for days and streaks, sync.js does the saving.
{
const $ = i => document.getElementById(i);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const N = 7;                          // cards in a day; position N is the closing card
let CARDS = [], cards = [];           // the cards of the day being shown, and their elements
// view: which day's set is showing. cur: which card. touched: they have moved since the cards appeared.
const ui = { screen: '', view: 0, cur: 0, hinted: false, liked: false, touched: false };
const S = () => Sync.state;
const latest = () => S().sets.length - 1;
const newDay = () => Sync.today() > Logic.last(S()).d;
// Only full sets of seven can be opened. A set that is still being filled doesn't count.
const ready = () => { const i = window.DAYS.findIndex(d => d.length !== N); return i < 0 ? window.DAYS.length : i };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// A card is read once it has been scrolled to the end. A day is complete when all its cards are read.
// Time spent is only measured: it does not complete a day.
const saved = c => S().cards[c.id] || {};
const isRead = i => !!saved(CARDS[i]).r;
const readCount = () => CARDS.filter((_, i) => isRead(i)).length;
const log = (k, v, x, i = ui.cur) => Sync.log(k, ui.view, CARDS[i]?.id || '', v, x);

/* ---------- light and dark ---------- */
// Light unless the friend has chosen dark on this phone.
const look = dark => {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelectorAll('.mode').forEach(b => { b.setAttribute('aria-pressed', dark); b.innerHTML = icon(dark ? I.sun : I.moon) });
};
const isDark = () => document.documentElement.dataset.theme === 'dark';

/* ---------- small drawings ---------- */
const icon = (d, w = 21) => `<svg width="${w}" height="${w}" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const I = { like: 'M7 11l4-8c2 0 3 1 3 3l-1 4h6c1 0 2 1 2 2l-2 7c0 1-1 2-2 2H7zM3 11h4v10H3z', less: 'M12 3a9 9 0 100 18 9 9 0 000-18zM8 12h8', go: 'M5 12h14M13 6l6 6-6 6', tick: 'M5 12.5l4.5 4.5L19 7.5', moon: 'M20 14.5A8.5 8.5 0 019.5 4a8.5 8.5 0 1010.5 10.5z', sun: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19' };
document.querySelectorAll('.top').forEach(t => {
  t.insertAdjacentHTML('beforeend', '<button class="mode" aria-label="Dark mode"></button>');
  t.lastElementChild.onclick = () => { look(!isDark()); try { localStorage.setItem('oogway-dark', isDark() ? '1' : '') } catch {} };
});
{ let dark = false; try { dark = !!localStorage.getItem('oogway-dark') } catch {} look(dark) }
// A ring split into `goal` segments, filled up to `done` of them.
const ring = (goal, done, w) => {
  const gap = goal > 1 ? 14 : 0, seg = 360 / goal, pt = a => { const r = (a - 90) * Math.PI / 180; return `${50 + 44 * Math.cos(r)} ${50 + 44 * Math.sin(r)}` };
  return `<svg viewBox="0 0 100 100" style="stroke-width:${w}" aria-hidden="true">` + [...Array(goal)].map((_, i) => {
    const d = `M${pt(i * seg + gap)}A44 44 0 ${seg - 2 * gap > 180 ? 1 : 0} 1 ${pt((i + 1) * seg - gap)}`, f = Math.max(0, Math.min(1, done - i));
    return `<path class="r0" d="${d}"/>` + (f ? `<path class="r1" pathLength="100" stroke-dasharray="${f * 100} 200" d="${d}"/>` : '');
  }).join('') + '</svg>';
};
const pic = c => `<figure><img src="images/${esc(c.image.src)}" alt="${esc(c.image.alt)}" style="object-position:${esc(c.image.pos)}" draggable="false">${c.image.credit ? `<figcaption>${esc(c.image.credit)}</figcaption>` : ''}</figure>`;
// Keeps hyphenated words in a title on one line.
const head = t => esc(t).replace(/\S+-\S+/g, '<span class="nb">$&</span>');

/* ---------- cards ---------- */
const cardHTML = (c, i) => `<article data-i="${i}" data-t="${esc(c.theme)}" aria-label="Card ${i + 1} of ${N}"><div class="scr" tabindex="0">${pic(c)}
<div class="in"><span class="theme">${esc(c.theme)}</span><h2>${head(c.title)}</h2>${c.paras.map(t => `<p>${esc(t)}</p>`).join('')}
<div class="src"><button class="srcb" data-open="sources"><span class="th">${c.sources.map(s => `<i>${esc(s.abbr)}</i>`).join('')}</span><span>${plural(c.sources.length, 'source')}</span></button>${c.disputed ? '<button class="differ" data-open="sources">Where accounts differ</button>' : ''}</div>
<h3>Where next?<span class="prog"></span></h3><div class="pills">${c.followups.map((f, k) => `<button data-q="${k}">${esc(f.q)}${icon(I.go, 18)}</button>`).join('')}</div></div></div>
<div class="act"><button aria-pressed="false" data-fb="like">${icon(I.like)}I like this</button><button aria-pressed="false" data-fb="less">${icon(I.less)}Less of this</button></div></article>`;
const buildDeck = () => {
  CARDS = window.DAYS[ui.view];
  $('deck').innerHTML = CARDS.map(cardHTML).join('') + `<article data-i="${N}" aria-label="End of the cards"><div class="end" id="end"></div></article>`;
  cards = [...$('deck').children];
  cards.slice(0, N).forEach((c, i) => {
    c.querySelector('.scr').addEventListener('scroll', () => checkBottom(i), { passive: true });
    dragRow(c.querySelector('.pills'));
    marks(i);
  });
};
// With a mouse, the follow-up row can be dragged sideways. Touch screens scroll it natively.
let drag = null;
const dragRow = r => {
  r.addEventListener('pointerdown', e => { r.moved = false; if (e.pointerType === 'mouse' && !e.button) drag = { r, x: e.clientX, from: r.scrollLeft } });
  r.addEventListener('click', e => { if (r.moved) { e.stopPropagation(); e.preventDefault(); r.moved = false } }, true);
};
addEventListener('pointermove', e => {
  if (!drag) return;
  if (Math.abs(e.clientX - drag.x) > 6) { drag.r.moved = true; drag.r.style.scrollSnapType = 'none' }
  if (drag.r.moved) drag.r.scrollLeft = drag.from - (e.clientX - drag.x);
});
addEventListener('pointerup', () => { if (drag) drag.r.style.scrollSnapType = ''; drag = null });

/* ---------- add to home screen ---------- */
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const iPhone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
let prompt = null, added = false;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e });
addEventListener('appinstalled', () => { added = true; close(); if (ui.screen === 'feed') drawEnd(); toast('Added. Open Oogway from its new icon tomorrow.') });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
const nudge = () => installed || added ? '' : `<button class="nudge" data-add><img src="icon-192.png" alt=""><span><b>Add Oogway to your home screen</b>Open tomorrow's cards in one tap</span></button>`;
const nudgeRow = () => installed || added ? '' : `<button class="nudgerow" data-add><img src="icon-192.png" alt=""><span><b>Add Oogway to your home screen</b>Open tomorrow's cards in one tap</span>${icon(I.go, 18)}</button>`;
const steps = list => `<ol class="steps">${list.map(t => `<li><span>${t}</span></li>`).join('')}</ol>`;
// An iPhone icon keeps its own storage, so the address it saves has to carry the invite code.
const keepCode = () => { if (Sync.code && location.hash !== '#' + Sync.code) history.replaceState(null, '', '#' + Sync.code) };
const addHome = async () => {
  keepCode();
  if (prompt) { const p = prompt; prompt = null; p.prompt(); await p.userChoice; return }
  const crios = /CriOS/.test(navigator.userAgent);
  show('<h2 id="dt">Add Oogway to your home screen</h2>' + steps(crios
    ? ['Tap <b>Share</b> at the top of Chrome', 'Tap <b>Add to Home Screen</b>', 'Tap <b>Add</b>']
    : iPhone
    ? ['Tap the <b>three dots</b> at the bottom of Safari', 'Tap <b>Share</b>', 'Tap <b>Add to Home Screen</b> (under <b>View More</b> if you don\'t see it)', 'Tap <b>Add</b>']
    : ['Tap <b>\u22ee</b> at the top of Chrome', 'Tap <b>Add to Home screen</b>', 'Tap <b>Install</b>'])
    + (iPhone && !crios ? '<p class="note">See a Share button already? Start at step 2.</p>' : ''));
};
document.addEventListener('click', e => { if (e.target.closest('[data-add]')) addHome() });

// Are the cards for this friend's next day in the app yet?
const nextReady = () => ready() > S().sets.length;

/* ---------- a new personal best ---------- */
// The newest day of cards has just made the streak longer than any before it. Returns that length, or 0.
const newBest = () => {
  const s = S(), d = Logic.last(s).d;
  if (d !== Sync.today() || !Logic.complete(s, d)) return 0;
  const run = Logic.streak(s, d), before = Math.max(0, ...s.sets.filter(x => x.d < d && x.on.length >= N).map(x => Logic.streak(s, x.d)));
  return run > before ? run : 0;
};
// Shown once for each record on this phone, a moment after the screen behind it has settled.
const cheered = () => { try { return localStorage.getItem('oogway:best:' + Sync.code) === Logic.last(S()).d } catch { return false } };
let cheering;
const cheer = () => {
  clearTimeout(cheering);
  cheering = setTimeout(() => {
    const n = S() && newBest();
    if (!n || cheered() || document.hidden || $('dlg').open || $('cheer').open || !['feed', 'activity'].includes(ui.screen) || (ui.screen === 'feed' && ui.cur !== N)) return;
    try { localStorage.setItem('oogway:best:' + Sync.code, Logic.last(S()).d) } catch {}
    $('cheern').textContent = n;
    $('cheerp').textContent = n === 1 ? "That's your first day done, and your first personal best." : `${n} days in a row. That's your longest streak yet.`;
    // Paper pieces thrown out from the number.
    $('bits').innerHTML = [...Array(36)].map((_, i) => {
      const a = i / 36 * 2 * Math.PI, r = 90 + (i * 47) % 90;
      return `<i style="--x:${Math.round(Math.cos(a) * r)}px;--y:${Math.round(Math.sin(a) * r)}px;--t:${(i * 53) % 360}deg;--c:${['var(--link)', '#d9a441', '#c8643c', 'var(--rail)'][i % 4]};--d:${250 + (i % 6) * 40}ms"></i>`;
    }).join('');
    $('cheer').showModal();
  }, 500);
};
const drawEnd = () => {
  const n = readCount(), old = ui.view < latest(), met = !old && S().sets[ui.view].on.length >= N;
  const next = CARDS.findIndex((_, i) => !isRead(i)), more = `<button class="cta" data-pos="${next}">Go to card ${next + 1}</button>`;
  const [h, p, b] = old ? [n === N ? 'You have read all seven' : `${N - n} still to finish`, "These are an earlier day's cards.", '<button class="cta" data-today>Go to today\'s cards</button>']
    : newDay() ? ['A new day has started', met ? 'You finished all seven.' : 'You can still finish these cards later, from My activity.', '<button class="cta" data-today>Open today\'s cards</button>']
    : met ? ["That's today's seven", nextReady() ? '<b>Come back tomorrow.</b> Seven new cards will be waiting.' : '<b>More cards are on their way.</b> Check back tomorrow.', '<button class="cta" data-go="activity">See my activity</button>' + nudge()]
    : [`${N - n} still to finish`, 'Scroll to the bottom of each card to complete today.', more];
  if (met && ui.cur === N) cheer();
  $('end').innerHTML = `<div class="big">${ring(N, n, 7)}<div>${n === N ? icon(I.tick, 44) : `<b>${n}</b>of ${N}`}</div></div><h2>${h}</h2><p>${p}</p>${b}`;
};

/* ---------- the deck: every card's place depends on how far the finger has moved ---------- */
// f is the position between cards: 2 is resting on the third card, 2.4 is 40% of the way to the fourth.
const place = f => {
  const base = Math.round(f);
  cards.forEach((c, i) => {
    const o = i - f;                                   // 0 on top, 1 next, -1 already swiped away
    c.style.zIndex = N + 1 - i;
    c.classList.toggle('far', o > 2.99 || o < -1.99);
    if (o < 0) c.style.transform = `translateX(${o * 118}%) rotate(${o * 8}deg)`;
    else { const k = Math.min(o, 2); c.style.transform = `translateX(${k * 14}px) scale(${1 - k * .05})` }
    c.style.transformOrigin = o < 0 ? '50% 100%' : '100% 50%';
    c.style.background = o < .6 ? 'var(--card)' : o < 1.6 ? 'var(--back)' : 'var(--back2)';
    c.inert = i !== base;
  });
};
const drawPos = () => {
  $('pos').innerHTML = ui.hinted ? `<div aria-hidden="true">${CARDS.map((_, i) => `<i class="${isRead(i) ? 'on' : ''} ${i === ui.cur ? 'here' : ''}"></i>`).join('')}</div>${ui.view < latest() ? `Day ${ui.view + 1}, ` : ''}${ui.cur < N ? `${ui.view < latest() ? 'card' : 'Card'} ${ui.cur + 1} of ${N}` : `${readCount()} of ${N} read`}` : 'Swipe left for the next card';
  $('prev').disabled = !ui.cur; $('next').disabled = ui.cur === N;
};
const goTo = n => {
  n = Math.max(0, Math.min(N, n));
  if (n !== ui.cur) { ui.hinted = ui.touched = true; keepTime() }
  ui.cur = n;
  // The first look at a card is saved, and so is the first card of each day, even a reread one.
  if (n < N && (!saved(CARDS[n]).o || !S().days[Sync.today()]?.o)) log('open');
  if (n === N) drawEnd();
  place(n); drawPos();
  requestAnimationFrame(() => checkBottom(n));
};
const checkBottom = i => {
  const el = cards[i]?.querySelector('.scr');
  if (!el || i !== ui.cur || ui.screen !== 'feed' || !el.clientHeight || isRead(i)) return;
  if (el.scrollTop + el.clientHeight < el.scrollHeight - 8) return;
  const set = S().sets[ui.view], before = set.on.length;
  log('read', '', '', i); marks(i); drawRing(); drawPos();
  if (before < N && set.on.length >= N && !(newBest() && !cheered())) { waiting = 'All seven cards read. This day counts towards your streak.'; tell() }
};
// Shows what is already saved for a card: opened follow-ups, like or less, and whether it was read.
const marks = i => {
  const c = saved(CARDS[i]);
  cards[i].querySelectorAll('[data-q]').forEach(b => b.classList.toggle('seen', !!c.q?.includes(+b.dataset.q)));
  cards[i].querySelectorAll('[data-fb]').forEach(b => b.setAttribute('aria-pressed', c.fb === b.dataset.fb));
  cards[i].querySelector('.prog').innerHTML = c.r ? `${icon(I.tick, 16)}Card read` : '';
};
$('next').onclick = () => goTo(ui.cur + 1);
$('prev').onclick = () => goTo(ui.cur - 1);
addEventListener('keydown', e => {
  if (ui.screen !== 'feed' || $('dlg').open || $('cheer').open) return;
  if (e.key === 'ArrowRight') goTo(ui.cur + 1);
  if (e.key === 'ArrowLeft') goTo(ui.cur - 1);
});
{
  const deck = $('deck'); let p = null, slid = false;
  deck.addEventListener('pointerdown', e => {
    slid = false;
    if (p || e.button || e.target.closest('.pills')) return;
    p = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, log: [] };
  });
  deck.addEventListener('pointermove', e => {
    if (!p || e.pointerId !== p.id) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (!slid) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dy) > Math.abs(dx)) { p = null; return }
      slid = true; p.x = e.clientX; deck.setPointerCapture(p.id); deck.classList.add('drag'); return;
    }
    p.dx = dx; p.log.push([e.timeStamp, e.clientX]); if (p.log.length > 6) p.log.shift();
    let move = -dx / (deck.clientWidth * 1.18);
    if ((!ui.cur && move < 0) || (ui.cur === N && move > 0)) move *= .18;   // nothing further that way: resist
    place(ui.cur + Math.max(-1, Math.min(1, move)));
  });
  const end = e => {
    if (!p || e.pointerId !== p.id) return;
    const { dx, log } = p; p = null;
    if (!slid) return;
    deck.classList.remove('drag'); deck.offsetWidth;
    const a = log[0], b = log[log.length - 1], v = a && b[0] > a[0] && e.timeStamp - b[0] < 80 ? (b[1] - a[1]) / (b[0] - a[0]) : 0;
    // A slow drag past a quarter of the card, or a quick flick, moves on. Otherwise it springs back.
    const far = Math.abs(dx) > deck.clientWidth * .25 && v * dx >= 0, flick = Math.abs(v) > .35 && v * dx > 0 && Math.abs(dx) > 16;
    goTo(ui.cur + (e.type === 'pointerup' && (far || flick) ? (dx < 0 ? 1 : -1) : 0));
  };
  deck.addEventListener('pointerup', end); deck.addEventListener('pointercancel', end);
  deck.addEventListener('dragstart', e => e.preventDefault());
  deck.addEventListener('click', e => { if (slid) { e.stopPropagation(); e.preventDefault(); slid = false } }, true);
}

/* ---------- My activity ---------- */
const drawRing = () => $('ring').innerHTML = ring(N, readCount(), 13);
const dayName = (d, long) => new Date(d + 'T12:00Z').toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC', ...(long && { day: 'numeric', month: 'short' }) });
/* A history that never ends: one panel for each calendar week since they joined, swiped like Screen Time. */
const weekday = d => (new Date(d + 'T12:00Z').getUTCDay() + 6) % 7;          // Monday is 0
const short = d => new Date(d + 'T12:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
// Cards read from that day's own set, so never more than seven. This is what counts towards the streak.
const setRead = d => Logic.setOn(S(), d)?.on.length || 0;
const cardsOn = d => Object.values(S().cards).filter(c => c.r && Sync.dayOf(c.r, S().tz) === d).length;
const opened = d => !!S().days[d]?.o;
// Every date from the first to the last, both included.
const span = (a, b) => { const out = []; for (let d = a; d <= b; d = Logic.addDays(d, 1)) out.push(d); return out };
const bestStreak = (start, today) => Math.max(0, ...span(start, today).filter(d => Logic.complete(S(), d)).map(d => Logic.streak(S(), d)));
const weekPanel = (monday, n, of, start, today) => {
  const days = span(monday, Logic.addDays(monday, 6)), mine = days.filter(d => d >= start && d <= today);
  const avg = mine.reduce((a, d) => a + setRead(d), 0) / mine.length;
  const title = n === of - 1 ? 'This week' : `${short(monday)} to ${short(days[6])}`;
  const arrow = (step, label, d, off) => `<button data-week="${step}" aria-label="${label}" ${off ? 'disabled' : ''}>${icon(d, 18)}</button>`;
  const bar = d => {
    const on = d >= start && d <= today, n = on ? setRead(d) : 0, ok = on && Logic.complete(S(), d);
    return `<div class="${ok ? 'ok' : ''} ${d === today ? 'now' : ''} ${on ? '' : 'off'}" ${on ? `role="img" aria-label="${dayName(d, true)}: ${n} of ${N} cards"` : 'aria-hidden="true"'}><i><u style="height:${n / N * 100}%">${ok ? icon(I.tick, 16) : n ? `<b>${n}</b>` : ''}</u></i><span>${dayName(d).slice(0, 1)}</span></div>`;
  };
  return `<div class="wk" data-n="${n}"><div class="wkhead">${arrow(-1, 'Earlier week', 'M15 6l-6 6 6 6', !n)}<h2>${title}</h2>${arrow(1, 'Later week', 'M9 6l6 6-6 6', n === of - 1)}</div>
<b class="avg">${Math.round(avg * 10) / 10} of ${N}</b><span class="sub">cards a day, on average</span>
<div class="bars">${avg ? `<s style="bottom:calc(24px + ${avg / N} * (100% - 24px))"></s>` : ''}${days.map(bar).join('')}</div>
<p class="tot"><span><b>${mine.filter(opened).length}</b> of ${mine.length} days</span><span><b>${mine.reduce((a, d) => a + cardsOn(d), 0)}</b> cards read</span></p></div>`;
};
const pastWeeks = (start, today) => {
  const first = Logic.addDays(start, -weekday(start)), mondays = span(first, today).filter((_, i) => !(i % 7));
  return `<section class="history"><div class="weeks" id="weeks">${mondays.map((m, n) => weekPanel(m, n, mondays.length, start, today)).join('')}</div>
<p class="note">${mondays.length > 1 ? 'Swipe for earlier weeks. ' : ''}A tick means all ${N} cards were read that day.</p></section>`;
};
// Which week is on show, counted back from this one, so a redraw doesn't jump.
let back_ = 0;
const showWeek = smooth => { const w = $('weeks'), n = w.children.length - 1 - back_; w.scrollTo({ left: n * w.clientWidth, behavior: smooth ? 'smooth' : 'auto' }) };
const drawActivity = () => {
  const s = S(), today = Sync.today(), start = s.sets[0].d, when = d => d === today ? 'Today' : d === Logic.addDays(today, -1) ? 'Yesterday' : dayName(d, true);
  const run = Logic.streak(s, today), done = Logic.complete(s, today), phase = Logic.phase(s, today), had = s.sets.some(x => x.on.length >= N);
  const left = N - (Logic.setOn(s, today)?.on.length || 0), some = `${left} more ${left === 1 ? 'card' : 'cards'} today`;
  const all = Object.values(s.cards).filter(c => c.r).length;
  const h = run ? `${plural(run, 'day')} in a row` : had ? 'Your streak has ended' : 'Start your streak';
  const p = done ? `Today is done. ${nextReady() ? 'Come back tomorrow for seven new cards.' : 'More cards are on their way.'}`
    : phase === 'waiting' ? `New cards are on their way.${run ? " Your streak won't end because of this." : ''}` : run ? `${some} ${left === 1 ? 'makes' : 'make'} it ${run + 1}.` : had ? `${some} ${left === 1 ? 'starts' : 'start'} a new one.` : `${some} and it begins.`;
  // The last ten days, or every day since they joined if that is fewer.
  const age = span(start, today).length, recent = span(age > 10 ? Logic.addDays(today, -9) : start, today), used = recent.filter(opened).length;
  const lately = age < 2 ? '' : `<p class="lately">You've opened Oogway on <b>${used} of the last ${recent.length} days</b>.</p>`;
  const at = {}; window.DAYS.forEach((set, n) => n < s.sets.length && set.forEach((c, i) => at[c.id] = { c, n, i }));
  const rows = Object.values(at), unread = rows.filter(r => s.sets[r.n].d < today && !s.cards[r.c.id]?.r);
  const seen = rows.filter(r => s.cards[r.c.id]?.o && (!ui.liked || s.cards[r.c.id].fb === 'like')).sort((a, b) => s.cards[b.c.id].o - s.cards[a.c.id].o);
  const row = (r, d) => `<button class="lrn" data-set="${r.n}" data-card="${r.i}">${esc(r.c.title)}<span>${when(d)}, ${esc(r.c.theme)}</span></button>`;
  $('act').innerHTML = `<h1 tabindex="-1">${h}</h1><p>${p}</p>${lately}${nudgeRow()}
${pastWeeks(start, today)}
<div class="two"><section><b>${bestStreak(start, today)}</b><span>longest streak, in days</span></section>
<section><b>${all}</b><span>${all === 1 ? 'card' : 'cards'} read so far</span></section></div>
${unread.length ? `<section><h2>Still to finish <small>${plural(unread.length, 'card')}</small></h2><p class="note" style="text-align:start;margin:0 0 6px">From earlier days. Reading these won't change your streak.</p><div class="list" tabindex="0" role="group" aria-label="Cards still to finish">${unread.map(r => row(r, s.sets[r.n].d)).join('')}</div></section>` : ''}
<section><h2>What you've learned so far <small>${plural(seen.length, 'card')}</small></h2>
<div class="filter" role="group" aria-label="Show">${[['all', 'All'], ['liked', 'Liked']].map(([k, n]) => `<button id="f-${k}" data-filter="${k}" aria-pressed="${ui.liked === (k === 'liked')}">${n}</button>`).join('')}</div>
${seen.length ? `<div class="list" id="learned" tabindex="0" role="group" aria-label="Cards you have opened">${seen.map(r => row(r, Sync.dayOf(s.cards[r.c.id].o, s.tz))).join('')}</div>` : `<div class="lrn" style="color:var(--soft);font-weight:400">${ui.liked ? 'No liked cards yet. Tap "I like this" on a card to keep it here.' : 'The cards you open will be listed here.'}</div>`}</section>`;
  if (done) cheer();
  showWeek();
  $('weeks').onscrollend = () => { const w = $('weeks'); back_ = w.children.length - 1 - Math.round(w.scrollLeft / w.clientWidth) };
  // Long lists show two cards and part of the third, and scroll inside their own box.
  $('act').querySelectorAll('.list').forEach(l => {
    if (l.children.length > 3) { l.style.height = `${l.children[2].offsetTop - l.children[0].offsetTop + l.children[2].offsetHeight * .6}px`; l.classList.add('long') }
    l.onscroll = () => l.classList.toggle('bottom', l.scrollTop + l.clientHeight >= l.scrollHeight - 4);
  });
};

/* ---------- panels ---------- */
const link = (n, u) => `<a href="${esc(u)}" target="_blank" rel="noopener">Open ${esc(n)}</a>`;
const show = h => { $('sh').innerHTML = h; if (!$('dlg').open) $('dlg').showModal(); $('sh').scrollTop = 0 };
const close = () => $('dlg').open && $('dlg').close();
let tt; const toast = m => { $('toast').textContent = m; $('toast').classList.add('on'); clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('on'), 4200) };
const sources = c => (c.disputed ? `<h2 id="dt">${esc(c.disputed.title.replace("What's disputed", 'Where accounts differ'))}</h2>${c.disputed.versions.map(v => `<p><b>${esc(v[0])}</b> ${esc(v[1])}</p>`).join('')}<h3>Sources for this story</h3>` : '<h2 id="dt">Sources</h2>')
  + c.sources.map(s => `<div class="s"><b>${esc(s.name)}</b><p>${esc(s.note)}</p>${link(s.name, s.url)}</div>`).join('');

/* ---------- the preview on the welcome screen ---------- */
// A few real cards in a pile. By itself, the top one swipes away as it would under a finger, then goes to the back.
const PEEK = ['mona-lisa-theft', 'blackbird-titanium', 'queens-stepwell'];
let peekTop = 0;
// at: 0 is on top, 1 and 2 are waiting behind, -1 has just been swiped away.
const peekPlace = () => {
  const cs = [...$('peek').children];
  cs.forEach((c, i) => {
    const at = (i - peekTop + cs.length) % cs.length, gone = at === cs.length - 1 && c.dataset.at === '0';
    c.dataset.at = gone ? -1 : at;
  });
};
const peek = () => {
  if ($('peek').children.length) return;
  const all = window.DAYS.flat(), chosen = PEEK.map(id => all.find(c => c.id === id)).filter(Boolean);
  $('peek').innerHTML = (chosen.length ? chosen : all.slice(0, PEEK.length)).map(c => `<div class="mini">${pic(c)}<div><span>${esc(c.theme)}</span><b>${head(c.title)}</b></div></div>`).join('');
  peekPlace();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  setInterval(() => { if (ui.screen === 'welcome' && !document.hidden) { peekTop = (peekTop + 1) % $('peek').children.length; peekPlace() } }, 2400);
};
// Once a card is off the screen it slips in at the back of the pile, unseen.
$('peek').addEventListener('transitionend', e => { if (e.target.dataset.at === '-1') e.target.dataset.at = $('peek').children.length - 1 });

/* ---------- moving between screens ---------- */
const go = (s, focus = true) => {
  close(); keepTime(); $('toast').classList.remove('on'); ui.screen = s;
  document.querySelectorAll('.screen').forEach(m => m.hidden = m.id !== s);
  if (s === 'activity') { back_ = 0; drawActivity() }
  if (s === 'feed') { drawRing(); goTo(ui.cur); if (!ui.hinted) hint() }
  $(s).scrollTop = 0;
  if (focus) $(s).querySelector('h1')?.focus({ preventScroll: true });
};
// Opens a day's cards at the first one that isn't read yet, or at a chosen card.
const showSet = (n, card) => {
  ui.view = Math.max(0, Math.min(n, latest(), ready() - 1)); ui.touched = false;
  if (Object.values(S().cards).filter(c => c.o).length > 1) ui.hinted = true;
  CARDS = window.DAYS[ui.view];
  const first = CARDS.findIndex((_, i) => !isRead(i));
  ui.cur = card ?? (first < 0 ? N : first);
  buildDeck(); go('feed', false);
};
const say = (h, p, buttons = '', busy) => {
  $('say').innerHTML = `${busy ? `<div class="spin">${ring(N, 2, 8)}</div>` : ''}<h1 tabindex="-1">${h}</h1><p>${p}</p>${buttons}`;
  go('msg');
};
const welcome = (error = '') => {
  $('err').textContent = error; $('code').value ||= linkCode || Sync.lastCode(); $('enterb').disabled = false;
  go('welcome', false);
  peek();
};
const STOPPED = { code: "We don't recognise that code. Check it against your invite.", off: 'This code has been switched off. Please ask whoever invited you.' };
const NO_NET = "We couldn't connect. Check your internet and try again.";

// The first time, the top card wiggles left twice and settles back, to show that it can be swiped.
const hint = () => setTimeout(() => {
  if (ui.screen !== 'feed' || ui.hinted || ui.cur || $('deck').classList.contains('drag') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  [.16, 0, .16, 0].forEach((f, k) => setTimeout(() => ui.screen === 'feed' && !ui.cur && !$('deck').classList.contains('drag') && place(f), k * 340));
}, 900);
// A message can't show above an open panel, so it waits until the panel closes.
let waiting = '';
const tell = () => { if (waiting && !$('dlg').open) { toast(waiting); waiting = '' } };
$('dlg').addEventListener('close', tell);

/* ---------- opening the app, and new days ---------- */
// Loads the card list again, so a page left open since yesterday finds sets added since.
const loadCards = () => new Promise(done => {
  const s = document.createElement('script');
  s.src = 'cards.js?t=' + Date.now(); s.onload = s.onerror = () => { s.remove(); done() };
  document.body.append(s);
});
const route = () => {
  const phase = Logic.phase(S(), Sync.today()), mine = '<button class="txt" data-go="activity">My activity</button>';
  if (phase === 'waiting') return say('New cards are on their way', "The next seven aren't ready yet. Please check back a little later. This won't end your streak.", `<button class="cta" data-today>Check again</button>${mine}`);
  showSet(latest());
};
let opening = false, lost = false;
const openDay = async (begin, quiet) => {
  if (opening) return;
  opening = true;
  if (!begin && !quiet) say('Getting your cards', 'One moment.', '', true);
  try {
    if (!begin) await loadCards();
    const r = await Sync.open(ready(), begin);
    lost = false;
    if (!r.ok) return;                                  // stopped() has shown why
    if (!r.started) return welcome();
    keepCode();
    if (S().sets.length > ready()) await loadCards();
    if (!quiet) return route();
    // The cards were already on screen. Only swap them if the friend hasn't started on them.
    if (latest() > ui.view && Logic.phase(S(), Sync.today()) === 'today' && ui.screen === 'feed') {
      if (ui.touched) toast("Today's new cards are ready. You'll find them after these.");
      else showSet(latest());
    } else if (ui.screen === 'feed') { cards.slice(0, N).forEach((_, i) => marks(i)); drawRing(); drawPos() }
    if (ui.cur === N && ui.screen === 'feed') drawEnd();
    if (ui.screen === 'activity') drawActivity();
  } catch {
    lost = true;
    if (quiet) return;
    if (!S()) return welcome(NO_NET);
    showSet(latest());
    toast('No internet, so these are your last cards. New ones will load once you are back online.');
  } finally { opening = false }
};
Sync.onStop.call = why => welcome(STOPPED[why] || NO_NET);
const goToday = () => newDay() ? openDay() : showSet(latest());

document.addEventListener('click', e => {
  const a = e.target.closest('#sh a');
  if (a) log('link', a.href);
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset, c = CARDS[ui.cur];
  if (d.week) { back_ -= +d.week; showWeek(true) }
  if (d.go) { if (d.go === 'activity') Sync.log('tap', 0, '', 'My activity'); go(d.go) }
  if ('today' in d) goToday();
  if (d.filter) { ui.liked = d.filter === 'liked'; if (ui.liked) Sync.log('tap', 0, '', 'Liked filter'); drawActivity(); $('f-' + d.filter).focus({ preventScroll: true }) }
  if (d.pos) goTo(+d.pos);
  if (d.card) { showSet(+d.set, +d.card); ui.touched = ui.hinted = true; drawPos() }
  if (d.open) { log('sources'); show(sources(c)) }
  if (d.q) {
    const f = c.followups[d.q]; log('follow', +d.q, f.q); marks(ui.cur);
    show(`<h2 id="dt">${esc(f.q)}</h2><p>${esc(f.a)}</p>${f.sources.map(s => `<div class="s"><p>Source: ${esc(s.name)}</p>${link(s.name, s.url)}</div>`).join('')}`);
  }
  if (d.fb) {
    const on = saved(c).fb === d.fb ? '' : d.fb; log('fb', on, on || 'taken back'); marks(ui.cur);
    if (on) toast('Thanks. This helps us choose future cards.');
  }
});
$('enter').onsubmit = async e => {
  e.preventDefault(); $('code').blur();
  const code = $('code').value.trim().toLowerCase(), b = $('enterb');
  if (!code || opening) return;
  b.disabled = true; b.textContent = 'One moment'; $('err').textContent = '';
  Sync.use(code); await openDay(true);
  b.disabled = false; b.textContent = "See today's 7";
};
$('x').onclick = close;
$('cheerb').onclick = () => $('cheer').close();
$('dlg').addEventListener('click', e => { if (e.target === $('dlg')) close() });

/* ---------- time ---------- */
// Counts only while a card is on screen, and pauses a minute after the last touch.
let secs = 0, touchedAt = Date.now(), hiddenAt = 0;
['pointerdown', 'pointermove', 'keydown', 'scroll'].forEach(k => addEventListener(k, () => { touchedAt = Date.now() }, { capture: true, passive: true }));
const keepTime = () => { if (secs && S() && ui.cur < N) log('time', secs); secs = 0 };
setInterval(() => {
  if (document.hidden || ui.screen !== 'feed' || ui.cur === N || Date.now() - touchedAt > 60000) return;
  if (++secs >= 30) keepTime();
}, 1000);
const away = () => { if (hiddenAt) return; hiddenAt = Date.now(); keepTime(); Sync.flush(true) };
const back = () => {
  if (!hiddenAt) return;
  const gone = Date.now() - hiddenAt; hiddenAt = 0; touchedAt = Date.now();
  if (!S() || ui.screen === 'welcome') return;
  // Back on a new day: get the new set, unless they only looked away for a moment while finishing.
  if (newDay() && (gone > 5 * 60000 || ui.screen !== 'feed')) openDay();
  else Sync.flush();
};
document.addEventListener('visibilitychange', () => document.hidden ? away() : back());
addEventListener('pagehide', away); addEventListener('pageshow', back);
addEventListener('online', () => { if (S() && lost) openDay(false, true); else Sync.flush() });
addEventListener('hashchange', () => location.reload());

/* ---------- start ---------- */
const linkCode = (/^#([a-z0-9]{3,30})$/i.exec(location.hash) || [])[1]?.toLowerCase() || '';
const first = linkCode || Sync.lastCode();
if (!first) welcome();
else if (Sync.use(first) && !newDay() && latest() < ready()) { keepCode(); showSet(latest()); openDay(false, true) }
else openDay();
}
