# PULSE

*Find your rhythm. Build your strength. Energetic, modern, and versatile.*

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
motion-test.html      dev page: runs motion.js on the animated figures to check counting
icons/                app icons generated from Art Assets/
```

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

- **Supervised Trainer** (`trainer.html`, phase 1): open it on a laptop, allow the camera, pick an exercise. MediaPipe Pose (loaded from jsDelivr, model from Google) finds 33 body points; `motion.js` counts reps with a rest → peak → rest state machine on one joint angle and checks form per rep. Every spoken line has an id (e.g. `squat.knees_out`) so recorded voice clips can replace text-to-speech. Video never leaves the laptop. `trainer.html?sim=squat` runs it on the animated figure instead of a camera; add a new exercise by adding an entry to `EX` in `motion.js`.

- **Progress tab** (`viewProgress` in `app.js`): year heatmap, workouts, time, calories, streaks (rest days don't break them), workout mix.
- **Backup** (Settings): exports a JSON file through the iOS share sheet; import merges without double-counting. Storage key `pulse.v1` holds `settings`, `history` (date → workout ids), `mins`, `kcal`, `lastBackup`.
- **Calories**: `MET` table in `app.js`. Movement cost `(MET − 1) × 3.5 × kg / 200` per minute plus Mifflin–St Jeor resting burn. Needs at least a weight in Settings → About you.
- **Watch demo**: the exercise sheet and the workout player (Demo button, pauses the workout) open a YouTube search (`ytQuery` adds HIIT / Pilates / resistance band context).
- **Voice coach** (`coachEvents` in `app.js`, content in `coach.js`): form tips spread through each move; rep sets count down at the move's tempo with an Inhale/Exhale prompt, a soft tick per rep and "three more, two, last one".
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
