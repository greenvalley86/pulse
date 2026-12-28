/*
 * PULSE coach voice
 * -----------------
 * 1. Lines: every spoken line is built here from short reusable parts
 *    (e.g. ['Bent-over rows.', '12 reps.', 'Exhale as you pull elbows back, inhale as you lower slowly.']).
 *    The phone player and the laptop trainer both use these builders, and allLines() lists
 *    every part either can say, which tools/build-voice.py turns into recorded clips.
 * 2. Playback: when audio/voice/index.json lists a clip for every part of a line, the parts
 *    play back to back through Web Audio. Otherwise the caller falls back to the system voice.
 */
(function (global) {
  'use strict';

  // ---------------------------------------------------------------- line builders
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const dot = s => (/[.!?,]$/.test(s) ? s : s + '.');
  const NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
  const sideOk = s => s && s !== 'Alternate sides';

  const L = {
    // workout player (phone)
    ready: (w, nx) => [dot(w.name), 'Get ready.', 'First up,', dot(nx ? nx.n : 'warm-up')],
    rest: (s, nx) => [dot(s.n), 'Next up,', nx ? dot(nx.n) : 'Cool-down.'].concat(nx && sideOk(nx.sideLabel) ? [dot(nx.sideLabel)] : []),
    breath: b => `${b[0][0]} as you ${b[0][1]}, ${b[1][0].toLowerCase()} as you ${b[1][1]}.`,
    move(s, w) {
      const p = [dot(s.n)];
      if (sideOk(s.sideLabel)) p.push(dot(s.sideLabel));
      if (s.kind === 'work' && s.repsText && w.type !== 'hiit') p.push(dot(s.repsText));
      if (s.isReps && s.breath && !s.mirror) p.push(L.breath(s.breath));
      // timed moves: say the breathing once (not on every 20-second HIIT interval, the screen shows it)
      const g = s.breathGuide;
      if (g && !s.mirror && !(s.kind === 'work' && w.type === 'hiit') && !(s.tips || []).some(t => /inhale|exhale|breath/i.test(t))) {
        p.push(g.paced ? 'Breathe in for 4, out for 6.' : g.pairs ? L.breath(g.pairs) : dot('Breathe ' + g.rhythm));
      }
      return p;
    },
    tip: t => [t],
    repsLeft: n => [['', 'Last one.', 'Two.', 'Three more.'][n]],
    finish: () => ['Workout complete.', 'Amazing work!'],
    // laptop trainer
    count: n => [dot(cap(NUM[n] || String(n)))],
    setStart: (name, n) => ["Let's go!", `${cap(NUM[n] || String(n))} ${name.toLowerCase()}s.`],
    seeYou: setup => ['I can see you.', dot(setup.split('.')[0])],
    // pairing (laptop says the first, phone the second)
    phoneLinked: () => ['Phone connected.'],
    trainerLinked: () => ['Trainer connected.'],
    say: e => [dot(e.text)] // a tracker event's {id, text}
  };

  // Every part the app can say, for building the clip library
  function allLines() {
    const out = new Set(), add = parts => parts.forEach(p => p && out.add(p));
    const D = global.PulseData;
    if (D) {
      for (const w of Object.values(D.WORKOUTS)) {
        const steps = D.buildSteps(w, { rest: 40 });
        steps.forEach((s, i) => {
          const nx = steps.slice(i + 1).find(x => x.a) || null;
          if (s.kind === 'ready') add(L.ready(w, nx));
          else if (!s.a) add(L.rest(s, nx));
          else { add(L.move(s, w)); (s.tips || []).forEach(t => add(L.tip(t))); }
        });
      }
      [1, 2, 3].forEach(n => add(L.repsLeft(n)));
      add(L.finish());
    }
    const M = global.PulseMotion;
    if (M) {
      for (let n = 1; n <= 80; n++) add(L.count(n)); // 21+ only for HIIT round tallies
      for (const ex of Object.values(M.EX)) {
        add(L.seeYou(ex.setup));
        [8, 10, 12, 15].forEach(n => add(L.setStart(ex.name, n)));
        if (ex.peakCue) add(L.say(ex.peakCue));
        ex.praise.forEach(p => add(L.say(p)));
        // fault lines: read them out of judge() by feeding it extreme values
        String(ex.judge).replace(/text: '((?:[^'\\]|\\.)*)'/g, (m, t) => { add([dot(t.replace(/\\'/g, "'"))]); return m; });
      }
      (M.FIXED_LINES || []).forEach(t => add([dot(t)]));
      add(L.phoneLinked()); add(L.trainerLinked());
    }
    return Array.from(out);
  }

  // ---------------------------------------------------------------- playback
  const V = {
    L, NUM, allLines,
    manifest: null, base: 'audio/voice/', ctx: null, buffers: new Map(), playing: [], seq: 0,
    get ready() { return !!this.manifest; },
    async init(base) {
      if (base) this.base = base;
      try {
        const r = await fetch(this.base + 'index.json', { cache: 'no-cache' });
        if (r.ok) this.manifest = await r.json();
      } catch (e) { /* no library: system voice only */ }
      return this.ready;
    },
    useContext(ctx) { this.ctx = ctx; },
    has(parts) { return !!(this.manifest && this.ctx && parts.every(p => this.manifest.clips[p])); },
    async buffer(text) {
      const file = this.manifest.clips[text];
      if (this.buffers.has(file)) return this.buffers.get(file);
      const pr = fetch(this.base + file).then(r => r.arrayBuffer()).then(b => new Promise((ok, no) => this.ctx.decodeAudioData(b, ok, no)));
      this.buffers.set(file, pr);
      pr.catch(() => this.buffers.delete(file));
      return pr;
    },
    // decode ahead of time so the line starts instantly when it's needed
    prefetch(parts) { if (this.has(parts)) parts.forEach(p => this.buffer(p).catch(() => {})); },
    stop() { this.seq++; this.playing.forEach(s => { try { s.stop(); } catch (e) { /* done */ } }); this.playing = []; this.until = 0; },
    // queue = true waits for whatever is playing; otherwise the new line cuts in
    async play(parts, queue) {
      if (!this.has(parts)) return false;
      if (!queue) this.stop();
      const my = this.seq;
      let bufs;
      try { bufs = await Promise.all(parts.map(p => this.buffer(p))); } catch (e) { return false; }
      if (my !== this.seq) return true; // something newer cut in while decoding
      if (this.ctx.state !== 'running') { try { await this.ctx.resume(); } catch (e) { /* ignore */ } }
      let t = Math.max(this.ctx.currentTime + .02, queue ? (this.until || 0) : 0);
      for (const b of bufs) {
        const src = this.ctx.createBufferSource(); src.buffer = b; src.connect(this.ctx.destination); src.start(t);
        src.onended = () => { this.playing = this.playing.filter(x => x !== src); };
        this.playing.push(src); t += b.duration + .12;
      }
      this.until = t;
      return true;
    },
    get speaking() { return !!(this.ctx && this.until && this.until > this.ctx.currentTime); }
  };

  global.PulseVoice = V;
})(typeof window !== 'undefined' ? window : globalThis);
