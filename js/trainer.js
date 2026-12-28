/* PULSE Supervised Trainer (laptop side): camera -> MediaPipe Pose -> PulseMotion -> feedback.
   On its own it counts and speaks here. Paired with the phone (js/link.js), the phone runs the workout:
   it tells the trainer which move is on, and the trainer sends back rep counts and feedback lines for the
   phone to speak. ?code=123456 starts pairing with a fixed code (testing).
   ?sim=squat (or any key of PulseMotion.EX) drives everything from the animated
   figure instead of the camera, for testing without a person in front of the laptop. */
const M = window.PulseMotion;
const MP_VERSION = '0.10.21';
const MP_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}`;
const MODELS = {
  full: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task',
  lite: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task'
};
// which model and processor are running (GPU = graphics chip, fast; CPU = fallback, much slower)
const model = { kind: 'full', delegate: '', slowSince: 0, switching: false };

const $ = s => document.querySelector(s);
const video = $('#video'), canvas = $('#overlay'), ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SIM = params.get('sim');
// ?timer=1 (testing): drive frames from a timer and keep a log of spoken lines in window.__said
const TEST = !!params.get('timer');
const raf = TEST ? (cb => setTimeout(() => cb(performance.now()), 33)) : cb => requestAnimationFrame(cb);

const store = (() => { try { return JSON.parse(localStorage.getItem('pulse.trainer')) || {}; } catch (e) { return {}; } })();
const st = { ex: store.ex || SIM || 'squat', target: store.target || 12, voice: store.voice !== false, skel: store.skel !== false, pair: !!store.pair, code: store.code || '', cam: store.cam || '' };
const persist = () => { try { localStorage.setItem('pulse.trainer', JSON.stringify(st)); } catch (e) { /* ignore */ } };

// calibration per exercise, kept on this device: { squat: { rest, peak, at } }
const calStore = (() => { try { return JSON.parse(localStorage.getItem('pulse.trainer.cal')) || {}; } catch (e) { return {}; } })();
const saveCal = () => { try { localStorage.setItem('pulse.trainer.cal', JSON.stringify(calStore)); } catch (e) { /* ignore */ } };
const newTracker = () => new M.Tracker(st.ex, { cal: calStore[st.ex], level: st.level || 'normal' });
let calib = null, calStartAt = 0; // a running calibration, and when it starts listening
let tracker = newTracker(), landmarker = null, running = false, lastVideoT = -1;
// phone pairing: linked = a phone is connected; step = the phone's current step; tracked = it's a move we count
const pair = { h: null, linked: false, step: null, run: true, tracked: false, act: null, praisedAt: -1e9 };
// framing helper: right after the camera starts, coach the person into a good spot before counting matters
const frame = { on: false, goodSince: 0, lastSaid: 0, lastId: '', res: null };
let reps = [], lastLm = null, fps = 0, fpsT = performance.now(), fpsN = 0, setDone = false;

// ---------------------------------------------------------------- voice
// Lines are PulseVoice.L parts. While a phone is paired they go to the phone instead (local = speak here anyway).
const VL = window.PulseVoice.L;
const voice = {
  v: null, ctx: null,
  // recorded coach voice: needs an AudioContext, created on the Start tap
  unlock() {
    // iPhone: Web Audio is muted by the Silent switch unless the page asks for playback audio (iOS 16.4+)
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* unsupported */ }
    try { if (!this.ctx) { const C = window.AudioContext || window.webkitAudioContext; this.ctx = new C(); window.PulseVoice.useContext(this.ctx); } this.ctx.resume(); } catch (e) { /* no audio */ }
  },
  pick() {
    if (this.v || !('speechSynthesis' in window)) return this.v;
    const vs = speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang));
    this.v = vs.find(v => /premium|enhanced/i.test(v.name)) || vs.find(v => /samantha|ava|allison|serena|karen|google us english/i.test(v.name)) || vs[0] || null;
    return this.v;
  },
  // parts: a line from PulseVoice.L. Recorded clips when every part has one, else the system voice.
  say(parts, urgent, local) {
    const PV = window.PulseVoice, text = parts.join(' ');
    if (pair.linked && !local) { pair.h.send({ t: 'say', parts, urgent: !!urgent }); if (TEST) (window.__said = window.__said || []).push('phone| ' + text); return; }
    if (!st.voice) return;
    if (TEST) { (window.__said = window.__said || []).push((PV.has(parts) ? 'clip | ' : 'tts  | ') + text); return; }
    if (PV.has(parts)) { if ('speechSynthesis' in window) speechSynthesis.cancel(); PV.play(parts, false); return; } // newest line cuts in
    if (!('speechSynthesis' in window)) return;
    PV.stop();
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
  calUI();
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
  tracker = newTracker(); reps = []; setDone = false; setFlags = {}; updateCount();
  feedback('Feedback appears here as you move.');
  if (announce && running) voice.say(VL.setStart(M.EX[st.ex].name, st.target), true);
}

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.ex && pair.linked && pair.step) return; // the phone picks the move
  if (b.dataset.ex && calib) stopCal();
  if (b.dataset.ex) { st.ex = b.dataset.ex; persist(); renderPicker(); resetSet(true); if (running) startFraming(); }
  else if (b.dataset.t) { st.target = +b.dataset.t; persist(); renderPicker(); }
  else if (b.id === 'voiceSw') { st.voice = !st.voice; persist(); renderPicker(); if (!st.voice) { speechSynthesis.cancel(); window.PulseVoice.stop(); } }
  else if (b.id === 'skelSw') { st.skel = !st.skel; persist(); renderPicker(); }
  else if (b.id === 'resetBtn') resetSet(true);
  else if (b.id === 'startCam') start();
  else if (b.id === 'stopCam') stop();
  else if (b.id === 'frameBtn' && running) startFraming();
  else if (b.id === 'calBtn') startCal();
  else if (b.id === 'calClear') { delete calStore[st.ex]; saveCal(); resetSet(false); calUI(); feedback('Back to standard ranges for ' + M.EX[st.ex].name.toLowerCase() + '.'); }
  else if (b.id === 'pairBtn') { voice.unlock(); pair.h ? stopPairing() : startPairing(); }
});

// ---------------------------------------------------------------- events from the tracker
function handle(events) {
  for (const e of events) {
    if (e.type === 'peak') { if (pair.linked) pair.h.send({ t: 'peak' }); if (e.say) voice.say(VL.say(e.say)); }
    else if (e.type === 'rep') {
      reps.push(e); updateCount();
      if (pair.linked) pair.h.send({ t: 'rep', count: e.count, score: e.score, good: !e.faults.length });
      const good = !e.faults.length;
      feedback(e.say.text, good ? 'good' : 'fix');
      flash(String(e.count), good ? 'good' : 'fix');
      let line = VL.count(e.count);
      if (e.count >= st.target && !setDone) {
        setDone = true;
        const avg = Math.round(reps.reduce((a, r) => a + r.score, 0) / reps.length);
        line = line.concat(['Set complete.', avg >= 90 ? 'Excellent form!' : avg >= 75 ? 'Solid work!' : "Let's clean up that form next set."]);
        feedback(`Set complete · form ${avg}`, 'good');
        const bal = noteBalance();
        if (bal) { line.push(bal.text); feedback(`Set complete · form ${avg} · ${bal.even ? 'sides even' : bal.weak + ' side ' + Math.round(bal.gap) + '% less range'}`, 'good'); }
        if (pair.linked) pair.h.send(Object.assign({ t: 'done', avg, key: pair.step && pair.step.key, ex: st.ex, name: M.EX[st.ex].name }, setSummary(), bal ? { balance: bal.text } : {}));
      } else {
        const set = setCheck();
        line = line.concat(VL.say(set && !e.faults.length ? set : e.say));
        if (set && !e.faults.length) feedback(set.text, 'fix');
      }
      voice.say(line, true);
    } else if (e.type === 'partial') { feedback(e.say.text, 'fix'); flash('✕', 'fix'); voice.say(VL.say(e.say), true); }
    else if (e.type === 'status') { if (frame.on) continue; feedback(e.say.text, 'fix'); voice.say(VL.say(e.say)); }
  }
}

// ---------------------------------------------------------------- drawing
function draw(lm) { drawOn(ctx, canvas.width, canvas.height, mirror, lm, true); }
function drawMannequin(c, lm, X, Y, W) {
  const L = (a, b, w) => { c.beginPath(); c.moveTo(X(lm[a]), Y(lm[a])); c.lineTo(X(lm[b]), Y(lm[b])); c.lineWidth = w; c.stroke(); };
  c.save(); c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = 'rgba(214,150,186,.55)'; c.fillStyle = 'rgba(214,150,186,.55)';
  const u = Math.hypot(X(lm[11]) - X(lm[23]), Y(lm[11]) - Y(lm[23])) || W / 10; // torso length on screen
  c.beginPath(); [11, 12, 24, 23].forEach((k, n) => (n ? c.lineTo : c.moveTo).call(c, X(lm[k]), Y(lm[k]))); c.closePath(); c.lineWidth = u * .32; c.stroke(); c.fill();
  [[23, 25, .3], [25, 27, .24], [24, 26, .3], [26, 28, .24], [11, 13, .2], [13, 15, .17], [12, 14, .2], [14, 16, .17], [27, 31, .14], [28, 32, .14]].forEach(([a, b, w]) => L(a, b, u * w));
  const sh = { x: (lm[11].x + lm[12].x) / 2, y: (lm[11].y + lm[12].y) / 2 };
  c.beginPath(); c.arc(X(sh), Y(sh) - u * .42, u * .2, 0, 7); c.fill();
  c.restore();
}
function drawOn(ctx, W, H, mirror, lm, clear) {
  if (clear) ctx.clearRect(0, 0, W, H);
  if (frame.on && frame.res && frame.res.box) {
    // dashed box around the body: coral while adjusting, green when it's right
    const b = frame.res.box, pad = .03, x0 = mirror ? 1 - b.x1 : b.x0, x1 = mirror ? 1 - b.x0 : b.x1;
    ctx.save(); ctx.setLineDash([12, 10]); ctx.lineWidth = Math.max(3, W / 300);
    ctx.strokeStyle = frame.res.ok ? '#3DDC84' : '#FF8A65';
    ctx.strokeRect((x0 - pad) * W, (b.y0 - pad) * H, (x1 - x0 + 2 * pad) * W, (b.y1 - b.y0 + 2 * pad) * H);
    ctx.restore();
  }
  if (!lm || !st.skel) return;
  const X = p => (mirror ? 1 - p.x : p.x) * W, Y = p => p.y * H; // selfie cameras are shown mirrored
  if (SIM) drawMannequin(ctx, lm, X, Y, W); // simulation: a soft body shape stands in for the camera picture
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
  const sig = calib ? calib.signal : tracker.raw; // the real measured angle (not the calibrated scale)
  if (sig !== null) {
    const key = { squat: [25, 26], reverseLunge: [25, 26], gluteBridge: [23, 24], bicepCurl: [13, 14], bentOverRow: [13, 14], shoulderPress: [13, 14], wallPushup: [13, 14], bandChestPress: [13, 14], calfRaise: [27, 28], clamshell: [25, 26], fireHydrant: [25, 26] }[st.ex] || [23, 24];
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

// ---------------------------------------------------------------- form video to the phone
// Camera image + skeleton, drawn small (480 px wide) and streamed at about 15 fps, only while the
// phone asks for it. Mirroring is done here so the angle label still reads the right way round.
const vid = { want: false, mirror: true, out: null, octx: null, stream: null };
function videoWanted(on, mir) {
  const was = vid.mirror; vid.want = !!on; vid.mirror = mir !== false;
  if (vid.want && running && pair.linked) { if (!vid.stream) startVideo(); }
  else stopVideo();
  if (was !== vid.mirror) vidT = 0;
}
function startVideo() {
  if (!vid.out) { vid.out = document.createElement('canvas'); vid.octx = vid.out.getContext('2d'); }
  const vw = SIM ? 16 : video.videoWidth || 16, vh = SIM ? 9 : video.videoHeight || 9;
  vid.out.width = 480; vid.out.height = Math.round(480 * vh / vw / 2) * 2;
  if (!vid.out.captureStream) return; // very old browser: no form video
  vid.stream = vid.out.captureStream(15);
  vidT = 0; paintVideo(lastLm);
  if (pair.h) pair.h.video(vid.stream);
  pairUI();
}
function stopVideo() {
  if (pair.h) pair.h.stopVideo();
  if (vid.stream) { vid.stream.getTracks().forEach(t => t.stop()); vid.stream = null; }
  pairUI();
}
let vidT = 0;
function paintVideo(lm) {
  if (!vid.stream) return;
  const now = performance.now(); if (now - vidT < 60) return; vidT = now; // ~15 fps is plenty
  const c = vid.octx, W = vid.out.width, H = vid.out.height;
  c.save();
  if (vid.mirror) { c.translate(W, 0); c.scale(-1, 1); }
  if (SIM) { c.fillStyle = '#2a1220'; c.fillRect(0, 0, W, H); } else c.drawImage(video, 0, 0, W, H);
  c.restore();
  drawOn(c, W, H, vid.mirror, lm, false);
}

// ---------------------------------------------------------------- MediaPipe
let mpLib = null;
async function loadModel(kind) {
  model.kind = kind || model.kind;
  if (!landmarker) $('#loadNote').textContent = 'Loading the body-tracking model (about 9 MB, first time only)…';
  if (!mpLib) {
    const { PoseLandmarker, FilesetResolver } = await import(`${MP_URL}/vision_bundle.mjs`);
    mpLib = { PoseLandmarker, fileset: await FilesetResolver.forVisionTasks(`${MP_URL}/wasm`) };
  }
  const opts = d => ({ baseOptions: { modelAssetPath: MODELS[model.kind], delegate: d }, runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: .5, minPosePresenceConfidence: .5, minTrackingConfidence: .5 });
  let lm;
  try { lm = await mpLib.PoseLandmarker.createFromOptions(mpLib.fileset, opts('GPU')); model.delegate = 'GPU'; }
  catch (e) { lm = await mpLib.PoseLandmarker.createFromOptions(mpLib.fileset, opts('CPU')); model.delegate = 'CPU'; } // no WebGL: slower but works
  const old = landmarker; landmarker = lm;
  if (old) try { old.close(); } catch (e) { /* gone */ }
}
// Too slow to count reliably (under ~12 fps for 4 s): switch to the lighter model, retrying the graphics chip
async function checkSpeed(now) {
  if (SIM || model.switching || model.kind === 'lite') return;
  if (fps >= 12) { model.slowSince = 0; return; }
  if (!model.slowSince) { model.slowSince = now; return; }
  if (now - model.slowSince < 4000) return;
  model.switching = true;
  try { await loadModel('lite'); lastVideoT = -1; feedback('Switched to the faster tracking model for this device.'); }
  catch (e) { /* keep the current one */ }
  model.switching = false; model.slowSince = 0;
}

// ---------------------------------------------------------------- camera
// On a phone used as the trainer camera, the back ultra-wide lens fits a whole body from closest up.
const MOBILE = /iPhone|iPad|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
let stream = null, mirror = true, wakeLock = null;
const isBack = (track, label) => (track && track.getSettings && track.getSettings().facingMode === 'environment') || /back|rear|environment/i.test(label || '');
async function openCamera(id) {
  if (stream) stream.getTracks().forEach(t => t.stop());
  // the pose model looks at a 256-px picture anyway; a smaller camera feed saves an older phone a lot of work
  const size = MOBILE ? { width: { ideal: 960 }, height: { ideal: 540 } } : { width: { ideal: 1280 }, height: { ideal: 720 } };
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: Object.assign(id ? { deviceId: { exact: id } } : { facingMode: MOBILE ? 'environment' : 'user' }, size), audio: false });
  } catch (e) {
    if (!id || e.name === 'NotAllowedError') throw e;
    stream = await navigator.mediaDevices.getUserMedia({ video: size, audio: false }); // saved camera is gone
  }
  const track = stream.getVideoTracks()[0];
  mirror = !isBack(track, track.label); // selfie cameras show mirrored, like a mirror
  $('#stage').classList.toggle('nomirror', !mirror);
  video.srcObject = stream; await video.play();
  $('#stage').style.aspectRatio = `${video.videoWidth} / ${video.videoHeight}`;
  fit();
  return track;
}
// camera list (names only appear once the camera is allowed)
async function listCameras(current) {
  const cams = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
  const curId = current && current.getSettings ? current.getSettings().deviceId : '';
  $('#camSel').innerHTML = cams.map((c, k) => `<option value="${c.deviceId}" ${c.deviceId === curId ? 'selected' : ''}>${(c.label || 'Camera ' + (k + 1)).replace(/[<>&]/g, '')}</option>`).join('');
  $('#camCell').hidden = cams.length < 2;
  return cams;
}
async function switchCamera(id) {
  try { const track = await openCamera(id); st.cam = id; persist(); await listCameras(track); lastVideoT = -1; }
  catch (e) { feedback('Could not switch camera: ' + (e.message || e), 'fix'); }
}

async function start() {
  const btn = $('#startCam'); btn.disabled = true; btn.textContent = 'Starting…';
  voice.unlock(); // inside the tap, so the browser allows audio
  await window.PulseVoice.init();
  try {
    if (SIM) { await startSim(); }
    else {
      let track = await openCamera(st.cam);
      const cams = await listCameras(track);
      // first time on a phone: pick the back ultra-wide lens if there is one
      const uw = cams.find(c => /ultra ?wide/i.test(c.label));
      if (MOBILE && !st.cam && uw && track.getSettings().deviceId !== uw.deviceId) { track = await openCamera(uw.deviceId); st.cam = uw.deviceId; persist(); await listCameras(track); }
      if (!landmarker) await loadModel();
    }
    $('#empty').style.display = 'none';
    $('#stopCam').hidden = false; $('#frameBtn').hidden = false;
    $('#stage').classList.add('on');
    running = true; lastVideoT = -1; fit(); status('Tracking', 'live');
    if (vid.want && pair.linked) startVideo();
    if (pair.linked) pair.h.send({ t: 'tracking', on: true });
    pairUI();
    voice.say(VL.seeYou(M.EX[st.ex].setup), true);
    startFraming();
    raf(loop);
    try { wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { /* not supported */ }
  } catch (err) {
    btn.disabled = false; btn.textContent = 'Try again';
    $('#loadNote').textContent = err && err.name === 'NotAllowedError'
      ? 'Camera access was blocked. Allow the camera for this site in your browser settings, then try again.'
      : 'Could not start: ' + (err && err.message ? err.message : err);
    status('Not running', 'bad');
  }
}
function stop() {
  running = false;
  if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
  video.srcObject = null; sim = null;
  if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const btn = $('#startCam'); btn.disabled = false; btn.textContent = 'Start camera';
  $('#loadNote').textContent = 'Camera off.';
  $('#empty').style.display = ''; $('#stopCam').hidden = true; $('#frameBtn').hidden = true;
  frame.on = false; $('#frameTip').hidden = true;
  if (calib) stopCal();
  $('#stage').classList.remove('on');
  status('Camera off', '');
  if (pair.linked) pair.h.send({ t: 'tracking', on: false }); // the phone goes back to its timer
  stopVideo();
  window.dispatchEvent(new Event('pulse-camera-off'));
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  window.PulseVoice.stop();
  pairUI();
}

function loop() {
  if (!running) return;
  const now = performance.now();
  let lm = null, world = null;
  if (SIM) { const r = simFrame(now); lm = r.i; world = r.w; }
  else if (video.readyState >= 2 && video.currentTime !== lastVideoT) {
    lastVideoT = video.currentTime;
    let res;
    try { res = model.switching ? null : landmarker.detectForVideo(video, now); }
    catch (e) {
      // the tracking engine failed (seen when the graphics chip isn't available): show it, keep the page alive
      status('Tracking error · ' + model.delegate, 'bad');
      if (!model.failed) { model.failed = true; console.error(e); }
      raf(loop); return;
    }
    if (!res) { raf(loop); return; }
    lm = res.landmarks && res.landmarks[0] || null; world = res.worldLandmarks && res.worldLandmarks[0] || null;
    if (world && lm) world.forEach((p, k) => { p.visibility = lm[k].visibility; });
  } else { raf(loop); return; }
  lastLm = lm;
  if (frame.on) checkFraming(now, lm);
  if (calib) {
    if (now >= calStartAt) onCal(calib.push(now, world, lm, (video.videoWidth || 16) / (video.videoHeight || 9)));
    draw(lm); paintVideo(lm); raf(loop); return; // no counting while calibrating
  }
  // paired: only count while the phone is on a move we track, and not paused
  if (!pair.linked || (pair.tracked && pair.run)) handle(tracker.push(now, world, lm, (video.videoWidth || 16) / (video.videoHeight || 9)));
  else if (pair.act && pair.run) coachActivity(now, lm, (video.videoWidth || 16) / (video.videoHeight || 9), world);
  draw(lm); paintVideo(lm);
  fpsN++; if (now - fpsT > 1000) { fps = fpsN * 1000 / (now - fpsT); fpsN = 0; fpsT = now; checkSpeed(now);
    const info = SIM ? '' : ` · ${model.delegate}${model.kind === 'lite' ? ' lite' : ''}`;
    status(lm ? (SIM ? 'Tracking' : `Tracking · ${Math.round(fps)} fps${info}`) : `Looking for you…${info}`, lm ? 'live' : 'warn'); }
  raf(loop);
}

// ---------------------------------------------------------------- simulation (no camera)
let sim = null;
async function startSim() {
  const load = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
  await load('js/figure.js'); await load('js/poses.js');
  const anim = M.EX[st.ex].anims[0];
  simPlay(anim);
}
if (TEST) window.__simPlay = a => simPlay(a); // testing: act out a different move
function simPlay(anim) {
  if (!window.PulseAnims || !window.PulseAnims[anim]) return;
  sim = { anim, C: window.PulseFigure.compile(window.PulseAnims[anim], 'female'), dur: window.PulseAnims[anim].dur || 3, t0: performance.now() };
}
function simFrame(now) {
  if (window.__simHold) sim.t0 = now - (sim.held || 0); else sim.held = now - sim.t0; // testing: freeze the figure
  const fr = window.PulseFigure.evaluate(sim.C, ((now - sim.t0) / 1000) * (window.__simRate || 1) / sim.dur), S = fr.S;
  const g = p => [p[0] + fr.dx, p[1] + fr.dy]; // rig joints are raw; this puts the figure on the floor
  const w = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: .95 })), i = w.map(p => ({ ...p }));
  const put = (k, p0, z) => { const p = g(p0); w[k] = { x: p[0] / 100, y: p[1] / 100, z, visibility: .95 }; i[k] = { x: .5 - p[0] / (250 * 16 / 9), y: .86 + p[1] / 250, z: 0, visibility: .95 }; };
  [['N', true, -.12], ['F', false, .12]].forEach(([s, L, z]) => {
    put(L ? 11 : 12, S['sh' + s], z); put(L ? 13 : 14, S['e' + s], z); put(L ? 15 : 16, S['w' + s], z);
    put(L ? 23 : 24, S['hip' + s], z); put(L ? 25 : 26, S['k' + s], z); put(L ? 27 : 28, S['a' + s], z);
    put(L ? 29 : 30, S['heel' + s], z); put(L ? 31 : 32, S['toe' + s], z);
  });
  put(0, S.C, 0);
  return { w, i };
}

// ---------------------------------------------------------------- calibration
// Three good reps teach the trainer your range for this move (see PulseMotion.Calibrator).
function calUI() {
  const c = calStore[st.ex], s = $('#calState');
  s.textContent = calib ? 'Calibrating…' : c ? `Calibrated to you · ${new Date(c.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : 'Standard ranges';
  s.className = 't-cal-state ' + (c && !calib ? 'on' : '');
  $('#calBtn').textContent = calib ? 'Cancel' : c ? 'Redo' : 'Calibrate';
  $('#calClear').hidden = !c || !!calib;
}
function startCal() {
  if (calib) { stopCal(); feedback('Calibration cancelled.'); return; }
  if (!running) { feedback('Start the camera first, then calibrate.', 'fix'); return; }
  frame.on = false; $('#frameTip').hidden = true;
  calib = new M.Calibrator(st.ex); calStartAt = performance.now() + 3500; // after the instruction
  feedback('Get into your starting position and hold still.');
  voice.say(VL.say({ text: 'Calibration. Get into your starting position and hold still.' }), true, true);
  calUI();
}
function stopCal() { calib = null; calUI(); }
function onCal(events) {
  for (const e of events) {
    if (e.stage === 'go') { feedback('Now 3 slow, good reps.'); voice.say(VL.say(e.say), true, true); }
    else if (e.stage === 'rep') { flash(String(e.count), 'good'); voice.say(VL.count(e.count), true, true); }
    else if (e.stage === 'done') {
      calStore[st.ex] = Object.assign(e.cal, { at: Date.now() }); saveCal(); syncNow();
      calib = null; resetSet(false); calUI();
      feedback(`Calibrated: your range is ${Math.abs(e.cal.peak - e.cal.rest)}°.`, 'good');
      setTimeout(() => voice.say(VL.say(e.say), false, true), 900);
    } else if (e.stage === 'fail') { calib = null; calUI(); feedback(e.say.text, 'fix'); voice.say(VL.say(e.say), true, true); }
  }
}

// ---------------------------------------------------------------- framing helper
function startFraming() {
  Object.assign(frame, { on: true, goodSince: 0, lastSaid: performance.now(), lastId: '', res: null }); // let "I can see you" finish first
  const tip = $('#frameTip'); tip.hidden = false; tip.className = 't-frame'; tip.textContent = 'Finding the best spot…';
}
function checkFraming(now, lm) {
  const r = frame.res = M.framing(lm, st.ex), tip = $('#frameTip');
  tip.textContent = r.ok ? 'Perfect. Stay right there.' : r.say.text.replace(/\.$/, '');
  tip.className = 't-frame ' + (r.ok ? 'good' : '');
  if (r.ok) {
    if (!frame.goodSince) frame.goodSince = now;
    if (now - frame.goodSince > 1500) { // held a good spot: done
      frame.on = false; voice.say(VL.say(r.say), true, true);
      setTimeout(() => { if (!frame.on) tip.hidden = true; }, 1800);
    }
    return;
  }
  frame.goodSince = 0;
  // speak a new instruction after 2.5 s, repeat the same one every 6 s
  if ((r.say.id !== frame.lastId && now - frame.lastSaid > 2500) || now - frame.lastSaid > 6000) {
    frame.lastSaid = now; frame.lastId = r.say.id; voice.say(VL.say(r.say), false, true);
  }
}

// ---------------------------------------------------------------- set-level checks and summary
// Fatigue within a set: the last 3 reps against reps 2-4 (range and speed), once each per set.
// Thresholds follow the strictness setting.
const SET_TH = { relaxed: [.3, .55], normal: [.2, .65], strict: [.12, .75] };
let setFlags = {};
function setCheck() {
  if (reps.length < 7) return null;
  const [shallow, fast] = SET_TH[st.level || 'normal'] || SET_TH.normal;
  const avg = (a, k) => a.reduce((s, r) => s + (r[k] || 0), 0) / a.length;
  const early = reps.slice(1, 4), late = reps.slice(-3);
  if (!setFlags.shallow && avg(late, 'range') < avg(early, 'range') * (1 - shallow)) { setFlags.shallow = true; return M.SET_LINES.shallower; }
  if (!setFlags.fast && avg(late, 'dur') < avg(early, 'dur') * fast) { setFlags.fast = true; return M.SET_LINES.faster; }
  return null;
}
// what the phone shows and keeps after a set: good reps, the most common faults, the lowering speed
function setSummary() {
  const counts = {};
  reps.forEach(r => r.faults.forEach(f => { counts[f.text] = (counts[f.text] || 0) + 1; }));
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 2);
  const ecc = reps.filter(r => r.eccT).map(r => r.eccT);
  return { good: reps.filter(r => !r.faults.length).length, total: reps.length, top, ecc: ecc.length ? Math.round(ecc.reduce((a, b) => a + b, 0) / ecc.length) : 0,
    flags: Object.keys(setFlags) };
}

// ---------------------------------------------------------------- left / right balance
// One-sided sets ("Left side", then "Right side" from the phone): compare the average range of motion.
// Reps 2+ only (the first often starts from a different spot). Kept for this page session.
const balanceStore = {};
function noteBalance() {
  const side = pair.linked && pair.step && /^(Left|Right) side$/.exec(pair.step.side || '');
  if (!side) return null;
  const rs = reps.slice(1).length >= 3 ? reps.slice(1) : reps;
  let avg = rs.reduce((a, r) => a + (r.range || 0), 0) / rs.length;
  if (TEST && window.__rangeScale && side[1] === 'Right') avg *= window.__rangeScale; // testing
  const b = balanceStore[st.ex] = balanceStore[st.ex] || {};
  b[side[1]] = avg;
  if (b.Left === undefined || b.Right === undefined) return null;
  const res = M.balance(b.Left, b.Right);
  delete balanceStore[st.ex]; // next pair starts fresh
  if (TEST && res) (window.__said = window.__said || []).push('balance| ' + res.text);
  return res;
}

// ---------------------------------------------------------------- effort and pace (moves we don't count)
// HIIT and warm-ups: coach effort against your own pace earlier in the same interval.
// Untracked rep moves (Pilates, some strength): coach the rhythm against the move's tempo.
// Lines go to the phone; at most one every 7 s, never in the first or last 4 s, at most 3 per step.
function activityFor(m) {
  if (m.rest || !m.kind || m.kind === 'ready') return null;
  const hold = !m.repDur && m.a ? M.HoldCheck(m.a) : null; // stretches and breathing: shape and stillness
  if (hold) return { mode: 'hold', m, hold, a: new M.Activity(), el: 0, lastT: 0, said: -1e9, lines: 0 };
  const base = { m, a: new M.Activity(), el: 0, lastT: 0, said: -1e9, lines: 0, fastN: 0, stillSince: 0, praised: false, flagged: false };
  // cool-down walk: keep moving, gently
  if (m.a === 'walkInPlace') return Object.assign(base, { mode: 'walk' });
  // Pilates timed warm-ups (shoulder rolls, roll-downs, side bends, hip circles): a calm rhythm, at the animation's pace
  if (m.kind === 'warmup' && m.type === 'pilates' && m.cycle) return Object.assign(base, { mode: 'tempo', m: Object.assign({}, m, { repDur: m.cycle }) });
  if (m.kind === 'cooldown') return null;
  // effort/pace pushing doesn't fit Pilates, so its timed warm-ups are left alone
  const mode = m.repDur ? 'tempo' : (m.type === 'hiit' || (m.kind === 'warmup' && m.type !== 'pilates')) ? 'effort' : null;
  if (!mode) return null;
  const counter = mode === 'effort' && m.kind === 'work' && m.a ? M.RoughCounter(m.a) : null;
  return { mode, m, counter, a: new M.Activity(), el: 0, lastT: 0, peak: 0, slowSince: 0, stillSince: 0, fastN: 0, said: -1e9, lines: 0, flagged: false, praised: false };
}
// End of a counted interval: "That round: 38. More than last time!" (compared with the same move earlier today)
const tallies = {};
function sendTally() {
  const c = pair.act;
  if (!c || !c.counter || !pair.linked) return;
  const n = c.counter.count, prev = tallies[c.m.a];
  if (n < 3) return; // didn't really see it
  tallies[c.m.a] = n;
  const parts = [M.TALLY.intro].concat(VL.count(n));
  if (prev !== undefined) parts.push(n > prev ? M.TALLY.more : n === prev ? M.TALLY.same : M.TALLY.less);
  pair.h.send({ t: 'tally', key: c.m.key, parts });
  if (TEST) (window.__said = window.__said || []).push('tally| ' + parts.join(' '));
}
function coachActivity(now, lm, aspect, world) {
  const c = pair.act, st = c.a.push(now, lm, aspect);
  if (c.counter) c.counter.push(now, lm);
  if (c.lastT) c.el += (now - c.lastT) / 1000; // only advances while the phone isn't paused
  c.lastT = now;
  const dur = c.m.dur || 30, el = c.el, quiet = el < 4 || el > dur - 4 || now - c.said < 5000 || c.lines >= 3;
  const say = line => { if (quiet || (line === c.last && now - c.said < 12000)) return false; c.said = now; c.last = line; c.lines++; pair.h.send({ t: 'coach', key: c.m.key, parts: VL.say(line) }); if (TEST) (window.__said = window.__said || []).push('coach| ' + line.text); return true; };
  if (c.mode === 'hold') {
    const e = c.hold.push(now, world, lm, aspect);
    if (!c.inPos && c.hold.inPos(now)) {
      // the phone waits for this before starting the stretch's clock
      c.inPos = true; c.el = 0; c.hold.settle(now);
      pair.h.send({ t: 'inpos', key: c.m.key });
      if (TEST) (window.__said = window.__said || []).push('inpos');
    }
    if (!e) { feedback(st.seen ? 'Get into position…' : 'Looking for you…'); return; }
    if (e.type === 'fault' || e.type === 'still') { feedback(e.line.text + '.', 'fix'); say(e.line); }
    else {
      feedback('Holding well.', 'good');
      if (e.type === 'good' && !c.praised && now - pair.praisedAt > 60000 && say(e.line)) { c.praised = true; pair.praisedAt = now; }
    }
    return;
  }
  if (!st.seen) return;
  if (c.mode === 'walk') {
    const e = st.energy;
    feedback(e < .3 ? 'Keep moving gently.' : 'Walking it out.', e < .3 ? 'fix' : 'good');
    if (e < .3) { c.stillSince = c.stillSince || now; if (now - c.stillSince > 4000 && say(M.ACT.walk)) c.stillSince = 0; }
    else { c.stillSince = 0; if (!c.praised && el > dur * .4 && say(M.ACT.breathe)) c.praised = true; }
    return;
  }
  if (c.mode === 'effort') {
    const e = st.energy;
    if (el > 3) c.peak = Math.max(c.peak, e);
    const pct = c.peak ? Math.min(1, e / c.peak) : e >= .35 ? 1 : 0;
    feedback(`Effort ${Math.round(pct * 100)}%${c.counter ? ` · about ${c.counter.count} ${c.counter.name}` : ''}`, pct >= .75 ? 'good' : 'fix');
    // stopped
    if (e < .35) { c.stillSince = c.stillSince || now; if (now - c.stillSince > 2500 && say(M.ACT.move)) { c.stillSince = 0; c.flagged = true; } return; }
    c.stillSince = 0;
    // slowed down to under ~55% of your best pace this interval
    if (el > 6 && c.peak > .8 && e < c.peak * .55) { c.slowSince = c.slowSince || now; if (now - c.slowSince > 2500 && say(M.ACT.pace)) { c.slowSince = 0; c.flagged = true; } }
    else c.slowSince = 0;
    // held the pace past the middle of a long enough interval
    if (!c.praised && !c.flagged && dur >= 20 && el > dur * .5 && e >= c.peak * .8 && now - pair.praisedAt > 90000 && say(M.ACT.energy)) { c.praised = true; pair.praisedAt = now; }
  } else {
    const p = st.period, rd = c.m.repDur, limit = rd * (c.m.alt ? .5 : .6);
    if (p === null) return;
    feedback(`Rhythm: ${p.toFixed(1)} s per rep (aim for about ${rd} s)`, p < limit ? 'fix' : 'good');
    if (p < limit) { if (++c.fastN >= 30 && say(M.ACT.slow)) { c.fastN = 0; c.flagged = true; } } // ~1 s of frames
    else { c.fastN = 0; if (!c.praised && !c.flagged && el > dur * .45 && p >= rd * .75 && now - pair.praisedAt > 90000 && say(M.ACT.steady)) { c.praised = true; pair.praisedAt = now; } }
  }
}

// ---------------------------------------------------------------- phone pairing
function pairUI() {
  const s = $('#pairState'), code = $('#pairCode'), note = $('#pairNote'), btn = $('#pairBtn');
  btn.textContent = pair.h ? 'Unpair' : 'Pair phone';
  code.hidden = !pair.h || pair.linked;
  if (pair.h) code.textContent = pair.h.code.replace(/(\d{3})(\d{3})/, '$1 $2');
  if (!pair.h) {
    s.textContent = 'Not paired'; s.className = 't-pair-state';
    note.textContent = 'Pair your phone and it runs the workout: it speaks this feedback and moves on when your set is done.';
  } else if (!pair.linked) {
    s.textContent = pair.h.online ? 'Waiting for your phone…' : 'Connecting…'; s.className = 't-pair-state ' + (pair.h.online ? '' : 'warn');
    note.textContent = 'On your phone, open PULSE → Settings → Camera trainer → Pair, and enter this code.';
  } else {
    s.textContent = 'Phone connected'; s.className = 't-pair-state live';
    const m = pair.step;
    note.textContent = !m ? 'Start a workout on your phone. I count the moves I can track and your phone speaks the feedback.'
      : pair.tracked ? `Counting ${m.name.toLowerCase()} for your phone${pair.run ? '' : ' (paused)'}.`
      : `Your phone is on ${m.rest ? 'a rest' : m.name}. I'll count the next move I can track.`;
    if (!running && m) note.textContent += ' Start the camera to begin.';
    if (vid.stream) note.textContent += ' Sending your form video to the phone.';
  }
  $('#exPick').classList.toggle('locked', pair.linked && !!pair.step);
}
function startPairing() {
  if (pair.h) return;
  pair.h = window.PulseLink.host({
    code: params.get('code') || st.code,
    onCode: c => { st.code = c; persist(); pairUI(); },
    onConnect: () => {
      pair.linked = true; pair.step = null; pair.tracked = false; pairUI();
      syncNow();
      pair.h.send({ t: 'hello', v: 1, tracking: running });
      voice.say(VL.phoneLinked(), true, true);
    },
    onMessage: onPhone,
    onClose: () => {
      pair.linked = false; pair.step = null; pair.tracked = false; vid.want = false; stopVideo();
      feedback('Phone disconnected. Counting here on the laptop.', 'fix');
    },
    onError: () => pairUI()
  });
  st.pair = true; persist(); pairUI();
}
function stopPairing() {
  if (pair.h) pair.h.close();
  pair.h = null; pair.linked = false; pair.step = null; pair.tracked = false;
  st.pair = false; persist(); pairUI();
}
// messages from the phone: {t:'step', key, ex, target, name, side, rest, run}  {t:'run', on}  {t:'end'}
// ---------------------------------------------------------------- history sync with the paired phone
// Both phones swap workout history, form log and calibration on pairing (js/sync.js), so the calendar
// and Progress match whichever phone ran the workout.
function syncNow() { if (pair.h && pair.linked) PulseSync.send(m => pair.h.send(m), PulseSync.payload(PulseSync.loadState())); }
function onSync(full) {
  const s = PulseSync.loadState(), r = PulseSync.apply(s, full);
  if (r.changed) PulseSync.saveState(s);
  if (r.cal) {
    // calibration done on the other phone: use it here too
    try { Object.assign(calStore, JSON.parse(localStorage.getItem('pulse.trainer.cal')) || {}); } catch (e) { /* ignore */ }
    calUI(); if (!setDone && !reps.length) resetSet(false);
  }
}
function onPhone(m) {
  if (m.t === 'syncpart') { const full = PulseSync.receive(m); if (full) onSync(full); return; }
  if (m.t === 'step') {
    const same = pair.step && pair.step.key === m.key;
    pair.step = m; pair.run = m.run !== false;
    pair.tracked = !!(m.ex && M.EX[m.ex]);
    if (m.level && m.level !== st.level) { st.level = m.level; persist(); } // form coaching strictness, set on the phone
    if (pair.tracked && !same) {
      st.ex = m.ex; st.target = m.target || st.target; renderPicker(); resetSet(false);
      feedback(`${m.name}${m.side ? ' · ' + m.side : ''}: ${st.target} reps. Go when you're ready.`);
    } else if (pair.tracked) pair.h.send({ t: 'sync', count: tracker.count }); // the phone reconnected mid-set
    else feedback(m.rest ? 'Rest. Your phone shows what\'s next.' : `${m.name}: follow your phone.`);
    if (!same) { sendTally(); pair.act = pair.tracked ? null : activityFor(m); }
    if (SIM && sim && !same && m.a && sim.anim !== m.a) simPlay(m.a); // the sim figure acts out the phone's move
    pairUI();
  } else if (m.t === 'run') { pair.run = !!m.on; pairUI(); }
  else if (m.t === 'video') videoWanted(m.on, m.mirror);
  else if (m.t === 'end') { videoWanted(false); pair.step = null; pair.tracked = false; pairUI(); feedback('Workout complete. Nice work!', 'good'); }
}

// one app, two roles: go back to being the workout phone
$('#roleBtn').addEventListener('click', () => {
  const s = PulseSync.loadState(); s.settings = Object.assign({}, s.settings, { role: 'workout' }); PulseSync.saveState(s);
  stop(); location.href = 'index.html';
});
$('#camSel').addEventListener('change', e => { if (running && !SIM) switchCamera(e.target.value); else { st.cam = e.target.value; persist(); } });
// installed as a home-screen app: same service worker as PULSE, so updates arrive on their own
// (reloads when a new version takes over, but never while the camera is running)
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return;
    const go = () => location.reload();
    if (!running) go(); else window.addEventListener('pulse-camera-off', go, { once: true });
  });
}
renderPicker();
pairUI();
if (st.pair || params.get('code')) startPairing();
if (SIM) $('#loadNote').textContent = 'Simulation mode: the figure stands in for you.';
if (params.get('auto')) start();
