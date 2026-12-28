/* PULSE Supervised Trainer (laptop side): camera -> MediaPipe Pose -> PulseMotion -> feedback.
   Phase 1 runs on its own; pairing with the phone comes next.
   ?sim=squat (or gluteBridge, bicepCurl, reverseLunge) drives everything from the animated
   figure instead of the camera, for testing without a person in front of the laptop. */
const M = window.PulseMotion;
const MP_VERSION = '0.10.21';
const MP_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}`;
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task';

const $ = s => document.querySelector(s);
const video = $('#video'), canvas = $('#overlay'), ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SIM = params.get('sim');
// ?timer=1 (testing): drive frames from a timer and keep a log of spoken lines in window.__said
const TEST = !!params.get('timer');
const raf = TEST ? (cb => setTimeout(() => cb(performance.now()), 33)) : cb => requestAnimationFrame(cb);

const store = (() => { try { return JSON.parse(localStorage.getItem('pulse.trainer')) || {}; } catch (e) { return {}; } })();
const st = { ex: store.ex || SIM || 'squat', target: store.target || 12, voice: store.voice !== false, skel: store.skel !== false };
const persist = () => { try { localStorage.setItem('pulse.trainer', JSON.stringify(st)); } catch (e) { /* ignore */ } };

let tracker = new M.Tracker(st.ex), landmarker = null, running = false, lastVideoT = -1;
let reps = [], lastLm = null, fps = 0, fpsT = performance.now(), fpsN = 0, setDone = false;

// ---------------------------------------------------------------- voice
// Every line carries an id so recorded clips (ElevenLabs) can replace text-to-speech later.
const NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
const voice = {
  v: null,
  pick() {
    if (this.v || !('speechSynthesis' in window)) return this.v;
    const vs = speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang));
    this.v = vs.find(v => /premium|enhanced/i.test(v.name)) || vs.find(v => /samantha|ava|allison|serena|karen|google us english/i.test(v.name)) || vs[0] || null;
    return this.v;
  },
  say(lines, urgent) {
    if (!st.voice || !('speechSynthesis' in window)) return;
    const text = lines.map(l => l.text).join('. ');
    if (TEST) { (window.__said = window.__said || []).push(lines.map(l => l.id).join('+') + ' | ' + text); return; }
    try {
      if (urgent || speechSynthesis.speaking) speechSynthesis.cancel(); // real-time: newest line wins
      const u = new SpeechSynthesisUtterance(text); const v = this.pick(); if (v) u.voice = v; u.rate = 1.08;
      speechSynthesis.speak(u);
    } catch (e) { /* ignore */ }
  }
};
if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => { voice.v = null; };

// ---------------------------------------------------------------- UI
function renderPicker() {
  $('#exPick').innerHTML = Object.entries(M.EX).map(([k, e]) => `<button class="press ${k === st.ex ? 'on' : ''}" data-ex="${k}">${e.name}</button>`).join('');
  $('#setup').textContent = M.EX[st.ex].setup;
  $('#targetSeg').innerHTML = [8, 10, 12, 15].map(n => `<button class="${n === st.target ? 'on' : ''}" data-t="${n}">${n}</button>`).join('');
  $('#voiceSw').classList.toggle('on', st.voice); $('#skelSw').classList.toggle('on', st.skel);
  updateCount();
}
function updateCount() {
  $('#count').textContent = tracker.count;
  $('#target').textContent = '/ ' + st.target;
  const last = reps[reps.length - 1];
  $('#score').textContent = last ? last.score : '—';
  $('#score').className = last ? (last.score >= 90 ? 'good' : last.score >= 70 ? 'ok' : 'bad') : '';
  $('#repLog').innerHTML = reps.map(r => `<i class="${r.score >= 90 ? 'good' : r.score >= 70 ? 'ok' : 'bad'}" title="Rep ${r.count}: ${r.score}">${r.count}</i>`).join('');
}
function feedback(text, kind) {
  const el = $('#feedback');
  el.innerHTML = `<b class="${kind || ''}">${text}</b>`;
  el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
}
function flash(text, kind) {
  const el = $('#flash');
  el.textContent = text; el.className = 't-flash show ' + (kind || '');
  clearTimeout(flash.t); flash.t = setTimeout(() => { el.className = 't-flash'; }, 1400);
}
function status(text, kind) { const el = $('#status'); el.textContent = text; el.className = 't-status chip ' + (kind || ''); }
function resetSet(announce) {
  tracker = new M.Tracker(st.ex); reps = []; setDone = false; updateCount();
  feedback('Feedback appears here as you move.');
  if (announce && running) voice.say([{ id: 'set.start', text: `Let's go. ${NUM[st.target] || st.target} ${M.EX[st.ex].name.toLowerCase()}s` }], true);
}

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.ex) { st.ex = b.dataset.ex; persist(); renderPicker(); resetSet(true); }
  else if (b.dataset.t) { st.target = +b.dataset.t; persist(); renderPicker(); }
  else if (b.id === 'voiceSw') { st.voice = !st.voice; persist(); renderPicker(); if (!st.voice) speechSynthesis.cancel(); }
  else if (b.id === 'skelSw') { st.skel = !st.skel; persist(); renderPicker(); }
  else if (b.id === 'resetBtn') resetSet(true);
  else if (b.id === 'startCam') start();
});

// ---------------------------------------------------------------- events from the tracker
function handle(events) {
  for (const e of events) {
    if (e.type === 'peak') { if (e.say) voice.say([e.say]); }
    else if (e.type === 'rep') {
      reps.push(e); updateCount();
      const good = !e.faults.length;
      feedback(e.say.text, good ? 'good' : 'fix');
      flash(String(e.count), good ? 'good' : 'fix');
      const lines = [{ id: 'count.' + e.count, text: NUM[e.count] || String(e.count) }];
      if (e.count >= st.target && !setDone) {
        setDone = true;
        const avg = Math.round(reps.reduce((a, r) => a + r.score, 0) / reps.length);
        lines.push({ id: 'set.complete', text: avg >= 90 ? 'Set complete. Excellent form!' : avg >= 75 ? 'Set complete. Solid work!' : 'Set complete. Let\'s clean up that form next set.' });
        feedback(`Set complete · form ${avg}`, 'good');
      } else lines.push(e.say);
      voice.say(lines, true);
    } else if (e.type === 'partial') { feedback(e.say.text, 'fix'); flash('✕', 'fix'); voice.say([e.say], true); }
    else if (e.type === 'status') { feedback(e.say.text, 'fix'); voice.say([e.say]); }
  }
}

// ---------------------------------------------------------------- drawing
function draw(lm) {
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  if (!lm || !st.skel) return;
  const X = p => (1 - p.x) * W, Y = p => p.y * H; // mirrored, like a selfie view
  const ok = p => p && (p.visibility === undefined || p.visibility > .45);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(3, W / 260);
  ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.shadowColor = 'rgba(236,56,152,.8)'; ctx.shadowBlur = 10;
  ctx.beginPath();
  for (const [a, b] of M.CONNECTIONS) { if (ok(lm[a]) && ok(lm[b])) { ctx.moveTo(X(lm[a]), Y(lm[a])); ctx.lineTo(X(lm[b]), Y(lm[b])); } }
  ctx.stroke(); ctx.shadowBlur = 0;
  for (const i of [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) {
    const p = lm[i]; if (!ok(p)) continue;
    ctx.beginPath(); ctx.arc(X(p), Y(p), Math.max(4, W / 200), 0, 7);
    ctx.fillStyle = i < 11 ? '#fff' : (i % 2 ? '#EC3898' : '#EE6442'); ctx.fill();
  }
  // live value of the joint being tracked
  const sig = tracker.signal;
  if (sig !== null) {
    const key = { squat: [25, 26], reverseLunge: [25, 26], gluteBridge: [23, 24], bicepCurl: [13, 14] }[st.ex];
    const p = (lm[key[0]].visibility || 1) >= (lm[key[1]].visibility || 1) ? lm[key[0]] : lm[key[1]];
    ctx.font = `700 ${Math.round(W / 40)}px ui-rounded, -apple-system, sans-serif`;
    ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(42,18,32,.6)'; ctx.lineWidth = 4;
    const txt = Math.round(sig) + '°';
    ctx.strokeText(txt, X(p) + 14, Y(p) - 10); ctx.fillText(txt, X(p) + 14, Y(p) - 10);
  }
}
function fit() {
  const r = canvas.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
}
window.addEventListener('resize', fit);

// ---------------------------------------------------------------- MediaPipe
async function loadModel() {
  $('#loadNote').textContent = 'Loading the body-tracking model (about 9 MB, first time only)…';
  const { PoseLandmarker, FilesetResolver } = await import(`${MP_URL}/vision_bundle.mjs`);
  const fileset = await FilesetResolver.forVisionTasks(`${MP_URL}/wasm`);
  const opts = d => ({ baseOptions: { modelAssetPath: MODEL_URL, delegate: d }, runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: .5, minPosePresenceConfidence: .5, minTrackingConfidence: .5 });
  try { landmarker = await PoseLandmarker.createFromOptions(fileset, opts('GPU')); }
  catch (e) { landmarker = await PoseLandmarker.createFromOptions(fileset, opts('CPU')); } // no WebGL: slower but works
}

async function start() {
  const btn = $('#startCam'); btn.disabled = true; btn.textContent = 'Starting…';
  try {
    if (SIM) { await startSim(); }
    else {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' }, audio: false });
      video.srcObject = stream; await video.play();
      document.getElementById('stage').style.aspectRatio = `${video.videoWidth} / ${video.videoHeight}`;
      await loadModel();
    }
    $('#empty').style.display = 'none';
    running = true; fit(); status('Tracking', 'live');
    voice.say([{ id: 'session.start', text: `I can see you. ${M.EX[st.ex].setup.split('.')[0]}.` }], true);
    raf(loop);
    try { await navigator.wakeLock.request('screen'); } catch (e) { /* not supported */ }
  } catch (err) {
    btn.disabled = false; btn.textContent = 'Try again';
    $('#loadNote').textContent = err && err.name === 'NotAllowedError'
      ? 'Camera access was blocked. Allow the camera for this site in your browser settings, then try again.'
      : 'Could not start: ' + (err && err.message ? err.message : err);
    status('Not running', 'bad');
  }
}

function loop() {
  if (!running) return;
  const now = performance.now();
  let lm = null, world = null;
  if (SIM) { const r = simFrame(now); lm = r.i; world = r.w; }
  else if (video.readyState >= 2 && video.currentTime !== lastVideoT) {
    lastVideoT = video.currentTime;
    const res = landmarker.detectForVideo(video, now);
    lm = res.landmarks && res.landmarks[0] || null; world = res.worldLandmarks && res.worldLandmarks[0] || null;
    if (world && lm) world.forEach((p, k) => { p.visibility = lm[k].visibility; });
  } else { raf(loop); return; }
  lastLm = lm;
  handle(tracker.push(now, world, lm, (video.videoWidth || 16) / (video.videoHeight || 9)));
  draw(lm);
  fpsN++; if (now - fpsT > 1000) { fps = fpsN * 1000 / (now - fpsT); fpsN = 0; fpsT = now; status(lm ? `Tracking · ${Math.round(fps)} fps` : 'Looking for you…', lm ? 'live' : 'warn'); }
  raf(loop);
}

// ---------------------------------------------------------------- simulation (no camera)
let sim = null;
async function startSim() {
  const load = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
  await load('js/figure.js'); await load('js/poses.js');
  const anim = { squat: 'bandSquat', gluteBridge: 'gluteBridge', bicepCurl: 'bicepCurl', reverseLunge: 'reverseLunge' }[st.ex];
  sim = { C: window.PulseFigure.compile(window.PulseAnims[anim], 'female'), dur: window.PulseAnims[anim].dur || 3, t0: performance.now() };
}
function simFrame(now) {
  const fr = window.PulseFigure.evaluate(sim.C, ((now - sim.t0) / 1000) / sim.dur), S = fr.S;
  const g = p => [p[0] + fr.dx, p[1] + fr.dy]; // rig joints are raw; this puts the figure on the floor
  const w = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: .95 })), i = w.map(p => ({ ...p }));
  const put = (k, p0, z) => { const p = g(p0); w[k] = { x: p[0] / 100, y: p[1] / 100, z, visibility: .95 }; i[k] = { x: .5 - p[0] / (330 * 16 / 9), y: .92 + p[1] / 330, z: 0, visibility: .95 }; };
  [['N', true, -.12], ['F', false, .12]].forEach(([s, L, z]) => {
    put(L ? 11 : 12, S['sh' + s], z); put(L ? 13 : 14, S['e' + s], z); put(L ? 15 : 16, S['w' + s], z);
    put(L ? 23 : 24, S['hip' + s], z); put(L ? 25 : 26, S['k' + s], z); put(L ? 27 : 28, S['a' + s], z);
    put(L ? 29 : 30, S['heel' + s], z); put(L ? 31 : 32, S['toe' + s], z);
  });
  put(0, S.C, 0);
  return { w, i };
}

renderPicker();
if (SIM) $('#loadNote').textContent = 'Simulation mode: the figure stands in for you.';
if (params.get('auto')) start();
