# PULSE: developer notes

How the app is built, where things live, and how to work on it. For what PULSE is and how to use it, see the [README](README.md).

A weekly home-workout web app for iPhone: HIIT, strength and Pilates sessions, about 25–30 minutes each. All you need is a resistance band and an exercise mat. It installs to the Home Screen as a PWA and works offline.

| Day | Workout |
| --- | --- |
| Monday | Rest |
| Tuesday | HIIT Mix |
| Wednesday | Strength A |
| Thursday | Pilates A |
| Friday | HIIT Mix |
| Saturday | Strength B |
| Sunday | Pilates B |

## Project layout

```
index.html            app shell
css/app.css           Liquid Glass–style UI (light + dark mode)
js/data.js            the workout plan: exercises, reps, timings, cues  ← edit me
js/coach.js           spoken form tips and breathing patterns per exercise  ← edit me
js/poses.js           keyframe animations for every exercise
js/figure.js          the figure rig/renderer (woman + man)
js/app.js             screens, timer, sounds, voice cues
sw.js                 offline cache (bump VERSION after every change)
manifest.webmanifest  PWA install info
gallery.html          dev page: review every figure animation and keyframe
trainer.html          Supervised Trainer (laptop): camera form checks and rep counting
js/motion.js          rep counting and form rules from body landmarks (no camera code)
js/trainer.js         trainer page: camera, MediaPipe Pose, skeleton overlay, voice feedback
js/link.js            pairs the trainer with the phone (PeerJS / WebRTC data channel)
motion-test.html      dev page: runs motion.js on the animated figures to check counting
js/voice.js           builds every spoken line from short parts; plays recorded clips, falls back to the system voice
audio/voice/          recorded coach voice: index.json (line text -> clip) + small .m4a clips
tools/build-voice.py  generates the clips with Kokoro (open-source TTS, voice "Heart")
voice-lines.html      dev page: lists every line the coach can say
icons/                app icons generated from Art Assets/
```

## README images

`tools/readme-shots.html` lays out real app screens in device frames with made-up sample data (it overwrites that origin's PULSE data, so use a fresh browser profile). Scenes `hero`, `trainer` and `strip` are captured at device scale 2 and saved to `docs/images/` as JPEGs.

## Preview on your Mac

Double-click `index.html` (or run `open index.html`). Everything except offline caching works from a local file.

- `gallery.html` shows every animation. Press **Show keyframes** to see the poses.
- `index.html?demo=hiit&step=10` opens the workout player paused on a step, which is handy for mockups.

## How the figures work

There are no image files. Each exercise is a short list of **keyframe poses** in `js/poses.js`, made of joint angles for the torso, arms and legs. `js/figure.js` turns these into a shaped, shaded body and animates between the poses. It also:

- rests the lowest point of the body on the mat automatically, or a chosen contact with `ground` (e.g. `'hN'` keeps the hands on the mat in plank moves),
- keeps planted hands and feet from sliding (`anchor` / `$anc`),
- solves contacts such as "hands and toes both on the floor" (`$fit`; `dx` matches two points horizontally, `x: 'f0'` keeps a point where it was in the first frame),
- keeps feet planted while the hips move with leg IK (`$ik`, used by the bridges and dips),
- starts a frame from the previous solved one (`$prev`),
- foreshortens a swinging leg instead of letting it cut through the mat (`clearFloor`),
- draws legs in front of the torso for seated front views (`legsFront`) and one band loop around both thighs (`props.loopBoth`).

Angles interpolate linearly, so write equivalent angles (e.g. 202 instead of -158) when a limb would otherwise swing the long way round.

To tweak a movement, open `gallery.html`, find the exercise, adjust its angles in `poses.js`, and refresh. `gallery.html?frames=1&samples=8&only=deadBug,squat&body=male` shows 8 evenly spaced moments of each listed move, which catches problems between keyframes.

## Features and where they live

- **Supervised Trainer** (`trainer.html`): open it on a laptop, allow the camera, pick an exercise. MediaPipe Pose (loaded from jsDelivr, model from Google) finds 33 body points; `motion.js` counts reps with a rest → peak → rest state machine on one joint angle and checks form per rep. Every spoken line has an id (e.g. `squat.knees_out`) so recorded voice clips can replace text-to-speech. Video never leaves the laptop. `trainer.html?sim=squat` runs it on the animated figure instead of a camera; add a new exercise by adding an entry to `EX` in `motion.js`.
- **Pairing the trainer with the phone** (`js/link.js`): click **Pair phone** on the trainer to get a 6-digit code, then on the phone go to Settings → Camera trainer → Pair. PeerJS's free signalling server introduces the two devices (it only sees the code); after that, small JSON messages go directly between them. In a workout the phone sends each step; on moves the trainer tracks (`PulseMotion.forAnim`), the trainer's rep count replaces the phone's timer, the phone speaks the trainer's feedback, and it moves on about 3 s after the set is complete. Other moves run on the phone's timer. If the link drops, the phone goes back to its timer for the reps that are left and keeps trying to reconnect. The trainer also runs on a spare phone: it lists the cameras (on iPhone it picks the back ultra-wide lens the first time, which fits a whole body from closer up) and only mirrors selfie cameras. **Calibration** (per exercise, saved on the trainer device): 3 slow, good reps set your start and end of a rep (`PulseMotion.Calibrator`); the tracker then maps your range onto each exercise's `ideal` scale, so counting and depth rules follow your body and camera while torso, hinge and body-line rules stay fixed. **Effort and pace** (`PulseMotion.Activity`): on moves the trainer doesn't count, it measures how fast hands, knees, feet and head move (scaled by torso length) and the rhythm of the most-moving point. In HIIT and warm-ups it compares you with your own best pace earlier in the same interval ("Pick up the pace!", "Keep moving!"); on untracked rep moves it compares your rhythm with the move's tempo ("Slow it down"). Lines go to the phone, at most 3 per step and none in the first or last 4 s; praise at most every 90 s. Cool-down stretches are left alone. **Rough counts** (`PulseMotion.RoughCounter`, HIIT work intervals): moves in `COUNT` pick one signal that peaks once per rep (feet apart for jacks, knee swap for high knees and climbers, hip height for squat jumps and burpees, side-to-side for lateral jumps and twists). The trainer shows "about N" live and the phone says "That round: N." in the rest, compared with the same move earlier in the workout. The interval still runs on the clock. **Holds** (`PulseMotion.HoldCheck`, cool-down stretches, breathing, figure-four): per-animation shape checks in `HOLD` (heel to glutes, fold from the hips, arm across the chest, hips to heels…) that must fail for 2 s after a 5 s settle-in, plus "Stay still and breathe" if wrists and feet keep moving, and "Good, hold it there" once things are steady. **Wait for position**: on those stretches the phone holds its clock ("get in position", up to 12 s) until the trainer sends `inpos` (every shape check passing for 1 s). **Left/right balance**: on one-sided tracked sets ("Left side" then "Right side") the trainer compares the average range of motion (`range` on each rep, reps 2+) and adds e.g. "Your left side moved about 20 percent less than your right." to the set-complete line (`PulseMotion.balance`, under 12% counts as even). **Pilates warm-ups** get a calm-rhythm check at the animation's pace (pelvic tilts get a set-up position check), and **Walk it out** gets "Keep walking gently." / "Let your breathing slow down." **Form video**: with Settings → Camera trainer → Show camera view on, the phone asks for `{t:'video'}` during a workout; the trainer draws the camera image plus skeleton onto a 480-px-wide canvas at about 15 fps and sends `canvas.captureStream()` as a PeerJS media call (receive-only on the phone, no audio). It shows in the corner of the exercise picture: tap to fill the picture, mirror button (mirroring is applied on the trainer so the angle label reads correctly), × to hide for this workout, tap the camera chip to bring it back. **Detail**: each rep is timed in two halves, measured from mid-range to near the deepest point and back, so pauses don't count (`ecc: 'in'` marks moves whose lowering is the first half); a lowering phase under 0.45 s and faster than the lift gets "Control the way down" / "Return slowly, with control". Front-view curls and presses check both arms move together; side-view squats check heel lift. Within a set the trainer compares the last 3 reps with reps 2-4 (range and speed). After each set the phone shows "10 of 12 good reps · …", saves it to `state.form`, lists the sets on the finish screen, and Progress shows each move's latest good-rep share against earlier sessions. Settings → Form coaching: Relaxed (only bigger faults, once they repeat), Normal, Strict (set checks trip sooner). **One app, two roles + sync** (`js/sync.js`): Settings → Use this phone as the trainer sets `settings.role = 'trainer'`; the app then opens `trainer.html` (inside the same installed app, so same storage) until its *Use as workout phone* button switches back. Each device keeps its own ledger (`mine`: history, minutes, kcal, form log) plus copies of other devices' ledgers (`others`, by device id); the history the app shows is recomputed as the sum, so a workout counts once whichever phone ran it. On pairing, after a workout and after a calibration, each side sends its ledgers and calibration in 12 KB pieces over the link; the newest copy of each ledger (and each exercise's calibration) wins. Testing: `trainer.html?sim=squat&auto=1&code=123456` with `index.html?pair=123456`.

- **Progress tab** (`viewProgress` in `app.js`): year heatmap, workouts, time, calories, streaks (rest days don't break them), workout mix.
- **Backup** (Settings): exports a JSON file through the iOS share sheet; import merges without double-counting. Storage key `pulse.v1` holds `settings`, `history` (date → workout ids), `mins`, `kcal`, `lastBackup`.
- **Calories**: `MET` table in `app.js`. Movement cost `(MET − 1) × 3.5 × kg / 200` per minute plus Mifflin–St Jeor resting burn. Needs at least a weight in Settings → About you.
- **Watch demo**: the exercise sheet and the workout player (Demo button, pauses the workout) open a YouTube search (`ytQuery` adds HIIT / Pilates / resistance band context).
- **Voice coach** (`coachEvents` in `app.js`, content in `coach.js`): form tips spread through each move; rep sets count down at the move's tempo with an Inhale/Exhale prompt, a soft tick per rep and "three more, two, last one".
- **Coach voice**: lines are built in `js/voice.js` (`PulseVoice.L`) from reusable parts, so ~400 clips cover every announcement, tip, count and trainer cue. With a clip for every part, the parts play back to back through Web Audio; otherwise the system voice reads the line. Settings → Coach voice switches between Natural and System. The service worker keeps clips in their own `pulse-voice` cache, so they download once and survive app updates.
  - **Regenerating after changing any wording** (coach.js, data.js names, motion.js lines): run `~/.local/share/pulse-kokoro/venv/bin/python tools/build-voice.py` (one-time setup steps are at the top of the script). It only makes clips for new or changed lines (2–3 s each) and removes unused ones. The voice is Kokoro v1.0 "af_heart" (Apache 2.0), so the clips are fine to publish. Then commit `audio/voice/` and bump `VERSION` in `sw.js`.
  - Voice settings are at the top of the script ("Set A": `accent: native-us`, `voice_match: 0`, `native_voice: female`, `expressiveness: 0.8`). `voice_match: 0` means none of the trained voice is used, so the clips are safe to publish.
- **Sounds**: 3-2-1 beeps on timed steps. "Play in Silent Mode" (Settings) uses `navigator.audioSession = 'playback'` so beeps work with the Silent switch on; it can pause music from other apps.
- **Breaks**: `warmBreak` / `coolBreak` in `data.js` add rests between warm-up and cool-down moves (10 s by default, 5 s for the HIIT warm-up).
- **Updates**: the app checks for a new service worker whenever it comes to the front and reloads itself (never mid-workout). Settings shows the version.

---

## GitHub guide (first time)

### One-time setup

1. **Install the GitHub CLI.** Download the macOS installer (`.pkg`) from <https://cli.github.com> and double-click it.
2. **Log in.** In Terminal (or in Claude Code, type `! gh auth login`), answer:
   GitHub.com → HTTPS → *Yes* (authenticate Git) → *Login with a web browser*. Copy the code, press Enter, and approve in the browser.
3. **Connect Git to your login:** `gh auth setup-git`

### Everyday commands

| What | Command |
| --- | --- |
| See what changed | `git status` |
| See the exact changes | `git diff` |
| Stage everything for a commit | `git add -A` |
| Save a snapshot (commit) | `git commit -m "Describe the change"` |
| Upload commits to GitHub | `git push` |
| Download changes from GitHub | `git pull` |
| History | `git log --oneline` |
| Undo uncommitted edits to a file | `git restore path/to/file` |

**Commit** = a saved snapshot on your Mac. **Push** = send your snapshots to GitHub. Nothing appears on the website until you push.

### Turn on GitHub Pages (once)

On GitHub, open the repo → **Settings → Pages** → *Source: Deploy from a branch* → Branch **main**, folder **/ (root)** → **Save**.
About a minute later the app is live at **https://greenvalley86.github.io/pulse/**.

### Install on your iPhone

Open that link in **Safari** → **Share** → **Add to Home Screen**. Launch it once while online so it caches for offline use.

### Shipping an update

1. Make your changes.
2. In `sw.js`, bump `VERSION` (for example `pulse-v1` → `pulse-v2`) so phones download the new files.
3. Run `git add -A && git commit -m "…" && git push`.
4. On the phone, open the app while online. It checks for updates each time it comes to the front and reloads itself once the new version is downloaded (never mid-workout). Settings shows the version number at the bottom.
