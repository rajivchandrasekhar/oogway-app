// The rules for days, streaks and progress. The app and the Google script both run this file
// (tools/build-script.py copies it into backend/Code.gs), so they always agree.
// Nothing in here reads the clock: the caller passes the time in, and dayOf(time, zone) gives 'YYYY-MM-DD'.
var Logic = (function () {
  var N = 7;                    // cards in a set
  var TOTAL = 7;                // sets in the whole test
  var LIVE_GAP = 30 * 60000;    // reading that runs past midnight still counts for the day it began, up to a pause this long

  function begin(t, zone) { return { v: 1, start: t, tz: zone, goal: 3, sets: [], cards: {}, days: {}, wait: {}, dev: {} }; }
  function last(s) { return s.sets[s.sets.length - 1]; }
  function addDays(day, n) { var p = day.split('-'); return new Date(Date.UTC(+p[0], p[1] - 1, +p[2] + n)).toISOString().slice(0, 10); }
  function day(s, d) { return s.days[d] || (s.days[d] = { s: 0, o: 0 }); }

  // Called when the app is opened. `ready` is how many full sets the app holds. Returns true if a new set was unlocked.
  function open(s, t, ready, dayOf) {
    var d = dayOf(t, s.tz), l = last(s);
    if (l && d <= l.d) return false;
    if (s.sets.length < Math.min(ready, TOTAL)) { s.sets.push({ d: d, last: t, on: [] }); return true; }
    if (s.sets.length < TOTAL) s.wait[d] = 1;
    return false;
  }
  // 'today': the newest set belongs to this day. 'waiting': the next set isn't ready. 'done': there are no more sets.
  function phase(s, d) { var l = last(s); return l && l.d >= d ? 'today' : s.sets.length >= TOTAL ? 'done' : 'waiting'; }

  // One thing the friend did: k is what, c the card, n the card's set, v a detail, t the time.
  function apply(s, e, dayOf) {
    var set = s.sets[e.n], d = dayOf(e.t, s.tz), live = false;
    if (set) {
      live = d === set.d || (d > set.d && e.t - set.last < LIVE_GAP);
      if (live) { set.last = Math.max(set.last, e.t); d = set.d; }
    }
    if (e.k === 'goal') { s.goal = Math.max(2, Math.min(5, +e.v || 3)); return; }
    if (!set || !e.c) return;
    var c = s.cards[e.c] || (s.cards[e.c] = { n: e.n, s: 0 });
    if (e.k === 'open') { c.o = c.o || e.t; day(s, d).o = 1; }
    if (e.k === 'read') { c.r = c.r || e.t; if (live && set.on.indexOf(e.c) < 0) set.on.push(e.c); }
    if (e.k === 'time') { var v = Math.max(0, Math.min(60, +e.v || 0)); c.s += v; day(s, d).s += v; }
    if (e.k === 'fb') c.fb = e.v === 'like' || e.v === 'less' ? e.v : '';
    if (e.k === 'sources') c.src = 1;
    if (e.k === 'follow') { c.q = c.q || []; if (c.q.indexOf(+e.v) < 0) c.q.push(+e.v); }
  }

  function setOn(s, d) { for (var i = 0; i < s.sets.length; i++) if (s.sets[i].d === d) return s.sets[i]; return null; }
  function complete(s, d) { var x = setOn(s, d); return !!x && x.on.length >= N; }
  // Completed days in a row up to today. Today not being finished yet doesn't end it,
  // and neither does a day when the friend came but the next set wasn't ready.
  function streak(s, d) {
    var n = complete(s, d) ? 1 : 0;
    for (d = addDays(d, -1); ; d = addDays(d, -1)) {
      if (complete(s, d)) n++;
      else if (!s.wait[d]) return n;
    }
  }
  function summary(s, startDay) {
    var days = Object.keys(s.days).filter(function (d) { return s.days[d].o; }), secs = 0, back = 0;
    Object.keys(s.days).forEach(function (d) { secs += s.days[d].s; });
    days.forEach(function (d) { if (d > startDay && d <= addDays(startDay, 7)) back++; });
    return { opened: days.length, completed: s.sets.filter(function (x) { return x.on.length >= N; }).length,
      minutes: days.length ? Math.round(secs / 6 / days.length) / 10 : 0, back: back, met: back >= 3 };
  }
  return { N: N, TOTAL: TOTAL, begin: begin, open: open, phase: phase, apply: apply, last: last, addDays: addDays, setOn: setOn, complete: complete, streak: streak, summary: summary };
})();
