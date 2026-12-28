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
  // angle between the two thighs (hip abduction for leg lifts, clamshells, fire hydrants)
  const thighSpread = f => between(sub(f.w[P.lKn], f.w[P.lHip]), sub(f.w[P.rKn], f.w[P.rHip]));
  const ankleAngle = (f, s) => angle(S(f, 'kn', s), S(f, 'an', s), S(f, 'toe', s));
  const shoulderAngle = (f, s) => angle(S(f, 'hip', s), S(f, 'sh', s), S(f, 'el', s)); // arm raised forward/overhead
  // the working leg in one-sided moves: the one whose hip is more open
  const workSide = f => (hipAngle(f, 'L') >= hipAngle(f, 'R') ? 'L' : 'R');
  // ...or the one whose knee is lifted higher (world y points down)
  const liftedSide = f => (f.w[P.lKn].y <= f.w[P.rKn].y ? 'L' : 'R');
  // both arms bending together (front view only; side-on one arm hides the other): elbow angle gap
  const armLag = f => (f.view === 'front' ? Math.abs(elbowAngle(f, 'L') - elbowAngle(f, 'R')) : 0);
  // heel lift (side view): how far the heel rises above the toe, in foot lengths (image)
  function heelUp(f) {
    if (f.view === 'front') return 0;
    const s = f.side, h = f.i[s === 'L' ? P.lHeel : P.rHeel], t = f.i[s === 'L' ? P.lToe : P.rToe];
    if (vis(h) < .5 || vis(t) < .5) return 0;
    const foot = Math.hypot((h.x - t.x) * f.aspect, h.y - t.y) || .01;
    return (t.y - h.y) / foot;
  }
  // knees caving in (front view): knee spread / ankle spread in the image
  function kneeSpread(f) {
    const k = Math.abs(f.i[P.lKn].x - f.i[P.rKn].x), a = Math.abs(f.i[P.lAn].x - f.i[P.rAn].x);
    return a > .01 ? k / a : 1;
  }

  // ---------------------------------------------------------------- exercises
  // Angles here are joint angles as measured (180 = straight). Research usually quotes flexion
  // (0 = straight), so 90 degrees of knee flexion = a knee angle of 90 here too, but 60 degrees of flexion = 120.
  //
  // Camera accuracy sets how strict these can be: single-camera MediaPipe knee angles were off by
  // roughly 9-15 degrees on average in squat validation studies, mostly underestimating deep bends
  // (Yue et al., JMIR Rehabil Assist Technol 2026, preprint 102399; Cosoli et al. 2026). So every
  // "go deeper / straighten" rule sits 10-20 degrees more lenient than the textbook target, and form
  // rules lean on changes within a rep (torso lean swing, arm drift) more than absolute angles.
  // rest/peak: thresholds on the signal. 'lower' = the signal drops during the rep (e.g. knee angle in a squat).
  // need: landmarks that must be visible. track(f) -> per-frame metrics kept as min/max over the rep.
  // judge(rep) -> faults [{id, text, pts}] in priority order; praise is added when there are none.
  const EX = {
    squat: {
      ecc: 'in',
      name: 'Squat', anims: ['bandSquat', 'squat', 'gentleSquat'],
      ideal: [172, 85], // [start, end] of a good rep in this scale; calibration maps your range onto it
      setup: 'Stand side-on to the camera, about 2–3 metres away, with your whole body in view.',
      need: ['hip', 'kn', 'an'], dir: 'lower', rest: 160, peak: 125, partial: 148,
      signal: f => bothSides(f, kneeAngle, ['hip', 'kn', 'an']),
      track: f => ({ lean: torsoLean(f), spread: f.view === 'front' ? kneeSpread(f) : 1, heel: heelUp(f) }),
      // target: thighs about parallel, roughly a 60-90 degree knee angle depending on the definition
      // (Straub & Powers, Int J Sports Phys Ther 2024; Schoenfeld 2010). Deeper is fine for healthy knees.
      judge: r => [
        r.extreme > 105 && { id: 'squat.deeper', text: 'Sit a little deeper', pts: 20 },
        r.max.lean > 48 && { id: 'squat.chest_up', text: 'Keep your chest up', pts: 20 },
        r.min.spread < .8 && { id: 'squat.knees_out', text: 'Push your knees out', pts: 25 },
        // heels rising shifts the load onto the toes and knees (side view, compared within the rep)
        r.max.heel - r.min.heel > .35 && { id: 'squat.heels', text: 'Keep your heels down', pts: 15 }
      ],
      peakCue: { id: 'cue.drive_up', text: 'Drive up' },
      praise: [{ id: 'squat.good_depth', text: 'Great depth' }, { id: 'praise.good_rep', text: 'Good rep' }, { id: 'praise.nice', text: 'Nice' }]
    },
    gluteBridge: {
      name: 'Glute bridge', anims: ['gluteBridge', 'shoulderBridge'],
      ideal: [125, 178], // [start, end] of a good rep in this scale; calibration maps your range onto it
      setup: 'Lie side-on to the camera with your knees bent. Put the laptop low, near floor level.',
      need: ['sh', 'hip', 'kn'], dir: 'higher', rest: 145, peak: 160, partial: 152,
      signal: f => bothSides(f, hipAngle, ['sh', 'hip', 'kn']),
      track: f => ({ knee: bothSides(f, kneeAngle, ['hip', 'kn', 'an']) }),
      // top: a straight line from shoulders to knees without arching the lower back; start with knees
      // bent about 90 degrees (Cleveland Clinic; NASM). Hip angle 180 = straight line.
      judge: r => [
        r.extreme < 165 && { id: 'bridge.higher', text: 'Lift your hips higher and squeeze', pts: 20 },
        r.min.knee > 120 && { id: 'bridge.feet_closer', text: 'Walk your feet a little closer', pts: 10 }
      ],
      peakCue: { id: 'cue.squeeze', text: 'Squeeze' },
      praise: [{ id: 'bridge.squeeze', text: 'Nice squeeze' }, { id: 'praise.good_rep', text: 'Good rep' }, { id: 'praise.perfect', text: 'Perfect' }]
    },
    bicepCurl: {
      name: 'Biceps curl', anims: ['bicepCurl'],
      ideal: [165, 45], // [start, end] of a good rep in this scale; calibration maps your range onto it
      setup: 'Face the camera or stand side-on, with your arms and hips in view.',
      need: ['sh', 'el', 'wr'], dir: 'lower', rest: 140, peak: 88, partial: 115,
      signal: f => bothSides(f, elbowAngle, ['sh', 'el', 'wr']),
      track: f => ({ drift: bothSides(f, armDrift, ['sh', 'el', 'hip']), lean: torsoLean(f), lag: armLag(f) }),
      // Elbows: a strict curl still lets the elbow come ~15-25 degrees forward at the top, and the camera's
      // elbow depth is noisy, so this flags only a big swing forward compared with the start of the rep.
      // Top: band curls run out of range as the band tightens; with elbows pinned ~50-60 degrees is a full
      // curl, and the camera reads deep bends 10-15 degrees shallow, so 'higher' starts past 80.
      // standard coaching cues (elbows pinned, no swing, full range); no study tests swinging directly,
      // so these follow common practice and are kept loose.
      judge: r => [
        r.max.drift > 50 && r.max.drift - r.min.drift > 30 && { id: 'curl.elbows_in', text: 'Keep your elbows by your sides', pts: 25 },
        r.max.lean - r.min.lean > 12 && { id: 'curl.no_swing', text: 'No swinging, stay tall', pts: 20 },
        r.extreme > 80 && { id: 'curl.full_up', text: 'Curl all the way up', pts: 15 },
        r.restExtreme < 150 && { id: 'curl.full_down', text: 'Straighten your arms at the bottom', pts: 10 },
        r.max.lag > 40 && { id: 'curl.even', text: 'Curl both arms together', pts: 10 }
      ],
      peakCue: { id: 'cue.lower_slowly', text: 'Lower slowly' },
      praise: [{ id: 'curl.strong', text: 'Strong curl' }, { id: 'praise.good_rep', text: 'Good rep' }, { id: 'praise.nice', text: 'Nice' }]
    },
    reverseLunge: {
      ecc: 'in',
      name: 'Reverse lunge', anims: ['reverseLunge'],
      ideal: [172, 95], // [start, end] of a good rep in this scale; calibration maps your range onto it
      setup: 'Stand side-on to the camera with room to step back.',
      need: ['hip', 'kn', 'an'], dir: 'lower', rest: 158, peak: 115, partial: 140,
      // the bending (front) knee drives the count
      signal: f => Math.min(kneeAngle(f, 'L'), kneeAngle(f, 'R')),
      track: f => ({ lean: torsoLean(f), straight: Math.max(kneeAngle(f, 'L'), kneeAngle(f, 'R')) }),
      // a real (if shallow) lunge bends both knees; shifting your weight or stepping around bends only one
      partialOk: r => r.min.straight < 152,
      // target: "90/90", both knees about 90 degrees at the bottom, trunk upright (NASM). A slight forward
      // lean is a legitimate glute-biased variation (Farrokhi et al., JOSPT 2008), so only a big lean is flagged.
      judge: r => [
        r.extreme > 108 && { id: 'lunge.lower', text: 'Drop your back knee a little lower', pts: 20 },
        r.max.lean > 30 && { id: 'lunge.tall', text: 'Keep your torso tall', pts: 20 }
      ],
      peakCue: { id: 'cue.push_up', text: 'Push up' },
      praise: [{ id: 'lunge.strong', text: 'Strong lunge' }, { id: 'praise.good_rep', text: 'Good rep' }, { id: 'praise.nice', text: 'Nice' }]
    },
    bentOverRow: {
      name: 'Bent-over row', anims: ['bentOverRow'],
      ideal: [165, 85], // [start, end] of a good rep in this scale; calibration maps your range onto it
      setup: 'Stand side-on to the camera and hinge forward with a flat back, your whole body in view.',
      need: ['sh', 'el', 'wr', 'hip'], dir: 'lower', rest: 150, peak: 118, partial: 136,
      signal: f => bothSides(f, elbowAngle, ['sh', 'el', 'wr']),
      // torso lean from vertical: a good hinge is well forward; standing up mid-set loses the back work
      track: f => ({ lean: torsoLean(f) }),
      // torso hinged about 45-60 degrees forward with a neutral spine (U. Sussex coaching sheet; NASM);
      // pull until the elbow bends past 90 degrees and the upper arm is in line with the back.
      judge: r => [
        r.min.lean < 30 && { id: 'row.stay_hinged', text: 'Stay hinged forward', pts: 20 },
        r.extreme > 100 && { id: 'row.pull_higher', text: 'Pull your elbows a little higher', pts: 15 },
        r.max.lean - r.min.lean > 15 && { id: 'row.still_torso', text: 'Keep your torso still', pts: 15 }
      ],
      peakCue: { id: 'cue.squeeze_back', text: 'Squeeze your shoulder blades' },
      praise: [{ id: 'row.strong', text: 'Strong pull' }, { id: 'praise.good_rep', text: 'Good rep' }, { id: 'praise.nice', text: 'Nice' }]
    },
    shoulderPress: {
      name: 'Shoulder press', anims: ['shoulderPress'],
      ideal: [80, 172], // [start, end] of a good rep in this scale; calibration maps your range onto it
      setup: 'Face the camera or stand side-on, with your arms and hips in view.',
      need: ['sh', 'el', 'wr'], dir: 'higher', rest: 115, peak: 150, partial: 132,
      signal: f => bothSides(f, elbowAngle, ['sh', 'el', 'wr']),
      track: f => ({ lean: torsoLean(f), lag: armLag(f) }),
      // most common error: leaning back / arching the lower back, often making up for tight shoulders
      // (Human Kinetics; CrossFit). Brace abs and glutes, press until the arms are straight by the ears.
      judge: r => [
        r.extreme < 160 && { id: 'press.lock_out', text: 'Press all the way up', pts: 15 },
        r.max.lean - r.min.lean > 10 && { id: 'press.no_arch', text: 'Ribs down, don\'t arch your back', pts: 20 },
        r.max.lag > 35 && { id: 'press.even', text: 'Press both arms up evenly', pts: 10 },
        r.restExtreme > 105 && { id: 'press.full_down', text: 'Bring it back down to your shoulders', pts: 10 }
      ],
      peakCue: { id: 'cue.control_down', text: 'Control it down' },
      praise: [{ id: 'press.strong', text: 'Strong press' }, { id: 'praise.good_rep', text: 'Good rep' }, { id: 'praise.nice', text: 'Nice' }]
    },
    wallPushup: {
      ecc: 'in',
      name: 'Wall push-up', anims: ['wallPushup'],
      ideal: [172, 95], // [start, end] of a good rep in this scale; calibration maps your range onto it
      setup: 'Stand side-on to the camera with the wall beside you, your whole body in view.',
      need: ['sh', 'el', 'wr', 'hip', 'an'], dir: 'lower', rest: 150, peak: 115, partial: 135,
      signal: f => bothSides(f, elbowAngle, ['sh', 'el', 'wr']),
      // body line: shoulder-hip-ankle should stay close to straight
      track: f => ({ line: bothSides(f, (g, s) => angle(S(g, 'sh', s), S(g, 'hip', s), S(g, 'an', s)), ['sh', 'hip', 'an']) }),
      // lower until the elbows bend about 90 degrees (Topalidou, UCLan) with the body in one straight
      // line; elbows about 45 degrees from the body can't be judged from a side view.
      judge: r => [
        r.min.line < 160 && { id: 'pushup.straight', text: 'Keep your body in one straight line', pts: 20 },
        r.extreme > 112 && { id: 'pushup.closer', text: 'Bring your chest closer to the wall', pts: 15 }
      ],
      peakCue: { id: 'cue.push_away', text: 'Push away' },
      praise: [{ id: 'pushup.strong', text: 'Strong push' }, { id: 'praise.good_rep', text: 'Good rep' }, { id: 'praise.nice', text: 'Nice' }]
    },

    // ---- Strength B
    bandDeadlift: {
      ecc: 'in',
      name: 'Deadlift', anims: ['bandDeadlift'],
      ideal: [172, 100],
      setup: 'Stand side-on to the camera, with your whole body in view.',
      need: ['sh', 'hip', 'kn'], dir: 'lower', rest: 160, peak: 128, partial: 145,
      // hip hinge: shoulder-hip-knee closes as you fold forward
      signal: f => bothSides(f, hipAngle, ['sh', 'hip', 'kn']),
      track: f => ({ knee: bothSides(f, kneeAngle, ['hip', 'kn', 'an']) }),
      // a hinge, not a squat: hips go back with a soft knee; finish tall by squeezing the glutes (NSCA/ACE coaching cues)
      judge: r => [
        r.min.knee < 125 && { id: 'deadlift.hips_back', text: 'Push your hips back, less knee bend', pts: 20 },
        r.restExtreme < 162 && { id: 'deadlift.stand_tall', text: 'Squeeze your glutes and stand tall at the top', pts: 10 }
      ],
      peakCue: { id: 'cue.drive_hips', text: 'Drive your hips forward' },
      praise: [{ id: 'deadlift.strong', text: 'Strong hinge' }, { id: 'praise.good_rep', text: 'Good rep' }, { id: 'praise.nice', text: 'Nice' }]
    },
    bandChestPress: {
      name: 'Chest press', anims: ['bandChestPress'],
      ideal: [80, 170],
      setup: 'Stand side-on to the camera, with your arms and hips in view.',
      need: ['sh', 'el', 'wr'], dir: 'higher', rest: 110, peak: 148, partial: 130,
      signal: f => bothSides(f, elbowAngle, ['sh', 'el', 'wr']),
      track: f => ({ lean: torsoLean(f) }),
      judge: r => [
        r.extreme < 158 && { id: 'chest.press_out', text: 'Press all the way out', pts: 15 },
        r.max.lean - r.min.lean > 10 && { id: 'chest.still', text: 'Keep your torso still', pts: 15 }
      ],
      peakCue: { id: 'cue.control_back', text: 'Control it back' },
      praise: [{ id: 'chest.strong', text: 'Strong press' }, { id: 'praise.good_rep', text: 'Good rep' }, { id: 'praise.nice', text: 'Nice' }]
    },
    calfRaise: {
      name: 'Calf raise', anims: ['calfRaise'],
      ideal: [90, 135],
      setup: 'Stand side-on to the camera, with your feet clearly in view.',
      need: ['kn', 'an', 'toe'], dir: 'higher', rest: 100, peak: 116, partial: 107,
      // ankle angle (knee-ankle-toe) opens as the heel lifts; foot points are the noisiest, so rules stay loose
      signal: f => bothSides(f, ankleAngle, ['kn', 'an', 'toe']),
      track: f => ({ knee: bothSides(f, kneeAngle, ['hip', 'kn', 'an']) }),
      judge: r => [
        r.extreme < 124 && { id: 'calf.higher', text: 'Rise higher onto your toes', pts: 15 },
        r.min.knee < 155 && { id: 'calf.straight', text: 'Keep your legs straight', pts: 10 }
      ],
      peakCue: { id: 'cue.lower_slowly', text: 'Lower slowly' },
      praise: [{ id: 'calf.strong', text: 'Nice and high' }, { id: 'praise.good_rep', text: 'Good rep' }, { id: 'praise.nice', text: 'Nice' }]
    },

    // ---- Pilates
    sideLyingLegLift: {
      name: 'Side-lying leg lift', anims: ['sideLyingLegLift'],
      ideal: [5, 40],
      setup: 'Lie on your side facing the camera, with your whole body in view. Put the camera low.',
      need: ['hip', 'kn', 'an'], dir: 'higher', rest: 14, peak: 27, partial: 20,
      signal: thighSpread,
      track: f => ({ knee: Math.min(kneeAngle(f, 'L'), kneeAngle(f, 'R')) }),
      // lift with a long top leg, hips stacked (no rolling back); height matters less than control
      judge: r => [
        r.min.knee < 150 && { id: 'leglift.long', text: 'Keep your top leg long', pts: 15 },
        r.extreme < 30 && { id: 'leglift.higher', text: 'Lift a little higher', pts: 10 }
      ],
      peakCue: { id: 'cue.lower_slowly', text: 'Lower slowly' },
      praise: [{ id: 'pilates.controlled', text: 'Nice and controlled' }, { id: 'praise.good_rep', text: 'Good rep' }, { id: 'praise.nice', text: 'Nice' }]
    },
    clamshell: {
      name: 'Clamshell', anims: ['clamshell'],
      ideal: [5, 38],
      setup: 'Lie on your side facing the camera, knees bent, with your whole body in view. Put the camera low.',
      need: ['hip', 'kn', 'an'], dir: 'higher', rest: 12, peak: 24, partial: 18,
      signal: thighSpread,
      // feet stay together while the top knee opens
      track: f => { const a = len(sub(f.w[P.lAn], f.w[P.rAn])), th = len(sub(f.w[P.lKn], f.w[P.lHip])) || 1; return { feet: a / th }; },
      judge: r => [
        r.max.feet > .45 && { id: 'clam.feet', text: 'Keep your feet together', pts: 15 },
        r.extreme < 28 && { id: 'clam.open', text: 'Open your knee a little wider', pts: 10 }
      ],
      peakCue: { id: 'cue.squeeze', text: 'Squeeze' },
      praise: [{ id: 'pilates.controlled', text: 'Nice and controlled' }, { id: 'praise.good_rep', text: 'Good rep' }, { id: 'praise.nice', text: 'Nice' }]
    },
    birdDog: {
      name: 'Bird dog', anims: ['birdDog'],
      ideal: [95, 172],
      setup: 'Get on all fours side-on to the camera, with your whole body in view.',
      need: ['sh', 'hip', 'kn'], dir: 'higher', rest: 125, peak: 152, partial: 138,
      // the reaching leg opens at the hip; each side counts as one rep
      signal: f => Math.max(hipAngle(f, 'L'), hipAngle(f, 'R')),
      track: f => ({ hipL: hipAngle(f, 'L'), hipR: hipAngle(f, 'R'), armL: shoulderAngle(f, 'L'), armR: shoulderAngle(f, 'R') }),
      // opposite arm reaches long with the leg (the arm on the other side from the leg that moved)
      judge: r => [
        r.max[r.max.hipL > r.max.hipR ? 'armR' : 'armL'] < 135 && { id: 'birddog.arm', text: 'Reach your opposite arm long too', pts: 15 },
        r.extreme < 160 && { id: 'birddog.long', text: 'Reach your leg long behind you', pts: 10 }
      ],
      peakCue: { id: 'cue.hold_still', text: 'Hold it steady' },
      praise: [{ id: 'pilates.controlled', text: 'Nice and controlled' }, { id: 'praise.good_rep', text: 'Good rep' }, { id: 'praise.nice', text: 'Nice' }]
    },
    donkeyKick: {
      name: 'Donkey kick', anims: ['donkeyKick'],
      ideal: [95, 168],
      setup: 'Get on all fours side-on to the camera, with your whole body in view.',
      need: ['sh', 'hip', 'kn'], dir: 'higher', rest: 120, peak: 148, partial: 134,
      signal: f => Math.max(hipAngle(f, 'L'), hipAngle(f, 'R')),
      track: f => ({ knee: kneeAngle(f, workSide(f)) }),
      // lift the bent leg until the thigh is in line with the back, knee stays at about 90 degrees
      judge: r => [
        r.max.knee > 135 && { id: 'donkey.knee', text: 'Keep your knee bent', pts: 15 },
        r.extreme < 158 && { id: 'donkey.higher', text: 'Lift until your thigh is level with your back', pts: 10 }
      ],
      peakCue: { id: 'cue.squeeze', text: 'Squeeze' },
      praise: [{ id: 'pilates.controlled', text: 'Nice and controlled' }, { id: 'praise.good_rep', text: 'Good rep' }, { id: 'praise.nice', text: 'Nice' }]
    },
    fireHydrant: {
      name: 'Fire hydrant', anims: ['fireHydrant'],
      ideal: [5, 50],
      setup: 'Get on all fours facing the camera, with your whole body in view.',
      need: ['hip', 'kn'], dir: 'higher', rest: 15, peak: 30, partial: 22,
      signal: thighSpread,
      track: f => ({ knee: kneeAngle(f, liftedSide(f)) }),
      judge: r => [
        r.max.knee > 150 && { id: 'hydrant.knee', text: 'Keep your knee bent', pts: 15 },
        r.extreme < 38 && { id: 'hydrant.higher', text: 'Lift your knee a little higher', pts: 10 }
      ],
      peakCue: { id: 'cue.lower_slowly', text: 'Lower slowly' },
      praise: [{ id: 'pilates.controlled', text: 'Nice and controlled' }, { id: 'praise.good_rep', text: 'Good rep' }, { id: 'praise.nice', text: 'Nice' }]
    }
  };
  // which tracker handles an app animation id
  const forAnim = a => Object.keys(EX).find(k => EX[k].anims.includes(a)) || null;

  // ---------------------------------------------------------------- tempo and set-level lines
  const TEMPO = {
    down: { id: 'tempo.down', text: 'Control the way down', pts: 10 },
    back: { id: 'tempo.back', text: 'Return slowly, with control', pts: 10 }
  };
  const SET_LINES = {
    shallower: { id: 'set.shallower', text: 'Your last few reps got shallower. Keep the full range.' },
    faster: { id: 'set.faster', text: "You're speeding up. Keep it controlled." }
  };

  // ---------------------------------------------------------------- tracker
  // Smooths the signal, runs a rest -> peak -> rest state machine and emits events:
  //   {type:'rep', count, score, faults, say:{id,text}}   {type:'partial', say}   {type:'status', say}
  function Tracker(key, opts) {
    const ex = EX[key];
    opts = opts || {};
    const map = opts.cal ? calMap(ex, opts.cal) : null; // your calibrated range -> the scale the rules use
    let rawSig = null;
    const lower = ex.dir === 'lower';
    const past = (v, th) => (lower ? v < th : v > th);   // further into the rep than th
    const before = (v, th) => (lower ? v > th : v < th);  // back toward rest past th
    let sm = null, state = 'rest', count = 0, rep = null, lastRepT = 0, restExt = null, lostSince = null, praiseI = 0, lastPartialT = -1e9;
    const alpha = opts.alpha || .45;
    const newRep = t => ({ t0: t, extreme: lower ? 1e9 : -1e9, max: {}, min: {}, deepest: lower ? 1e9 : -1e9, moveT: 0, deepT: 0 });
    // strictness: relaxed = only bigger faults (pts >= 20) and only once they show up two reps running;
    // normal = every form and tempo call; strict = the same calls, plus set-level checks that trip sooner
    const level = opts.level || 'normal';
    let prevIds = new Set();
    // which half of the rep is the lowering (eccentric) part: 'in' = moving into the rep (squat down)
    const eccIn = ex.ecc === 'in';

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
      rawSig = ex.signal(f);
      const raw = map ? map(rawSig) : rawSig;
      sm = sm === null ? raw : sm + alpha * (raw - sm);
      const v = sm;
      if (!rep) rep = newRep(t);
      // track metrics while moving or at the peak
      const moving = state === 'peak' || past(v, (ex.rest + ex.peak) / 2) || past(v, ex.partial);
      if (state === 'rest') {
        restExt = restExt === null ? v : (lower ? Math.max(restExt, v) : Math.min(restExt, v));
        if (!moving) {
          // came back toward rest without reaching the counting depth
          // ...and only if it looked like a real attempt: lasted a moment, not right after another call-out
          if (past(rep.deepest, ex.partial) && !past(rep.deepest, ex.peak) && t - rep.t0 > 600 && t - lastPartialT > 4000 && t - lastRepT > 1500 &&
              (!ex.partialOk || ex.partialOk(rep)) && (lastPartialT = t))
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
        if (!rep.deepT || past(v, rep.deepest)) { rep.deepest = v; rep.deepT = t; }
        (rep.hist = rep.hist || []).push(t, v);
      }
      if (state === 'rest' && past(v, ex.peak)) { state = 'peak'; out.push({ type: 'peak', say: ex.peakCue }); }
      else if (state === 'peak' && before(v, ex.rest)) {
        state = 'rest'; count++;
        rep.extreme = rep.deepest; rep.restExtreme = restExt === null ? v : restExt; rep.dur = t - rep.t0;
        let faults = ex.judge(rep).filter(Boolean);
        // tempo: the two halves of the rep, measured from the mid-range (ms)
        // in = mid-range to 80% of the way to the deepest point; out = leaving that zone back to mid-range
        // (so a pause at the top or bottom doesn't count toward either half)
        let inT = 0, outT = 0;
        if (rep.hist && rep.hist.length > 8) {
          const h = rep.hist, mid = (ex.rest + ex.peak) / 2, near = mid + .8 * (rep.deepest - mid);
          let tMid = h[0], tIn = 0, tLeave = 0, tBack = 0;
          for (let k = 0; k < h.length; k += 2) {
            const tt = h[k], vv = h[k + 1];
            if (!tIn && past(vv, near) || vv === near) tIn = tt;
            if (tIn && (past(vv, near) || vv === near)) tLeave = tt;
            if (tLeave && !tBack && tt > tLeave && before(vv, mid)) tBack = tt;
          }
          if (tIn) inT = tIn - tMid;
          if (tLeave) outT = (tBack || t) - tLeave;
        }
        const eccT = eccIn ? inT : outT, conT = eccIn ? outT : inT;
        if (rep.dur < 800 && count > 1) faults.push({ id: 'tempo.slow_down', text: 'Slow down and control it', pts: 10 });
        else if (eccT && eccT < 450 && eccT < conT * .75) faults.push(eccIn ? TEMPO.down : TEMPO.back);
        if (level === 'relaxed') {
          const ids = new Set(faults.map(x => x.id));
          faults = faults.filter(x => x.pts >= 20 && prevIds.has(x.id));
          prevIds = ids;
        }
        const score = Math.max(0, 100 - faults.reduce((a, x) => a + x.pts, 0));
        const say = faults[0] || ex.praise[praiseI++ % ex.praise.length];
        out.push({ type: 'rep', count, score, faults, say: { id: say.id, text: say.text }, dur: rep.dur, extreme: rep.extreme, range: Math.abs(rep.extreme - rep.restExtreme), eccT, conT, level });
        lastRepT = t; restExt = v; rep = newRep(t);
      }
      out.forEach(e => { e.signal = v; });
      return out;
    }
    return {
      key, ex, push,
      get count() { return count; }, get state() { return state; }, get signal() { return sm; }, get raw() { return rawSig; }, calibrated: !!map,
      reset() { sm = null; state = 'rest'; count = 0; rep = null; restExt = null; praiseI = 0; lastPartialT = -1e9; }
    };
  }

  // ---------------------------------------------------------------- calibration
  // Bodies, mobility and camera angles differ (and single-camera angles can be 10-15 degrees off), so
  // three good reps set *your* start and end of a rep. The tracker then maps your range linearly onto
  // ex.ideal, and every count threshold and depth rule works on that scale. Rules that don't depend on
  // the main joint (torso lean, hinge, elbow drift, body line) are unchanged.
  function calMap(ex, cal) {
    const [a, b] = ex.ideal, k = (b - a) / (cal.peak - cal.rest);
    return v => a + (v - cal.rest) * k;
  }
  const CAL = {
    hold: { id: 'cal.hold', text: 'Calibration. Get into your starting position and hold still.' },
    go: { id: 'cal.go', text: 'Now do three slow, good reps.' },
    done: { id: 'cal.done', text: "Calibrated. I'll judge your reps by your own range now." },
    fail: { id: 'cal.fail', text: "I couldn't see enough movement. Let's try again with full, comfortable reps." }
  };
  // push(t, w, i, aspect) -> events {type:'cal', stage:'go'|'rep'|'done'|'fail', count?, cal?, say?}
  function Calibrator(key) {
    const ex = EX[key], lower = ex.dir === 'lower';
    const idealRange = Math.abs(ex.ideal[1] - ex.ideal[0]);
    let sm = null, holdT = null, holdVals = [], rest = null, inRep = false, ext = null, reps = [], t0 = null, done = false;
    const away = v => Math.abs(v - rest); // either way: if they held the end position, the reps come back to it
    const median = a => { const b = a.slice().sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };
    function finish(out, ok) {
      done = true;
      if (!ok) { out.push({ type: 'cal', stage: 'fail', say: CAL.fail }); return out; }
      let cal = { rest: Math.round(rest), peak: Math.round(median(reps)) };
      // held the end of the rep instead of the start: swap
      if (lower ? cal.peak > cal.rest : cal.peak < cal.rest) cal = { rest: cal.peak, peak: cal.rest };
      // shallow "reps" would teach it to accept anything: need at least half of a textbook range
      if (Math.abs(cal.peak - cal.rest) < idealRange * .5) out.push({ type: 'cal', stage: 'fail', say: CAL.fail });
      else out.push({ type: 'cal', stage: 'done', cal, say: CAL.done });
      return out;
    }
    function push(t, w, i, aspect) {
      const out = [];
      if (done) return out;
      if (t0 === null) t0 = t;
      if (t - t0 > 60000) return finish(out, false);
      if (!w || !i) return out;
      const f = frameInfo(w, i, aspect || 16 / 9);
      if (!ex.need.every(k => vis(f.i[SIDE[f.side][k]]) > .5)) return out;
      const raw = ex.signal(f);
      sm = sm === null ? raw : sm + .45 * (raw - sm);
      if (rest === null) {
        // hold still ~1 s in the start position (restart the hold if they move)
        if (holdT === null || Math.abs(sm - median(holdVals)) > 12) { holdT = t; holdVals = []; }
        holdVals.push(sm);
        if (t - holdT > 1000) { rest = median(holdVals); out.push({ type: 'cal', stage: 'go', say: CAL.go }); }
        return out;
      }
      const d = away(sm);
      if (!inRep && d > 25) { inRep = true; ext = sm; }
      if (inRep) {
        if (Math.abs(sm - rest) > Math.abs(ext - rest)) ext = sm;
        if (d < 10) {
          inRep = false; reps.push(ext);
          rest = rest * .7 + sm * .3; // drift with small changes in stance
          out.push({ type: 'cal', stage: 'rep', count: reps.length });
          if (reps.length >= 3) return finish(out, true);
        }
      }
      return out;
    }
    return { key, push, get signal() { return sm; } };
  }

  // ---------------------------------------------------------------- activity (moves we can't count)
  // How much someone is moving and the rhythm of it, from image landmarks only, scaled by torso length
  // so it doesn't depend on distance from the camera.
  //   energy: average speed of hands, elbows, knees, feet and head, in torso lengths per second
  //   period: seconds per cycle of the most-moving point (one arm swing, one knee lift...), or null
  const ACT_PTS = [0, 13, 14, 15, 16, 25, 26, 27, 28];
  const ACT = {
    walk: { id: 'act.walk', text: 'Keep walking gently.' },
    breathe: { id: 'act.breathe', text: 'Let your breathing slow down.' },
    pace: { id: 'act.pace', text: 'Pick up the pace!' },
    move: { id: 'act.move', text: 'Keep moving!' },
    energy: { id: 'act.energy', text: 'Great energy, keep it up!' },
    slow: { id: 'act.slow', text: 'Slow it down. Stay controlled.' },
    steady: { id: 'act.steady', text: 'Nice and steady.' }
  };
  function Activity() {
    let prev = null, prevT = 0, energy = 0, seen = false;
    const buf = []; // recent normalised positions for rhythm
    function push(t, i, aspect) {
      aspect = aspect || 16 / 9;
      if (!i) { seen = false; prev = null; energy *= .9; return state(); }
      const sh = mid(i[P.lSh], i[P.rSh]), hp = mid(i[P.lHip], i[P.rHip]);
      const torso = Math.hypot((sh.x - hp.x) * aspect, sh.y - hp.y);
      if (!(torso > .03)) { seen = false; return state(); }
      seen = true;
      const pts = ACT_PTS.map(k => ({ x: i[k].x * aspect / torso, y: i[k].y / torso, v: vis(i[k]) }));
      if (prev && t > prevT) {
        const dt = (t - prevT) / 1000;
        let sum = 0, n = 0;
        pts.forEach((p, k) => { const q = prev[k]; if (p.v > .5 && q.v > .5) { sum += Math.hypot(p.x - q.x, p.y - q.y); n++; } });
        if (n) {
          // relative to the body centre, so walking across the room isn't "effort"
          const c = { x: (sh.x + hp.x) / 2 * aspect / torso, y: (sh.y + hp.y) / 2 / torso }, pc = prev.c;
          const drift = pc ? Math.hypot(c.x - pc.x, c.y - pc.y) * .5 : 0;
          const speed = Math.max(0, sum / n - drift) / dt;
          const a = 1 - Math.exp(-dt / .8);
          energy += a * (Math.min(speed, 12) - energy);
        }
      }
      prev = pts; prev.c = { x: (sh.x + hp.x) / 2 * aspect / torso, y: (sh.y + hp.y) / 2 / torso }; prevT = t;
      buf.push({ t, pts }); while (buf.length && t - buf[0].t > 5000) buf.shift();
      return state();
    }
    // rhythm: the coordinate that moves most over the last 5 s; count its crossings of the middle
    function period() {
      if (buf.length < 30 || buf[buf.length - 1].t - buf[0].t < 3000) return null;
      let best = null;
      for (let k = 0; k < ACT_PTS.length; k++) for (const ax of ['x', 'y']) {
        const v = buf.map(b => b.pts[k].v > .5 ? b.pts[k][ax] : null).filter(x => x !== null);
        if (v.length < buf.length * .7) continue;
        const m = v.reduce((a, b) => a + b, 0) / v.length, sd = Math.sqrt(v.reduce((a, b) => a + (b - m) * (b - m), 0) / v.length);
        if (!best || sd > best.sd) best = { k, ax, m, sd };
      }
      if (!best || best.sd < .08) return null; // not moving enough to have a rhythm
      let ups = 0, side = 0, firstT = null, lastT = null;
      for (const b of buf) {
        const x = b.pts[best.k][best.ax]; if (b.pts[best.k].v <= .5) continue;
        const s = x > best.m + best.sd * .4 ? 1 : x < best.m - best.sd * .4 ? -1 : 0;
        if (s && s !== side) { if (s === 1 && side === -1) { ups++; if (firstT === null) firstT = b.t; lastT = b.t; } side = s; }
      }
      return ups >= 2 ? (lastT - firstT) / 1000 / (ups - 1) : null;
    }
    function state() { return { seen, energy, get period() { return period(); } }; }
    return { push, get energy() { return energy; } };
  }

  // ---------------------------------------------------------------- holds (stretches, breathing)
  // A few body measurements that tell the shapes of the cool-down and breathing holds apart
  function holdMetrics(w, i, aspect) {
    const f = frameInfo(w, i, aspect || 16 / 9);
    const kL = kneeAngle(f, 'L'), kR = kneeAngle(f, 'R'), hL = hipAngle(f, 'L'), hR = hipAngle(f, 'R');
    const eL = elbowAngle(f, 'L'), eR = elbowAngle(f, 'R');
    const shW = Math.hypot(w[P.lSh].x - w[P.rSh].x, w[P.lSh].y - w[P.rSh].y, (w[P.lSh].z || 0) - (w[P.rSh].z || 0)) || .3;
    // a wrist reaching across the body (image): how far past the middle toward the other side, in half shoulder widths
    const mx = (i[P.lSh].x + i[P.rSh].x) / 2, half = Math.abs(i[P.lSh].x - i[P.rSh].x) / 2 || .02;
    const over = (wr, sh) => ((i[wr].x - mx) * (i[sh].x - mx) < 0 ? Math.abs(i[wr].x - mx) / half : 0);
    const cross = Math.max(over(P.lWr, P.lSh), over(P.rWr, P.rSh));
    // an ankle resting on the other knee (figure four), in shoulder widths
    const fig4 = Math.min(len(sub(w[P.lAn], w[P.rKn])), len(sub(w[P.rAn], w[P.lKn]))) / shW;
    // knees together vs apart is noisy; heel to glute (quad stretch) shows as a tightly bent knee
    return { lean: torsoLean(f), kneeMin: Math.min(kL, kR), kneeMax: Math.max(kL, kR), hipMin: Math.min(hL, hR), hipMax: Math.max(hL, hR),
      elbowMax: Math.max(eL, eR), elbowMin: Math.min(eL, eR), cross, fig4, view: f.view };
  }
  // per animation: faults [{id, text, bad(m)}] checked in order, after a grace period, if they last ~2 s.
  // Thresholds are generous: these are stretches, and the camera is off by 10-15 degrees anyway.
  const HOLD = {
    quadStretch: { setup: 'Stand side-on to the camera.', faults: [
      { id: 'hold.heel', text: 'Pull your heel up toward your glutes', bad: m => m.kneeMin > 85 },
      { id: 'hold.tall', text: 'Stand tall', bad: m => m.lean > 30 }] },
    hamstringStretch: { faults: [
      { id: 'hold.fold', text: 'Fold forward from your hips', bad: m => m.hipMin > 125 }] },
    hipFlexorStretch: { faults: [
      { id: 'hold.chest', text: 'Lift your chest, hips forward', bad: m => m.lean > 35 },
      { id: 'hold.kneel', text: 'Bend your front knee, back knee down', bad: m => m.kneeMin > 130 }] },
    crossBodyShoulder: { faults: [
      { id: 'hold.across', text: 'Bring your arm across your chest', bad: m => m.cross < .3 }] },
    childsPose: { faults: [
      { id: 'hold.sink', text: 'Sink your hips back toward your heels', bad: m => m.kneeMin > 80 }] },
    kneesToChest: { faults: [
      { id: 'hold.hug', text: 'Hug your knees in closer', bad: m => m.hipMin > 95 }] },
    calfStretch: { faults: [
      { id: 'hold.back_leg', text: 'Straighten your back leg, heel down', bad: m => m.kneeMax < 155 }] },
    chestOpener: { faults: [
      { id: 'hold.arms', text: 'Straighten your arms behind you', bad: m => m.elbowMax < 135 }] },
    figureFour: { faults: [
      { id: 'hold.ankle', text: 'Cross your ankle over your knee', bad: m => m.fig4 > 1.3 }] },
    breathingSeated: { faults: [
      { id: 'hold.sit_tall', text: 'Sit up tall', bad: m => m.lean > 30 }] },
    supineTwist: { faults: [] }, breathingSupine: { faults: [] },
    // Pilates warm-up done as a timed move: check the set-up position, it's meant to move gently
    pelvicTilt: { moving: true, faults: [
      { id: 'pos.lie', text: 'Lie on your back, knees bent, feet flat', bad: m => m.lean < 55 || m.kneeMin > 135 }] }
  };
  // Left vs right on one-sided sets: the average range of motion of each side's reps.
  // Under 12% apart counts as even; otherwise the gap is rounded down to a bucket for the spoken line.
  const BAL_BUCKETS = [12, 20, 30, 40, 50];
  const balLine = (weak, strong, b) => `Your ${weak} side moved about ${b} percent less than your ${strong}.`;
  const BALANCE = { even: 'Both sides matched nicely.' };
  function balance(left, right) {
    if (!(left > 0 && right > 0)) return null;
    const weak = left < right ? 'left' : 'right', gap = (Math.max(left, right) - Math.min(left, right)) / Math.max(left, right) * 100;
    if (gap < BAL_BUCKETS[0]) return { even: true, gap, text: BALANCE.even };
    const b = BAL_BUCKETS.filter(x => x <= gap).pop();
    return { even: false, gap, weak, text: balLine(weak, weak === 'left' ? 'right' : 'left', b === 12 ? 15 : b) };
  }
  const BAL_LINES = [BALANCE.even].concat(...['left', 'right'].map(w => [15, 20, 30, 40, 50].map(b => balLine(w, w === 'left' ? 'right' : 'left', b))));
  const HOLD_LINES = { still: { id: 'hold.still', text: 'Stay still and breathe' }, good: { id: 'hold.good', text: 'Good, hold it there' }, flow: { id: 'pilates.controlled', text: 'Nice and controlled' } };
  // events: {type:'fault'|'good'|'still', line}
  function HoldCheck(anim) {
    const spec = HOLD[anim];
    if (!spec) return null;
    const since = {}; let inPosSince = 0, t0 = null, moveSince = 0, motion = 0, prevI = null, prevT = 0, okSince = 0;
    function push(t, w, i, aspect) {
      if (t0 === null) t0 = t;
      if (!w || !i || vis(i[P.lHip]) < .5 && vis(i[P.rHip]) < .5) { okSince = 0; return null; }
      // stillness: average image speed of wrists and ankles, in torso lengths per second
      const sh = mid(i[P.lSh], i[P.rSh]), hp = mid(i[P.lHip], i[P.rHip]), tl = Math.hypot(sh.x - hp.x, sh.y - hp.y) || .1;
      if (prevI && t > prevT) {
        const sp = [15, 16, 27, 28, 0].reduce((a, k) => a + Math.hypot(i[k].x - prevI[k].x, i[k].y - prevI[k].y), 0) / 5 / tl / ((t - prevT) / 1000);
        motion += (1 - Math.exp(-(t - prevT) / 600)) * (Math.min(sp, 10) - motion);
      }
      prevI = i.map(p => ({ x: p.x, y: p.y })); prevT = t;
      const m = holdMetrics(w, i, aspect);
      // in position: every shape check passes (used to start the phone's clock)
      const fine = spec.faults.every(fl => !fl.bad(m));
      inPosSince = fine ? (inPosSince || t) : 0;
      if (t - t0 < 5000) return null; // time to get into position
      for (const fl of spec.faults) {
        if (fl.bad(m)) { since[fl.id] = since[fl.id] || t; if (t - since[fl.id] > 2000) { okSince = 0; return { type: 'fault', line: fl, m }; } }
        else since[fl.id] = 0;
      }
      if (!spec.moving && motion > 1.2) { moveSince = moveSince || t; if (t - moveSince > 3000) { okSince = 0; return { type: 'still', line: HOLD_LINES.still, m }; } }
      else moveSince = 0;
      okSince = okSince || t;
      return t - okSince > 4000 ? { type: 'good', line: spec.moving ? HOLD_LINES.flow : HOLD_LINES.good, m } : { type: 'ok', m };
    }
    return { push, get motion() { return motion; }, inPos: t => inPosSince > 0 && t - inPosSince > 1000, settle: t => { t0 = Math.min(t0, t - 3000); } };
  }

  // ---------------------------------------------------------------- rough counts (simple HIIT moves)
  // A timed interval still runs on the clock; this only counts for the "you did 38" at the end.
  // Each move picks one signal that peaks once per rep (image landmarks, in torso lengths, y down),
  // then counts swings above/below its recent average. both = count each way (side-to-side moves).
  const T = i => { const sh = mid(i[P.lSh], i[P.rSh]), hp = mid(i[P.lHip], i[P.rHip]); return { sh, hp, len: Math.hypot(sh.x - hp.x, sh.y - hp.y) }; };
  const SIG = {
    feetApart: (i, t) => Math.abs(i[P.lAn].x - i[P.rAn].x) / t.len,                  // jacks, split jumps
    kneeSwap: (i, t) => Math.abs(i[P.lKn].y - i[P.rKn].y) / t.len + Math.abs(i[P.lKn].x - i[P.rKn].x) / t.len, // high knees, climbers: one leg forward/up, then the other
    footSwap: (i, t) => Math.abs(i[P.lAn].y - i[P.rAn].y) / t.len,                   // butt kicks, kicks, jog
    hipsUp: (i, t) => -t.hp.y / t.len,                                                  // squat jumps, burpees
    hipsSide: (i, t) => t.hp.x / t.len,                                                 // lateral jumps, skaters
    handsSide: (i, t) => ((i[P.lWr].x + i[P.rWr].x) / 2 - t.hp.x) / t.len,             // twists
    chestDown: (i, t) => t.sh.y / t.len                                                 // push-ups
  };
  const COUNT = {
    jumpingJacks: { sig: 'feetApart', name: 'jumping jacks' }, starJump: { sig: 'feetApart', name: 'star jumps' },
    plankJacks: { sig: 'feetApart', name: 'plank jacks' }, upOutJacks: { sig: 'feetApart', name: 'jacks' },
    flyJacks: { sig: 'feetApart', name: 'fly jacks' }, stutterJacks: { sig: 'feetApart', name: 'jacks' },
    highKnees: { sig: 'kneeSwap', name: 'high knees' }, mountainClimbers: { sig: 'kneeSwap', name: 'mountain climbers' },
    buttKicks: { sig: 'footSwap', name: 'butt kicks' }, jog: { sig: 'footSwap', name: 'steps' },
    squatJump: { sig: 'hipsUp', name: 'squat jumps' }, rocketSquat: { sig: 'hipsUp', name: 'rocket squats' },
    burpee: { sig: 'hipsUp', name: 'burpees' }, squatHoldBurpee: { sig: 'hipsUp', name: 'burpees' },
    splitJump: { sig: 'kneeSwap', name: 'split jumps' }, splitJumpSquat: { sig: 'feetApart', name: 'split jump squats' },
    lateralJumps: { sig: 'hipsSide', both: true, name: 'lateral jumps' }, sideStepJump: { sig: 'hipsSide', both: true, name: 'jumps' },
    russianTwist: { sig: 'handsSide', both: true, name: 'twists' }, pushup: { sig: 'chestDown', name: 'push-ups' },
    powerSkips: { sig: 'footSwap', name: 'skips' }
  };
  function RoughCounter(anim) {
    const spec = COUNT[anim];
    if (!spec) return null;
    const f = SIG[spec.sig], win = []; let ema = null, side = 0, count = 0, lastT = -1e9;
    function push(t, i) {
      if (!i) return count;
      const tt = T(i); if (!(tt.len > .03) || vis(i[P.lHip]) < .5) return count;
      const v = f(i, tt); ema = ema === null ? v : ema + .5 * (v - ema);
      win.push({ t, v: ema }); while (win.length && t - win[0].t > 2500) win.shift();
      if (win.length < 15) return count;
      const m = win.reduce((a, b) => a + b.v, 0) / win.length, sd = Math.sqrt(win.reduce((a, b) => a + (b.v - m) * (b.v - m), 0) / win.length);
      if (sd < .05) { side = 0; return count; } // not really moving
      const s = ema > m + sd * .35 ? 1 : ema < m - sd * .35 ? -1 : 0;
      if (s && s !== side) {
        if (side && (spec.both || s === 1) && t - lastT > 180) { count++; lastT = t; }
        side = s;
      }
      return count;
    }
    return { push, name: spec.name, get count() { return count; } };
  }
  const TALLY = { intro: 'That round:', more: 'More than last time!', same: 'Same as last time.', less: 'Push for a few more next round!' };

  // ---------------------------------------------------------------- framing
  // Is the person well placed in the camera image for this exercise? Uses image landmarks (0..1;
  // MediaPipe guesses points outside the frame with low visibility). Returns {ok, say, box}.
  const UPPER = ['bicepCurl', 'shoulderPress']; // only need head to hips
  const FRAME = {
    feet: { id: 'frame.feet', text: "Step back, I can't see your feet." },
    head: { id: 'frame.head', text: "Step back, I can't see your head." },
    back: { id: 'frame.back', text: 'Step back a little.' },
    closer: { id: 'frame.closer', text: 'You can come a little closer.' },
    middle: { id: 'frame.middle', text: 'Move toward the middle of the frame.' },
    good: { id: 'frame.good', text: 'Perfect. Stay right there.' },
    none: { id: 'status.no_body', text: "I can't see you. Step into the frame." }
  };
  function framing(i, key) {
    if (!i) return { ok: false, say: FRAME.none, box: null };
    const upper = UPPER.includes(key);
    const pts = [0, 11, 12, 23, 24].concat(upper ? [13, 14, 15, 16] : [25, 26, 27, 28]).map(k => i[k]);
    const seen = p => vis(p) > .5 && p.x > .01 && p.x < .99 && p.y > .01 && p.y < .99;
    const box = { x0: Math.min(...pts.map(p => p.x)), x1: Math.max(...pts.map(p => p.x)), y0: Math.min(...pts.map(p => p.y)), y1: Math.max(...pts.map(p => p.y)) };
    // feet/hands (bottom of the list) or head (nose) missing
    const low = upper ? [23, 24] : [27, 28];
    if (!low.some(k => seen(i[k]))) return { ok: false, say: upper ? FRAME.back : FRAME.feet, box };
    if (!seen(i[0]) && !seen(i[11]) && !seen(i[12])) return { ok: false, say: FRAME.head, box };
    const cx = (box.x0 + box.x1) / 2;
    if (box.x0 < .02 || box.x1 > .98 || cx < .25 || cx > .75) return { ok: false, say: FRAME.middle, box };
    // size: the longer side of the body (standing: height; lying down: length)
    const size = Math.max(box.y1 - box.y0, box.x1 - box.x0);
    if (box.y0 < .02 || box.y1 > .98 || size > .94) return { ok: false, say: FRAME.back, box };
    if (size < (upper ? .3 : .4)) return { ok: false, say: FRAME.closer, box };
    return { ok: true, say: FRAME.good, box };
  }

  // lines spoken outside the per-exercise rules (status, partial reps, tempo, set summary)
  const FIXED_LINES = ["I can't see you. Step into the frame.", 'Step back so I can see your whole body.',
    "That one didn't count. Use the full range.", "That one didn't count. Go a little deeper.", 'Slow down and control it',
    'Set complete.', 'Excellent form!', 'Solid work!', "Let's clean up that form next set."].concat(Object.values(FRAME).map(f => f.text), Object.values(CAL).map(f => f.text), Object.values(ACT).map(f => f.text), Object.values(TALLY), Object.values(HOLD_LINES).map(f => f.text), BAL_LINES, Object.values(TEMPO).map(f => f.text), Object.values(SET_LINES).map(f => f.text), ['Slow down and control it'], [].concat(...Object.values(HOLD).map(h => h.faults.map(f => f.text))));

  global.PulseMotion = { FIXED_LINES, EX, P, CONNECTIONS, Tracker, Calibrator, Activity, ACT, RoughCounter, COUNT, TALLY, HoldCheck, HOLD, holdMetrics, balance, SET_LINES, calMap, framing, forAnim, angle, frameInfo, kneeAngle, hipAngle, elbowAngle, torsoLean };
})(typeof window !== 'undefined' ? window : globalThis);
