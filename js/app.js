/* PULSE app: views, navigation, workout player */
(function () {
  'use strict';
  const { Figure } = PulseFigure;
  const D = PulseData;

  // ---------------------------------------------------------------- state
  const KEY = 'pulse.v1';
  const DEFAULTS = { body: 'female', sound: true, voice: true, rest: 40 };
  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  const saved = load();
  const state = { settings: Object.assign({}, DEFAULTS, saved.settings || {}), history: saved.history || {} };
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
  const audio = {
    ctx: null,
    unlock() {
      try {
        if (!this.ctx) { const C = window.AudioContext || window.webkitAudioContext; if (C) this.ctx = new C(); }
        if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
        if (this.ctx) { const b = this.ctx.createBuffer(1, 1, 22050), s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.ctx.destination); s.start(0); }
      } catch (e) { /* no audio */ }
    },
    beep(freq, dur, vol) {
      if (!state.settings.sound || !this.ctx) return;
      try {
        const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.type = 'sine'; o.frequency.value = freq || 880;
        g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol || .22, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + (dur || .12));
        o.connect(g); g.connect(this.ctx.destination); o.start(t); o.stop(t + (dur || .12) + .03);
      } catch (e) { /* ignore */ }
    },
    chime(up) { this.beep(up ? 1046 : 659, .22, .25); setTimeout(() => this.beep(up ? 1568 : 523, .32, .22), 130); }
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
    say(t) {
      if (!state.settings.voice || !('speechSynthesis' in window)) return;
      try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); const v = this.pick(); if (v) u.voice = v; u.rate = 1.02; speechSynthesis.speak(u); } catch (e) { /* ignore */ }
    }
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
  function doneOn(d) { return (state.history[dateKey(d)] || []).length > 0; }
  function weekDates() {
    const t = today(), dow = (t.getDay() + 6) % 7, mon = new Date(t.getFullYear(), t.getMonth(), t.getDate() - dow);
    return Array.from({ length: 7 }, (_, i) => new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i));
  }
  function tabbar(active) {
    const t = (id, lbl, ic) => `<a class="tab press ${active === id ? 'on' : ''}" href="#/${id}" aria-label="${lbl}">${icon(ic)}<span>${lbl}</span></a>`;
    return `<nav class="tabbar glass">${t('today', 'Today', 'today')}${t('plan', 'Plan', 'plan')}${t('settings', 'Settings', 'settings')}</nav>`;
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
        <div class="chip-row"><span class="chip tint" style="--tint:${ty.color}">${icon(ty.icon)}${ty.label}</span><span class="chip">${icon('clock')}${mins(s.total)} min</span>${done ? `<span class="chip">${icon('check')}Done</span>` : ''}</div>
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
          <div class="tx"><div class="t">${esc(w.name)}</div><div class="s">${esc(w.tagline)}</div></div><div class="end">${mins(s.total)}m${icon('chev')}</div></a>`;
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
    const sec = (title, note, items, metaFn) => {
      const rows = items.map(it => { flat.push(it); return row(it, flat.length - 1, metaFn(it)); }).join('');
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
        <div class="chip-row" style="display:flex;gap:8px"><span class="chip tint" style="--tint:${ty.color}">${icon(ty.icon)}${ty.label}</span><span class="chip">${icon('clock')}${mins(s.total)} min</span></div>
        <h1 class="large-title" style="margin:12px 0 0">${esc(w.name)}</h1>
        <p class="sub">${esc(w.focus)}</p>
        <div class="meta"><span class="chip">${icon(w.type === 'strength' ? 'band' : 'mat')}${esc(w.equipment)}</span><span class="chip">${s.moves} moves</span></div>
        <button class="btn-primary" data-start="${w.id}">${icon('play')}Start workout</button>
      </section>
      ${sec('Warm-up', `${mins(wuT)} min`, w.warmup, it => it.t + ' sec' + sideTxt(it))}
      ${main}
      ${sec('Cool-down', `${mins(cdT)} min`, w.cooldown, it => it.t + ' sec' + sideTxt(it))}
    </div>${tabbar('plan')}`;
    viewWorkout.flat = flat;
    return html;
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
      <div class="group-h">Workouts</div>
      <div class="group glass">
        <div class="cell"><div><div class="lbl">Rest between moves</div><div class="hint">Strength days</div></div>${seg('rest', [30, 40, 45], v => v + 's')}</div>
      </div>
      <div class="group-h">Sound</div>
      <div class="group glass">
        <div class="cell"><div><div class="lbl">Countdown beeps</div><div class="hint">3-2-1 and start chimes</div></div>${sw('sound')}</div>
        <div class="cell"><div><div class="lbl">Voice cues</div><div class="hint">Announces each move</div></div>${sw('voice')}</div>
      </div>
      <p class="group-foot">Tip: turn off Silent Mode to hear beeps. The screen stays awake during a workout.</p>
      <div class="group-h">Progress</div>
      <div class="group glass"><button class="cell press" data-reset style="width:100%;color:var(--magenta);font-weight:600">Reset workout history</button></div>
      <p class="group-foot">PULSE works offline once it's installed. In Safari, tap Share → Add to Home Screen.</p>
    </div>${tabbar('settings')}`;
  }

  // ---------------------------------------------------------------- sheet
  function openSheet(item) {
    const wrap = document.createElement('div');
    wrap.className = 'sheet-wrap';
    const meta = item.t ? item.t + ' seconds' + (item.side === 'split' ? ' per side' : '') : item.reps ? (item.repsLabel || item.reps + (item.side ? ' per side' : ' reps')) : '20 seconds';
    wrap.innerHTML = `<div class="sheet glass strong" role="dialog" aria-label="${esc(item.n)}"><div class="grab"></div>
      <h2 class="title2">${esc(item.n)}</h2>
      <div class="reps" style="margin-top:6px;display:flex;gap:8px;flex-wrap:wrap"><span class="chip">${esc(meta)}</span>${item.target ? `<span class="chip">${esc(item.target)}</span>` : ''}</div>
      <div class="stage" data-fig="${item.a}" data-aspect="1.3"></div>
      <p style="margin:0 2px 6px">${esc(item.cue || '')}</p>
      ${item.easy ? `<p class="sub" style="margin:0 2px 14px"><b>Easier:</b> ${esc(item.easy)}</p>` : ''}
      <button class="btn-glass press glass" data-close style="width:100%;margin-top:8px">Close</button></div>`;
    document.body.appendChild(wrap);
    mountFigures(wrap);
    const close = () => wrap.remove();
    wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-close]')) close(); });
  }
  function toast(msg) {
    const t = document.createElement('div'); t.className = 'toast glass strong'; t.textContent = msg;
    document.body.appendChild(t); setTimeout(() => t.remove(), 1800);
  }

  // ---------------------------------------------------------------- router
  function route() {
    if (player) return;
    const h = location.hash.replace(/^#\/?/, '') || 'today';
    const [name, arg] = h.split('/');
    let html;
    if (name === 'plan') html = viewPlan();
    else if (name === 'w') html = viewWorkout(arg);
    else if (name === 'settings') html = viewSettings();
    else html = viewToday();
    app.innerHTML = html;
    mountFigures(app);
    $$('[data-figbody]', app).forEach(el => new Figure(el, { body: el.dataset.figbody, aspect: 1.3 }).play(PulseAnims.squat));
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);

  app.addEventListener('click', e => {
    const t = e.target.closest('button, [data-start]');
    if (!t) return;
    if (t.dataset.start) { startWorkout(t.dataset.start); return; }
    if (t.dataset.ex) { const idx = +t.dataset.ex.split(':')[1]; openSheet(viewWorkout.flat[idx]); return; }
    if (t.dataset.body) { state.settings.body = t.dataset.body; save(); route(); return; }
    if (t.dataset.set) { state.settings[t.dataset.set] = isNaN(+t.dataset.val) ? t.dataset.val : +t.dataset.val; save(); route(); return; }
    if (t.dataset.toggle) { const k = t.dataset.toggle; state.settings[k] = !state.settings[k]; save(); route(); return; }
    if ('reset' in t.dataset) { if (confirm('Clear your workout history?')) { state.history = {}; save(); toast('History cleared'); route(); } }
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
      </div>
      <div class="p-info">
        <h2 data-r="name"></h2>
        <div class="reps"><b data-r="reps"></b><span class="chip paused-badge">Paused</span></div>
        <p class="cue" data-r="cue"></p>
        <div class="easy" data-r="easy"></div>
      </div>
      <div class="p-controls">
        <div class="timer"><div class="ring">
          <svg viewBox="0 0 100 100"><defs><linearGradient id="rg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F0409C"/><stop offset="1" stop-color="#EE6442"/></linearGradient></defs>
          <circle cx="50" cy="50" r="44" fill="none" stroke="var(--fill)" stroke-width="9"/>
          <circle data-r="ring" cx="50" cy="50" r="44" fill="none" stroke="url(#rg)" stroke-width="9" stroke-linecap="round" stroke-dasharray="276.46" stroke-dashoffset="0"/></svg>
          <div class="num" data-r="num"></div></div></div>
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
    if (a === 'toggle') { player.running ? pause() : resume(); }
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
    player.el.remove(); player = null;
    app.style.display = '';
    keepAwake(false);
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    route();
  }

  function currentRemaining() { return player.running ? player.endAt - Date.now() : player.remaining; }
  function pause() { if (!player || !player.running) return; player.remaining = Math.max(0, player.endAt - Date.now()); player.running = false; updateToggle(); }
  function resume() { if (!player || player.running) return; player.endAt = Date.now() + player.remaining; player.running = true; updateToggle(); keepAwake(true); }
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
    player.lastSec = null;
    if (announce) {
      audio.chime(!isRest);
      let line;
      if (s.kind === 'ready') line = `${player.w.name}. Get ready. First up, ${nx ? nx.n : ''}.`;
      else if (isRest) line = `${s.n}. Next up, ${nx ? nx.n + (nx.sideLabel && nx.sideLabel !== 'Alternate sides' ? ', ' + nx.sideLabel : '') : 'cool-down'}.`;
      else line = `${s.n}${s.sideLabel && s.sideLabel !== 'Alternate sides' ? ', ' + s.sideLabel : ''}. ${s.kind === 'work' && s.repsText && player.w.type !== 'hiit' ? s.repsText + '.' : ''}`;
      voice.say(line);
    }
    updateTimerUI();
  }

  function updateTimerUI() {
    const s = player.steps[player.i], rem = currentRemaining(), r = player.r;
    const frac = Math.min(1, Math.max(0, 1 - rem / (s.dur * 1000)));
    r.num.textContent = mmss(rem / 1000);
    r.num.classList.toggle('sm', rem >= 60000);
    r.ring.setAttribute('stroke-dashoffset', (276.46 * frac).toFixed(1));
    const elapsed = s.t0 + s.dur * frac;
    $$('.p-progress b', player.el).forEach((b, k) => {
      const sec = player.sections[k];
      b.style.width = (Math.min(1, Math.max(0, (elapsed - sec.start) / sec.dur)) * 100).toFixed(2) + '%';
    });
  }

  function loop() {
    if (!player) return;
    if (player.running && !player.finished) {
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
        const sec = Math.ceil(rem / 1000);
        if (sec !== player.lastSec) {
          if (sec <= 3 && sec >= 1 && player.lastSec !== null) audio.beep(sec === 1 ? 988 : 880, .1, .2);
          player.lastSec = sec;
        }
      }
      updateTimerUI();
    }
    requestAnimationFrame(loop);
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && player && player.running) keepAwake(true); });

  function finish() {
    const p = player;
    p.running = false; p.finished = true;
    const k = dateKey(today());
    state.history[k] = (state.history[k] || []).concat(p.w.id);
    save();
    keepAwake(false);
    audio.chime(true); setTimeout(() => audio.chime(true), 350);
    voice.say('Workout complete. Amazing work!');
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
          <div class="stat"><b>${works}</b><span>moves</span></div>
          <div class="stat"><b>${weekCount}</b><span>this week</span></div></div>
        <button class="btn-primary" data-p="finish">Done</button>
      </div>`;
  }

  // ---------------------------------------------------------------- boot
  if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => { voice.v = null; };
  route();
  // Preview hook for screenshots/mockups: ?demo=strengthA&step=12 opens the player paused on a step
  const qp = new URLSearchParams(location.search);
  if (qp.get('demo') && D.WORKOUTS[qp.get('demo')]) { startWorkout(qp.get('demo')); pause(); goTo(+qp.get('step') || 0); }
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();
