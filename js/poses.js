/*
 * PULSE exercise animations
 * -------------------------
 * Each animation = { view, dur (seconds per loop), base, anchor, frames[], props }.
 * Frames are partial poses layered over `base`. Special keys:
 *   $w   relative time spent moving from this frame to the next (default 1)
 *   $anc which point stays planted during that move: feet | aN | aF | hands | hN | hF | knees | hip | none
 *   $fit solve one angle so two contact points sit at the same floor height, e.g.
 *        { p:'tor', lo:90, hi:130, a:'hN', b:'toeN', link:{ lN1:-180 } }
 * Views: side (absolute angles; N = near limbs), front (N = screen-right, angles
 * relative to the torso, + = outward), top (seen from above, lying down).
 * See figure.js for the full angle convention.
 */
(function (global) {
  'use strict';

  // ---------- helpers ----------
  const X = (...objs) => Object.assign({}, ...objs);
  // swap near/far (side view) or right/left (front view) in a frame
  function swap(f) {
    const o = {};
    for (const k in f) {
      let nk = k;
      if (/^[al][NF][12]s?$/.test(k) || /^f[NF]$/.test(k)) nk = k.replace(/N|F/, m => (m === 'N' ? 'F' : 'N'));
      if (k === '$fit') {
        const fx = fit => X(fit, {
          a: fit.a && fit.a.replace(/N$|F$/, m => (m === 'N' ? 'F' : 'N')),
          b: fit.b && fit.b.replace(/N$|F$/, m => (m === 'N' ? 'F' : 'N')),
          p: /^[al][NF]/.test(fit.p) ? fit.p.replace(/N|F/, m => (m === 'N' ? 'F' : 'N')) : fit.p,
          link: fit.link && swap(fit.link)
        });
        o.$fit = Array.isArray(f.$fit) ? f.$fit.map(fx) : fx(f.$fit);
        continue;
      }
      if (k === '$anc' && /[NF]$/.test(f[k])) { o[k] = f[k].replace(/N$|F$/, m => (m === 'N' ? 'F' : 'N')); continue; }
      o[nk] = f[k];
    }
    return o;
  }
  const arms = (a1, a2, extra) => X({ aN1: a1, aN2: a2 === undefined ? a1 : a2, aF1: a1, aF2: a2 === undefined ? a1 : a2 }, extra);
  const legs = (a1, a2, extra) => X({ lN1: a1, lN2: a2 === undefined ? a1 : a2, lF1: a1, lF2: a2 === undefined ? a1 : a2 }, extra);
  const squat = (d, extra) => X({ tor: 180 - 44 * d, lN1: 80 * d, lN2: -30 * d, lF1: 80 * d, lF2: -30 * d }, extra);
  const breathe = (pose, amp) => [X(pose, { $w: 1 }), X(pose, { ts: 1 + (amp || .025), shr: 1.2, $w: 1 })];

  // ---------- base postures ----------
  const HIPS = { aN1: -30, aN2: 45, aF1: -30, aF2: 45 };                 // side: hands on hips
  const RUN = { aN1: -10, aN2: 85, aF1: -10, aF2: 85 };                  // side: bent running arms
  const STANDF = { aN1: 9, aN2: 5, aF1: 9, aF2: 5, lN1: 3, lN2: 1, lF1: 3, lF2: 1 };
  const HIPSF = { aN1: 42, aN2: -35, aF1: 42, aF2: -35 };
  const CLASPF = { aN1: 22, aN2: -112, aF1: 22, aF2: -112 };             // front: hands together at chest
  const SUP = { tor: -90, aN1: 92, aN2: 92, aF1: 92, aF2: 92, lN1: 142, lN2: 22, lF1: 142, lF2: 22 };
  const SUPX = { tor: -90, aN1: 92, aN2: 92, aF1: 92, aF2: 92, lN1: 90, lN2: 90, lF1: 91, lF2: 91, fN: 165, fF: 165 };
  const PLANK = { tor: 102, aN1: 0, aN2: 0, aF1: 0, aF2: 0, lN1: -78, lN2: -78, lF1: -78, lF2: -78, fN: 8, fF: 8 };
  const QUAD = { tor: 112, aN1: 0, aN2: 0, aF1: 0, aF2: 0, lN1: 0, lN2: -90, lF1: 0, lF2: -90, fN: -95, fF: -95 };
  const SIDELY = { tor: -90, head: -6, aF1: 176, aF2: 176, aN1: 6, aN2: 12, lN1: -5, lN2: -5, lF1: 0, lF2: 0 };
  const SEATED = { tor: 180, aN1: 14, aN2: 14, aF1: 14, aF2: 14, lN1: 90, lN2: 90, lF1: 90, lF2: 90, fN: 176, fF: 176 };
  const CROSS = { tor: 180, lN1: 80, lN2: -98, lF1: 80, lF2: -98, lN1s: .82, lN2s: .72, lF1s: .82, lF2s: .72, aN1: 34, aN2: 34, aF1: 34, aF2: 34 };

  const plankFit = (toe, only) => ({ p: 'tor', lo: 85, hi: 140, a: 'hN', b: toe || 'toeN', link: only === 'N' ? { lN1: -180, lN2: -180 } : only === 'F' ? { lF1: -180, lF2: -180 } : { lN1: -180, lN2: -180, lF1: -180, lF2: -180 } });
  const quadFit = (h, k) => ({ p: 'tor', lo: 88, hi: 145, a: h || 'hN', b: k || 'kN' });
  const lungeFit = (back, front) => ({ p: back === 'N' ? 'lN2' : 'lF2', lo: -140, hi: -30, a: 'toe' + back, b: 'heel' + front });
  const lunge = (frontSide, depth) => {
    const d = depth === undefined ? 1 : depth, f = frontSide, b = f === 'N' ? 'F' : 'N';
    const o = { tor: 180 };
    o['l' + f + '1'] = 74 * d; o['l' + f + '2'] = -2 * d;
    o['l' + b + '1'] = -24 * d; o['l' + b + '2'] = -80 * d; o['f' + b] = 90 - 70 * d;
    o.$fit = lungeFit(b, f);
    return o;
  };
  const sideLungeF = (side) => {
    const o = X(CLASPF), s = side, t = side === 'N' ? 'F' : 'N';
    o['l' + s + '1'] = 52; o['l' + s + '2'] = 8; o['l' + s + '1s'] = .95;
    o['l' + t + '2'] = 0;
    o.$fit = { p: 'l' + t + '1', lo: 0, hi: 80, a: 'foot' + t, b: 'foot' + s, link: { ['l' + t + '2']: 0 } };
    return o;
  };

  const A = {};

  // ======================================================================
  // WARM-UPS & MOBILITY
  // ======================================================================
  A.march = {
    view: 'side', dur: 1.5, anchor: 'hip', frames: [
      { lN1: 58, lN2: -4, fN: 80, aN1: -30, aN2: -12, aF1: 34, aF2: 72 }, {},
      { lF1: 58, lF2: -4, fF: 80, aF1: -30, aF2: -12, aN1: 34, aN2: 72 }, {}
    ]
  };
  A.walkInPlace = {
    view: 'side', dur: 1.5, anchor: 'hip', frames: [
      { lN1: 28, lN2: -24, aN1: -16, aN2: -6, aF1: 18, aF2: 30 }, {},
      { lF1: 28, lF2: -24, aF1: -16, aF2: -6, aN1: 18, aN2: 30 }, {}
    ]
  };
  A.jog = {
    view: 'side', dur: .72, anchor: 'hip', frames: [
      X(RUN, { lN1: 46, lN2: -30, lF1: -6, lF2: -36, aN1: -32, aN2: 62, aF1: 34, aF2: 118, lift: 3, $ease: 'sine' }),
      X(RUN, { lF1: 46, lF2: -30, lN1: -6, lN2: -36, aF1: -32, aF2: 62, aN1: 34, aN2: 118, lift: 3, $ease: 'sine' })
    ]
  };
  A.highKneeMarch = {
    view: 'side', dur: 1.7, anchor: 'hip', frames: [
      { lN1: 88, lN2: 2, fN: 66, aN1: -34, aN2: 40, aF1: 40, aF2: 120 }, {},
      { lF1: 88, lF2: 2, fF: 66, aF1: -34, aF2: 40, aN1: 40, aN2: 120 }, {}
    ]
  };
  A.highKnees = {
    view: 'side', dur: .56, anchor: 'hip', frames: [
      { lN1: 90, lN2: 4, fN: 60, lF1: -4, lF2: -18, aN1: -36, aN2: 50, aF1: 42, aF2: 125, lift: 5, $ease: 'sine' },
      { lF1: 90, lF2: 4, fF: 60, lN1: -4, lN2: -18, aF1: -36, aF2: 50, aN1: 42, aN2: 125, lift: 5, $ease: 'sine' }
    ]
  };
  A.buttKickRows = {
    view: 'side', dur: 2.2, anchor: 'hip', frames: [
      arms(84, 88), arms(-48, 76, { lN1: -12, lN2: -160, fN: -70 }),
      arms(84, 88), arms(-48, 76, { lF1: -12, lF2: -160, fF: -70 })
    ]
  };
  A.buttKicks = {
    view: 'side', dur: .6, anchor: 'hip', frames: [
      X(RUN, { lN1: -12, lN2: -162, fN: -70, aN1: -26, aN2: 64, aF1: 28, aF2: 110, lift: 3, $ease: 'sine' }),
      X(RUN, { lF1: -12, lF2: -162, fF: -70, aF1: -26, aF2: 64, aN1: 28, aN2: 110, lift: 3, $ease: 'sine' })
    ]
  };
  A.frontKicks = {
    view: 'side', dur: 1.9, anchor: 'hip', frames: [
      {}, { lN1: 80, lN2: 80, fN: 150, aF1: 74, aF2: 82, aN1: -24, aN2: -10 },
      {}, { lF1: 80, lF2: 80, fF: 150, aN1: 74, aN2: 82, aF1: -24, aF2: -10 }
    ]
  };
  A.overheadToeTouch = {
    view: 'side', dur: 3.4, frames: [
      arms(172, 177, { aF1: 168, aF2: 174, ts: 1.02 }),
      arms(-6, -8, X(legs(10), { tor: 44, head: 12 }))
    ]
  };
  A.walkDown = {
    view: 'side', dur: 6.5, anchor: 'feet', frames: [
      { $w: .9 },
      arms(-4, -4, X(legs(10), { tor: 44, head: 10, $w: .8 })),
      arms(18, 18, X(legs(-28), { tor: 70, $fit: { p: 'tor', lo: 40, hi: 110, a: 'hN', b: 'toeN' }, fN: 40, fF: 40, $w: .8 })),
      X(PLANK, { $fit: plankFit(), $w: 1 }),
      X(PLANK, { $fit: plankFit(), $w: .8 }),
      arms(18, 18, X(legs(-28), { tor: 70, $fit: { p: 'tor', lo: 40, hi: 110, a: 'hN', b: 'toeN' }, fN: 40, fF: 40, $w: .8 })),
      arms(-4, -4, X(legs(10), { tor: 44, head: 10, $w: .9 }))
    ]
  };
  A.reverseLunge = { // alternating
    view: 'side', dur: 3.6, frames: [
      X(HIPS, { $anc: 'aF' }), X(HIPS, lunge('F'), { $anc: 'aF' }),
      X(HIPS, { $anc: 'aN' }), X(HIPS, lunge('N'), { $anc: 'aN' })
    ]
  };
  A.sideLunge = {
    view: 'front', dur: 2.8, base: STANDF, anchor: 'feet', frames: [
      X(CLASPF, legs(22, 21)), sideLungeF('N'), X(CLASPF, legs(22, 21)), sideLungeF('F')
    ]
  };
  A.squat = { view: 'side', dur: 2.6, frames: [{}, squat(1, arms(88))] };
  A.gentleSquat = { view: 'side', dur: 3, frames: [X(HIPS), squat(.62, arms(70, 80))] };
  // back leg crosses behind and drops; front knee bends (foreshortened in front view)
  const curtsy = (back) => {
    const b = back, f = b === 'N' ? 'F' : 'N', o = {};
    o['l' + b + '1'] = -36; o['l' + b + '1s'] = .84; o['l' + b + '2s'] = .8;
    o['l' + f + '1'] = 16; o['l' + f + '1s'] = .58; o['l' + f + '2'] = -8;
    o.$fit = { p: 'l' + b + '2', lo: -80, hi: 30, a: 'toe' + b, b: 'foot' + f };
    return o;
  };
  A.curtsyLunge = {
    view: 'front', dur: 3, base: X(STANDF, HIPSF), frames: [
      { $anc: 'aF' }, X(curtsy('N'), { $anc: 'aF' }), { $anc: 'aN' }, X(curtsy('F'), { $anc: 'aN' })
    ]
  };
  A.jumpingJacks = {
    view: 'front', dur: .95, base: STANDF, frames: [
      {}, { lift: 7, aN1: 100, aN2: 104, aF1: 100, aF2: 104, lN1: 12, lN2: 11, lF1: 12, lF2: 11 },
      { aN1: 166, aN2: 172, aF1: 166, aF2: 172, lN1: 20, lN2: 18, lF1: 20, lF2: 18 },
      { lift: 7, aN1: 100, aN2: 104, aF1: 100, aF2: 104, lN1: 12, lN2: 11, lF1: 12, lF2: 11 }
    ]
  };
  A.armCircles = {
    view: 'front', base: STANDF, dur: 1.3, ease: 'lin', frames: [
      arms(88, 88), arms(96, 98, { aN1s: .96, aN2s: .94, aF1s: .96, aF2s: .94 }), arms(90, 90, { aN1s: .9, aN2s: .88, aF1s: .9, aF2s: .88 }), arms(82, 80, { aN1s: .96, aN2s: .94, aF1s: .96, aF2s: .94 })
    ]
  };
  A.hipCircles = {
    view: 'front', dur: 3, ease: 'lin', base: X(STANDF, HIPSF), frames: [
      { lN1: -4, lN2: -4, lF1: 11, lF2: 11, tilt: 7 }, { lN1: 4, lN2: 2, lF1: 4, lF2: 2, lN1s: .97, lF1s: .97 },
      { lN1: 11, lN2: 11, lF1: -4, lF2: -4, tilt: -7 }, { lN1: 3, lN2: 3, lF1: 3, lF2: 3 }
    ]
  };
  A.sideSteps = {
    view: 'front', dur: 2.2, anchor: 'none', base: STANDF, frames: [
      { hx: 0, aN1: 14, aF1: 14 }, { hx: 8, lN1: 15, lN2: 15, lF1: 10, lF2: 10, aN1: 40, aN2: 30, aF1: 40, aF2: 30 },
      { hx: 0, aN1: 14, aF1: 14 }, { hx: -8, lF1: 15, lF2: 15, lN1: 10, lN2: 10, aN1: 40, aN2: 30, aF1: 40, aF2: 30 }
    ]
  };
  A.hipHinge = {
    view: 'side', dur: 3, frames: [X(HIPS), X(HIPS, legs(14, 6), { tor: 104, head: -12 })]
  };
  A.shoulderRolls = {
    view: 'side', dur: 2.4, ease: 'lin', frames: [
      { shr: 0, aN1: 6, aF1: -2 }, { shr: 2.5, aN1: 9, aF1: 1 }, { shr: 4, aN1: 2, aF1: -6 }, { shr: 1.5, aN1: -2, aF1: -10 }
    ]
  };
  A.breathingSeated = { view: 'front', dur: 6, base: CROSS, frames: breathe({}, .03) };
  A.breathingSupine = { view: 'side', dur: 6, base: X(SUP, { aN1: 118, aN2: 70, aF1: 118, aF2: 70 }), anchor: 'hip', frames: breathe({}, .03) };
  A.reachRollDown = {
    view: 'side', dur: 6, frames: [
      arms(174, 178, { aF1: 170, aF2: 175, ts: 1.02, $w: 1 }), { $w: 1 },
      arms(-2, -2, X(legs(8), { tor: 38, curve: .9, head: 34, $w: 1.2 })), { $w: .8 }
    ]
  };
  A.sideBend = {
    view: 'front', dur: 4, base: STANDF, frames: [
      {}, { tilt: 20, aN1: 168, aN2: 180, aF1: 6, aF2: 4 }, {}, { tilt: -20, aF1: 168, aF2: 180, aN1: 6, aN2: 4 }
    ]
  };

  // ======================================================================
  // STRENGTH A
  // ======================================================================
  A.bandSquat = {
    view: 'side', dur: 3.2, frames: [arms(24, 166), squat(1, arms(30, 170))],
    props: { band: [['fN', 'hN']] }
  };
  A.bentOverRow = {
    view: 'side', dur: 3, base: X(legs(18, -6), { tor: 120, head: -6 }), frames: [
      arms(0, 0), arms(-64, 6)
    ], props: { band: [['fN', 'hN']] }
  };
  // shoulders planted, feet stay flat on their spot (leg IK) while the hips rise
  A.gluteBridge = {
    view: 'side', dur: 3.2, base: SUP, anchor: 'sh', ground: ['heelN', 'head'], frames: [
      { $fit: { p: 'lN2', lo: -10, hi: 70, a: 'heelN', b: 'back', link: { lF2: 0 } } }, { $prev: 1, tor: -60, head: -30, $ik: { legs: ['N', 'F'], rel: 'sh' } }
    ], props: { loop: ['kN'] }
  };
  A.shoulderPress = {
    view: 'front', dur: 3, base: STANDF, frames: [arms(94, 178), arms(166, 176)],
    props: { band: [['fN', 'hN'], ['fF', 'hF']] }
  };
  A.bicepCurl = {
    view: 'side', dur: 3, frames: [arms(3, 3, { aF1: -2, aF2: -2 }), arms(5, 150, { aF1: 1, aF2: 146 })],
    props: { band: [['fN', 'hN']] }
  };
  A.wallPushup = {
    view: 'side', dur: 3, anchor: 'feet', frames: [
      arms(92, 92, { tor: 152, lN1: -28, lN2: -28, lF1: -28, lF2: -28, $fit: { p: 'tor', lo: 120, hi: 178, a: 'hNx', x: 96, link: legs(-180) } }),
      arms(46, 116, { tor: 140, lN1: -40, lN2: -40, lF1: -40, lF2: -40, $fit: { p: 'tor', lo: 110, hi: 178, a: 'hNx', x: 96, link: legs(-180) } })
    ], props: { wall: 96 }
  };
  // arms use -180 (= straight up) so the reaching arm travels back over the head, not through the body
  A.deadBug = {
    view: 'side', dur: 3.6, anchor: 'hip', base: X(arms(-180), legs(180, 92), { tor: -90, fN: 150, fF: 150 }), frames: [
      {}, { aN1: -100, aN2: -100, lF1: 100, lF2: 100, fF: 165 }, {}, { aF1: -100, aF2: -100, lN1: 100, lN2: 100, fN: 165 }
    ]
  };

  // ======================================================================
  // PILATES A
  // ======================================================================
  A.pelvicTilt = { view: 'side', dur: 3.6, base: SUP, anchor: 'hip', frames: [{ curve: -.4 }, { curve: .12 }] };
  A.toeTaps = {
    view: 'side', dur: 3.2, anchor: 'hip', base: X(SUP, legs(180, 90), { fN: 120, fF: 120 }), frames: [
      {}, { lN1: 128, lN2: 38, fN: 95 }, {}, { lF1: 128, lF2: 38, fF: 95 }
    ]
  };
  // knee-to-chest thigh written as 202 (= -158) so legs switch over the top, not through the mat
  A.singleLegStretch = {
    view: 'side', dur: 2.8, anchor: 'hip', base: X(SUP, { tor: -114, head: -8 }), frames: [
      { lN1: 202, lN2: 96, fN: 140, lF1: 130, lF2: 130, fF: 160, aN1: 150, aN2: 106, aF1: 150, aF2: 112 },
      { lF1: 202, lF2: 96, fF: 140, lN1: 130, lN2: 130, fN: 160, aN1: 150, aN2: 112, aF1: 150, aF2: 106 }
    ]
  };
  A.sideLyingLegLift = { view: 'front', dur: 3, anchor: 'hip', base: SIDELY, frames: [{}, { lN1: 40, lN2: 40 }] };
  A.clamshell = {
    view: 'front', dur: 3, anchor: 'hip',
    base: X(SIDELY, { lN1: -9, lN2: -2, lN1s: .66, lN2s: .66, lF1: 0, lF2: 0, lF1s: .66, lF2s: .66 }),
    frames: [{}, { lN1: 34, lN2: -40, lN2s: .7 }], props: { loopBoth: true }
  };
  A.birdDog = {
    view: 'side', dur: 4, base: QUAD, anchor: 'knees', frames: [
      { $fit: quadFit('hN', 'kN') },
      { aN1: 94, aN2: 94, lF1: -92, lF2: -92, fF: -92, $fit: quadFit('hF', 'kN'), $w: 1.4 },
      { $fit: quadFit('hN', 'kN') },
      { aF1: 94, aF2: 94, lN1: -92, lN2: -92, fN: -92, $fit: quadFit('hN', 'kF'), $w: 1.4 }
    ]
  };
  A.spineStretch = {
    view: 'side', dur: 4.4, base: SEATED, anchor: 'hip', frames: [
      arms(88, 88, { ts: 1.02 }), arms(96, 96, { tor: 124, curve: .8, head: 30 })
    ]
  };

  // ======================================================================
  // STRENGTH B
  // ======================================================================
  A.bandDeadlift = {
    view: 'side', dur: 3.2, frames: [arms(2, 2), arms(-2, -2, X(legs(18, 4), { tor: 98, head: -16 }))],
    props: { band: [['fN', 'hN']] }
  };
  // straight push forward at chest height (elbows start beside the ribs, foreshortened)
  A.bandChestPress = {
    view: 'side', dur: 2.8, frames: [
      arms(94, 92, { aN1s: .12, aF1s: .12, aN2s: .62, aF2s: .62 }), arms(92, 92)
    ], props: { band: [['hN', 'back']] }
  };
  A.lateralBandWalk = {
    view: 'front', dur: 3.2, anchor: 'none', base: X(STANDF, CLASPF, { lN1s: .92, lF1s: .92, tor: 180 }), frames: [
      { hx: 0, lN1: 3, lN2: 3, lF1: 3, lF2: 3 },
      { hx: 10, lN1: 10.5, lN2: 10.5, lF1: 10.5, lF2: 10.5 },
      { hx: 20, lN1: 3, lN2: 3, lF1: 3, lF2: 3 },
      { hx: 10, lN1: 10.5, lN2: 10.5, lF1: 10.5, lF2: 10.5 }
    ], props: { band: [['kN', 'kF']] }
  };
  A.bandPullApart = {
    view: 'front', dur: 2.8, base: STANDF, frames: [
      arms(90, 90, { aN1s: .22, aN2s: .22, aF1s: .22, aF2s: .22 }), arms(90, 90)
    ], props: { band: [['hN', 'hF']] }
  };
  A.calfRaise = { view: 'side', dur: 2.4, frames: [X(HIPS), X(HIPS, { fN: 50, fF: 50 })] };
  A.crossCrunch = {
    view: 'front', dur: 2.8, base: X(STANDF, { aN1: 138, aN2: -112, aF1: 138, aF2: -112 }), anchor: 'none', frames: [
      {}, { tilt: -14, lN1: -22, lN1s: .5, lN2: 4, lN2s: .92, aF1: -30, aF2: -160, aN1: 120 },
      {}, { tilt: 14, lF1: -22, lF1s: .5, lF2: 4, lF2s: .92, aN1: -30, aN2: -160, aF1: 120 }
    ]
  };

  // ======================================================================
  // PILATES B
  // ======================================================================
  A.catCow = {
    view: 'side', dur: 5, base: QUAD, anchor: 'knees', frames: [
      { curve: -.55, head: -26, $fit: quadFit() }, { curve: .95, head: 42, $fit: quadFit() }
    ]
  };
  // shoulders stay planted; leg IK keeps the feet on their spot as the spine peels up
  const legIK = { legs: ['N', 'F'], rel: 'sh' };
  A.shoulderBridge = {
    view: 'side', dur: 5.5, base: SUP, anchor: 'sh', ground: ['heelN', 'head'], frames: [
      { $fit: { p: 'lN2', lo: -10, hi: 70, a: 'heelN', b: 'back', link: { lF2: 0 } }, $w: 1.1 },
      { tor: -76, head: -14, curve: .15, $ik: legIK, $w: .9 },
      { tor: -58, head: -32, $ik: legIK, $w: .8 },
      { tor: -58, head: -32, ts: 1.01, $ik: legIK, $w: .9 },
      { tor: -76, head: -14, curve: .15, $ik: legIK, $w: .9 }
    ]
  };
  A.legCircles = {
    view: 'front', dur: 2.6, ease: 'lin', anchor: 'hip', base: SIDELY, frames: [
      { lN1: 24, lN2: 24 }, { lN1: 32, lN2: 32, lN1s: .93, lN2s: .93 }, { lN1: 24, lN2: 24, lN1s: .86, lN2s: .86 }, { lN1: 16, lN2: 16, lN1s: .93, lN2s: .93 }
    ]
  };
  // shin written as -184 (= 176) so it swings back and up, not forward through the floor
  A.donkeyKick = {
    view: 'side', dur: 3, base: QUAD, anchor: 'hands', frames: [
      { $fit: quadFit() }, { lN1: -100, lN2: -184, fN: -92, $fit: quadFit('hN', 'kF') }
    ]
  };
  A.fireHydrant = {
    view: 'side', dur: 3, base: QUAD, anchor: 'hands', frames: [
      { $fit: quadFit() }, { lN1: -58, lN1s: .42, lN2: -92, lN2s: .86, $fit: quadFit('hN', 'kF') }
    ]
  };
  A.seatedTwist = {
    view: 'front', dur: 4.4, base: CROSS, frames: [
      {}, { sw: .7, aN1: 28, aN2: 12, aF1: -36, aF2: -18, tilt: -3 }, {}, { sw: .7, aF1: 28, aF2: 12, aN1: -36, aN2: -18, tilt: 3 }
    ]
  };
  // reclined figure-four: lying on the back, far knee drawn in, near ankle crossed over it, hands pulling the far thigh
  const FIG4 = {
    tor: -90, head: -6, lF1: 208, lF2: 100, fF: 150, lN1: 172, lN1s: .45, lN2: 236, lN2s: .85, fN: 250,
    aN1: 172, aN2: 124, aF1: 170, aF2: 118
  };
  A.figureFour = {
    view: 'side', dur: 5, anchor: 'hip', frames: [X(FIG4), X(FIG4, { lF1: 218, lF2: 106, lN1: 178, lN2: 242, fN: 256, aN1: 180, aN2: 132, aF1: 178, aF2: 126, head: -10 })]
  };

  // ======================================================================
  // HIIT
  // ======================================================================
  // driving knee tucks under the chest with the foot clear of the mat, so the body stays level
  // body pinned to the hands; the shin folds up as each knee passes under the hips
  A.mountainClimbers = {
    view: 'side', dur: .9, base: PLANK, anchor: 'hands', ground: 'hN', clearFloor: true, frames: [
      { lN1: 86, lN2: -78, fN: -60, $fit: plankFit('toeF', 'F'), $ease: 'sine' },
      { lF1: 86, lF2: -78, fF: -60, $fit: plankFit('toeN', 'N'), $ease: 'sine' }
    ]
  };
  const sqF = (k, s, extra) => X(CLASPF, { lN1: k, lF1: k, lN1s: s, lF1s: s, lN2: -3, lF2: -3 }, extra);
  A.skiSumo = {
    view: 'front', dur: 1.5, base: STANDF, frames: [
      sqF(6, .64), X(CLASPF, legs(9, 8), { lift: 12 }), sqF(40, .86, { lN2: 4, lF2: 4 }), X(CLASPF, legs(9, 8), { lift: 12 })
    ]
  };
  // land wide and low, swing the arms, arc high across the mat, land low on the other side
  const landF = (hx, lean) => ({ hx, tilt: lean, lN1: 24, lF1: 24, lN1s: .6, lF1s: .6, lN2: -10, lF2: -10, aN1: 22, aN2: 50, aF1: 22, aF2: 50 });
  const airF = (lean) => ({ hx: 0, lift: 34, tilt: lean, lN1: 10, lF1: 10, lN1s: .72, lF1s: .72, lN2: -6, lF2: -6, aN1: 140, aN2: 150, aF1: 140, aF2: 150 });
  A.lateralJumps = {
    view: 'front', dur: 1.7, anchor: 'none', base: STANDF, frames: [
      X(landF(-48, 6), { $w: .35 }), X(landF(-48, 6), { lN1s: .5, lF1s: .5, aN1: 10, aF1: 10, $w: .4 }),
      X(airF(-4), { hx: -16, lift: 28, $w: .3 }), X(airF(-4), { hx: 16, lift: 28, $w: .3, $ease: 'sine' }),
      X(landF(48, -6), { $w: .35 }), X(landF(48, -6), { lN1s: .5, lF1s: .5, aN1: 10, aF1: 10, $w: .4 }),
      X(airF(4), { hx: 16, lift: 28, $w: .3 }), X(airF(4), { hx: -16, lift: 28, $w: .3, $ease: 'sine' })
    ]
  };
  const crouchHands = (extra) => X(arms(4, 2), { tor: 118, lN1: 98, lN2: -36, lF1: 98, lF2: -36, $fit: { p: 'tor', lo: 70, hi: 170, a: 'hN', b: 'heelN' } }, extra);
  A.burpee = {
    view: 'side', dur: 2.6, frames: [
      { $anc: 'feet', $w: .7 },
      crouchHands({ $anc: 'hands', $w: .6 }),
      X(PLANK, { $fit: plankFit(), $anc: 'hands', $w: .6 }),
      crouchHands({ $anc: 'feet', $w: .6 }),
      arms(168, 176, { lift: 18, fN: 40, fF: 40, $anc: 'feet', $w: .7 })
    ]
  };
  A.splitJump = {
    view: 'side', dur: 1.5, anchor: 'hip', frames: [
      X(lunge('N'), arms(-30, 50, { aF1: 40, aF2: 100 })),
      { lift: 18, lN1: 30, lN2: -10, lF1: -20, lF2: -50, aN1: 10, aN2: 80, aF1: 10, aF2: 80 },
      X(lunge('F'), arms(40, 100, { aF1: -30, aF2: 50 })),
      { lift: 18, lF1: 30, lF2: -10, lN1: -20, lN2: -50, aN1: 10, aN2: 80, aF1: 10, aF2: 80 }
    ]
  };
  A.sideStepJump = {
    view: 'front', dur: 3.2, anchor: 'none', base: STANDF, frames: [
      sqF(10, .7, { hx: 0 }), sqF(30, .8, { hx: 14 }), arms(160, 170, X(legs(12, 10), { hx: 14, lift: 20 })), sqF(30, .8, { hx: 14 }),
      sqF(10, .7, { hx: 0 }), sqF(30, .8, { hx: -14 }), arms(160, 170, X(legs(12, 10), { hx: -14, lift: 20 })), sqF(30, .8, { hx: -14 })
    ]
  };
  const spider = s => {
    const o = s === 'N' ? 'F' : 'N';
    return [
      { $fit: plankFit() },
      // knee swings out to the side on the way in (foreshortened), so it never dips through the mat
      { $prev: 1, aN1: -20, aN2: 16, aF1: -20, aF2: 16, ['l' + s + '1']: 30, ['l' + s + '1s']: .5, ['l' + s + '2']: -110, ['l' + s + '2s']: .75, ['f' + s]: -100, $w: .5 },
      arms(-40, 34, { ['l' + s + '1']: 76, ['l' + s + '2']: -86, ['f' + s]: -80, $fit: plankFit('toe' + o, o) }),
      { $prev: 1, aN1: -20, aN2: 16, aF1: -20, aF2: 16, ['l' + s + '1']: 30, ['l' + s + '1s']: .5, ['l' + s + '2']: -110, ['l' + s + '2s']: .75, $w: .5 }
    ];
  };
  A.spiderPushup = { view: 'side', dur: 3.4, base: PLANK, anchor: 'hands', ground: 'hN', clearFloor: true, frames: [...spider('N'), ...spider('F')] };
  // overhead arms written as 268 (= -92) so they sweep up and over to the raised leg
  A.jackknife = {
    view: 'side', dur: 2.2, anchor: 'hip', base: X(SUPX, arms(268, 268)), frames: [
      {}, { tor: -136, aN1: 156, aN2: 150, aF1: 152, aF2: 146, lN1: 172, lN2: 172, fN: 100, lF1: 96, lF2: 96 },
      {}, { tor: -136, aN1: 152, aN2: 146, aF1: 156, aF2: 150, lF1: 172, lF2: 172, fF: 100, lN1: 96, lN2: 96 }
    ]
  };
  A.getUps = {
    view: 'side', dur: 2.2, anchor: 'hip', base: X(SUPX, arms(268, 268)), frames: [
      {}, { tor: -142, aN1: 150, aN2: 140, aF1: 118, aF2: 110, lN1: 170, lN2: 170, fN: 100 },
      {}, { tor: -142, aF1: 150, aF2: 140, aN1: 118, aN2: 110, lF1: 170, lF2: 170, fF: 100 }
    ]
  };
  A.broadJump = {
    view: 'side', dur: 4.4, anchor: 'none', frames: [
      squat(.7, X(arms(-62, -44), { hx: -30 })),
      { hx: 0, lift: 22, lN1: 56, lN2: -24, lF1: 50, lF2: -28, aN1: 130, aN2: 140, aF1: 126, aF2: 136 },
      squat(.7, X(arms(70, 80), { hx: 30 })),
      { hx: 30, face: -1 },
      squat(.7, X(arms(-62, -44), { hx: 30, face: -1 })),
      { hx: 0, face: -1, lift: 22, lN1: 56, lN2: -24, lF1: 50, lF2: -28, aN1: 130, aN2: 140, aF1: 126, aF2: 136 },
      squat(.7, X(arms(70, 80), { hx: -30, face: -1 })),
      { hx: -30, face: 1 }
    ]
  };
  // seated torso written as 198 (= -162) so she sits back rather than flipping forward
  // front view so both claps read: sit, lift the feet and clap the soles; stand, clap overhead
  const clapUp = (open) => X(STANDF, { aN1: open ? 158 : 172, aN2: open ? 170 : 192, aF1: open ? 158 : 172, aF2: open ? 170 : 192 });
  const SITF = { tor: 180, ts: .92, aN1: 34, aN2: 18, aF1: 34, aF2: 18, lN1: 112, lN1s: .62, lF1: 112, lF1s: .62, lN2s: .75, lF2s: .75 };
  const feetClap = (open) => X(SITF, { lN2: open ? -88 : -112, lF2: open ? -88 : -112 });
  A.roundOfApplause = {
    view: 'front', dur: 4, anchor: 'hip', frames: [
      X(clapUp(true), { $w: .3 }), X(clapUp(false), { $w: .3 }), X(clapUp(true), { $w: .3 }), X(clapUp(false), { $w: .5 }),
      sqF(44, .78, { aN1: 70, aN2: 60, aF1: 70, aF2: 60, $w: .5 }),
      X(feetClap(true), { $w: .3 }), X(feetClap(false), { $w: .3 }), X(feetClap(true), { $w: .3 }), X(feetClap(false), { $w: .5 }),
      sqF(44, .78, { aN1: 70, aN2: 60, aF1: 70, aF2: 60, $w: .5 })
    ]
  };
  A.fastFeet = {
    view: 'side', dur: .34, anchor: 'hip', base: X(arms(28, 82), { tor: 150, head: -14 }), frames: [
      { lN1: 46, lN2: -22, lF1: 38, lF2: -28, lift: 1, $ease: 'sine' }, { lN1: 38, lN2: -28, lF1: 46, lF2: -22, lift: 2.5, $ease: 'sine' }
    ]
  };
  A.upOutJacks = {
    view: 'front', dur: 1.6, base: STANDF, frames: [
      {}, arms(165, 172, X(legs(20, 18))), arms(90, 90, { aN1s: .25, aN2s: .25, aF1s: .25, aF2s: .25 }), arms(90, 92, X(legs(20, 18)))
    ]
  };
  A.starJump = {
    view: 'front', dur: 1.3, base: STANDF, frames: [
      sqF(14, .68, arms(-14, -24, { $w: 1 })), arms(138, 140, X(legs(30, 30), { lift: 24, $w: 1 }))
    ]
  };
  A.twoKneesSwitch = {
    view: 'side', dur: 3, anchor: 'hip', frames: [
      {}, X(RUN, { lN1: 88, lN2: 2, aN1: -34, aF1: 40, aF2: 120 }), {}, X(RUN, { lN1: 88, lN2: 2, aN1: -34, aF1: 40, aF2: 120 }),
      X(RUN, { lift: 10, lN1: -8, lN2: -40, lF1: 34, lF2: -16 }),
      {}, X(RUN, { lF1: 88, lF2: 2, aF1: -34, aN1: 40, aN2: 120 }), {}, X(RUN, { lF1: 88, lF2: 2, aF1: -34, aN1: 40, aN2: 120 }),
      X(RUN, { lift: 10, lF1: -8, lF2: -40, lN1: 34, lN2: -16 })
    ]
  };
  A.plankJacks = {
    view: 'top', prone: true, dur: .9, base: { tor: 90, aN1: 168, aN2: 172, aF1: 168, aF2: 172, aN1s: .42, aN2s: .4, aF1s: .42, aF2s: .4, lN1: 3, lN2: 3, lF1: 3, lF2: 3 },
    frames: [{}, legs(18, 18)]
  };
  A.powerSkips = {
    view: 'side', dur: 1.5, anchor: 'hip', frames: [
      { lift: 14, lN1: 84, lN2: -4, fN: 60, lF1: -6, lF2: -14, fF: 40, aF1: 158, aF2: 168, aN1: -42, aN2: -20 },
      X(RUN, { lN1: 20, lN2: -10 }),
      { lift: 14, lF1: 84, lF2: -4, fF: 60, lN1: -6, lN2: -14, fN: 40, aN1: 158, aN2: 168, aF1: -42, aF2: -20 },
      X(RUN, { lF1: 20, lF2: -10 })
    ]
  };
  A.sideLungeJump = {
    view: 'front', dur: 2.4, anchor: 'none', base: STANDF, frames: [
      X(sideLungeF('N'), { hx: 16 }), arms(160, 172, X(legs(5, 4), { hx: 0, lift: 18 })),
      X(sideLungeF('F'), { hx: -16 }), arms(160, 172, X(legs(5, 4), { hx: 0, lift: 18 }))
    ]
  };
  A.squatHoldBurpee = {
    view: 'side', dur: 2.6, frames: [
      squat(1.05, arms(84, 88, { $anc: 'feet', $w: .8 })),
      crouchHands({ $anc: 'hands', $w: .6 }),
      X(PLANK, { $fit: plankFit(), $anc: 'hands', $w: .6 }),
      crouchHands({ $anc: 'feet', $w: .6 })
    ]
  };
  A.pushup = {
    view: 'side', dur: 2.4, base: PLANK, anchor: 'hands', frames: [
      { $fit: plankFit() }, arms(-38, 32, { $fit: plankFit() })
    ]
  };
  // seated V seen from the front: knees toward the camera (drawn over the torso), hands sweep side to side
  // hands clasped together, swept to one hip then the other as the chest turns (far hand solved onto the near hand)
  const twist = (d) => {
    const L = d > 0 ? 'N' : 'F', O = d > 0 ? 'F' : 'N';
    return { tilt: -9 * d, sw: .74, ['a' + L + '1']: 46, ['a' + L + '2']: -22, ['a' + O + '1s']: .95,
      $fit: [{ p: 'a' + O + '2', lo: -150, hi: 10, a: 'h' + O, b: 'h' + L }, { p: 'a' + O + '1', lo: -80, hi: 10, a: 'h' + O, b: 'h' + L, dx: 0 }] };
  };
  A.russianTwist = {
    view: 'front', dur: 2.2, anchor: 'hip', legsFront: true,
    base: { tor: 180, ts: .86, lN1: 172, lN1s: .42, lN2: 4, lN2s: .62, lF1: 172, lF1s: .42, lF2: 4, lF2s: .62 },
    frames: [twist(1), twist(-1)]
  };
  A.ozSquat = {
    view: 'front', dur: 1.4, base: STANDF, frames: [
      sqF(18, .62, { lN2: -6, lF2: -6 }), { lift: 22, lN1: -2, lN2: -5, lF1: -2, lF2: -5, aN1: 112, aN2: 120, aF1: 112, aF2: 120 }
    ]
  };
  A.powerCurtsy = {
    view: 'front', dur: 2.6, base: X(STANDF, HIPSF), frames: [
      curtsy('N'), arms(150, 166, X(legs(4, 3), { lift: 18 })), curtsy('F'), arms(150, 166, X(legs(4, 3), { lift: 18 }))
    ]
  };
  A.highKicksJump = {
    view: 'side', dur: 3, anchor: 'hip', frames: [
      {}, { lN1: 84, lN2: 84, fN: 150, aF1: 70, aF2: 80 }, {}, { lN1: 84, lN2: 84, fN: 150, aF1: 70, aF2: 80 },
      arms(160, 172, { lift: 16, lN1: 82, lN2: -6, fF: 40 }),
      {}, { lF1: 84, lF2: 84, fF: 150, aN1: 70, aN2: 80 }, {}, { lF1: 84, lF2: 84, fF: 150, aN1: 70, aN2: 80 },
      arms(160, 172, { lift: 16, lF1: 82, lF2: -6, fN: 40 })
    ]
  };
  A.rocketSquat = {
    view: 'side', dur: 3.4, frames: [
      { $w: .5 }, squat(.35, arms(40, 50, { $w: .25 })), squat(.35, arms(40, 50, { $w: .45 })),
      squat(.7, arms(65, 72, { $w: .25 })), squat(.7, arms(65, 72, { $w: .45 })),
      squat(1.05, arms(86, 90, { $w: .25 })), squat(1.05, arms(86, 90, { $w: .4 })),
      arms(170, 176, { lift: 20, fN: 40, fF: 40, $w: .5 })
    ]
  };
  // pike: hips lift while hands and toes stay put (two coupled fits)
  const pikeFit = [
    { p: 'lN1', lo: -80, hi: 20, a: 'toeN', b: 'hN', link: { lN2: 0, lF1: 0, lF2: 0 } },
    { p: 'tor', lo: 30, hi: 100, a: 'toeN', x: 'f0', rel: 'hands' }
  ];
  A.plankPikeKnee = {
    view: 'side', dur: 3.4, base: PLANK, anchor: 'hands', ground: 'hN', clearFloor: true, frames: [
      { $fit: plankFit() },
      arms(48, 48, { tor: 52, fN: 40, fF: 40, $fit: pikeFit }),
      { $fit: plankFit() },
      { $prev: 1, lN1: 30, lN1s: .5, lN2: -110, lN2s: .75, fN: -100, $w: .5 },
      { lN1: 84, lN2: -66, fN: -60, $fit: plankFit('toeF', 'F') },
      { $prev: 1, lN1: 30, lN1s: .5, lN2: -110, lN2s: .75, fN: -100, $w: .5 }
    ]
  };
  A.buttKickDrop = {
    view: 'side', dur: 2.6, anchor: 'hip', frames: [
      X(RUN, { lN1: -12, lN2: -160, fN: -70, lift: 2 }), X(RUN, { lF1: -12, lF2: -160, fF: -70, lift: 2 }),
      X(RUN, { lN1: -12, lN2: -160, fN: -70, lift: 2 }),
      X(squat(1.15), arms(-4, -4, { $fit: { p: 'tor', lo: 70, hi: 160, a: 'hN', b: 'heelN' } }))
    ]
  };
  const pulse = (s) => [X(HIPS, lunge(s, 1)), X(HIPS, lunge(s, .78))];
  A.pulseLunge = {
    view: 'side', dur: 4.2, anchor: 'hip', frames: [
      ...pulse('N'), ...pulse('N'), X(HIPS, lunge('N', 1)),
      X(HIPS, { lift: 16, lN1: 20, lN2: -20, lF1: 10, lF2: -30 }),
      ...pulse('F'), ...pulse('F'), X(HIPS, lunge('F', 1)),
      X(HIPS, { lift: 16, lF1: 20, lF2: -20, lN1: 10, lN2: -30 })
    ]
  };
  // floor dips: hips low, chest lifted, knees bent; IK keeps planted feet in place
  const DIP = { tor: -126, head: -40, aN1: -14, aN2: -14, aF1: -14, aF2: -14, lN1: 105, lN2: 14, lF1: 105, lF2: 14 };
  const dipDown = { aN1: -64, aN2: 4, aF1: -64, aF2: 4, tor: -120, $ik: { legs: ['N', 'F'], rel: 'hands' } };
  A.tricepDipKick = {
    view: 'side', dur: 3, anchor: 'hands', base: DIP, frames: [
      { $fit: { p: 'tor', lo: -178, hi: -95, a: 'hN', b: 'heelN' }, $w: .4 },
      X(dipDown),
      { lN1: 100, lN2: 100, fN: 160, $ik: { legs: ['F'], rel: 'hands' } },
      X(dipDown),
      { lF1: 100, lF2: 100, fF: 160, $ik: { legs: ['N'], rel: 'hands' } }
    ]
  };
  // forearms -> one hand -> both hands -> push up, then back down leading with the other arm
  const FORE = { aN1: 0, aN2: 90, aF1: 0, aF2: 90 };
  const LOW = s => ({ ['a' + s + '1']: -60, ['a' + s + '2']: 50 });
  const pf = c => ({ p: 'tor', lo: 85, hi: 135, a: c, b: 'toeN', link: legs(-180) });
  A.upDownPlank = {
    view: 'side', dur: 4.2, base: PLANK, anchor: 'feet', frames: [
      X(FORE, { $fit: pf('eN') }),
      X(FORE, LOW('N'), { $fit: pf('hN') }),
      X(LOW('N'), LOW('F'), { $fit: pf('hN') }),
      X(arms(0, 0), { $fit: pf('hN'), $w: 1.2 }),
      X(LOW('N'), LOW('F'), { $fit: pf('hN') }),
      X(FORE, LOW('F'), { $fit: pf('hF') })
    ]
  };
  A.kickSquat = {
    view: 'side', dur: 3.6, frames: [
      { $anc: 'aF' }, { lN1: 82, lN2: 82, fN: 150, aN1: 60, aN2: 70, aF1: 60, aF2: 70, $anc: 'aF' },
      { $anc: 'feet' }, squat(1, arms(86, 90, { $anc: 'feet' })),
      { $anc: 'aN' }, { lF1: 82, lF2: 82, fF: 150, aN1: 60, aN2: 70, aF1: 60, aF2: 70, $anc: 'aN' },
      { $anc: 'feet' }, squat(1, arms(86, 90, { $anc: 'feet' }))
    ]
  };
  A.stutterJacks = {
    view: 'front', dur: 1.9, base: STANDF, frames: [
      {}, arms(50, 56, X(legs(9, 8), { lift: 3 })), arms(105, 110, X(legs(15, 14), { lift: 3 })), arms(165, 172, X(legs(21, 19), { lift: 3 })),
      arms(90, 96, X(legs(11, 10), { lift: 3 }))
    ]
  };
  A.splitJumpSquat = {
    view: 'front', dur: 2, base: STANDF, frames: [
      X(CLASPF), X(CLASPF, legs(12, 11), { lift: 10 }), X(CLASPF, legs(22, 20)), X(CLASPF, legs(15, 14), { lift: 10 }),
      sqF(38, .86, { lN2: 4, lF2: 4 }), X(CLASPF, legs(10, 9), { lift: 10 })
    ]
  };
  A.flyJacks = {
    view: 'front', dur: 1.1, base: STANDF, frames: [
      arms(90, 90, { aN1s: .26, aN2s: .26, aF1s: .26, aF2s: .26 }), arms(90, 90, X(legs(12, 11), { lift: 7, aN1s: .6, aN2s: .6, aF1s: .6, aF2s: .6 })),
      arms(92, 94, X(legs(22, 20))), arms(90, 90, X(legs(12, 11), { lift: 7, aN1s: .6, aN2s: .6, aF1s: .6, aF2s: .6 }))
    ]
  };
  A.plyoSideLunge = {
    view: 'front', dur: 2.6, anchor: 'none', base: STANDF, frames: [
      X(sideLungeF('N'), { hx: 14 }),
      { hx: 0, lift: 6, lF1: 3, lF2: 2, lN1: 14, lN2: 150, lN2s: .82, aN1: 26, aN2: 12, aF1: 30, aF2: 40 },
      X(sideLungeF('F'), { hx: -14 }),
      { hx: 0, lift: 6, lN1: 3, lN2: 2, lF1: 14, lF2: 150, lF2s: .82, aF1: 26, aF2: 12, aN1: 30, aN2: 40 }
    ]
  };
  A.squatJump = {
    view: 'side', dur: 1.5, frames: [squat(1, arms(-40, -30)), arms(168, 175, { lift: 24, fN: 38, fF: 38 })]
  };

  // ======================================================================
  // COOL-DOWN STRETCHES
  // ======================================================================
  const QUADSTR = { lN1: -4, lN2: -166, fN: -120, aN1: -26, aN2: -12, aF1: 82, aF2: 88 };
  A.quadStretch = { view: 'side', dur: 5, anchor: 'aF', frames: breathe(QUADSTR, .015) };
  A.hamstringStretch = { view: 'side', dur: 5, frames: breathe(arms(-6, -8, X(legs(12), { tor: 42, head: 12 })), .015) };
  const HIPFLEX = { tor: 184, lN1: 78, lN2: 0, lF1: -30, lF2: -90, fF: -92, aN1: 28, aN2: 66, aF1: 28, aF2: 66 };
  A.hipFlexorStretch = {
    view: 'side', dur: 5, anchor: 'kF', frames: [
      X(HIPFLEX, { $fit: { p: 'lF1', lo: -70, hi: 10, a: 'kF', b: 'heelN' } }),
      X(HIPFLEX, { tor: 186, lN1: 70, lN2: -8, $fit: { p: 'lF1', lo: -70, hi: 10, a: 'kF', b: 'heelN' } })
    ]
  };
  A.crossBodyShoulder = {
    view: 'front', dur: 5, base: STANDF, frames: breathe({ aN1: -88, aN2: -94, aF1: 22, aF2: -100 }, .015)
  };
  const CHILD = { tor: 80, head: 4, lN1: 74, lN2: -92, lF1: 74, lF2: -92, fN: -94, fF: -94, aN1: 96, aN2: 92, aF1: 96, aF2: 92 };
  const childFit = [
    { p: 'lN1', lo: 30, hi: 110, a: 'kN', b: 'head', link: { lF1: 0 } },
    { p: 'aN1', lo: 60, hi: 140, a: 'hN', b: 'kN', link: { aN2: -4, aF1: 0, aF2: -4 } }
  ];
  A.childsPose = {
    view: 'side', dur: 6, anchor: 'knees', frames: [
      X(CHILD, { $fit: childFit }), X(CHILD, { ts: 1.03, $fit: childFit })
    ]
  };
  A.chestOpener = { view: 'side', dur: 5, frames: breathe({ tor: 184, head: -12, aN1: -34, aN2: -38, aF1: -32, aF2: -36 }, .02) };
  const CALF = { tor: 168, lN1: -20, lN2: -20, fN: 90, lF1: 28, lF2: -4, aN1: 34, aN2: 74, aF1: 34, aF2: 74 };
  A.calfStretch = {
    view: 'side', dur: 5, anchor: 'aF', frames: breathe(X(CALF, { $fit: { p: 'lN1', lo: -50, hi: 0, a: 'heelN', b: 'heelF', link: { lN2: 0 } } }), .015)
  };
  A.kneesToChest = {
    view: 'side', dur: 5, anchor: 'hip', base: { tor: -90, lN1: -152, lN2: 96, lF1: -152, lF2: 96, fN: 150, fF: 150, aN1: 172, aN2: 112, aF1: 172, aF2: 112 },
    frames: [{}, { lN1: -160, lF1: -160, aN1: 168, aF1: 168 }]
  };
  A.supineTwist = {
    view: 'top', dur: 6, base: { tor: -90, aN1: 92, aN2: 92, aF1: 92, aF2: 92, lN1: 62, lN2: -22, lF1: -38, lF2: -96, lN1s: .9, lF1s: .9, lN2s: .85, lF2s: .85 },
    frames: breathe({}, .02)
  };
  A.figureFourHold = A.figureFour;

  // mirrored copies for "second side" steps are made on demand
  function mirrored(id) {
    const key = id + '~R';
    if (A[key]) return A[key];
    const src = A[id];
    const m = X(src, {
      id: key,
      base: src.base ? swap(src.base) : src.base,
      frames: src.frames.map(swap),
      anchor: src.anchor && /[NF]$/.test(src.anchor) ? src.anchor.replace(/N$|F$/, c => (c === 'N' ? 'F' : 'N')) : src.anchor,
      props: src.props && X(src.props, {
        band: src.props.band && src.props.band.map(ch => ch.map(n => n.replace(/N$|F$/, c => (c === 'N' ? 'F' : 'N')))),
        loop: src.props.loop && src.props.loop.map(n => n.replace(/N$|F$/, c => (c === 'N' ? 'F' : 'N')))
      })
    });
    A[key] = m;
    return m;
  }

  for (const k in A) A[k].id = k;
  global.PulseAnims = A;
  global.PulseAnimMirror = mirrored;
})(window);
