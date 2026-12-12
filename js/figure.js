/*
 * PULSE figure rig
 * ----------------
 * A 2D articulated body drawn as shaped, shaded SVG (tapered limbs, contoured
 * torso, hair), driven by keyframed joint angles. Each exercise in poses.js is
 * just a list of keyframes; this file solves contacts, grounds the figure on the
 * mat, keeps planted hands/feet from sliding, and renders every frame.
 *
 * Angle convention (degrees): 0 = pointing straight down, 90 = toward the
 * figure's front (screen right), 180 = straight up, -90 = behind.
 *   Side view : limb angles are absolute ("near" limbs face the viewer).
 *   Front view: N = screen-right limbs, F = screen-left; angles are relative to
 *               the torso, positive = outward. Also used for lying-on-side and
 *               top-down ("back") views.
 */
(function (global) {
  'use strict';

  const D2R = Math.PI / 180;
  const dir = a => [Math.sin(a * D2R), Math.cos(a * D2R)];
  const add = (p, d, s) => [p[0] + d[0] * s, p[1] + d[1] * s];
  const lerp = (a, b, t) => a + (b - a) * t;
  const n1 = v => (Math.round(v * 10) / 10);
  const pt = p => n1(p[0]) + ',' + n1(p[1]);

  // ---------- Bodies ----------
  const BODIES = {
    female: {
      headR: 9.6, neck: 6.5, L: 49, ua: 27, fa: 24, handR: 3.7, th: 41, sh: 40,
      r: { ua: [5.7, 4.2], fa: [4.2, 3.0], th: [11.2, 7.0], kn: 6.5, calf: 7.0, ank: 3.9,
           neck: 3.9, heel: 3.8, toe: 2.9 },
      // side profile: [u along spine 0=hip..1=neck, v perpendicular (front +) ] in units of L
      front: [[1.0, .09], [.9, .15], [.76, .23], [.66, .18], [.5, .13], [.32, .14], [.15, .17], [.02, .16], [-.1, .09], [-.17, .0]],
      back:  [[-.15, -.11], [-.02, -.23], [.12, -.21], [.3, -.13], [.5, -.14], [.7, -.17], [.85, -.18], [1.0, -.09]],
      // front-view half widths (units)
      fw: { neck: 3.9, shoulder: 16.5, arm: 14, armpit: 12.5, chest: 12.8, waist: 11.2, hip: 16.5, thigh: 10.5 },
      hair: 'ponytail', top: 'tank'
    },
    male: {
      headR: 10, neck: 7, L: 53, ua: 29, fa: 26, handR: 4.1, th: 43, sh: 42,
      r: { ua: [7.0, 5.0], fa: [5.2, 3.6], th: [11.4, 7.6], kn: 7.1, calf: 7.9, ank: 4.4,
           neck: 5.0, heel: 4.1, toe: 3.1 },
      front: [[1.0, .1], [.88, .18], [.74, .21], [.62, .17], [.45, .14], [.28, .15], [.12, .15], [.0, .14], [-.1, .08], [-.16, .0]],
      back:  [[-.14, -.1], [-.02, -.18], [.12, -.17], [.32, -.13], [.55, -.15], [.74, -.2], [.88, -.19], [1.0, -.1]],
      fw: { neck: 5, shoulder: 20.5, arm: 18, armpit: 16, chest: 15.5, waist: 13.8, hip: 15, thigh: 10.8 },
      hair: 'short', top: 'tee'
    }
  };

  const BASE = {
    tor: 180, head: 0, aN1: 4, aN2: 8, aF1: -4, aF2: 4, lN1: 0, lN2: 0, lF1: 0, lF2: 0,
    fN: 90, fF: 90, hx: 0, lift: 0, face: 1, curve: 0, ts: 1, sw: 1, shr: 0, tilt: 0,
    aN1s: 1, aN2s: 1, aF1s: 1, aF2s: 1, lN1s: 1, lN2s: 1, lF1s: 1, lF2s: 1
  };
  const NUM_KEYS = Object.keys(BASE);

  // ---------- Geometry helpers ----------
  function capsule(a, b, r1, r2) {
    const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy);
    if (d <= Math.abs(r1 - r2) + 0.05) return circle(r1 >= r2 ? a : b, Math.max(r1, r2));
    const th = Math.atan2(dy, dx), ph = Math.acos((r1 - r2) / d);
    const P = (c, r, ang) => [c[0] + r * Math.cos(ang), c[1] + r * Math.sin(ang)];
    const p1 = P(a, r1, th + ph), p2 = P(b, r2, th + ph), p3 = P(b, r2, th - ph), p4 = P(a, r1, th - ph);
    const lb = 2 * ph > Math.PI ? 1 : 0, la = (2 * Math.PI - 2 * ph) > Math.PI ? 1 : 0;
    return `M${pt(p1)}L${pt(p2)}A${n1(r2)} ${n1(r2)} 0 ${lb} 0 ${pt(p3)}L${pt(p4)}A${n1(r1)} ${n1(r1)} 0 ${la} 0 ${pt(p1)}Z`;
  }
  function circle(c, r) {
    return `M${n1(c[0] - r)},${n1(c[1])}a${n1(r)},${n1(r)} 0 1,0 ${n1(2 * r)},0a${n1(r)},${n1(r)} 0 1,0 ${n1(-2 * r)},0Z`;
  }
  function smoothClosed(pts) {
    const n = pts.length; let d = `M${pt(pts[0])}`;
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += `C${pt(c1)} ${pt(c2)} ${pt(p2)}`;
    }
    return d + 'Z';
  }

  // ---------- Skeleton ----------
  // Returns joint positions + drawing primitives in "raw" space (before grounding).
  function skeleton(p, B, view) {
    const S = {}; const blobs = [];
    const blob = (c, r) => { blobs.push([c[0], c[1], r]); };
    const H = [p.hx, 0];
    const u = dir(p.tor), v = [-u[1], u[0]];
    const L = B.L * p.ts;
    let N = add(H, u, L);
    S.H = H; S.N = N; S.u = u; S.v = v;

    // torso outline
    const spine = (uf, vf) => {
      const bend = p.curve * Math.sin(Math.PI * Math.max(0, Math.min(1, uf))) * 0.26;
      return add(add(H, u, uf * L), v, (vf - bend) * L);
    };
    let torsoPts;
    if (view === 'side') {
      torsoPts = B.front.map(q => spine(q[0], q[1])).concat(B.back.map(q => spine(q[0], q[1])));
      S.Sh = add(spine(.86, -.03), u, p.shr);
    } else {
      // `tilt` bends the upper body sideways at the waist while the pelvis stays put
      const wU = uf => Math.max(0, Math.min(1, (uf - .12) / .5));
      const w = B.fw, sw = p.sw, row = (uf, hw) => {
        const uu = dir(p.tor + p.tilt * wU(uf)), vv = [-uu[1], uu[0]];
        return [add(add(H, uu, uf * L), vv, hw), add(add(H, uu, uf * L), vv, -hw)];
      };
      const uT = dir(p.tor + p.tilt), vT = [-uT[1], uT[0]];
      const rows = [
        [1.0, w.neck], [.97, w.shoulder * .78 * sw], [.9, w.shoulder * sw], [.76, w.armpit * sw], [.62, w.chest],
        [.42, w.waist], [.16, w.hip], [-.04, w.hip - 1], [-.12, w.thigh * .9]
      ];
      const right = rows.map(r => row(r[0], r[1])[0]);
      const left = rows.map(r => row(r[0], r[1])[1]).reverse();
      torsoPts = right.concat([add(H, u, -.16 * L)], left);
      S.ShR = add(add(H, uT, .88 * L + p.shr), vT, w.arm * sw);
      S.ShL = add(add(H, uT, .88 * L + p.shr), vT, -w.arm * sw);
      S.N = N = add(H, uT, L); S.u = dir(p.tor + p.tilt * .5); S.v = [-S.u[1], S.u[0]];
      S.HipR = add(H, v, w.hip - B.r.th[0] * .55);
      S.HipL = add(H, v, -(w.hip - B.r.th[0] * .55));
    }
    torsoPts.forEach(q => blob(q, 0));
    S.torso = torsoPts;

    // neck + head
    const dh = dir(p.tor + p.head + (view === 'side' ? 0 : p.tilt));
    const C = add(N, dh, B.neck + B.headR * .78);
    S.C = C; S.dh = dh; S.hf = [-dh[1], dh[0]];
    blob(C, B.headR);

    // limbs
    const ang = (key, side) => {
      if (view === 'side') return p[key];
      const rel = side === 'N' ? p[key] : -p[key];
      return (p.tor - 180) + (key[0] === 'a' ? p.tilt : 0) + rel;
    };
    const R = B.r;
    for (const s of ['N', 'F']) {
      // arm
      const sh = view === 'side' ? S.Sh : (s === 'N' ? S.ShR : S.ShL);
      const E = add(sh, dir(ang('a' + s + '1', s)), B.ua * p['a' + s + '1s']);
      const W = add(E, dir(ang('a' + s + '2', s)), B.fa * p['a' + s + '2s']);
      const Hd = add(W, dir(ang('a' + s + '2', s)), B.handR * .9 * p['a' + s + '2s']);
      S['sh' + s] = sh; S['e' + s] = E; S['w' + s] = W; S['h' + s] = Hd;
      blob(E, R.ua[1]); blob(Hd, B.handR);
      // leg
      const hip = view === 'side' ? H : (s === 'N' ? S.HipR : S.HipL);
      const K = add(hip, dir(ang('l' + s + '1', s)), B.th * p['l' + s + '1s']);
      const shinDir = dir(ang('l' + s + '2', s));
      const A = add(K, shinDir, B.sh * p['l' + s + '2s']);
      S['hip' + s] = hip; S['k' + s] = K; S['a' + s] = A; S['sd' + s] = shinDir;
      let heel, toe;
      if (view === 'side') {
        const fd = dir(p['f' + s]);
        heel = add(A, fd, -2.5); toe = add(A, fd, 11.5);
      } else {
        const out = s === 'N' ? 1 : -1;
        const fdir = [shinDir[0] * .35 + (-shinDir[1]) * out * .0, shinDir[1] * .35];
        heel = add(A, shinDir, 1.5);
        // shoe seen from the front: short wedge pointing slightly outward
        const perp = [-shinDir[1] * out, shinDir[0] * out];
        toe = add(add(A, shinDir, 3), perp, -4.5);
        void fdir;
      }
      S['heel' + s] = heel; S['toe' + s] = toe;
      blob(K, R.kn); blob(A, R.ank); blob(heel, R.heel); blob(toe, R.toe);
    }
    blob(H, R.th[0] * .9);
    S.blobs = blobs;
    return S;
  }

  // contact points (x, bottom-y) used by fitting and anchoring
  function contact(S, B, name) {
    const R = B.r;
    const y = (p, r) => p[1] + r;
    switch (name) {
      case 'hN': return [S.hN[0], y(S.hN, B.handR)];
      case 'hF': return [S.hF[0], y(S.hF, B.handR)];
      case 'eN': return [S.eN[0], y(S.eN, R.ua[1])];
      case 'eF': return [S.eF[0], y(S.eF, R.ua[1])];
      case 'kN': return [S.kN[0], y(S.kN, R.kn)];
      case 'kF': return [S.kF[0], y(S.kF, R.kn)];
      case 'toeN': return [S.toeN[0], y(S.toeN, R.toe)];
      case 'toeF': return [S.toeF[0], y(S.toeF, R.toe)];
      case 'heelN': return [S.heelN[0], y(S.heelN, R.heel)];
      case 'heelF': return [S.heelF[0], y(S.heelF, R.heel)];
      case 'footN': return S.toeN[1] + R.toe > S.heelN[1] + R.heel ? contact(S, B, 'toeN') : contact(S, B, 'heelN');
      case 'footF': return S.toeF[1] + R.toe > S.heelF[1] + R.heel ? contact(S, B, 'toeF') : contact(S, B, 'heelF');
      case 'butt': { let m = -1e9, x = 0; S.torso.slice(Math.floor(S.torso.length * .7)).concat(S.torso.slice(0, 3)).forEach(q => { if (q[1] > m) { m = q[1]; x = q[0]; } }); return [x, m]; }
      case 'back': { let m = -1e9, x = 0; S.torso.forEach(q => { if (q[1] > m) { m = q[1]; x = q[0]; } }); return [x, m]; }
      case 'head': return [S.C[0], S.C[1] + B.headR];
      case 'hip': return [S.H[0], S.H[1]];
      case 'sh': return [S.Sh ? S.Sh[0] : S.N[0], 0];
      case 'chest': return [S.N[0], S.N[1]];
      case 'hNx': return [S.hN[0] + B.handR, 0];
      default: throw new Error('contact ' + name);
    }
  }
  function anchorX(S, name) {
    switch (name) {
      case 'feet': return (S.aN[0] + S.aF[0]) / 2;
      case 'aN': return S.aN[0];
      case 'aF': return S.aF[0];
      case 'hands': return (S.hN[0] + S.hF[0]) / 2;
      case 'hN': return S.hN[0];
      case 'hF': return S.hF[0];
      case 'kN': return S.kN[0];
      case 'kF': return S.kF[0];
      case 'knees': return (S.kN[0] + S.kF[0]) / 2;
      case 'hip': return S.H[0];
      case 'sh': return S.Sh ? S.Sh[0] : S.N[0];
      default: return null; // 'none'
    }
  }

  // ---------- Animation compilation ----------
  function fullPose(base, f) {
    const p = Object.assign({}, BASE, base || {});
    for (const k in f) if (k[0] !== '$') p[k] = f[k];
    return p;
  }
  // S0 = skeleton of the animation's first frame, for fits that keep a point where it started
  function applyFit(p, fit, B, view, S0) {
    const fits = Array.isArray(fit) ? fit : [fit];
    // coupled constraints converge after a few passes
    for (let pass = 0; pass < (fits.length > 1 ? 6 : 1); pass++) for (const F of fits) {
      const set = x => {
        p[F.p] = x;
        if (F.link) for (const k in F.link) p[k] = x + F.link[k];
      };
      const err = x => {
        set(x);
        const S = skeleton(p, B, view);
        if (F.dx !== undefined) return contact(S, B, F.a)[0] - contact(S, B, F.b)[0] - F.dx; // horizontal match between two points
        if (F.x !== undefined) {
          const rel = F.rel || 'feet';
          const target = F.x === 'f0' ? contact(S0, B, F.a)[0] - anchorX(S0, rel) : F.x;
          return contact(S, B, F.a)[0] - anchorX(S, rel) - target;
        }
        return contact(S, B, F.a)[1] - contact(S, B, F.b)[1];
      }
      let lo = F.lo, hi = F.hi, elo = err(lo), ehi = err(hi);
      if (elo * ehi > 0) { set(Math.abs(elo) < Math.abs(ehi) ? lo : hi); continue; }
      for (let i = 0; i < 40; i++) {
        const mid = (lo + hi) / 2, em = err(mid);
        if (em * elo <= 0) { hi = mid; } else { lo = mid; elo = em; }
      }
      set((lo + hi) / 2);
    }
    return p;
  }

  // Two-bone leg IK: keep each listed ankle where it was in frame 0, measured from an anchor point
  // ($ik: { legs: ['N','F'], rel: 'sh' | 'hands' | 'hip' }). The knee bends toward the front/up.
  function anchorPt(S, rel) {
    if (rel === 'sh') return S.Sh || S.N;
    if (rel === 'hands') return [(S.hN[0] + S.hF[0]) / 2, (S.hN[1] + S.hF[1]) / 2];
    return S.H;
  }
  function applyIK(p, ik, B, view, S0) {
    const S = skeleton(p, B, view), a0 = anchorPt(S0, ik.rel), a1 = anchorPt(S, ik.rel);
    for (const s of ik.legs) {
      const T = [S0['a' + s][0] - a0[0] + a1[0], S0['a' + s][1] - a0[1] + a1[1]];
      const H = S['hip' + s], th = B.th, sh = B.sh;
      let dx = T[0] - H[0], dy = T[1] - H[1], d = Math.hypot(dx, dy);
      d = Math.min(d, th + sh - .01);
      const base = Math.atan2(dx, dy) / D2R;
      const alpha = Math.acos(Math.max(-1, Math.min(1, (th * th + d * d - sh * sh) / (2 * th * d)))) / D2R;
      const t = base + (ik.bend || 1) * alpha;
      const K = add(H, dir(t), th);
      p['l' + s + '1'] = t; p['l' + s + '2'] = Math.atan2(T[0] - K[0], T[1] - K[1]) / D2R;
      p['l' + s + '1s'] = 1; p['l' + s + '2s'] = 1;
    }
  }

  const cache = new Map();
  function compile(anim, bodyName) {
    const key = anim.id + ':' + bodyName + ':' + (anim._mirror ? 1 : 0);
    if (cache.has(key)) return cache.get(key);
    const B = BODIES[bodyName], view = anim.view || 'side';
    let S0 = null, prev = null;
    const frames = anim.frames.map(f => {
      // $prev: start from the previous solved frame (keeps solved angles like the torso)
      const p = f.$prev && prev ? Object.assign({}, prev, Object.fromEntries(Object.entries(f).filter(e => e[0][0] !== '$'))) : fullPose(anim.base, f);
      if (f.$fit) applyFit(p, f.$fit, B, view, S0);
      if (f.$ik && S0) applyIK(p, f.$ik, B, view, S0);
      if (!S0) S0 = skeleton(p, B, view);
      prev = p;
      return { p, w: f.$w || 1, anc: f.$anc || anim.anchor || 'feet', ease: f.$ease || anim.ease || 'io' };
    });
    // anchor offsets
    const offs = [0];
    for (let i = 0; i < frames.length; i++) {
      const a = frames[i], b = frames[(i + 1) % frames.length];
      const Sa = skeleton(a.p, B, view), Sb = skeleton(b.p, B, view);
      const xa = anchorX(Sa, a.anc), xb = anchorX(Sb, a.anc);
      offs.push(offs[i] + (xa === null ? 0 : xa - xb));
    }
    const total = frames.reduce((s, f) => s + f.w, 0);
    const C = { anim, B, view, frames, offs, total, closeErr: offs[frames.length] };
    // bbox across the cycle for framing
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (let i = 0; i < 48; i++) {
      const fr = evaluate(C, i / 48);
      for (const b of fr.S.blobs) {
        const x = b[0] + fr.dx, y = b[1] + fr.dy;
        minX = Math.min(minX, x - b[2]); maxX = Math.max(maxX, x + b[2]);
        minY = Math.min(minY, y - b[2]); maxY = Math.max(maxY, y + b[2]);
      }
      if (anim.props && anim.props.wall !== undefined) { maxX = Math.max(maxX, anim.props.wall + anchorX(fr.S, 'feet') + fr.dx + 8); }
    }
    C.bbox = { minX, maxX, minY, maxY };
    cache.set(key, C);
    return C;
  }

  const ease = {
    io: t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2,
    lin: t => t,
    sine: t => -(Math.cos(Math.PI * t) - 1) / 2
  };

  function evaluate(C, phase) {
    const { frames, B, view } = C;
    phase = ((phase % 1) + 1) % 1;
    let t = phase * C.total, i = 0;
    while (i < frames.length - 1 && t > frames[i].w) { t -= frames[i].w; i++; }
    const a = frames[i], b = frames[(i + 1) % frames.length];
    const s = ease[a.ease](Math.min(1, t / a.w));
    const p = {};
    for (const k of NUM_KEYS) p[k] = lerp(a.p[k], b.p[k], s);
    let S = skeleton(p, B, view);
    // clearFloor: a swinging leg that would cut through the mat is foreshortened (knee swings out
    // to the side) just enough to clear it. The floor is the ground contact (e.g. the hands).
    if (C.anim.clearFloor && C.anim.ground) {
      const floorY = () => Math.max(...[].concat(C.anim.ground).map(g => contact(S, B, g)[1]));
      const low = (S, s) => Math.max(S['k' + s][1] + B.r.kn, S['a' + s][1] + B.r.ank, S['toe' + s][1] + B.r.toe, S['heel' + s][1] + B.r.heel);
      for (const s of ['N', 'F']) {
        const f0 = floorY();
        if (low(S, s) <= f0 + 1) continue;
        const s1 = p['l' + s + '1s'], s2 = p['l' + s + '2s'];
        let lo = .3, hi = 1;
        for (let it = 0; it < 18; it++) {
          const k = (lo + hi) / 2;
          p['l' + s + '1s'] = s1 * k; p['l' + s + '2s'] = s2 * k;
          S = skeleton(p, B, view);
          if (low(S, s) > floorY() + 1) hi = k; else lo = k;
        }
        p['l' + s + '1s'] = s1 * lo; p['l' + s + '2s'] = s2 * lo;
        S = skeleton(p, B, view);
      }
    }
    // horizontal anchor
    const Sa = skeleton(a.p, B, view);
    const xa = anchorX(Sa, a.anc), xc = anchorX(S, a.anc);
    let dx = C.offs[i] + (xa === null ? 0 : xa - xc);
    // spread loop-closure drift across the cycle
    dx -= C.closeErr * phase;
    const dx0 = dx;
    // vertical: rest the lowest point on the floor (y = 0), then lift
    let dy = 0;
    if (view !== 'top') {
      let m = -1e9;
      if (C.anim.ground) for (const g of [].concat(C.anim.ground)) m = Math.max(m, contact(S, B, g)[1]); // e.g. keep the hands on the mat
      else for (const bl of S.blobs) m = Math.max(m, bl[1] + bl[2]);
      dy = -m - p.lift;
    }
    return { p, S, dx, dy, dx0 };
  }

  // ---------- Rendering ----------
  const PALETTE = {
    skin: '#E9B595', skinFar: '#CB9473',
    skinM: '#D59E78', skinMFar: '#B88360',
    pants: '#4B1E31', pantsFar: '#341424',
    shoe: '#F1E4EA', shoeFar: '#CDBAC4', sole: '#EE6442',
    hair: '#3A231F', hairM: '#2A1E1A', tie: '#EE6442',
    band: '#F2A541', bandShade: '#D9852A',
    mat: '#8B2A35', wall: '#C9B8C1'
  };
  let uid = 0;
  const SVGNS = 'http://www.w3.org/2000/svg';

  class Figure {
    constructor(container, opts = {}) {
      this.id = 'fg' + (++uid);
      this.el = container;
      this.body = opts.body || 'female';
      this.static = !!opts.static;
      this.aspect = opts.aspect || 1.2;
      const svg = document.createElementNS(SVGNS, 'svg');
      svg.setAttribute('class', 'figure-svg');
      svg.setAttribute('role', 'img');
      svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
      svg.innerHTML = `
        <defs>
          <linearGradient id="${this.id}top" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#F0479E"/><stop offset="1" stop-color="#EE6442"/>
          </linearGradient>
          <linearGradient id="${this.id}pants" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#5A2439"/><stop offset="1" stop-color="#43192B"/>
          </linearGradient>
          <radialGradient id="${this.id}shadow"><stop offset="0" stop-color="#3b0f24" stop-opacity=".28"/><stop offset="1" stop-color="#3b0f24" stop-opacity="0"/></radialGradient>
          <clipPath id="${this.id}clip"><path/></clipPath>
        </defs>
        <g class="fg-env"></g>
        <ellipse class="fg-shadow" fill="url(#${this.id}shadow)"/>
        <g class="fg-body"></g>
        <g class="fg-front"></g>`;
      container.innerHTML = '';
      container.appendChild(svg);
      this.svg = svg;
      this.env = svg.querySelector('.fg-env');
      this.bodyG = svg.querySelector('.fg-body');
      this.frontG = svg.querySelector('.fg-front');
      this.shadow = svg.querySelector('.fg-shadow');
      this.clip = svg.querySelector(`#${this.id}clip path`);
      this.layers = {};
      this.t0 = performance.now();
      this.running = false;
      this.speed = 1;
    }
    layer(name, fill, extra) {
      if (!this.layers[name]) {
        const el = document.createElementNS(SVGNS, 'path');
        el.setAttribute('fill', fill);
        if (extra) for (const k in extra) el.setAttribute(k, extra[k]);
        this.layers[name] = el;
      }
      return this.layers[name];
    }
    setBody(b) { if (b !== this.body) { this.body = b; if (this.anim) this.play(this.anim, this.mirror, true); } }
    play(anim, mirror, keepTime) {
      if (!anim) return;
      this.anim = anim; this.mirror = !!mirror;
      this.C = compile(anim, this.body);
      if (!keepTime) this.t0 = performance.now();
      this.buildScene();
      this.renderAt(this.static ? (anim.thumb !== undefined ? anim.thumb : .5) : 0);
      if (!this.static) this.start();
    }
    start() {
      if (this.running) return; this.running = true;
      const tick = now => {
        if (!this.running) return;
        if (!this.el.isConnected) { this.running = false; return; }
        const ph = ((now - this.t0) / 1000) / (this.C.anim.dur || 2) * this.speed;
        this.renderAt(ph);
        this.raf = requestAnimationFrame(tick);
      };
      this.raf = requestAnimationFrame(tick);
    }
    stop() { this.running = false; cancelAnimationFrame(this.raf); }
    buildScene() {
      const C = this.C, bb = C.bbox, a = C.anim, top = C.view === 'top';
      // frame the figure: fixed minimum scale so figures stay consistent in size
      const pad = 14;
      // match the container's real shape when it has one, so the floor sits at the bottom
      const cw = this.el.clientWidth, ch = this.el.clientHeight;
      const aspect = cw > 20 && ch > 20 ? Math.min(2.4, Math.max(.75, cw / ch)) : this.aspect;
      let w = Math.max(bb.maxX - bb.minX + pad * 2, 170), h = Math.max(bb.maxY - bb.minY + pad * 2, 150);
      if (w / h < aspect) w = h * aspect; else h = w / aspect;
      const cx = (bb.minX + bb.maxX) / 2;
      const y0 = top ? (bb.minY + bb.maxY) / 2 + h / 2 : 10 + 0;
      this.vb = [cx - w / 2, y0 - h, w, h];
      this.cx = cx;
      this.svg.setAttribute('viewBox', this.vb.map(n1).join(' '));
      // environment
      const env = [];
      const matW = Math.min(w * .92, 210);
      if (top) {
        env.push(`<rect x="${n1(cx - (bb.maxX - bb.minX) / 2 - 12)}" y="${n1((bb.minY + bb.maxY) / 2 - 34)}" width="${n1(bb.maxX - bb.minX + 24)}" height="68" rx="8" fill="${PALETTE.mat}" opacity=".16"/>`);
      } else {
        env.push(`<rect x="${n1(cx - w / 2 - 20)}" y="0" width="${n1(w + 40)}" height="40" fill="${PALETTE.mat}" opacity=".06"/>`);
        env.push(`<rect x="${n1(cx - matW / 2)}" y="-.5" width="${n1(matW)}" height="4" rx="2" fill="${PALETTE.mat}" opacity=".3"/>`);
      }
      if (a.props && a.props.wall !== undefined) {
        this.wallX = a.props.wall;
        env.push(`<rect class="fg-wall" x="0" y="-200" width="14" height="200" fill="${PALETTE.wall}" opacity=".7"/>`);
      } else this.wallX = undefined;
      this.env.innerHTML = env.join('');
      this.wallEl = this.env.querySelector('.fg-wall');
      // layers
      const B = BODIES[this.body], female = this.body === 'female';
      const skin = female ? PALETTE.skin : PALETTE.skinM, skinFar = female ? PALETTE.skinFar : PALETTE.skinMFar;
      const hair = female ? PALETTE.hair : PALETTE.hairM;
      this.layers = {};
      const L = this.layer.bind(this);
      const side = C.view === 'side';
      const order = side ? [
        L('farArm', skinFar), L('farLeg', PALETTE.pantsFar), L('farShoe', PALETTE.shoeFar), L('farSole', PALETTE.sole, { opacity: .55 }),
        L('tail', hair), L('torso', `url(#${this.id}pants)`), L('top', `url(#${this.id}top)`, { 'clip-path': `url(#${this.id}clip)` }),
        L('neck', skin), L('hair', hair), L('face', skin), L('tie', PALETTE.tie),
        L('nearLeg', PALETTE.pants), L('nearShoe', PALETTE.shoe), L('nearSole', PALETTE.sole, { opacity: .7 }),
        L('bandFar', 'none', { stroke: PALETTE.bandShade, 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
        L('nearArm', skin), L('sleeve', `url(#${this.id}top)`),
        L('band', 'none', { stroke: PALETTE.band, 'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })
      ] : (() => {
        // legsFront: knees come toward the camera (e.g. seated V), so draw legs over the torso
        const legs = [L('farLeg', PALETTE.pantsFar), L('farShoe', PALETTE.shoe), L('farSole', PALETTE.sole, { opacity: .6 }),
          L('nearLeg', PALETTE.pants), L('nearShoe', PALETTE.shoe), L('nearSole', PALETTE.sole, { opacity: .6 })];
        const body = [L('tail', hair), L('torso', `url(#${this.id}pants)`), L('top', `url(#${this.id}top)`, { 'clip-path': `url(#${this.id}clip)` }),
          L('neck', skin), L('hair', hair), L('face', skin), L('tie', PALETTE.tie)];
        return a.legsFront ? body.concat(legs) : legs.concat(body);
      })().concat([
        L('bandFar', 'none', { stroke: PALETTE.bandShade, 'stroke-width': 2.4, 'stroke-linecap': 'round' }),
        L('farArm', skin), L('nearArm', skin), L('sleeve', `url(#${this.id}top)`),
        L('band', 'none', { stroke: PALETTE.band, 'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })
      ]);
      this.bodyG.replaceChildren(...order);
      this.B = B;
    }
    renderAt(phase) {
      const C = this.C, B = this.B, side = C.view === 'side', female = this.body === 'female';
      const fr = evaluate(C, phase);
      let { S, p } = fr;
      // mirror (second side) by swapping near/far roles is handled in poses; here mirror = horizontal flip
      const T = q => [q[0] + fr.dx, q[1] + fr.dy];
      const tr = q => T(q);
      const R = B.r, Ls = this.layers;
      const arm = s => {
        const sh = tr(S['sh' + s]), E = tr(S['e' + s]), W = tr(S['w' + s]), Hd = tr(S['h' + s]);
        return capsule(sh, E, R.ua[0], R.ua[1]) + capsule(E, W, R.fa[0], R.fa[1]) + circle(Hd, B.handR);
      };
      const leg = s => {
        const hip = tr(S['hip' + s]), K = tr(S['k' + s]), A = tr(S['a' + s]);
        const calf = [K[0] + (A[0] - K[0]) * .3, K[1] + (A[1] - K[1]) * .3];
        return capsule(hip, K, R.th[0], R.kn) + capsule(K, calf, R.kn, R.calf) + capsule(calf, A, R.calf, R.ank);
      };
      const shoe = s => {
        const A = tr(S['a' + s]), he = tr(S['heel' + s]), to = tr(S['toe' + s]);
        return capsule(he, to, R.heel, R.toe) + (side ? capsule(A, he, R.ank, R.heel - .2) : capsule(A, to, R.ank, R.toe));
      };
      const sole = s => {
        const he = tr(S['heel' + s]), to = tr(S['toe' + s]);
        const d = [to[0] - he[0], to[1] - he[1]], l = Math.hypot(d[0], d[1]) || 1;
        // sole stripe on the underside of the shoe (perpendicular, toward "down" of the foot)
        let nx = -d[1] / l, ny = d[0] / l; if (side && ny < 0 && p.face > 0) { nx = -nx; ny = -ny; }
        const off = (R.heel + R.toe) / 2 * .75;
        return capsule([he[0] + nx * off, he[1] + ny * off], [to[0] + nx * off * .8, to[1] + ny * off * .8], 1.1, .9);
      };
      Ls.farArm.setAttribute('d', arm('F'));
      Ls.nearArm.setAttribute('d', arm('N'));
      Ls.farLeg.setAttribute('d', leg('F'));
      Ls.nearLeg.setAttribute('d', leg('N'));
      Ls.farShoe.setAttribute('d', shoe('F'));
      Ls.nearShoe.setAttribute('d', shoe('N'));
      Ls.farSole.setAttribute('d', side ? sole('F') : '');
      Ls.nearSole.setAttribute('d', side ? sole('N') : '');
      Ls.torso.setAttribute('d', smoothClosed(S.torso.map(tr)));
      Ls.top.setAttribute('d', smoothClosed(S.torso.map(tr)));
      // clip for the top garment: everything above ~40% up the spine
      {
        const H = tr(S.H), u = S.u, v = S.v, Lt = B.L * p.ts, cut = female ? .43 : .36;
        const c = add(H, u, cut * Lt), far = add(H, u, 2.2 * Lt);
        const q = [add(c, v, 60), add(far, v, 60), add(far, v, -60), add(c, v, -60)];
        this.clip.setAttribute('d', `M${q.map(pt).join('L')}Z`);
      }
      // neck + head
      const N = tr(S.N), Cc = tr(S.C), dh = S.dh, hf = S.hf, hr = B.headR;
      Ls.neck.setAttribute('d', capsule(add(N, dh, -2), add(N, dh, B.neck + 2), R.neck, R.neck * .95));
      const back = C.view === 'top' && C.anim.prone;
      if (side) {
        const faceC = add(add(Cc, hf, hr * .17), dh, -hr * .1);
        Ls.hair.setAttribute('d', circle(add(Cc, hf, -hr * .04), hr * 1.03));
        const nose = add(add(Cc, hf, hr * .93), dh, -hr * .08);
        const ear = add(add(Cc, hf, -hr * .08), dh, -hr * .05);
        Ls.face.setAttribute('d', circle(faceC, hr * .84) + circle(nose, hr * .14) + circle(ear, hr * .2));
        if (female) {
          const P = add(add(Cc, hf, -hr * .86), dh, hr * .42);
          let g = [-hf[0] * .55, -hf[1] * .55 + .9]; const gl = Math.hypot(g[0], g[1]); g = [g[0] / gl, g[1] / gl];
          let tip = add(P, g, hr * 1.75);
          if (tip[1] > -2) { const sx = Math.sign(-hf[0]) || 1; tip = [P[0] + sx * hr * 1.7, Math.min(P[1] + 2, -2)]; g = [(tip[0] - P[0]) / (hr * 1.75), (tip[1] - P[1]) / (hr * 1.75)]; }
          Ls.tail.setAttribute('d', capsule(P, add(P, g, hr * .7), hr * .42, hr * .36) + capsule(add(P, g, hr * .7), tip, hr * .36, hr * .14));
          Ls.tie.setAttribute('d', circle(add(P, g, hr * .12), hr * .2));
        } else {
          Ls.tail.setAttribute('d', ''); Ls.tie.setAttribute('d', '');
        }
      } else {
        const v = [-dh[1], dh[0]];
        if (back) {
          Ls.hair.setAttribute('d', circle(Cc, hr * 1.03));
          Ls.face.setAttribute('d', circle(add(Cc, v, hr * .98), hr * .2) + circle(add(Cc, v, -hr * .98), hr * .2));
          Ls.tail.setAttribute('d', female ? capsule(add(Cc, dh, hr * .3), add(Cc, dh, hr * 1.6), hr * .38, hr * .16) : '');
          Ls.tie.setAttribute('d', female ? circle(add(Cc, dh, hr * .55), hr * .2) : '');
        } else {
          Ls.hair.setAttribute('d', circle(add(Cc, dh, hr * .04), hr * 1.04));
          Ls.face.setAttribute('d', circle(add(Cc, dh, -hr * .13), hr * .86) + circle(add(add(Cc, v, hr * .9), dh, -hr * .1), hr * .2) + circle(add(add(Cc, v, -hr * .9), dh, -hr * .1), hr * .2));
          Ls.tail.setAttribute('d', female ? capsule(add(add(Cc, v, hr * .78), dh, -hr * .1), add(add(Cc, v, hr * .72), dh, -hr * 1.05), hr * .36, hr * .28) +
            capsule(add(add(Cc, v, -hr * .78), dh, -hr * .1), add(add(Cc, v, -hr * .72), dh, -hr * 1.05), hr * .36, hr * .28) : '');
          Ls.tie.setAttribute('d', '');
        }
      }
      // tee sleeves (male)
      if (!female) {
        const sl = s => { const sh = tr(S['sh' + s]), E = tr(S['e' + s]); const m = [sh[0] + (E[0] - sh[0]) * .36, sh[1] + (E[1] - sh[1]) * .36]; return capsule(sh, m, R.ua[0] + .6, R.ua[0] * .85 + .5); };
        Ls.sleeve.setAttribute('d', sl('N') + (side ? '' : sl('F')));
      } else Ls.sleeve.setAttribute('d', '');
      // bands
      const props = C.anim.props || {};
      let bd = '', bdFar = '';
      if (props.band) {
        for (const chain of props.band) {
          const pts = chain.map(nm => tr(this.bandPoint(S, nm, p)));
          const d = 'M' + pts.map(pt).join('L');
          if (chain.some(nm => /F$/.test(nm)) && side && !chain.some(nm => /N$/.test(nm))) bdFar += d; else bd += d;
        }
      }
      if (props.loop) {
        for (const nm of props.loop) {
          // a band loop around a limb near the knee: short strap across the leg
          const s = nm.slice(-1), K = tr(S['k' + s]), Hp = tr(S['hip' + s]);
          const c = [K[0] + (Hp[0] - K[0]) * .18, K[1] + (Hp[1] - K[1]) * .18];
          const d = [Hp[0] - K[0], Hp[1] - K[1]], l = Math.hypot(d[0], d[1]) || 1, nrm = [-d[1] / l, d[0] / l];
          const r = R.kn + 1.6;
          bd += `M${pt(add(c, nrm, r))}L${pt(add(c, nrm, -r))}`;
        }
      }
      if (props.loopBoth) {
        // one loop band around both thighs, just above the knees: a strap on each leg joined at the edges
        const strap = s => {
          const K = tr(S['k' + s]), Hp = tr(S['hip' + s]);
          const c = [K[0] + (Hp[0] - K[0]) * .2, K[1] + (Hp[1] - K[1]) * .2];
          const d = [Hp[0] - K[0], Hp[1] - K[1]], l = Math.hypot(d[0], d[1]) || 1, nrm = [-d[1] / l, d[0] / l];
          return [add(c, nrm, R.kn + 1.4), add(c, nrm, -(R.kn + 1.4))];
        };
        const [a1, a2] = strap('N'), [b1, b2] = strap('F');
        // order the far strap's ends so the outline doesn't cross itself
        const swapB = Math.hypot(a1[0] - b1[0], a1[1] - b1[1]) > Math.hypot(a1[0] - b2[0], a1[1] - b2[1]);
        const [c1, c2] = swapB ? [b2, b1] : [b1, b2];
        bd += `M${pt(a2)}L${pt(a1)}L${pt(c1)}L${pt(c2)}Z`;
      }
      Ls.band.setAttribute('d', bd);
      Ls.bandFar.setAttribute('d', bdFar);
      // wall
      if (this.wallEl) this.wallEl.setAttribute('x', n1(this.wallX + anchorX(S, 'feet') + fr.dx));
      // facing flip (turn-around) around the hip
      const hx = n1(S.H[0] + fr.dx);
      const f = p.face * (this.mirror ? -1 : 1);
      if (Math.abs(f - 1) > 1e-3) {
        const cx = this.mirror ? this.cx : hx;
        this.bodyG.setAttribute('transform', `translate(${n1(cx)} 0) scale(${f.toFixed(3)} 1) translate(${n1(-cx)} 0)`);
      } else this.bodyG.removeAttribute('transform');
      // shadow
      if (C.view !== 'top') {
        let mn = 1e9, mx = -1e9; for (const b of S.blobs) { mn = Math.min(mn, b[0] - b[2]); mx = Math.max(mx, b[0] + b[2]); }
        const air = Math.max(0, p.lift);
        this.shadow.setAttribute('cx', n1((mn + mx) / 2 + fr.dx));
        this.shadow.setAttribute('cy', '1');
        this.shadow.setAttribute('rx', n1((mx - mn) / 2 + 10 - air * .3));
        this.shadow.setAttribute('ry', n1(4.5 - air * .06));
      } else this.shadow.setAttribute('rx', 0);
    }
    bandPoint(S, nm, p) {
      const B = this.B;
      switch (nm) {
        case 'hN': return S.hN; case 'hF': return S.hF;
        case 'fN': return [(S.heelN[0] + S.toeN[0]) / 2, Math.max(S.heelN[1], S.toeN[1]) + 1];
        case 'fF': return [(S.heelF[0] + S.toeF[0]) / 2, Math.max(S.heelF[1], S.toeF[1]) + 1];
        case 'kN': return S.kN; case 'kF': return S.kF;
        case 'back': return add(S.Sh || S.N, S.v, -B.L * .2);
        case 'backN': return add(add(S.Sh || S.N, S.v, -B.L * .18), [0, 0], 0);
        default: return S.H;
      }
    }
  }

  global.PulseFigure = { Figure, BODIES, compile, evaluate, BASE };
})(window);
