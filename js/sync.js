/*
 * PULSE sync: keeps workout history the same on both phones when they pair.
 * ------------------------------------------------------------------------
 * Each device keeps its own ledger (`mine`: history, minutes, kcal, form log) and a copy of every
 * other device's ledger it has heard about (`others`, keyed by device id). The history, minutes,
 * kcal and form log the app shows are recomputed as mine + others, so a workout counts once
 * no matter which phone ran it, and two workouts on the same day on different phones both count.
 * On pairing (and after a workout or a calibration) each side sends its ledgers; the receiver
 * keeps the newest copy of each device's ledger. Calibration (per exercise) keeps the newest.
 * Messages are split into small pieces because phones limit the size of one WebRTC message.
 * Nothing goes to a server: it uses the direct link the trainer already has.
 */
(function (global) {
  'use strict';

  const KEY = 'pulse.v1', CAL = 'pulse.trainer.cal', PIECE = 12000;
  const read = k => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch (e) { return {}; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } };
  const isDay = k => /^\d{4}-\d{2}-\d{2}$/.test(k);
  const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

  // Give a saved state a device id and its own ledger (older saves: everything so far is this device's)
  function ensure(st) {
    if (!st.dev) st.dev = newId();
    if (!st.mine) st.mine = { history: st.history || {}, mins: st.mins || {}, kcal: st.kcal || {}, form: st.form || {}, at: Date.now() };
    if (!st.others || typeof st.others !== 'object') st.others = {};
    recompute(st);
    return st;
  }
  // The combined view the app reads: mine + every other device
  function recompute(st) {
    const h = {}, m = {}, kc = {}, f = {};
    for (const L of [st.mine].concat(Object.values(st.others))) {
      if (!L) continue;
      for (const k in L.history || {}) if (isDay(k) && Array.isArray(L.history[k])) h[k] = (h[k] || []).concat(L.history[k]);
      for (const k in L.mins || {}) if (isDay(k) && +L.mins[k] > 0) m[k] = (m[k] || 0) + +L.mins[k];
      for (const k in L.kcal || {}) if (isDay(k) && +L.kcal[k] > 0) kc[k] = (kc[k] || 0) + +L.kcal[k];
      for (const k in L.form || {}) if (isDay(k) && Array.isArray(L.form[k])) f[k] = (f[k] || []).concat(L.form[k]);
    }
    st.history = h; st.mins = m; st.kcal = kc; st.form = f;
    return st;
  }
  // Record a change to this device's ledger (the caller has already edited st.mine)
  const touched = st => { st.mine.at = Date.now(); recompute(st); };

  // What we send: every ledger we know (ours newest), plus calibration
  function payload(st) {
    const ledgers = Object.assign({}, st.others, { [st.dev]: st.mine });
    return { t: 'sync', v: 1, dev: st.dev, ledgers, cal: read(CAL) };
  }
  // Take what the other phone sent. Returns { changed, cal } (cal = true if calibration changed)
  function apply(st, msg) {
    let changed = false, cal = false;
    if (!msg || msg.v !== 1 || typeof msg.ledgers !== 'object') return { changed, cal };
    for (const id in msg.ledgers) {
      const L = msg.ledgers[id];
      if (id === st.dev || !L || typeof L !== 'object' || !/^[a-z0-9]{6,20}$/.test(id)) continue;
      const have = st.others[id];
      if (!have || (+L.at || 0) > (+have.at || 0)) { st.others[id] = clean(L); changed = true; }
    }
    if (msg.cal && typeof msg.cal === 'object') {
      const mineCal = read(CAL);
      for (const ex in msg.cal) {
        const c = msg.cal[ex];
        if (!c || typeof c !== 'object' || !(+c.rest >= 0) || !(+c.peak >= 0)) continue;
        if (!mineCal[ex] || (+c.at || 0) > (+mineCal[ex].at || 0)) { mineCal[ex] = { rest: +c.rest, peak: +c.peak, at: +c.at || 0 }; cal = true; }
      }
      if (cal) write(CAL, mineCal);
    }
    if (changed) recompute(st);
    return { changed, cal };
  }
  // keep only the fields we use, in the shapes we expect
  function clean(L) {
    const out = { history: {}, mins: {}, kcal: {}, form: {}, at: +L.at || 0 };
    for (const k in L.history || {}) if (isDay(k) && Array.isArray(L.history[k])) out.history[k] = L.history[k].filter(x => typeof x === 'string').slice(0, 20);
    for (const k in L.mins || {}) if (isDay(k) && +L.mins[k] > 0 && +L.mins[k] < 1000) out.mins[k] = Math.round(+L.mins[k]);
    for (const k in L.kcal || {}) if (isDay(k) && +L.kcal[k] > 0 && +L.kcal[k] < 10000) out.kcal[k] = Math.round(+L.kcal[k]);
    for (const k in L.form || {}) if (isDay(k) && Array.isArray(L.form[k])) out.form[k] = L.form[k].filter(r => r && typeof r.n === 'string').slice(0, 100)
      .map(r => ({ w: String(r.w || ''), ex: String(r.ex || ''), n: r.n.slice(0, 40), good: +r.good || 0, total: +r.total || 0, avg: +r.avg || 0, top: Array.isArray(r.top) ? r.top.slice(0, 2) : [] }));
    return out;
  }

  // ---- sending in pieces
  function send(sendFn, msg) {
    const s = JSON.stringify(msg), id = newId(), n = Math.ceil(s.length / PIECE) || 1;
    for (let i = 0; i < n; i++) sendFn({ t: 'syncpart', id, i, n, s: s.slice(i * PIECE, (i + 1) * PIECE) });
  }
  const parts = {};
  // feed every 'syncpart' message here; returns the whole message once all pieces arrived
  function receive(m) {
    if (!m || m.t !== 'syncpart' || typeof m.s !== 'string' || !(m.n > 0 && m.n < 2000)) return null;
    const p = parts[m.id] = parts[m.id] || { n: m.n, got: 0, s: [] };
    if (p.s[m.i] === undefined) { p.s[m.i] = m.s; p.got++; }
    if (p.got < p.n) return null;
    delete parts[m.id];
    try { return JSON.parse(p.s.join('')); } catch (e) { return null; }
  }

  // For pages that don't hold the app state in memory (the trainer): load, change, save
  // (a device id is saved the moment it's made, so this phone always syncs under the same id)
  const loadState = () => { const raw = read(KEY), fresh = !(raw.dev && raw.mine); const st = ensure(raw); if (fresh) write(KEY, st); return st; };
  const saveState = st => write(KEY, st);

  global.PulseSync = { ensure, recompute, touched, payload, apply, send, receive, loadState, saveState };
})(typeof window !== 'undefined' ? window : globalThis);
