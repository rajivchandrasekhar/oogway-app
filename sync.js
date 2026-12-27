// Saving. What the friend does shows at once, is kept on the phone, and is sent to the Google Sheet in the background.
// If sending fails, it stays on the phone and is tried again. The Sheet's copy is the one that counts.
const Sync = (() => {
  const store = {                                   // some browsers block storage: then it lasts until the page closes
    get: k => { try { return JSON.parse(localStorage.getItem(k)) } catch { return null } },
    set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} },
    del: k => { try { localStorage.removeItem(k) } catch {} },
    keys: p => { try { return Object.keys(localStorage).filter(k => k.startsWith(p)) } catch { return [] } },
  };
  const dev = Math.random().toString(36).slice(2, 10);   // names this visit, so nothing is counted twice
  let code = '', state = null, off = 0, seq = 0, queue = [], chain = Promise.resolve(), timer, wait = 0;
  const onStop = { call: () => {} };

  const now = () => Date.now() + off;                    // Google's time, whatever the phone's clock says
  const dayOf = (t, tz) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(t).map(x => [x.type, x.value]));
    return `${p.year}-${p.month}-${p.day}`;
  };
  const keep = () => { store.set('oogway:s:' + code, { state, off }); queue.length ? store.set(`oogway:q:${code}:${dev}`, queue) : store.del(`oogway:q:${code}:${dev}`) };
  const forget = () => { store.keys(`oogway:s:${code}`).concat(store.keys(`oogway:q:${code}:`)).forEach(store.del); state = null; queue = [] };

  const ask = async (body, hurry) => {
    if (!window.OOGWAY_API) throw new Error('No address in config.js');
    const sent = Date.now(), stop = new AbortController(), t = setTimeout(() => stop.abort(), 45000);
    try {
      // Plain text and no sign-in: the kind of request a browser lets a page send to Google directly.
      const res = await fetch(window.OOGWAY_API, { method: 'POST', body: JSON.stringify({ code, ...body }), credentials: 'omit', keepalive: !!hurry, signal: stop.signal });
      const r = await res.json();
      if (r.why === 'error') throw new Error(r.detail);
      if (r.now) off = Math.round(r.now - (sent + Date.now()) / 2);
      return r;
    } finally { clearTimeout(t) }
  };
  const age = e => { const { w, t, ...rest } = e; return { ...rest, ago: Math.max(0, Date.now() - w) } };
  const batches = () => {
    const mine = `oogway:q:${code}:${dev}`;
    const left = store.keys(`oogway:q:${code}:`).filter(k => k !== mine).slice(0, 10).map(k => ({ d: k.split(':')[3], e: store.get(k) || [] }));
    return [...left, { d: dev, e: queue }].filter(b => b.e.length).map(b => ({ d: b.d, e: b.e.slice(0, 200).map(age) }));
  };
  const take = r => {
    if (!r.ok) { forget(); onStop.call(r.why); return r }
    if (!r.started) { forget(); return r }
    Object.keys(r.ack).forEach(d => {
      if (d === dev) { queue = queue.filter(e => e.i > r.ack[d]); return }
      const k = `oogway:q:${code}:${d}`, rest = (store.get(k) || []).filter(e => e.i > r.ack[d]);
      rest.length ? store.set(k, rest) : store.del(k);
    });
    state = r.state;
    queue.forEach(e => Logic.apply(state, e, dayOf));
    keep();
    return r;
  };
  // Requests go one after another, so an old answer can't replace a newer one.
  const inLine = work => { const p = chain.then(work); chain = p.catch(() => {}); return p };

  const flush = hurry => {
    clearTimeout(timer);
    if (!code || !state) return;
    const work = async () => {
      const q = code && state ? batches() : [];
      if (!q.length) return;
      try { take(await ask({ q }, hurry)); wait = 0; if (queue.length) later(1000) }
      catch { wait = Math.min(60000, wait * 3 || 4000); later(wait) }
    };
    return hurry ? work() : inLine(work);              // when the page is closing there is no time to queue
  };
  const later = ms => { clearTimeout(timer); timer = setTimeout(flush, ms) };

  return {
    get state() { return state }, get code() { return code }, now, dayOf, onStop, flush,
    today: () => dayOf(now(), state.tz),
    lastCode: () => store.get('oogway:last') || '',
    // Picks up what this phone remembers for a code. True if there was something.
    use(c) {
      if (c !== code) { code = c; queue = []; state = null }
      const s = store.get('oogway:s:' + code);
      if (s && s.state) { state = s.state; off = s.off || 0 }
      return !!state;
    },
    open: (ready, begin) => inLine(async () => {
      const r = take(await ask({ open: 1, ready, begin: begin ? 1 : 0, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, q: batches() }));
      if (r.started) store.set('oogway:last', code);
      return r;
    }),
    log(k, n, c, v, x) {
      const e = { i: ++seq, k, n, c, v, x, w: Date.now(), t: now() };
      Logic.apply(state, e, dayOf);
      queue.push(e); keep(); later(Math.max(4000, wait));
    },
  };
})();
