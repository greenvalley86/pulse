/* PULSE app: views, navigation, workout player */
(function () {
  'use strict';
  const { Figure } = PulseFigure;
  const D = PulseData;

  // ---------------------------------------------------------------- state
  const KEY = 'pulse.v1';
  const DEFAULTS = { body: 'female', sound: true, voice: true, rest: 40, silentSound: true, coachVoice: 'natural', trainerCode: '', formLevel: 'normal', camView: true, camMirror: true, units: 'imperial', sex: '', age: null, heightCm: null, weightKg: null };
  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  const saved = load();
  // history: { 'YYYY-MM-DD': [workoutId, ...] } kept forever. mins: actual minutes per day (newer entries).
  // form: { 'YYYY-MM-DD': [{ w, ex, n, good, total, avg, top }] } set summaries from the camera trainer
  // mine/others/dev: per-device ledgers so both paired phones show the same history (js/sync.js);
  // history/mins/kcal/form are the combined view, recomputed from them
  const state = { settings: Object.assign({}, DEFAULTS, saved.settings || {}), form: saved.form || {}, history: saved.history || {}, mins: saved.mins || {}, kcal: saved.kcal || {}, lastBackup: saved.lastBackup || null,
    dev: saved.dev, mine: saved.mine, others: saved.others };
  const freshLedger = !(saved.dev && saved.mine);
  window.PulseSync.ensure(state);
  if (freshLedger) save();
  // this phone is set up as the camera trainer: open that instead (the trainer page has a button back)
  if (state.settings.role === 'trainer' && !/[?&](demo|pair|workout)=/.test(location.search)) location.replace('trainer.html');
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode */ } }

  // ---------------------------------------------------------------- utils
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dateKey = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const mmss = s => { s = Math.max(0, Math.ceil(s)); const m = Math.floor(s / 60); return m ? m + ':' + String(s % 60).padStart(2, '0') : String(s); };
  const mins = s => Math.round(s / 60);
  const TYPE = {
    hiit: { label: 'HIIT', color: 'var(--c-hiit)', icon: 'flame' },
    strength: { label: 'Strength', color: 'var(--c-strength)', icon: 'dumbbell' },
    pilates: { label: 'Pilates', color: 'var(--c-pilates)', icon: 'lotus' },
    rest: { label: 'Rest', color: 'var(--c-rest)', icon: 'moon' }
  };

  // ---------------------------------------------------------------- icons
  const P = {
    today: '<rect x="3.5" y="5" width="17" height="15.5" rx="3.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><circle cx="12" cy="15" r="1.7" fill="currentColor" stroke="none"/>',
    plan: '<path d="M9.5 6.5h10M9.5 12h10M9.5 17.5h10"/><circle cx="5" cy="6.5" r="1.4" fill="currentColor" stroke="none"/><circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="5" cy="17.5" r="1.4" fill="currentColor" stroke="none"/>',
    settings: '<path d="M4 7.5h9M18.5 7.5H20M4 16.5h3M11.5 16.5H20"/><circle cx="15.7" cy="7.5" r="2.4"/><circle cx="9.2" cy="16.5" r="2.4"/>',
    play: '<path d="M8 5.2v13.6c0 .8.9 1.3 1.6.9l10.4-6.8c.6-.4.6-1.3 0-1.7L9.6 4.3C8.9 3.9 8 4.4 8 5.2z" fill="currentColor" stroke="none"/>',
    pause: '<rect x="6" y="4.5" width="4.2" height="15" rx="1.4" fill="currentColor" stroke="none"/><rect x="13.8" y="4.5" width="4.2" height="15" rx="1.4" fill="currentColor" stroke="none"/>',
    prev: '<path d="M17.5 6.2v11.6c0 .7-.8 1.1-1.4.7l-8-5.8a.9.9 0 0 1 0-1.4l8-5.8c.6-.4 1.4 0 1.4.7z" fill="currentColor" stroke="none"/><path d="M6 6v12"/>',
    next: '<path d="M6.5 6.2v11.6c0 .7.8 1.1 1.4.7l8-5.8a.9.9 0 0 0 0-1.4l-8-5.8c-.6-.4-1.4 0-1.4.7z" fill="currentColor" stroke="none"/><path d="M18 6v12"/>',
    close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    mirror: '<path d="M12 3.5v17"/><path d="M9 7L4 17h5zM15 7l5 10h-5z"/>',
    back: '<path d="M15 4.5L7.5 12l7.5 7.5"/>',
    chev: '<path d="M9.5 5.5L16 12l-6.5 6.5"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    flame: '<path d="M12 2.8c.9 3.6 5.8 5.6 5.8 10.8a5.8 5.8 0 0 1-11.6 0c0-2.5 1.2-4.1 2.5-5.2.2 1.7 1 2.8 2.1 3.2C10.4 8.7 11.3 5.3 12 2.8z"/>',
    dumbbell: '<path d="M6.5 7.5v9M17.5 7.5v9M3.5 10v4M20.5 10v4M6.5 12h11"/>',
    lotus: '<path d="M12 19.5c-2.4-2.1-3.4-4.6-3.4-7.3 0-2.6 1.3-5.2 3.4-7.4 2.1 2.2 3.4 4.8 3.4 7.4 0 2.7-1 5.2-3.4 7.3zM12 19.5c-4.6 0-8-2.5-9-6.3 3.1-.2 5.6.6 7.2 2.6M12 19.5c4.6 0 8-2.5 9-6.3-3.1-.2-5.6.6-7.2 2.6"/>',
    moon: '<path d="M19.5 14.6A8.2 8.2 0 0 1 9.4 4.5a8.2 8.2 0 1 0 10.1 10.1z"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    sound: '<path d="M4 9.5h3.2L11.5 6v12l-4.3-3.5H4z"/><path d="M15 9.2a4 4 0 0 1 0 5.6M17.6 6.6a7.6 7.6 0 0 1 0 10.8"/>',
    mute: '<path d="M4 9.5h3.2L11.5 6v12l-4.3-3.5H4z"/><path d="M15.5 9.5l5 5M20.5 9.5l-5 5"/>',
    drop: '<path d="M12 3.5c3 4 6.2 7 6.2 10.6a6.2 6.2 0 0 1-12.4 0C5.8 10.5 9 7.5 12 3.5z"/>',
    walk: '<circle cx="13" cy="4.5" r="1.8"/><path d="M10.5 21l2-6.5-2.5-2.5 1-4.5 3.5 3 3 .5M9.5 21l-1-4M11 7.5L7.5 9 6 12.5"/>',
    bed: '<path d="M3 18.5V6.5M3 14.5h18v4M21 14.5v-3a3 3 0 0 0-3-3h-7v6"/><circle cx="7" cy="11.5" r="2"/>',
    mat: '<rect x="3" y="9" width="18" height="6" rx="3"/><path d="M7 9v6"/>',
    band: '<path d="M4 18c3-9 13-9 16 0"/><circle cx="4" cy="18" r="1.5"/><circle cx="20" cy="18" r="1.5"/>',
    heart: '<path d="M12 20s-7.5-4.4-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.6 12 20 12 20z"/>',
    progress: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2" fill="currentColor" stroke="none"/><rect x="3.5" y="13.5" width="7" height="7" rx="2" fill="currentColor" stroke="none"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>',
    share: '<path d="M12 3.5v11M7.5 8L12 3.5 16.5 8"/><path d="M6 11.5H5a1.5 1.5 0 0 0-1.5 1.5v6A1.5 1.5 0 0 0 5 20.5h14a1.5 1.5 0 0 0 1.5-1.5v-6a1.5 1.5 0 0 0-1.5-1.5h-1"/>',
    download: '<path d="M12 3.5v11M7.5 10L12 14.5 16.5 10"/><path d="M4 17v1.5A2 2 0 0 0 6 20.5h12a2 2 0 0 0 2-2V17"/>',
    left: '<path d="M14.5 6L8.5 12l6 6"/>',
    right: '<path d="M9.5 6l6 6-6 6"/>',
    fire: '<path d="M12 21c-3.6 0-6.2-2.5-6.2-6 0-2.9 1.7-4.6 3.2-6.1.3 1.6 1 2.6 2 3-.4-3.3.9-6.2 3-8.4.6 3.4 4.4 5.6 4.4 11.1 0 3.6-2.7 6.4-6.4 6.4z"/><path d="M12 21c-1.5 0-2.6-1.1-2.6-2.6 0-1.6 1.4-2.5 2.6-3.9 1.2 1.4 2.6 2.3 2.6 3.9 0 1.5-1.1 2.6-2.6 2.6z"/>',
    yt: '<rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="M10 9.2v5.6l4.8-2.8z" fill="currentColor" stroke="none"/>',
    sparkle: '<path d="M12 3.5l1.8 5.2 5.2 1.8-5.2 1.8L12 17.5l-1.8-5.2L5 10.5l5.2-1.8z"/><path d="M18.5 16.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>'
  };
  const icon = (n, extra) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra || ''}>${P[n]}</svg>`;

  // ---------------------------------------------------------------- figures
  function animFor(step) {
    const a = PulseAnims[step.a];
    if (!a) return null;
    if (step.mirror && (a.view || 'side') !== 'side') return { anim: PulseAnimMirror(step.a), flip: false };
    return { anim: a, flip: !!step.mirror };
  }
  function playFig(fig, step) {
    const r = step && animFor(step);
    if (r) fig.play(r.anim, r.flip);
  }
  // Instantiate every [data-fig] placeholder inside root
  function mountFigures(root) {
    $$('[data-fig]', root).forEach(el => {
      const fig = new Figure(el, { body: state.settings.body, static: el.dataset.static === '1', aspect: +(el.dataset.aspect || 1) });
      playFig(fig, { a: el.dataset.fig, mirror: el.dataset.mirror === '1' });
    });
  }

  // ---------------------------------------------------------------- audio & voice
  // iPhone note: Web Audio is muted by the Silent switch unless the page is in "media playback" mode.
  // navigator.audioSession (iOS 16.4+) switches that on; older iOS gets the same effect from a looping
  // silent <audio> element. Playback mode can pause music from other apps, hence the setting.
  function silentWavUrl() {
    const n = 4000, b = new ArrayBuffer(44 + n), v = new DataView(b);
    const w = (o, str) => { for (let i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true);
    for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
    return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
  }
  const audio = {
    ctx: null, keepEl: null,
    session(type) { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch (e) { /* unsupported */ } },
    unlock() {
      this.session(state.settings.silentSound ? 'playback' : 'ambient');
      try {
        if (!this.ctx) { const C = window.AudioContext || window.webkitAudioContext; if (C) this.ctx = new C(); }
        if (this.ctx && this.ctx.state !== 'running') this.ctx.resume();
        if (this.ctx) { const b = this.ctx.createBuffer(1, 1, 22050), s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.ctx.destination); s.start(0); }
      } catch (e) { /* no audio */ }
      if (state.settings.silentSound && !navigator.audioSession) this.keepAlive(true);
    },
    keepAlive(on) {
      try {
        if (on) {
          if (!this.keepEl) { this.keepEl = new Audio(silentWavUrl()); this.keepEl.loop = true; this.keepEl.setAttribute('playsinline', ''); }
          const pr = this.keepEl.play(); if (pr && pr.catch) pr.catch(() => {});
        } else if (this.keepEl) this.keepEl.pause();
      } catch (e) { /* ignore */ }
    },
    release() { this.keepAlive(false); this.session('auto'); },
    beep(freq, dur, vol, wave) {
      if (!state.settings.sound || !this.ctx) return;
      try {
        // after speech, a call or backgrounding, iOS can leave the context suspended or "interrupted"
        if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
        const t = this.ctx.currentTime + .01, o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.type = wave || 'triangle'; o.frequency.value = freq || 880;
        g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol || .22, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + (dur || .12));
        o.connect(g); g.connect(this.ctx.destination); o.start(t); o.stop(t + (dur || .12) + .03);
      } catch (e) { /* ignore */ }
    },
    countdown(final) { this.beep(final ? 1175 : 880, final ? .22 : .13, .42); },
    tick() { this.beep(700, .05, .16, 'sine'); },
    chime(up) { this.beep(up ? 1046 : 659, .22, .3); setTimeout(() => this.beep(up ? 1568 : 523, .32, .26), 130); }
  };
  const voice = {
    v: null,
    pick() {
      if (this.v || !('speechSynthesis' in window)) return this.v;
      const vs = speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang));
      this.v = vs.find(v => /premium|enhanced/i.test(v.name)) || vs.find(v => /samantha|ava|allison|serena|karen/i.test(v.name)) || vs[0] || null;
      return this.v;
    },
    unlock() { try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch (e) { /* ignore */ } },
    // parts: a line from PulseVoice.L (array of short phrases). Plays the recorded coach voice when
    // every part has a clip, otherwise the system voice. queue = true waits for the current line.
    say(parts, queue) {
      if (!state.settings.voice || !parts) return;
      if (typeof parts === 'string') parts = [parts];
      const PV = window.PulseVoice;
      if (PV && audio.ctx) PV.useContext(audio.ctx);
      if (PV && state.settings.coachVoice !== 'system' && PV.has(parts)) {
        if (!queue && 'speechSynthesis' in window) speechSynthesis.cancel();
        PV.play(parts, queue);
        return;
      }
      if (PV && !queue) PV.stop();
      if (!('speechSynthesis' in window)) return;
      try { if (!queue) speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(parts.join(' ')); const v = this.pick(); if (v) u.voice = v; u.rate = 1.02; speechSynthesis.speak(u); } catch (e) { /* ignore */ }
    },
    prefetch(parts) { const PV = window.PulseVoice; if (PV && audio.ctx && state.settings.coachVoice !== 'system') { PV.useContext(audio.ctx); PV.prefetch(parts); } }
  };
  let wakeLock = null;
  async function keepAwake(on) {
    try {
      if (on && 'wakeLock' in navigator) { if (!wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } }
      else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
    } catch (e) { /* not supported */ }
  }

  // ---------------------------------------------------------------- views
  const app = $('#app');
  function today() { return new Date(); }
  function workoutForDate(d) { const id = D.SCHEDULE[d.getDay()]; return id === 'rest' ? null : D.WORKOUTS[id]; }
  function stepsFor(w) { return D.buildSteps(w, { rest: state.settings.rest }); }
  function summary(w) {
    const steps = stepsFor(w);
    const moves = new Set(steps.filter(s => s.kind === 'work').map(s => s.n)).size;
    return { steps, total: D.totalSeconds(steps), moves };
  }
  // ---------------------------------------------------------------- calories
  // Effort per step as METs (Compendium of Physical Activities, 2024 edition, closest entries):
  // HIIT intervals ~8 (calisthenics, vigorous), band circuits ~5, Pilates ~3, stretching ~2.3.
  // Total kcal/min = movement cost above rest, (MET - 1) x 3.5 mL/kg/min x weight (ACSM),
  // plus your own resting burn from age, sex, height and weight (Mifflin-St Jeor).
  const MET = {
    hiit: { warmup: 4.0, ready: 2.0, work: 8.0, rest: 4.0, break: 2.5, cooldown: 2.3 },
    strength: { warmup: 3.5, ready: 2.0, work: 5.0, rest: 2.0, break: 2.0, cooldown: 2.3 },
    pilates: { warmup: 3.0, ready: 1.5, work: 3.3, rest: 2.0, break: 2.0, cooldown: 2.3 }
  };
  function restingKcalPerMin() {
    const st = state.settings;
    if (!(st.weightKg > 0)) return null;
    const age = st.age > 0 ? st.age : 35, h = st.heightCm > 0 ? st.heightCm : (st.sex === 'male' ? 176 : st.sex === 'female' ? 163 : 170);
    const sexAdj = st.sex === 'male' ? 5 : st.sex === 'female' ? -161 : -78;
    return Math.max(800, 10 * st.weightKg + 6.25 * h - 5 * age + sexAdj) / 1440;
  }
  const hasProfile = () => restingKcalPerMin() !== null;
  function kcalFor(w, steps) {
    const r = restingKcalPerMin(); if (r === null || !w) return null;
    steps = steps || stepsFor(w);
    const perMetMin = 3.5 * state.settings.weightKg / 200; // kcal per MET-minute
    return Math.round(steps.reduce((a, x) => a + ((MET[w.type][x.kind] || 2) - 1) * perMetMin * x.dur / 60 + r * x.dur / 60, 0));
  }
  function kcalOn(k) {
    if (state.kcal[k]) return state.kcal[k];
    return (state.history[k] || []).reduce((a, id) => a + (kcalFor(D.WORKOUTS[id]) || 0), 0);
  }
  const kcalChip = w => { const c = kcalFor(w); return c ? `<span class="chip">${icon('fire')}≈${c} kcal</span>` : ''; };

  function doneOn(d) { return (state.history[dateKey(d)] || []).length > 0; }
  function weekDates() {
    const t = today(), dow = (t.getDay() + 6) % 7, mon = new Date(t.getFullYear(), t.getMonth(), t.getDate() - dow);
    return Array.from({ length: 7 }, (_, i) => new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i));
  }
  function tabbar(active) {
    const t = (id, lbl, ic) => `<a class="tab press ${active === id ? 'on' : ''}" href="#/${id}" aria-label="${lbl}">${icon(ic)}<span>${lbl}</span></a>`;
    return `<nav class="tabbar glass">${t('today', 'Today', 'today')}${t('plan', 'Plan', 'plan')}${t('progress', 'Progress', 'progress')}${t('settings', 'Settings', 'settings')}</nav>`;
  }
  function weekStrip() {
    const t = dateKey(today());
    return `<div class="week glass">${weekDates().map(d => {
      const id = D.SCHEDULE[d.getDay()], ty = id === 'rest' ? TYPE.rest : TYPE[D.WORKOUTS[id].type];
      const done = doneOn(d);
      return `<a class="day ${dateKey(d) === t ? 'today' : ''} ${done ? 'done' : ''}" href="${id === 'rest' ? '#/plan' : '#/w/' + id}" style="--tint:${ty.color}">
        <span class="dl">${D.DAY_NAMES[d.getDay()][0]}</span><span class="dot">${icon(done ? 'check' : ty.icon)}</span></a>`;
    }).join('')}</div>`;
  }

  function viewToday() {
    const d = today(), w = workoutForDate(d);
    const dateStr = d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
    let hero;
    if (w) {
      const s = summary(w), ty = TYPE[w.type], first = s.steps.find(x => x.kind === 'work');
      const done = doneOn(d);
      hero = `<section class="hero glass">
        <div class="chip-row"><span class="chip tint" style="--tint:${ty.color}">${icon(ty.icon)}${ty.label}</span><span class="chip">${icon('clock')}${mins(s.total)} min</span>${kcalChip(w)}${done ? `<span class="chip">${icon('check')}Done</span>` : ''}</div>
        <h2>${esc(w.name)}</h2><div class="sub">${esc(w.tagline)}</div>
        <div class="stage" data-fig="${first.a}" data-aspect="1.35"></div>
        <div class="stats">
          <div class="stat"><b>${mins(s.total)}</b><span>minutes</span></div>
          <div class="stat"><b>${s.moves}</b><span>moves</span></div>
          <div class="stat"><b>${w.type === 'hiit' ? '20/10' : w.rounds + '×'}</b><span>${w.type === 'hiit' ? 'sec on/off' : 'rounds'}</span></div>
        </div>
        <button class="btn-primary" data-start="${w.id}">${icon('play')}${done ? 'Do it again' : 'Start workout'}</button>
        <a class="btn-glass press" href="#/w/${w.id}" style="margin-top:8px">Preview exercises</a>
      </section>`;
    } else {
      hero = `<section class="hero glass rest-day">
        <div class="moon">${icon('moon')}</div>
        <h2 style="margin-top:4px">Rest day</h2>
        <div class="sub">Recovery is part of the plan. Your muscles grow stronger while you rest.</div>
        <div class="tips">
          <div>${icon('walk')}<span>An easy walk keeps you moving without adding fatigue.</span></div>
          <div>${icon('drop')}<span>Stay hydrated. Aim for a glass of water with every meal.</span></div>
          <div>${icon('bed')}<span>Prioritise sleep. 7–9 hours helps recovery the most.</span></div>
        </div>
        <a class="btn-glass press glass" href="#/plan" style="margin-top:14px">Choose a workout anyway</a>
      </section>`;
    }
    const upcoming = [1, 2, 3].map(n => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); return { d: x, w: workoutForDate(x) }; });
    return `<div class="view">
      <div class="eyebrow">${esc(dateStr)}</div>
      <h1 class="large-title">Today</h1>
      ${hero}
      <div class="section-h"><h3>This week</h3><span class="foot">${weekDates().filter(doneOn).length} done</span></div>
      ${weekStrip()}
      <div class="section-h"><h3>Coming up</h3></div>
      <div class="list glass">${upcoming.map(u => dayRow(u.d, u.w, false)).join('')}</div>
    </div>${tabbar('today')}`;
  }
  function dayRow(d, w, markToday) {
    const ty = w ? TYPE[w.type] : TYPE.rest;
    const label = D.DAY_NAMES[d.getDay()];
    if (!w) return `<div class="row ${markToday ? 'is-today' : ''}"><div class="badge" style="--tint:${ty.color}">${icon(ty.icon)}</div><div class="tx"><div class="t">${label}</div><div class="s">Rest &amp; recover</div></div></div>`;
    const s = summary(w);
    return `<a class="row press ${markToday ? 'is-today' : ''}" href="#/w/${w.id}"><div class="badge" style="--tint:${ty.color}">${icon(doneOn(d) && markToday ? 'check' : ty.icon)}</div>
      <div class="tx"><div class="t">${label}</div><div class="s">${esc(w.name)} · ${mins(s.total)} min</div></div><div class="end">${icon('chev')}</div></a>`;
  }

  function viewPlan() {
    const t = dateKey(today());
    return `<div class="view">
      <div class="eyebrow">Weekly schedule</div>
      <h1 class="large-title">Plan</h1>
      <div class="list glass">${weekDates().map(d => dayRow(d, workoutForDate(d), dateKey(d) === t)).join('')}</div>
      <p class="group-foot" style="margin-top:12px">Each session takes about 25–30 minutes and needs only a resistance band and an exercise mat.</p>
      <div class="section-h"><h3>Workouts</h3></div>
      <div class="list glass">${Object.values(D.WORKOUTS).map(w => {
        const s = summary(w), ty = TYPE[w.type], first = s.steps.find(x => x.kind === 'work');
        return `<a class="row press" href="#/w/${w.id}"><div class="thumb" data-fig="${first.a}" data-static="1"></div>
          <div class="tx"><div class="t">${esc(w.name)}</div><div class="s">${esc(w.tagline)}</div></div><div class="end"><span class="endk">${mins(s.total)}m${kcalFor(w) ? `<small>${kcalFor(w)} kcal</small>` : ''}</span>${icon('chev')}</div></a>`;
      }).join('')}</div>
    </div>${tabbar('plan')}`;
  }

  function viewWorkout(id) {
    const w = D.WORKOUTS[id];
    if (!w) return viewToday();
    const s = summary(w), ty = TYPE[w.type];
    const row = (it, idx, meta) => `<button class="row press" data-ex="${id}:${idx}"><div class="thumb" data-fig="${it.a}" data-static="1"></div>
      <div class="tx"><div class="t">${esc(it.n)}</div><div class="s">${esc(meta)}</div></div><div class="end">${icon('chev')}</div></button>`;
    const sideTxt = it => it.side === 'split' ? ' per side' : '';
    const flat = []; // for the detail sheet
    const sec = (title, note, items, metaFn, kind) => {
      const rows = items.map(it => { flat.push(Object.assign({ _sec: kind || 'main' }, it)); return row(it, flat.length - 1, metaFn(it)); }).join('');
      return `<div class="sec-label"><h4>${title}</h4><span>${note || ''}</span></div><div class="list glass">${rows}</div>`;
    };
    let main = '';
    if (w.type === 'hiit') {
      main = w.blocks.map(b => sec(b.name, `${b.items.length} moves · ${w.work}s on / ${w.rest}s off`, b.items, () => `${w.work} seconds`)).join('');
    } else {
      main = sec(`Circuit × ${w.rounds}`, w.type === 'strength' ? `Rest ${state.settings.rest}s between moves` : (w.pace || ''), w.exercises, ex =>
        (ex.t ? ex.t + ' sec' + sideTxt(ex) : (ex.repsLabel || (ex.reps + (ex.side === 'alt' ? ' per side' : ex.side === 'split' ? ' reps per side' : ' reps')))) + (ex.target ? ' · ' + ex.target : ''));
    }
    const wuT = w.warmup.reduce((a, x) => a + x.t * (x.side === 'split' ? 2 : 1), 0);
    const cdT = w.cooldown.reduce((a, x) => a + x.t * (x.side === 'split' ? 2 : 1), 0);
    const html = `<div class="view">
      <div class="topbar"><a class="icon-btn glass press" href="#/plan" aria-label="Back">${icon('back')}</a><span></span></div>
      <section class="detail-head glass">
        <div class="chip-row" style="display:flex;gap:8px"><span class="chip tint" style="--tint:${ty.color}">${icon(ty.icon)}${ty.label}</span><span class="chip">${icon('clock')}${mins(s.total)} min</span>${kcalChip(w)}</div>
        <h1 class="large-title" style="margin:12px 0 0">${esc(w.name)}</h1>
        <p class="sub">${esc(w.focus)}</p>
        <div class="meta"><span class="chip">${icon(w.type === 'strength' ? 'band' : 'mat')}${esc(w.equipment)}</span><span class="chip">${s.moves} moves</span></div>
        <button class="btn-primary" data-start="${w.id}">${icon('play')}Start workout</button>
      </section>
      ${sec('Warm-up', `${mins(wuT)} min`, w.warmup, it => it.t + ' sec' + sideTxt(it), 'warmup')}
      ${main}
      ${sec('Cool-down', `${mins(cdT)} min`, w.cooldown, it => it.t + ' sec' + sideTxt(it), 'cooldown')}
    </div>${tabbar('plan')}`;
    viewWorkout.flat = flat;
    return html;
  }

  // ---------------------------------------------------------------- progress
  const parseKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const plannedMins = {};
  function minutesOn(k) {
    if (state.mins[k]) return state.mins[k];
    return (state.history[k] || []).reduce((a, id) => {
      const w = D.WORKOUTS[id]; if (!w) return a;
      if (!(id in plannedMins)) plannedMins[id] = mins(D.totalSeconds(stepsFor(w)));
      return a + plannedMins[id];
    }, 0);
  }
  // Streaks count workout days in a row; scheduled rest days don't break a streak.
  function streaks() {
    const keys = Object.keys(state.history).filter(k => state.history[k].length).sort();
    if (!keys.length) return { current: 0, best: 0 };
    const isRest = d => D.SCHEDULE[d.getDay()] === 'rest';
    let best = 0, run = 0, d = parseKey(keys[0]);
    const end = today();
    for (; d <= end; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
      const done = doneOn(d);
      if (done) { run++; best = Math.max(best, run); }
      else if (!isRest(d) && dateKey(d) !== dateKey(end)) run = 0; // today isn't over yet
    }
    return { current: run, best };
  }
  let progressYear = today().getFullYear();
  function viewProgress() {
    const Y = progressYear, now = today(), tk = dateKey(now);
    const yearKeys = Object.keys(state.history).filter(k => k.startsWith(Y + '-') && state.history[k].length);
    const count = yearKeys.reduce((a, k) => a + state.history[k].length, 0);
    const minutes = yearKeys.reduce((a, k) => a + minutesOn(k), 0);
    const kcal = hasProfile() ? yearKeys.reduce((a, k) => a + kcalOn(k), 0) : null;
    const fmtK = n => n >= 10000 ? (n / 1000).toFixed(n >= 100000 ? 0 : 1) + 'k' : n.toLocaleString();
    const thisMonth = Y === now.getFullYear() ? Object.keys(state.history).filter(k => k.startsWith(tk.slice(0, 7))).reduce((a, k) => a + state.history[k].length, 0) : null;
    const st = streaks();
    const byType = { hiit: 0, strength: 0, pilates: 0 };
    yearKeys.forEach(k => state.history[k].forEach(id => { const w = D.WORKOUTS[id]; if (w) byType[w.type]++; }));
    const monthCounts = Array(12).fill(0);
    yearKeys.forEach(k => { monthCounts[+k.slice(5, 7) - 1] += state.history[k].length; });
    const bestM = monthCounts.indexOf(Math.max(...monthCounts));
    const MN = Array.from({ length: 12 }, (_, m) => new Date(Y, m, 1).toLocaleDateString(undefined, { month: 'short' }));
    const months = MN.map((name, m) => {
      const first = new Date(Y, m, 1), days = new Date(Y, m + 1, 0).getDate(), lead = (first.getDay() + 6) % 7; // Monday first
      let cells = '';
      for (let i = 0; i < lead; i++) cells += '<i class="pad"></i>';
      for (let d = 1; d <= days; d++) {
        const dt = new Date(Y, m, d), k = dateKey(dt), ids = state.history[k] || [];
        const w = ids.length && D.WORKOUTS[ids[ids.length - 1]];
        const cls = [w ? 'on' : '', ids.length > 1 ? 'multi' : '', k === tk ? 'now' : '', dt > now ? 'future' : ''].join(' ');
        cells += `<i class="${cls}" ${w ? `style="--tint:${TYPE[w.type].color}"` : ''} title="${k}"></i>`;
      }
      return `<div class="mon"><div class="mh"><span>${name}</span><b>${monthCounts[m] || ''}</b></div><div class="mg">${cells}</div></div>`;
    }).join('');
    const total = byType.hiit + byType.strength + byType.pilates;
    const bar = Object.keys(byType).map(t => byType[t] ? `<i style="flex:${byType[t]};background:${TYPE[t].color}"></i>` : '').join('');
    const firstYear = Math.min(Y, ...Object.keys(state.history).map(k => +k.slice(0, 4)));
    return `<div class="view">
      <div class="eyebrow">Your training</div>
      <h1 class="large-title">Progress</h1>
      <div class="year-nav glass">
        <button class="icon-btn press" data-year="-1" ${Y <= firstYear ? 'disabled' : ''} aria-label="Previous year">${icon('left')}</button>
        <b>${Y}</b>
        <button class="icon-btn press" data-year="1" ${Y >= now.getFullYear() ? 'disabled' : ''} aria-label="Next year">${icon('right')}</button>
      </div>
      <div class="pstats">
        <div class="stat glass"><b>${count}</b><span>workouts</span></div>
        <div class="stat glass"><b>${minutes >= 600 ? (minutes / 60).toFixed(minutes >= 6000 ? 0 : 1) : minutes}</b><span>${minutes >= 600 ? 'hours' : 'minutes'}</span></div>
        <div class="stat glass"><b>${kcal === null ? '—' : fmtK(kcal)}</b><span>${kcal === null ? '<a href="#/settings">add weight</a>' : 'kcal (est.)'}</span></div>
        <div class="stat glass"><b>${st.current}</b><span>current streak</span></div>
        <div class="stat glass"><b>${st.best}</b><span>best streak</span></div>
        <div class="stat glass"><b>${thisMonth === null ? Math.round(count / 12 * 10) / 10 : thisMonth}</b><span>${thisMonth === null ? 'per month' : 'this month'}</span></div>
      </div>
      <div class="section-h"><h3>Year at a glance</h3><span class="foot">${monthCounts[bestM] ? 'Best: ' + MN[bestM] : ''}</span></div>
      <div class="heat glass">${months}</div>
      <div class="legend">${['hiit', 'strength', 'pilates'].map(t => `<span><i style="background:${TYPE[t].color}"></i>${TYPE[t].label}</span>`).join('')}<span><i class="multi-key"></i>2+ in a day</span></div>
      <div class="section-h"><h3>Mix</h3><span class="foot">${total ? total + ' sessions' : ''}</span></div>
      <div class="group glass mix">
        ${total ? `<div class="mixbar">${bar}</div>` : ''}
        ${['hiit', 'strength', 'pilates'].map(t => `<div class="cell"><div class="lbl"><span class="dotk" style="background:${TYPE[t].color}"></span>${TYPE[t].label}</div><div class="hint">${byType[t]}${total ? ' · ' + Math.round(byType[t] / total * 100) + '%' : ''}</div></div>`).join('')}
      </div>
      ${formTrendsHTML()}
      <p class="group-foot">Streaks count workout days in a row. Scheduled rest days don't break them. Back up your progress in Settings.</p>
    </div>${tabbar('progress')}`;
  }

  // ---------------------------------------------------------------- backup
  function backupBlob() {
    const data = { app: 'PULSE', format: 1, exportedAt: new Date().toISOString(), settings: state.settings, history: state.history, mins: state.mins, kcal: state.kcal, form: state.form };
    return new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
  }
  async function exportBackup() {
    const name = `PULSE-backup-${dateKey(today())}.json`;
    const blob = backupBlob();
    const file = new File([blob], name, { type: 'application/json' });
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'PULSE backup' });
      } else {
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      }
      state.lastBackup = new Date().toISOString(); save(); route(); toast('Backup saved');
    } catch (e) { if (e && e.name !== 'AbortError') toast('Could not export'); }
  }
  // Merge so importing the same backup twice never double-counts: per day, keep the higher count of each workout.
  function importBackup(text) {
    let data;
    try { data = JSON.parse(text); } catch (e) { toast('That file isn\'t a PULSE backup'); return; }
    if (!data || data.app !== 'PULSE' || typeof data.history !== 'object') { toast('That file isn\'t a PULSE backup'); return; }
    let added = 0;
    for (const k of Object.keys(data.history)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !Array.isArray(data.history[k])) continue;
      const mine = state.history[k] || [], theirs = data.history[k].filter(id => typeof id === 'string' && D.WORKOUTS[id]);
      const cnt = a => a.reduce((m, id) => (m[id] = (m[id] || 0) + 1, m), {});
      const cm = cnt(mine), ct = cnt(theirs), out = mine.slice();
      // what the backup has beyond what this phone already shows goes into this phone's own ledger
      const my = state.mine;
      for (const id in ct) for (let i = cm[id] || 0; i < ct[id]; i++) { (my.history[k] = my.history[k] || []).push(id); added++; }
      const tm = data.mins && +data.mins[k];
      if (tm > 0 && tm < 600 && tm > (state.mins[k] || 0)) my.mins[k] = (my.mins[k] || 0) + Math.round(tm - (state.mins[k] || 0));
      const tc = data.kcal && +data.kcal[k];
      if (tc > 0 && tc < 5000 && tc > (state.kcal[k] || 0)) my.kcal[k] = (my.kcal[k] || 0) + Math.round(tc - (state.kcal[k] || 0));
    }
    // camera trainer set summaries: take a day's list from the backup if this device has none for that day
    if (data.form && typeof data.form === 'object') for (const k of Object.keys(data.form)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(k) && Array.isArray(data.form[k]) && !state.form[k]) state.mine.form[k] = data.form[k].filter(r => r && typeof r.n === 'string').slice(0, 100);
    }
    PulseSync.touched(state); save(); route(); syncNow();
    toast(added ? `Restored ${added} workout${added === 1 ? '' : 's'}` : 'Already up to date');
  }

  function viewSettings() {
    const st = state.settings;
    const seg = (key, opts, fmt) => `<div class="seg">${opts.map(o => `<button data-set="${key}" data-val="${o}" class="${st[key] === o ? 'on' : ''}">${fmt ? fmt(o) : o}</button>`).join('')}</div>`;
    const sw = key => `<button class="switch ${st[key] ? 'on' : ''}" data-toggle="${key}" role="switch" aria-checked="${!!st[key]}"></button>`;
    return `<div class="view">
      <div class="eyebrow">Preferences</div>
      <h1 class="large-title">Settings</h1>
      <div class="group-h">Exercise figure</div>
      <div class="group glass"><div class="figure-pick">
        <button data-body="female" class="press ${st.body === 'female' ? 'on' : ''}"><div class="thumb" data-figbody="female"></div>Woman</button>
        <button data-body="male" class="press ${st.body === 'male' ? 'on' : ''}"><div class="thumb" data-figbody="male"></div>Man</button>
      </div></div>
      <div class="group-h">About you</div>
      <div class="group glass profile">
        <div class="cell"><div class="lbl">Units</div>${seg('units', ['imperial', 'metric'], v => v === 'imperial' ? 'lb · ft' : 'kg · cm')}</div>
        <div class="cell"><div class="lbl">Sex</div>${seg('sex', ['female', 'male', ''], v => v === '' ? 'Skip' : v[0].toUpperCase() + v.slice(1))}</div>
        <label class="cell"><div class="lbl">Age</div><span class="field"><input type="number" inputmode="numeric" min="13" max="100" data-prof="age" value="${st.age || ''}" placeholder="—"><i>years</i></span></label>
        ${st.units === 'metric'
          ? `<label class="cell"><div class="lbl">Height</div><span class="field"><input type="number" inputmode="decimal" min="100" max="230" data-prof="cm" value="${st.heightCm ? Math.round(st.heightCm) : ''}" placeholder="—"><i>cm</i></span></label>`
          : `<div class="cell"><div class="lbl">Height</div><span class="field-pair"><span class="field"><input type="number" inputmode="numeric" min="3" max="7" data-prof="ft" value="${st.heightCm ? Math.floor(Math.round(st.heightCm / 2.54) / 12) : ''}" placeholder="—"><i>ft</i></span><span class="field"><input type="number" inputmode="numeric" min="0" max="11" data-prof="in" value="${st.heightCm ? Math.round(st.heightCm / 2.54) % 12 : ''}" placeholder="—"><i>in</i></span></span></div>`}
        <label class="cell"><div class="lbl">Weight</div><span class="field"><input type="number" inputmode="decimal" min="30" max="700" step="0.1" data-prof="${st.units === 'metric' ? 'kg' : 'lb'}" value="${st.weightKg ? (st.units === 'metric' ? Math.round(st.weightKg * 10) / 10 : Math.round(st.weightKg / 0.45359237)) : ''}" placeholder="—"><i>${st.units === 'metric' ? 'kg' : 'lb'}</i></span></label>
      </div>
      <p class="group-foot">${hasProfile() ? 'Calorie estimates are on.' : 'Add at least your weight to see calorie estimates.'} Estimates add each move's effort (Compendium of Physical Activities, scaled by weight) to your resting burn (from age, sex, height and weight). Stays on this phone.</p>
      <div class="group-h">Workouts</div>
      <div class="group glass">
        <div class="cell"><div><div class="lbl">Rest between moves</div><div class="hint">Strength days</div></div>${seg('rest', [30, 40, 45], v => v + 's')}</div>
      </div>
      <div class="group-h">Sound</div>
      <div class="group glass">
        <div class="cell"><div><div class="lbl">Countdown beeps</div><div class="hint">3-2-1 and start chimes</div></div>${sw('sound')}</div>
        <div class="cell"><div><div class="lbl">Voice coach</div><div class="hint">Moves, breathing and form tips</div></div>${sw('voice')}</div>
        <div class="cell"><div><div class="lbl">Coach voice</div><div class="hint">${window.PulseVoice && PulseVoice.ready ? 'Natural uses recorded clips' : 'Natural voice not downloaded yet'}</div></div>${seg('coachVoice', ['natural', 'system'], v => v === 'natural' ? 'Natural' : 'System')}</div>
        <div class="cell"><div><div class="lbl">Play in Silent Mode</div><div class="hint">May pause music from other apps</div></div>${sw('silentSound')}</div>
      </div>
      <p class="group-foot">With Play in Silent Mode off, beeps mix with your music but you'll need to turn off Silent Mode to hear them. The screen stays awake during a workout.</p>
      <div class="group-h">Camera trainer</div>
      <div class="group glass">
        <div class="cell"><div><div class="lbl">Trainer</div><div class="hint" data-trainer-state>${esc(trainerHint())}</div></div>${st.trainerCode ? '<button class="btn-mini press" data-pair="off">Unpair</button>' : '<button class="btn-mini press" data-pair="on">Pair</button>'}</div>
        <div class="cell"><div><div class="lbl">Use this phone as the trainer</div><div class="hint">Its camera tracks you while your other phone runs the workout</div></div><button class="btn-mini press" data-role="trainer">Switch</button></div>
        <div class="cell"><div><div class="lbl">Form coaching</div><div class="hint">${({ relaxed: 'Only bigger form issues, once they repeat', normal: 'Every form and tempo call', strict: 'Every call, and fatigue checks trip sooner' })[st.formLevel] || ''}</div></div>${seg('formLevel', ['relaxed', 'normal', 'strict'], v => v[0].toUpperCase() + v.slice(1))}</div>
        <div class="cell"><div><div class="lbl">Show camera view</div><div class="hint">See yourself with the tracking lines during a workout</div></div>${sw('camView')}</div>
      </div>
      <p class="group-foot">On your other phone, tap Switch above to make it the trainer (or open ${esc(trainerUrl())} on a laptop), then tap Pair phone. When the phones pair they share workout history, so your calendar and Progress match on both. Its camera counts your reps and checks your form on most strength moves and several Pilates moves. Your phone speaks the feedback and moves on when the set is done. With Show camera view on, a small live view goes straight from the trainer to this phone during a workout and is never recorded or uploaded.</p>
      <div class="group-h">Backup</div>
      <div class="group glass">
        <button class="cell press" data-export style="width:100%;text-align:left"><div><div class="lbl">Export backup</div><div class="hint">${state.lastBackup ? 'Last backup ' + new Date(state.lastBackup).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'Never backed up'}</div></div><span class="cell-ic">${icon('share')}</span></button>
        <label class="cell press" style="width:100%"><div><div class="lbl">Import backup</div><div class="hint">Merges with your current history</div></div><span class="cell-ic">${icon('download')}</span><input type="file" accept="application/json,.json" data-import hidden></label>
      </div>
      <p class="group-foot">Your progress lives on this phone. Export saves a small file you can keep in Files, iCloud Drive or Google Drive. Import it on a new phone to pick up where you left off.</p>
      <div class="group glass"><button class="cell press" data-reset style="width:100%;color:var(--magenta);font-weight:600">Reset workout history</button></div>
      <p class="group-foot">PULSE works offline once it's installed. In Safari, tap Share → Add to Home Screen.<br><span data-version></span></p>
    </div>${tabbar('settings')}`;
  }

  // ---------------------------------------------------------------- sheet
  // Search YouTube for the move. Opens the YouTube app on iPhone when it's installed, otherwise youtube.com.
  function ytQuery(item, w) {
    const name = item.n.replace(/\s*\+\s*/g, ' and ').replace(/&/g, 'and');
    const ctx = item.kind === 'warmup' || item.kind === 'cooldown' || item._sec === 'warmup' || item._sec === 'cooldown' ? ''
      : w && w.type === 'hiit' ? 'HIIT ' : w && w.type === 'pilates' && !/pilates/i.test(name) ? 'Pilates '
      : w && w.type === 'strength' && !/band|wall|push-up/i.test(name) ? 'resistance band ' : '';
    return `${name} ${ctx}exercise demonstration`;
  }
  function openYouTube(q) {
    const web = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q);
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (!ios) { window.open(web, '_blank', 'noopener'); return; }
    let left = false;
    const away = () => { left = true; };
    window.addEventListener('blur', away); document.addEventListener('visibilitychange', away);
    location.href = 'youtube://www.youtube.com/results?search_query=' + encodeURIComponent(q);
    setTimeout(() => {
      window.removeEventListener('blur', away); document.removeEventListener('visibilitychange', away);
      if (!left) window.open(web, '_blank'); // YouTube app not installed
    }, 1600);
  }

  function coachBlock(item) {
    const c = D.coachFor(item.n), tips = (c.tips || []).filter(t => !/ now\.$/.test(t));
    if (!c.breath && !tips.length) return '';
    return `<div class="coach-box">
      ${c.breath && item.reps ? `<div class="coach-h">Breathing</div><div class="breath-row"><span class="${c.breath[0][0] === 'Inhale' ? 'in' : 'out'}">${esc(c.breath[0][0])}</span>${esc(c.breath[0][1])}<i>→</i><span class="${c.breath[1][0] === 'Inhale' ? 'in' : 'out'}">${esc(c.breath[1][0])}</span>${esc(c.breath[1][1])}</div>` : ''}
      ${tips.length ? `<div class="coach-h">Form tips</div><ul>${tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
    </div>`;
  }

  function openSheet(item, w) {
    const wrap = document.createElement('div');
    wrap.className = 'sheet-wrap';
    const meta = item.t ? item.t + ' seconds' + (item.side === 'split' ? ' per side' : '') : item.reps ? (item.repsLabel || item.reps + (item.side ? ' per side' : ' reps')) : '20 seconds';
    wrap.innerHTML = `<div class="sheet glass strong" role="dialog" aria-label="${esc(item.n)}"><div class="grab"></div>
      <h2 class="title2">${esc(item.n)}</h2>
      <div class="reps" style="margin-top:6px;display:flex;gap:8px;flex-wrap:wrap"><span class="chip">${esc(meta)}</span>${item.target ? `<span class="chip">${esc(item.target)}</span>` : ''}</div>
      <div class="stage" data-fig="${item.a}" data-aspect="1.3"></div>
      <p style="margin:0 2px 6px">${esc(item.cue || '')}</p>
      ${item.easy ? `<p class="sub" style="margin:0 2px 14px"><b>Easier:</b> ${esc(item.easy)}</p>` : ''}
      ${coachBlock(item)}
      <button class="btn-glass press glass yt-btn" data-yt style="width:100%;margin-top:8px">${icon('yt')}Watch demo on YouTube</button>
      <button class="btn-glass press glass" data-close style="width:100%;margin-top:8px">Close</button></div>`;
    document.body.appendChild(wrap);
    mountFigures(wrap);
    const close = () => wrap.remove();
    wrap.addEventListener('click', e => {
      if (e.target.closest('[data-yt]')) { openYouTube(ytQuery(item, w)); return; }
      if (e.target === wrap || e.target.closest('[data-close]')) close();
    });
  }
  function toast(msg) {
    const t = document.createElement('div'); t.className = 'toast glass strong'; t.textContent = msg;
    document.body.appendChild(t); setTimeout(() => t.remove(), 1800);
  }

  // ---------------------------------------------------------------- router
  let pendingReload = null; // a new version is ready; applied when no workout is running
  function route() {
    if (player) return;
    if (pendingReload) { pendingReload(); return; }
    const h = location.hash.replace(/^#\/?/, '') || 'today';
    const [name, arg] = h.split('/');
    let html;
    if (name === 'plan') html = viewPlan();
    else if (name === 'w') html = viewWorkout(arg);
    else if (name === 'settings') html = viewSettings();
    else if (name === 'progress') html = viewProgress();
    else html = viewToday();
    app.innerHTML = html;
    mountFigures(app);
    const ver = $('[data-version]', app);
    if (ver && window.caches) caches.keys().then(k => { const v = k.find(x => /^pulse-v/.test(x)); if (v) ver.textContent = 'Version ' + v.replace('pulse-v', ''); }).catch(() => {});
    $$('[data-figbody]', app).forEach(el => new Figure(el, { body: el.dataset.figbody, aspect: 1.3 }).play(PulseAnims.squat));
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);
  app.addEventListener('change', e => {
    const pf = e.target.closest('[data-prof]');
    if (pf) {
      const st = state.settings, v = parseFloat(pf.value), ok = v > 0 && isFinite(v);
      const field = pf.dataset.prof;
      if (field === 'age') st.age = ok && v >= 13 && v <= 100 ? Math.round(v) : null;
      if (field === 'cm') st.heightCm = ok && v >= 100 && v <= 230 ? v : null;
      if (field === 'ft' || field === 'in') {
        const ft = parseFloat($('[data-prof="ft"]', app).value) || 0, inch = parseFloat($('[data-prof="in"]', app).value) || 0;
        const cm = (ft * 12 + inch) * 2.54;
        st.heightCm = cm >= 100 && cm <= 230 ? cm : null;
      }
      if (field === 'kg') st.weightKg = ok && v >= 30 && v <= 320 ? v : null;
      if (field === 'lb') st.weightKg = ok && v >= 66 && v <= 700 ? v * 0.45359237 : null;
      save();
      const foot = pf.closest('.group').nextElementSibling;
      if (foot) foot.firstChild.textContent = hasProfile() ? 'Calorie estimates are on.' : 'Add at least your weight to see calorie estimates.';
      return;
    }
    const inp = e.target.closest('[data-import]');
    if (!inp || !inp.files[0]) return;
    const f = inp.files[0];
    if (f.size > 2e6) { toast('That file is too large'); return; }
    f.text().then(importBackup);
  });

  app.addEventListener('click', e => {
    const t = e.target.closest('button, [data-start]');
    if (!t) return;
    if (t.dataset.start) { startWorkout(t.dataset.start); return; }
    if (t.dataset.ex) { const idx = +t.dataset.ex.split(':')[1]; openSheet(viewWorkout.flat[idx], D.WORKOUTS[t.dataset.ex.split(':')[0]]); return; }
    if (t.dataset.body) { state.settings.body = t.dataset.body; save(); route(); return; }
    if (t.dataset.set) { const v = t.dataset.val; state.settings[t.dataset.set] = v === '' || isNaN(+v) ? v : +v; save(); route(); return; }
    if (t.dataset.role === 'trainer') { state.settings.role = 'trainer'; save(); location.href = 'trainer.html'; return; }
    if (t.dataset.pair) {
      if (t.dataset.pair === 'on') openPairSheet();
      else { disconnectTrainer(); state.settings.trainerCode = ''; save(); toast('Trainer unpaired'); route(); }
      return;
    }
    if (t.dataset.toggle) { const k = t.dataset.toggle; state.settings[k] = !state.settings[k]; save(); route(); return; }
    if ('reset' in t.dataset) { if (confirm('Clear your workout history? Export a backup first if you might want it back.')) { state.history = {}; state.mins = {}; state.kcal = {}; save(); toast('History cleared'); route(); } }
    if ('export' in t.dataset) { exportBackup(); return; }
    if (t.dataset.year) { progressYear += +t.dataset.year; route(); }
  });

  // ---------------------------------------------------------------- player
  let player = null;

  function startWorkout(id) {
    const w = D.WORKOUTS[id];
    const steps = stepsFor(w);
    audio.unlock(); voice.unlock();
    // sections for the progress bar
    const sections = [];
    steps.forEach(s => {
      const key = s.kind === 'warmup' ? 'Warm-up' : s.kind === 'cooldown' ? 'Cool-down' : (s.section === 'Get ready' ? 'Warm-up' : s.section);
      let sec = sections[sections.length - 1];
      if (!sec || sec.key !== key) { sec = { key, start: 0, dur: 0, steps: [] }; sections.push(sec); }
      sec.steps.push(s.index); sec.dur += s.dur;
    });
    let acc = 0; sections.forEach(s => { s.start = acc; acc += s.dur; });
    steps.forEach((s, i) => { s.t0 = i ? steps[i - 1].t0 + steps[i - 1].dur : 0; });
    player = { w, steps, sections, total: acc, i: 0, running: false, remaining: steps[0].dur * 1000, endAt: 0, startedAt: Date.now(), lastSec: null, el: null };
    renderPlayer();
    setStep(0, true);
    resume();
    loop();
  }

  function renderPlayer() {
    const el = document.createElement('div');
    el.className = 'player';
    el.innerHTML = `<div class="ambient"><i></i><i></i><i></i></div>
      <div class="p-top">
        <button class="icon-btn glass press" data-p="close" aria-label="End workout">${icon('close')}</button>
        <div class="mid"><div class="eyebrow" data-r="section"></div><div class="cnt" data-r="count"></div></div>
        <button class="icon-btn glass press" data-p="sound" aria-label="Sound">${icon(state.settings.sound || state.settings.voice ? 'sound' : 'mute')}</button>
      </div>
      <div class="p-progress">${player.sections.map(s => `<i style="--w:${s.dur}"><b></b></i>`).join('')}</div>
      <div class="p-stage glass" data-r="stage">
        <span class="chip tint tag" data-r="tag"></span><span class="chip side-tag" data-r="side"></span>
        <div class="fig" data-r="fig"></div>
        <div class="rest-overlay"><div class="eyebrow" style="font-size:11px">Up next</div><div class="headline" data-r="restnext"></div></div>
        <div class="cam-view" data-r="camview" hidden><video data-r="camvid" playsinline muted autoplay data-p="cambig"></video>
          <button class="cv-btn press" data-p="mirror" aria-label="Mirror the camera view">${icon('mirror')}</button>
          <button class="cv-btn cv-x press" data-p="camhide" aria-label="Hide the camera view">${icon('close')}</button></div>
        <div class="breath-pill" data-r="breath"><b data-r="breathword"></b><span data-r="breathact"></span></div>
      </div>
      <div class="p-info">
        <h2 data-r="name"></h2>
        <div class="reps"><b data-r="reps"></b><span class="chip paused-badge">Paused</span><span class="chip cam-chip press" data-r="cam" data-p="camshow"></span><button class="chip yt-chip press" data-p="yt" aria-label="Watch a demo on YouTube">${icon('yt')}Demo</button></div>
        <p class="cue" data-r="cue"></p>
        <div class="easy" data-r="easy"></div>
      </div>
      <div class="p-controls">
        <div class="timer"><div class="ring">
          <svg viewBox="0 0 100 100"><defs><linearGradient id="rg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F0409C"/><stop offset="1" stop-color="#EE6442"/></linearGradient></defs>
          <circle cx="50" cy="50" r="44" fill="none" stroke="var(--fill)" stroke-width="9"/>
          <circle data-r="ring" cx="50" cy="50" r="44" fill="none" stroke="url(#rg)" stroke-width="9" stroke-linecap="round" stroke-dasharray="276.46" stroke-dashoffset="0"/></svg>
          <div class="num" data-r="num"></div><div class="unit" data-r="unit"></div></div></div>
        <button class="play press" data-p="toggle" aria-label="Pause">${icon('pause')}</button>
        <div class="ctl">
          <button class="icon-btn glass press" data-p="prev" aria-label="Previous">${icon('prev')}</button>
          <button class="icon-btn glass press" data-p="next" aria-label="Next">${icon('next')}</button>
        </div>
      </div>
      <div class="p-next glass" data-r="nextbar"><div class="thumb" data-r="nextfig"></div><div class="tx"><span data-r="nextlbl">Next</span><b data-r="nextname"></b></div><button class="add press" data-p="add">+15s</button></div>`;
    document.body.appendChild(el);
    app.style.display = 'none';
    player.el = el;
    player.r = {};
    $$('[data-r]', el).forEach(n => { player.r[n.dataset.r] = n; });
    player.fig = new Figure(player.r.fig, { body: state.settings.body, aspect: 1.15 });
    player.nextFig = new Figure(player.r.nextfig, { body: state.settings.body, static: true, aspect: 1 });
    el.addEventListener('click', onPlayerClick);
    keepAwake(true);
  }

  function onPlayerClick(e) {
    const b = e.target.closest('[data-p]');
    if (!b) return;
    const a = b.dataset.p;
    audio.unlock(); // any tap keeps iOS audio alive
    if (a === 'yt') {
      const s = player.steps[player.i], target = s.a ? s : nextWork(player.i);
      if (!target) return;
      pause(); toast('Paused. Tap play when you\'re back');
      openYouTube(ytQuery(target, player.w));
      return;
    }
    if (a === 'toggle') { player.running ? pause() : resume(); }
    else if (a === 'cambig') player.r.camview.classList.toggle('big');
    else if (a === 'mirror') { state.settings.camMirror = !state.settings.camMirror; save(); sendVideoWish(); }
    else if (a === 'camhide') { player.camHidden = true; showCamView(); sendVideoWish(); }
    else if (a === 'camshow' && trainer.connected && state.settings.camView) { player.camHidden = false; sendVideoWish(); showCamView(); }
    else if (a === 'next') { goTo(player.i + 1); }
    else if (a === 'prev') {
      const elapsed = player.steps[player.i].dur * 1000 - currentRemaining();
      goTo(elapsed > 3000 || player.i === 0 ? player.i : player.i - 1);
    }
    else if (a === 'add') { if (player.running) player.endAt += 15000; else player.remaining += 15000; player.steps[player.i].dur += 15; toast('+15 seconds'); }
    else if (a === 'sound') {
      const on = !(state.settings.sound || state.settings.voice);
      state.settings.sound = on; state.settings.voice = on; save();
      b.innerHTML = icon(on ? 'sound' : 'mute'); toast(on ? 'Sound on' : 'Sound off');
      if (!on && 'speechSynthesis' in window) speechSynthesis.cancel();
    }
    else if (a === 'close') confirmExit();
    else if (a === 'finish') closePlayer();
  }

  function confirmExit() {
    const was = player.running; pause();
    const wrap = document.createElement('div'); wrap.className = 'sheet-wrap';
    wrap.innerHTML = `<div class="sheet glass strong"><div class="grab"></div><h2 class="title2" style="text-align:center">End workout?</h2>
      <p class="sub" style="text-align:center;margin:6px 0 16px">Your progress in this session won't be saved.</p>
      <button class="btn-primary" data-x="keep">Keep going</button>
      <button class="btn-glass press" data-x="end" style="width:100%;margin-top:8px;color:var(--magenta)">End workout</button></div>`;
    document.body.appendChild(wrap);
    wrap.addEventListener('click', e => {
      const x = e.target.closest('[data-x]');
      if (e.target === wrap || (x && x.dataset.x === 'keep')) { wrap.remove(); if (was) resume(); }
      else if (x && x.dataset.x === 'end') { wrap.remove(); closePlayer(); }
    });
  }

  function closePlayer() {
    if (!player) return;
    if (trainer.connected) trainer.j.send({ t: 'end' });
    player.el.remove(); player = null; trainer.stream = null;
    audio.release();
    app.style.display = '';
    keepAwake(false);
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    route();
  }

  function currentRemaining() { return player.running ? player.endAt - Date.now() : player.remaining; }
  function pause() { if (!player || !player.running) return; player.remaining = Math.max(0, player.endAt - Date.now()); player.running = false; updateToggle(); sendRun(); }
  function resume() {
    if (!player || player.running) return;
    const cur = player.steps[player.i];
    if (player.waitPos || (needsWait(cur) && player.remaining >= cur.dur * 1000 - 500)) player.waitPos = Date.now(); // not started yet
    player.endAt = Date.now() + player.remaining; player.running = true; updateToggle(); keepAwake(true); sendRun(); }
  function updateToggle() {
    const b = $('[data-p="toggle"]', player.el);
    b.innerHTML = icon(player.running ? 'pause' : 'play');
    b.setAttribute('aria-label', player.running ? 'Pause' : 'Resume');
    player.el.classList.toggle('paused', !player.running);
  }

  function goTo(i) {
    if (i >= player.steps.length) { finish(); return; }
    i = Math.max(0, i);
    player.i = i;
    player.remaining = player.steps[i].dur * 1000;
    if (player.running) player.endAt = Date.now() + player.remaining;
    setStep(i, true);
  }

  function nextWork(i) { for (let k = i + 1; k < player.steps.length; k++) if (player.steps[k].a) return player.steps[k]; return null; }

  const TAGS = { warmup: ['Warm-up', 'var(--c-pilates)'], work: ['Work', 'var(--magenta)'], rest: ['Rest', 'var(--c-rest)'], break: ['Break', 'var(--c-rest)'], ready: ['Get ready', 'var(--coral)'], cooldown: ['Cool-down', 'var(--c-pilates)'] };

  function setStep(i, announce) {
    const s = player.steps[i], r = player.r, nx = nextWork(i);
    const isRest = !s.a;
    const show = isRest ? nx : s;
    r.section.textContent = s.kind === 'warmup' ? 'Warm-up' : s.kind === 'cooldown' ? 'Cool-down' : s.section;
    const works = player.steps.filter(x => x.kind === 'work');
    r.count.textContent = s.kind === 'work' ? `Move ${works.indexOf(s) + 1} of ${works.length}` : `${mins(player.total - s.t0)} min left`;
    const tg = TAGS[s.kind] || TAGS.work;
    r.tag.textContent = tg[0]; r.tag.style.setProperty('--tint', tg[1]);
    r.side.textContent = s.sideLabel || ''; r.side.style.display = s.sideLabel ? '' : 'none';
    r.stage.classList.toggle('rest', isRest);
    r.restnext.textContent = nx ? nx.n + (nx.sideLabel ? ' · ' + nx.sideLabel : '') : '';
    if (show) playFig(player.fig, show);
    r.name.textContent = s.n;
    r.reps.textContent = isRest ? (nx ? 'Up next: ' + nx.n : '') : (s.repsText || (s.dur + ' seconds'));
    r.cue.textContent = s.cue || '';
    r.easy.textContent = s.easy ? 'Easier: ' + s.easy : '';
    const upcoming = isRest ? (nx ? nextWork(nx.index) : null) : nx;
    if (upcoming) {
      r.nextbar.style.visibility = '';
      r.nextname.textContent = upcoming.n + (upcoming.sideLabel ? ' · ' + upcoming.sideLabel : '');
      r.nextlbl.textContent = isRest ? 'Then' : 'Next';
      playFig(player.nextFig, upcoming);
      player.nextFig.svg.style.opacity = 1;
    } else { r.nextname.textContent = 'Finish'; r.nextlbl.textContent = 'Next'; player.nextFig.svg.style.opacity = 0; }
    $('[data-p="add"]', player.el).style.display = isRest ? '' : 'none';
    player.lastSec = null; player.lastRep = null;
    player.events = coachEvents(s);
    // laptop camera: on a move it tracks, the reps it counts drive the step instead of the timer
    Object.assign(player, { tracked: trackable(s), trackCount: 0, trackHalf: 0, advanceAt: 0 });
    // stretches the camera checks: hold the clock (up to 12 s) until the trainer sees you in position
    player.waitPos = needsWait(s) ? Date.now() : 0;
    if (player.tracked) player.events = [];
    sendStep(); sendVideoWish(); trainerChip();
    r.breath.classList.toggle('on', !!((s.isReps && s.breath) || s.breathGuide)); r.breath.dataset.h = '';
    if (announce) {
      audio.chime(!isRest);
      const VL = PulseVoice.L;
      voice.say(s.kind === 'ready' ? VL.ready(player.w, nx) : isRest ? VL.rest(s, nx) : VL.move(s, player.w), player.queueVoice);
    }
    player.queueVoice = false;
    // decode the coming lines now so they start instantly
    player.events.forEach(e => voice.prefetch(e.say));
    const after = player.steps[i + 1];
    if (after) voice.prefetch(after.kind === 'ready' ? PulseVoice.L.ready(player.w, nextWork(i + 1)) : !after.a ? PulseVoice.L.rest(after, nextWork(i + 1)) : PulseVoice.L.move(after, player.w));
    updateTimerUI();
  }

  // Spoken coaching for a step: form tips spread through the move, and "3 more, 2, last one" on rep sets.
  // Times are ms from the start of the step. Tips keep clear of the opening announcement and the final countdown.
  function coachEvents(s) {
    const ev = [], tips = s.tips || [], D_ms = s.dur * 1000;
    if (!s.a) return ev;
    if (s.isReps) {
      const n = s.reps, rep = s.repDur * 1000;
      const slots = n >= 9 ? [Math.round(n * .3), Math.round(n * .55)] : n >= 6 ? [Math.round(n * .45)] : [];
      // second side: skip the first tip so it doesn't repeat word for word
      const pool = s.mirror ? tips.slice(1).concat(tips.slice(0, 1)) : tips;
      slots.forEach((k, j) => { if (pool[j] && k >= 2 && k <= n - 4) ev.push({ at: k * rep + rep * .2, say: PulseVoice.L.tip(pool[j]) }); });
      if (n >= 5) [3, 2, 1].forEach(left => ev.push({ at: (n - left) * rep + 60, say: PulseVoice.L.repsLeft(left) }));
    } else {
      const d = s.dur;
      let times = d <= 15 ? [] : d <= 30 ? [6] : d <= 45 ? [8, d * .6] : [10, d * .45, d * .72];
      if (s.mirror) times = times.slice(0, 1);
      times.forEach((t, j) => { if (tips[j] && t <= d - 5) ev.push({ at: t * 1000, say: PulseVoice.L.tip(tips[j]) }); });
    }
    return ev.filter(e => e.at < D_ms).sort((a, b) => a.at - b.at);
  }

  // Breathing pill on timed moves: paced (in 4, out 6) for holds, in step with the animation for slow
  // moves, or one steady instruction for fast ones
  function breathGuideUI(s, el) {
    const g = s.breathGuide, r = player.r;
    let key, word, act;
    if (player.waitPos) { key = 'w'; word = 'Breathe'; act = 'get into position'; }
    else if (g.paced) {
      const cyc = (g.paced[0] + g.paced[1]) * 1000, t = el % cyc, inh = t < g.paced[0] * 1000;
      const left = Math.ceil(((inh ? g.paced[0] * 1000 : cyc) - t) / 1000);
      key = 'p' + inh + left; word = inh ? 'Inhale' : 'Exhale'; act = String(left);
    } else if (g.pairs) {
      const a = window.PulseAnims && PulseAnims[s.a], cyc = ((a && a.dur) || 3) * 1000 / (g.per || 1), half = (el % cyc) / cyc < .5 ? 0 : 1;
      key = 'c' + half; word = g.pairs[half][0]; act = g.pairs[half][1];
    } else { key = 'r'; word = 'Breathe'; act = g.rhythm; }
    if (r.breath.dataset.h === key) return;
    r.breath.dataset.h = key; r.breathword.textContent = word; r.breathact.textContent = act;
    r.breath.classList.toggle('exhale', word === 'Exhale');
  }
  function updateTimerUI() {
    const s = player.steps[player.i], rem = currentRemaining(), r = player.r;
    let frac = Math.min(1, Math.max(0, 1 - rem / (s.dur * 1000)));
    if (s.isReps && player.tracked) {
      // the camera counts: show what's left; the pill flips at the bottom of each rep
      const left = Math.max(0, s.reps - player.trackCount);
      frac = Math.min(1, player.trackCount / s.reps);
      r.num.textContent = left;
      r.num.classList.remove('sm'); r.num.classList.add('withunit');
      r.unit.textContent = left === 0 ? 'done' : left === 1 ? 'last rep' : 'reps left';
      if (s.breath) {
        const key = 'c' + player.trackHalf + player.trackCount, b = s.breath[player.trackHalf];
        if (r.breath.dataset.h !== key) {
          r.breath.dataset.h = key;
          r.breathword.textContent = b[0]; r.breathact.textContent = b[1];
          r.breath.classList.toggle('exhale', b[0] === 'Exhale');
        }
      }
    } else if (s.isReps) {
      // count reps down at the move's tempo; the pill shows which half of the rep you're in
      const el = s.dur * 1000 - rem, rep = s.repDur * 1000;
      const idx = Math.min(s.reps - 1, Math.max(0, Math.floor(el / rep)));
      r.num.textContent = s.reps - idx;
      r.num.classList.remove('sm'); r.num.classList.add('withunit');
      r.unit.textContent = s.reps - idx === 1 ? 'last rep' : 'reps left';
      if (s.breath) {
        const half = ((el - idx * rep) / rep) < .5 ? 0 : 1, b = s.breath[half];
        if (r.breath.dataset.h !== String(half) + idx) {
          r.breath.dataset.h = String(half) + idx;
          r.breathword.textContent = b[0]; r.breathact.textContent = b[1];
          r.breath.classList.toggle('exhale', b[0] === 'Exhale');
        }
      }
    } else {
      if (s.breathGuide) breathGuideUI(s, s.dur * 1000 - rem);
      r.num.textContent = mmss(rem / 1000);
      r.num.classList.toggle('sm', rem >= 60000); r.num.classList.toggle('withunit', !!player.waitPos);
      r.unit.textContent = player.waitPos ? 'get in position' : '';
    }
    r.ring.setAttribute('stroke-dashoffset', (276.46 * frac).toFixed(1));
    const elapsed = s.t0 + s.dur * frac;
    $$('.p-progress b', player.el).forEach((b, k) => {
      const sec = player.sections[k];
      b.style.width = (Math.min(1, Math.max(0, (elapsed - sec.start) / sec.dur)) * 100).toFixed(2) + '%';
    });
  }

  function loop() {
    if (!player) return;
    if (player.running && !player.finished && player.tracked) {
      player.endAt = Date.now() + 600000; // the timer waits for the camera's count
      if (player.advanceAt && Date.now() >= player.advanceAt) { player.advanceAt = 0; player.queueVoice = true; goTo(player.i + 1); }
      if (player && !player.finished) updateTimerUI();
    } else if (player.running && !player.finished && player.waitPos) {
      player.endAt = Date.now() + player.steps[player.i].dur * 1000;
      if (Date.now() - player.waitPos > 12000) { player.waitPos = 0; audio.chime(true); } // start anyway
      updateTimerUI();
    } else if (player.running && !player.finished) {
      let rem = player.endAt - Date.now();
      if (rem <= 0) {
        // advance (possibly several steps if the app was in the background)
        let i = player.i;
        while (rem <= 0) {
          if (i + 1 >= player.steps.length) { finish(); return; }
          i++; player.endAt += player.steps[i].dur * 1000; rem = player.endAt - Date.now();
        }
        player.i = i;
        setStep(i, true);
      } else {
        const s = player.steps[player.i], el = s.dur * 1000 - rem;
        if (s.isReps) {
          const idx = Math.floor(el / (s.repDur * 1000));
          if (idx !== player.lastRep) { if (player.lastRep !== null) audio.tick(); player.lastRep = idx; }
        } else {
          const sec = Math.ceil(rem / 1000);
          if (sec !== player.lastSec) {
            if (sec <= 3 && sec >= 1 && player.lastSec !== null) audio.countdown(sec === 1);
            player.lastSec = sec;
          }
        }
        while (player.events.length && player.events[0].at <= el) {
          const e = player.events.shift();
          if (e.at > el - 1500) voice.say(e.say, true); // skip lines that are stale (e.g. after resuming)
        }
      }
      updateTimerUI();
    }
    requestAnimationFrame(loop);
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && player && player.running) keepAwake(true); });

  function finish() {
    const p = player;
    p.running = false; p.finished = true; p.tracked = false; showCamView();
    if (trainer.connected) trainer.j.send({ t: 'end' });
    const k = dateKey(today());
    const my = state.mine;
    my.history[k] = (my.history[k] || []).concat(p.w.id);
    const actualMin = Math.max(1, Math.round((Date.now() - p.startedAt) / 60000));
    my.mins[k] = (my.mins[k] || 0) + actualMin;
    // scale the plan's estimate by how much of it was done (skips shorten it; pauses don't count extra)
    const planned = kcalFor(p.w, p.steps), plannedMin = D.totalSeconds(p.steps) / 60;
    const kc = planned ? Math.round(planned * Math.min(1, actualMin / plannedMin)) : 0;
    if (kc) my.kcal[k] = (my.kcal[k] || 0) + kc;
    PulseSync.touched(state); save(); syncNow();
    keepAwake(false);
    audio.chime(true); setTimeout(() => audio.chime(true), 350);
    voice.say(PulseVoice.L.finish());
    const minsDone = Math.max(1, Math.round((Date.now() - p.startedAt) / 60000));
    const works = new Set(p.steps.filter(s => s.kind === 'work').map(s => s.n)).size;
    const weekCount = weekDates().filter(doneOn).length;
    p.el.innerHTML = `<div class="ambient"><i></i><i></i><i></i></div>
      <div class="done-card glass">
        <div class="medal">${icon('check', 'stroke-width="2.6"')}</div>
        <div class="eyebrow">Workout complete</div>
        <h2 class="large-title" style="margin:6px 0 2px">${esc(p.w.name)}</h2>
        <div class="sub">You showed up for yourself today.</div>
        <div class="stats">
          <div class="stat"><b>${minsDone}</b><span>${minsDone === 1 ? 'minute' : 'minutes'}</span></div>
          ${kc ? `<div class="stat"><b>≈${kc}</b><span>kcal</span></div>` : `<div class="stat"><b>${works}</b><span>moves</span></div>`}
          <div class="stat"><b>${weekCount}</b><span>this week</span></div></div>
        ${formSummaryHTML(p.formSets)}
        <button class="btn-primary" data-p="finish">Done</button>
      </div>`;
  }
  // Progress: per move, the share of good reps in the latest session vs the sessions before it
  function formTrendsHTML() {
    const by = {};
    Object.keys(state.form).sort().forEach(k => state.form[k].forEach(r => {
      const m = by[r.n] = by[r.n] || {}; const d = m[k] = m[k] || { good: 0, total: 0 }; d.good += r.good; d.total += r.total;
    }));
    const rows = Object.entries(by).map(([n, days]) => {
      const ks = Object.keys(days).sort(), pct = d => d.total ? d.good / d.total : 0;
      const last = pct(days[ks[ks.length - 1]]), prev = ks.slice(-6, -1).map(k => pct(days[k]));
      const before = prev.length ? prev.reduce((a, b) => a + b, 0) / prev.length : null;
      return { n, last, before, sessions: ks.length, date: ks[ks.length - 1] };
    }).sort((a, b) => b.date.localeCompare(a.date) || a.n.localeCompare(b.n)).slice(0, 12);
    if (!rows.length) return '';
    const trend = r => r.before === null ? 'first session' : r.last - r.before > .08 ? '▲ improving' : r.before - r.last > .08 ? '▼ down from ' + Math.round(r.before * 100) + '%' : 'steady';
    return `<div class="section-h"><h3>Form</h3><span class="foot">camera trainer, good reps</span></div>
      <div class="group glass">${rows.map(r => `<div class="cell"><div><div class="lbl">${esc(r.n)}</div><div class="hint">${r.sessions} session${r.sessions === 1 ? '' : 's'} · ${trend(r)}</div></div><b class="form-pct">${Math.round(r.last * 100)}%</b></div>`).join('')}</div>`;
  }
  // camera trainer set summaries for the finish screen: one line per set
  function formSummaryHTML(sets) {
    if (!sets || !sets.length) return '';
    const good = sets.reduce((a, s) => a + s.good, 0), total = sets.reduce((a, s) => a + s.total, 0);
    return `<div class="form-sum"><div class="eyebrow">Form · ${good} of ${total} reps good</div>${sets.map(s => `<div class="fs-row"><b>${esc(s.n)}</b><span>${s.good}/${s.total}${s.top[0] ? ' · ' + esc(s.top[0][0].toLowerCase()) : ''}</span></div>`).join('')}</div>`;
  }

  // ---------------------------------------------------------------- laptop trainer (js/link.js)
  // The trainer page hosts under a 6-digit code. The phone tells it which move is on; on moves the camera
  // tracks, the trainer sends back rep counts and feedback lines that the phone speaks.
  const trainer = { j: null, connected: false, tracking: false, msg: '' };
  function trainerUrl() { return new URL('trainer.html', location.href).href.replace(/^https?:\/\//, '').replace(/[?#].*$/, ''); }
  function trainerHint() {
    if (!state.settings.trainerCode) return 'Not paired';
    if (trainer.connected) return trainer.tracking ? 'Connected · camera on' : 'Connected · start the trainer camera';
    return trainer.msg || 'Looking for the trainer…';
  }
  function refreshTrainer() { const h = $('[data-trainer-state]', app); if (h) h.textContent = trainerHint(); if (player) trainerChip(); }
  function needsWait(s) { return !!(s && !player.tracked && trainer.connected && trainer.tracking && !s.isReps && s.a && window.PulseMotion && PulseMotion.HOLD[s.a]); }
  // ---- form video from the trainer: shown in the exercise picture; tap it to fill the picture
  function sendVideoWish() {
    if (!trainer.j || !trainer.connected) return;
    const on = !!(player && !player.finished && state.settings.camView && !player.camHidden);
    trainer.j.send({ t: 'video', on, mirror: state.settings.camMirror });
  }
  function showCamView() {
    if (!player || !player.r.camview) return;
    const v = player.r.camvid, show = !!(trainer.stream && trainer.connected && state.settings.camView && !player.camHidden && !player.finished);
    player.r.camview.hidden = !show;
    if (show && v.srcObject !== trainer.stream) { v.srcObject = trainer.stream; v.play().catch(() => {}); }
    if (!show && v.srcObject) v.srcObject = null;
  }
  // send this phone's workout history (and anything it knows from other phones) to the paired phone
  function syncNow() { if (trainer.j && trainer.connected) PulseSync.send(m => trainer.j.send(m), PulseSync.payload(state)); }
  function trackable(s) { return !!(trainer.connected && trainer.tracking && s && s.isReps && window.PulseMotion && PulseMotion.forAnim(s.a)); }
  function trainerChip() {
    if (!player || !player.r.cam) return;
    const c = player.r.cam;
    c.style.display = trainer.connected ? 'inline-flex' : 'none';
    c.textContent = player.tracked ? 'Camera counting' : 'Camera linked';
    c.classList.toggle('on', !!player.tracked);
  }
  function sendStep() {
    if (!trainer.connected || !player) return;
    const s = player.steps[player.i];
    const ex = s.isReps && window.PulseMotion ? PulseMotion.forAnim(s.a) : null;
    if (trainer.lastKey !== stepKey()) { trainer.prevKey = trainer.lastKey; trainer.lastKey = stepKey(); }
    trainer.j.send({ t: 'step', key: stepKey(), ex, target: s.reps || 0, name: s.n, side: s.sideLabel || '', rest: !s.a, run: player.running,
      kind: s.kind, type: player.w.type, a: s.a, cycle: window.PulseAnims && PulseAnims[s.a] ? PulseAnims[s.a].dur || 3 : 0, dur: s.dur, repDur: s.isReps ? s.repDur : 0, alt: s.sideLabel === 'Alternate sides', level: state.settings.formLevel });
  }
  function stepKey() { return player.w.id + ':' + player.startedAt + ':' + player.i; }
  function sendRun() { if (trainer.connected && player) trainer.j.send({ t: 'run', on: player.running }); }
  // connection or camera changed mid-step: switch between the camera's count and the timer
  function retrack() {
    if (!player || player.finished) return;
    const s = player.steps[player.i], on = trackable(s);
    if (on && !player.tracked) Object.assign(player, { tracked: true, trackCount: 0, trackHalf: 0, advanceAt: 0, events: [] });
    else if (!on && player.tracked) {
      // back to the timer for the reps that are left
      player.tracked = false;
      player.remaining = Math.max(1, s.reps - player.trackCount) * s.repDur * 1000;
      if (player.running) player.endAt = Date.now() + player.remaining;
      const done = s.dur * 1000 - player.remaining;
      player.lastRep = null; player.events = coachEvents(s).filter(e => e.at > done);
    }
    trainerChip(); updateTimerUI();
  }
  function onTrainer(m) {
    if (m.t === 'hello' || m.t === 'tracking') { trainer.tracking = m.t === 'hello' ? !!m.tracking : !!m.on; refreshTrainer(); retrack(); return; }
    // effort and pace coaching on moves the camera doesn't count: only for the step it was meant for
    // rough count for the interval that just ended: queued after the rest announcement
    if (m.t === 'syncpart') {
      const full = PulseSync.receive(m);
      if (full) { const r = PulseSync.apply(state, full); if (r.changed) { save(); if (!player) route(); } }
      return;
    }
    if (m.t === 'inpos') { if (player && player.waitPos && m.key === stepKey()) { player.waitPos = 0; audio.chime(true); } return; }
    if (m.t === 'tally') { if (player && !player.finished && m.key === trainer.prevKey && Array.isArray(m.parts)) voice.say(m.parts.map(String), true); return; }
    if (m.t === 'coach') { if (player && player.running && !player.finished && m.key === stepKey() && Array.isArray(m.parts)) voice.say(m.parts.map(String), true); return; }
    if (!player || !player.tracked || player.finished) return;
    if (m.t === 'say' && Array.isArray(m.parts)) { if (!player.advanceAt) voice.say(m.parts.map(String), !m.urgent); } // quiet once the set is done
    else if (m.t === 'rep' || m.t === 'sync') { player.trackCount = +m.count || 0; player.trackHalf = 0; }
    else if (m.t === 'peak') player.trackHalf = 1;
    else if (m.t === 'done') {
      player.advanceAt = Date.now() + 2800; // let "Set complete" play, then move on
      if (m.key === stepKey() && m.total > 0) {
        const top = Array.isArray(m.top) ? m.top.filter(x => Array.isArray(x)).map(x => [String(x[0]).slice(0, 80), +x[1] || 0]) : [];
        const rec = { w: player.w.id, ex: String(m.ex || ''), n: String(player.steps[player.i].n || m.name).slice(0, 40), good: +m.good || 0, total: +m.total || 0, avg: +m.avg || 0, top };
        const k = dateKey(today()); (state.mine.form[k] = state.mine.form[k] || []).push(rec); PulseSync.touched(state); save();
        player.formSets = (player.formSets || []).concat(rec);
        toast(`${rec.good} of ${rec.total} good reps${top[0] ? ' · ' + top[0][0].toLowerCase() + ' ×' + top[0][1] : ''}`);
      }
    }
  }
  function connectTrainer() {
    if (trainer.j || !state.settings.trainerCode || !window.PulseLink) return;
    trainer.msg = 'Connecting…';
    trainer.j = PulseLink.join(state.settings.trainerCode, {
      onOpen: () => {
        trainer.connected = true; trainer.msg = ''; refreshTrainer(); sendStep(); sendVideoWish(); syncNow();
        if (player) voice.say(PulseVoice.L.trainerLinked(), true); else toast('Trainer connected');
      },
      onMessage: onTrainer,
      onVideo: s => { trainer.stream = s; showCamView(); },
      onClose: () => {
        trainer.stream = null; showCamView();
        trainer.connected = false; trainer.tracking = false; trainer.msg = 'Reconnecting…';
        retrack(); refreshTrainer();
        if (player) toast('Trainer disconnected');
      },
      onError: err => {
        if (trainer.connected) return;
        trainer.msg = err.type === 'peer-unavailable' ? 'Trainer not found. Is the trainer page open? Retrying…' : 'Can\'t reach the trainer. Retrying…';
        refreshTrainer();
      }
    });
  }
  function disconnectTrainer() {
    if (trainer.j) trainer.j.close();
    trainer.j = null; trainer.connected = false; trainer.tracking = false; trainer.msg = '';
    retrack();
  }
  function openPairSheet() {
    const wrap = document.createElement('div'); wrap.className = 'sheet-wrap';
    wrap.innerHTML = `<div class="sheet glass strong"><div class="grab"></div><h2 class="title2" style="text-align:center">Pair with the trainer</h2>
      <p class="sub" style="text-align:center;margin:6px 0 16px">On your other phone, open PULSE → Settings → <b>Use this phone as the trainer</b> (or open <b>${esc(trainerUrl())}</b> on a laptop) and tap <b>Pair phone</b>. Then enter the code it shows.</p>
      <input class="code-input" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="000 000" aria-label="Pairing code" data-code>
      <button class="btn-primary" data-x="pair" style="margin-top:16px">Pair</button>
      <button class="btn-glass press" data-x="cancel" style="width:100%;margin-top:8px">Cancel</button></div>`;
    document.body.appendChild(wrap);
    const inp = $('[data-code]', wrap); setTimeout(() => inp.focus(), 250);
    const go = () => {
      const c = inp.value.replace(/\D/g, '');
      if (!PulseLink.validCode(c)) { toast('Enter the 6-digit code'); return; }
      wrap.remove(); disconnectTrainer();
      state.settings.trainerCode = c; save(); connectTrainer(); route();
    };
    wrap.addEventListener('click', e => {
      const x = e.target.closest('[data-x]');
      if (e.target === wrap || (x && x.dataset.x === 'cancel')) wrap.remove();
      else if (x && x.dataset.x === 'pair') go();
    });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  }

  // ---------------------------------------------------------------- boot
  if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => { voice.v = null; };
  route();
  if (window.PulseVoice) PulseVoice.init();
  // Ask the browser not to clear our data under storage pressure
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* ignore */ }
  // Preview hook for screenshots/mockups: ?demo=strengthA&step=12 opens the player paused on a step
  const qp = new URLSearchParams(location.search);
  if (qp.get('pair') && window.PulseLink && PulseLink.validCode(qp.get('pair'))) state.settings.trainerCode = qp.get('pair'); // testing
  connectTrainer();
  if (qp.get('demo') && D.WORKOUTS[qp.get('demo')]) { startWorkout(qp.get('demo')); pause(); goTo(+qp.get('step') || 0); }
  // Updates: check whenever the app comes to the front; when a new version takes over, reload once
  // (deferred until any running workout is closed).
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    const hadController = !!navigator.serviceWorker.controller;
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
      const check = () => reg.update().catch(() => {});
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
      setInterval(check, 30 * 60 * 1000);
    }).catch(() => {}));
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloading) return; // first install: nothing to refresh
      const go = () => { reloading = true; location.reload(); };
      if (player) pendingReload = go; else go();
    });
  }
})();
