// TEST ONLY. Pretends all seven of today's cards are read. Nothing is sent anywhere.
const Sync = (() => {
  let code = 'demo123', state = null;
  const dayOf = (t, tz) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(t);
  const make = () => {
    const t = Date.now(), tz = Intl.DateTimeFormat().resolvedOptions().timeZone, s = Logic.begin(t, tz), ids = window.DAYS[0].map(c => c.id);
    s.sets.push({ d: dayOf(t, tz), last: t, on: ids.slice() });
    ids.forEach(id => { s.cards[id] = { n: 0, s: 20, o: t, r: t } });
    s.days[dayOf(t, tz)] = { s: 140, o: 1 };
    return s;
  };
  return {
    get state() { return state }, get code() { return code }, now: () => Date.now(), dayOf, onStop: { call() {} }, flush() {},
    today: () => dayOf(Date.now(), state.tz), lastCode: () => code,
    use(c) { code = c; state ||= make(); return true },
    open: async () => ({ ok: true, started: true }),
    log(k, n, c, v, x) { Logic.apply(state, { k, n, c, v, x, t: Date.now() }, dayOf) },
  };
})();
if (!location.hash) history.replaceState(null, '', '#demo123');
