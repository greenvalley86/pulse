/*
 * PULSE motion analysis (Supervised Trainer)
 * ------------------------------------------
 * Pure logic, no camera or UI: takes body landmarks (MediaPipe Pose, 33 points) frame by frame,
 * counts reps and checks form for each supported exercise. Used by trainer.js; testable on its own.
 *
 * Every spoken line is an event with a stable `id` (e.g. 'squat.knees_out') plus display text,
 * so the voice can later play pre-recorded clips instead of text-to-speech.
 */
(function (global) {
  'use strict';

  // MediaPipe BlazePose landmark indices
  const P = {
    nose: 0, lSh: 11, rSh: 12, lEl: 13, rEl: 14, lWr: 15, rWr: 16,
    lHip: 23, rHip: 24, lKn: 25, rKn: 26, lAn: 27, rAn: 28, lHeel: 29, rHeel: 30, lToe: 31, rToe: 32
  };
  const SIDE = {
    L: { sh: P.lSh, el: P.lEl, wr: P.lWr, hip: P.lHip, kn: P.lKn, an: P.lAn, toe: P.lToe },
    R: { sh: P.rSh, el: P.rEl, wr: P.rWr, hip: P.rHip, kn: P.rKn, an: P.rAn, toe: P.rToe }
  };
  const CONNECTIONS = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 29], [29, 31], [27, 31], [28, 30], [30, 32], [28, 32]];

  // ---------------------------------------------------------------- geometry
  const sub = (a, b) => [a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0)];
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const len = u => Math.hypot(u[0], u[1], u[2]);
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: ((a.z || 0) + (b.z || 0)) / 2, visibility: Math.min(vis(a), vis(b)) });
  const vis = p => (p && p.visibility !== undefined ? p.visibility : 1);
  // angle at b (degrees) between b->a and b->c
  function angle(a, b, c) {
    const u = sub(a, b), v = sub(c, b), d = len(u) * len(v);
    return d ? Math.acos(Math.max(-1, Math.min(1, dot(u, v) / d))) * 180 / Math.PI : 180;
  }
  // angle between two vectors (degrees)
  const between = (u, v) => { const d = len(u) * len(v); return d ? Math.acos(Math.max(-1, Math.min(1, dot(u, v) / d))) * 180 / Math.PI : 0; };

  // ---------------------------------------------------------------- frame features
  // f.w = world landmarks (metres, 3D) for angles; f.i = image landmarks (0..1) for view/visibility
  function frameInfo(w, i, aspect) {
    const visSide = s => ['sh', 'hip', 'kn', 'an', 'el', 'wr'].reduce((a, k) => a + vis(i[SIDE[s][k]]), 0);
    const side = visSide('L') >= visSide('R') ? 'L' : 'R';
    // side view if the shoulders look narrow compared with the torso
    const shW = Math.abs(i[P.lSh].x - i[P.rSh].x) * aspect;
    const ms = mid(i[P.lSh], i[P.rSh]), mh = mid(i[P.lHip], i[P.rHip]);
    const torso = Math.hypot((ms.x - mh.x) * aspect, ms.y - mh.y) || 1e-6;
    const r = shW / torso;
    const view = r < .38 ? 'side' : r > .55 ? 'front' : 'angled';
    return { w, i, aspect, side, view };
  }
  const pt = (f, idx) => f.w[idx];
  const S = (f, k, s) => f.w[SIDE[s || f.side][k]];
  const kneeAngle = (f, s) => angle(S(f, 'hip', s), S(f, 'kn', s), S(f, 'an', s));
  const hipAngle = (f, s) => angle(S(f, 'sh', s), S(f, 'hip', s), S(f, 'kn', s));
  const elbowAngle = (f, s) => angle(S(f, 'sh', s), S(f, 'el', s), S(f, 'wr', s));
  // weight both sides by how clearly the camera sees them
  function bothSides(f, fn, keys) {
    const wv = s => keys.reduce((a, k) => a * Math.max(.05, vis(f.i[SIDE[s][k]])), 1);
    const a = wv('L'), b = wv('R');
    return (fn(f, 'L') * a + fn(f, 'R') * b) / (a + b);
  }
  // torso lean from vertical (0 = upright), measured in the camera image where y always points down
  // (x scaled by the frame's aspect ratio so angles aren't stretched)
  function torsoLean(f) {
    const sh = mid(f.i[P.lSh], f.i[P.rSh]), hp = mid(f.i[P.lHip], f.i[P.rHip]);
    return between([(sh.x - hp.x) * f.aspect, sh.y - hp.y, 0], [0, -1, 0]);
  }
  // upper arm drift away from the torso line (degrees)
  const armDrift = (f, s) => between(sub(S(f, 'el', s), S(f, 'sh', s)), sub(S(f, 'hip', s), S(f, 'sh', s)));
  // knees caving in (front view): knee spread / ankle spread in the image
  function kneeSpread(f) {
    const k = Math.abs(f.i[P.lKn].x - f.i[P.rKn].x), a = Math.abs(f.i[P.lAn].x - f.i[P.rAn].x);
    return a > .01 ? k / a : 1;
  }

  // ---------------------------------------------------------------- exercises
  // rest/peak: thresholds on the signal. 'lower' = the signal drops during the rep (e.g. knee angle in a squat).
  // need: landmarks that must be visible. track(f) -> per-frame metrics kept as min/max over the rep.
  // judge(rep) -> faults [{id, text, pts}] in priority order; praise is added when there are none.
  const EX = {
    squat: {
      name: 'Squat', anims: ['bandSquat', 'squat', 'gentleSquat'],
      setup: 'Stand side-on to the camera, about 2–3 metres away, with your whole body in view.',
      need: ['hip', 'kn', 'an'], dir: 'lower', rest: 160, peak: 125, partial: 148,
      signal: f => bothSides(f, kneeAngle, ['hip', 'kn', 'an']),
      track: f => ({ lean: torsoLean(f), spread: f.view === 'front' ? kneeSpread(f) : 1 }),
      judge: r => [
        r.extreme > 105 && { id: 'squat.deeper', text: 'Sit a little deeper', pts: 20 },
        r.max.lean > 48 && { id: 'squat.chest_up', text: 'Keep your chest up', pts: 20 },
        r.min.spread < .8 && { id: 'squat.knees_out', text: 'Push your knees out', pts: 25 }
      ],
      peakCue: { id: 'cue.drive_up', text: 'Drive up' },
      praise: [{ id: 'squat.good_depth', text: 'Great depth' }, { id: 'praise.good_rep', text: 'Good rep' }, { id: 'praise.nice', text: 'Nice' }]
    },
    gluteBridge: {
      name: 'Glute bridge', anims: ['gluteBridge', 'shoulderBridge'],
      setup: 'Lie side-on to the camera with your knees bent. Put the laptop low, near floor level.',
      need: ['sh', 'hip', 'kn'], dir: 'higher', rest: 145, peak: 160, partial: 152,
      signal: f => bothSides(f, hipAngle, ['sh', 'hip', 'kn']),
      track: f => ({ knee: bothSides(f, kneeAngle, ['hip', 'kn', 'an']) }),
      judge: r => [
        r.extreme < 168 && { id: 'bridge.higher', text: 'Lift your hips higher and squeeze', pts: 20 },
        r.min.knee > 120 && { id: 'bridge.feet_closer', text: 'Walk your feet a little closer', pts: 10 }
      ],
      peakCue: { id: 'cue.squeeze', text: 'Squeeze' },
      praise: [{ id: 'bridge.squeeze', text: 'Nice squeeze' }, { id: 'praise.good_rep', text: 'Good rep' }, { id: 'praise.perfect', text: 'Perfect' }]
    },
    bicepCurl: {
      name: 'Biceps curl', anims: ['bicepCurl'],
      setup: 'Face the camera or stand side-on, with your arms and hips in view.',
      need: ['sh', 'el', 'wr'], dir: 'lower', rest: 140, peak: 75, partial: 110,
      signal: f => bothSides(f, elbowAngle, ['sh', 'el', 'wr']),
      track: f => ({ drift: bothSides(f, armDrift, ['sh', 'el', 'hip']), lean: torsoLean(f) }),
      judge: r => [
        r.max.drift > 35 && { id: 'curl.elbows_in', text: 'Keep your elbows by your sides', pts: 25 },
        r.max.lean - r.min.lean > 12 && { id: 'curl.no_swing', text: 'No swinging, stay tall', pts: 20 },
        r.extreme > 60 && { id: 'curl.full_up', text: 'Curl all the way up', pts: 15 },
        r.restExtreme < 150 && { id: 'curl.full_down', text: 'Straighten your arms at the bottom', pts: 10 }
      ],
      peakCue: { id: 'cue.lower_slowly', text: 'Lower slowly' },
      praise: [{ id: 'curl.strong', text: 'Strong curl' }, { id: 'praise.good_rep', text: 'Good rep' }, { id: 'praise.nice', text: 'Nice' }]
    },
    reverseLunge: {
      name: 'Reverse lunge', anims: ['reverseLunge'],
      setup: 'Stand side-on to the camera with room to step back.',
      need: ['hip', 'kn', 'an'], dir: 'lower', rest: 158, peak: 115, partial: 140,
      // the bending (front) knee drives the count
      signal: f => Math.min(kneeAngle(f, 'L'), kneeAngle(f, 'R')),
      track: f => ({ lean: torsoLean(f) }),
      judge: r => [
        r.extreme > 108 && { id: 'lunge.lower', text: 'Drop your back knee a little lower', pts: 20 },
        r.max.lean > 25 && { id: 'lunge.tall', text: 'Keep your torso tall', pts: 20 }
      ],
      peakCue: { id: 'cue.push_up', text: 'Push up' },
      praise: [{ id: 'lunge.strong', text: 'Strong lunge' }, { id: 'praise.good_rep', text: 'Good rep' }, { id: 'praise.nice', text: 'Nice' }]
    }
  };
  // which tracker handles an app animation id
  const forAnim = a => Object.keys(EX).find(k => EX[k].anims.includes(a)) || null;

  // ---------------------------------------------------------------- tracker
  // Smooths the signal, runs a rest -> peak -> rest state machine and emits events:
  //   {type:'rep', count, score, faults, say:{id,text}}   {type:'partial', say}   {type:'status', say}
  function Tracker(key, opts) {
    const ex = EX[key];
    opts = opts || {};
    const lower = ex.dir === 'lower';
    const past = (v, th) => (lower ? v < th : v > th);   // further into the rep than th
    const before = (v, th) => (lower ? v > th : v < th);  // back toward rest past th
    let sm = null, state = 'rest', count = 0, rep = null, lastRepT = 0, restExt = null, lostSince = null, praiseI = 0;
    const alpha = opts.alpha || .45;
    const newRep = t => ({ t0: t, extreme: lower ? 1e9 : -1e9, max: {}, min: {}, deepest: lower ? 1e9 : -1e9 });

    function visible(f) {
      const s = f.side;
      return ex.need.every(k => vis(f.i[SIDE[s][k]]) > .5);
    }
    function push(t, w, i, aspect) {
      const out = [];
      if (!w || !i) {
        if (lostSince === null) lostSince = t;
        if (t - lostSince > 1500) { out.push({ type: 'status', say: { id: 'status.no_body', text: "I can't see you. Step into the frame." } }); lostSince = t + 6000; }
        return out;
      }
      const f = frameInfo(w, i, aspect || 16 / 9);
      if (!visible(f)) {
        if (lostSince === null) lostSince = t;
        if (t - lostSince > 1500) { out.push({ type: 'status', say: { id: 'status.not_visible', text: 'Step back so I can see your whole body.' } }); lostSince = t + 6000; }
        return out;
      }
      lostSince = null;
      const raw = ex.signal(f);
      sm = sm === null ? raw : sm + alpha * (raw - sm);
      const v = sm;
      if (!rep) rep = newRep(t);
      // track metrics while moving or at the peak
      const moving = state === 'peak' || past(v, (ex.rest + ex.peak) / 2) || past(v, ex.partial);
      if (state === 'rest') {
        restExt = restExt === null ? v : (lower ? Math.max(restExt, v) : Math.min(restExt, v));
        if (!moving) {
          // came back toward rest without reaching the counting depth
          if (past(rep.deepest, ex.partial) && !past(rep.deepest, ex.peak))
            out.push({ type: 'partial', say: { id: key + '.partial', text: key === 'bicepCurl' || key === 'gluteBridge' ? "That one didn't count. Use the full range." : "That one didn't count. Go a little deeper." } });
          rep = newRep(t);
        }
      }
      if (moving || state === 'peak') {
        const m = ex.track(f);
        for (const k in m) {
          rep.max[k] = Math.max(rep.max[k] === undefined ? -1e9 : rep.max[k], m[k]);
          rep.min[k] = Math.min(rep.min[k] === undefined ? 1e9 : rep.min[k], m[k]);
        }
        rep.deepest = lower ? Math.min(rep.deepest, v) : Math.max(rep.deepest, v);
      }
      if (state === 'rest' && past(v, ex.peak)) { state = 'peak'; out.push({ type: 'peak', say: ex.peakCue }); }
      else if (state === 'peak' && before(v, ex.rest)) {
        state = 'rest'; count++;
        rep.extreme = rep.deepest; rep.restExtreme = restExt === null ? v : restExt; rep.dur = t - rep.t0;
        const faults = ex.judge(rep).filter(Boolean);
        if (rep.dur < 800 && count > 1) faults.push({ id: 'tempo.slow_down', text: 'Slow down and control it', pts: 10 });
        const score = Math.max(0, 100 - faults.reduce((a, x) => a + x.pts, 0));
        const say = faults[0] || ex.praise[praiseI++ % ex.praise.length];
        out.push({ type: 'rep', count, score, faults, say: { id: say.id, text: say.text }, dur: rep.dur, extreme: rep.extreme });
        lastRepT = t; restExt = v; rep = newRep(t);
      }
      out.forEach(e => { e.signal = v; });
      return out;
    }
    return {
      key, ex, push,
      get count() { return count; }, get state() { return state; }, get signal() { return sm; },
      reset() { sm = null; state = 'rest'; count = 0; rep = null; restExt = null; praiseI = 0; }
    };
  }

  global.PulseMotion = { EX, P, CONNECTIONS, Tracker, forAnim, angle, frameInfo, kneeAngle, hipAngle, elbowAngle, torsoLean };
})(typeof window !== 'undefined' ? window : globalThis);
