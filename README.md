<p align="center">
  <img src="docs/images/hero.jpg" alt="PULSE on iPhone: today's workout, a shoulder press with a breathing cue, and a year of progress" width="100%">
</p>

<p align="center">
  <a href="https://greenvalley86.github.io/pulse/"><img src="docs/btn-open.svg" alt="Open PULSE" height="44"></a>
  &nbsp;
  <a href="https://greenvalley86.github.io/pulse/trainer.html"><img src="docs/btn-trainer.svg" alt="Open the Trainer" height="44"></a>
  &nbsp;
  <a href="#install-on-iphone"><img src="docs/btn-install.svg" alt="Install on iPhone" height="44"></a>
</p>

<p align="center"><b>Find your rhythm. Build your strength.</b><br>
A free home-workout app with a voice coach, and a camera trainer that counts your reps and checks your form.<br>
All you need is a resistance band and a mat.</p>

---

## What's inside

**A full week of workouts, about 25–30 minutes each.**

| Mon | Tue | Wed | Thu | Fri | Sat | Sun |
| :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| Rest | HIIT | Strength A | Pilates A | HIIT | Strength B | Pilates B |

- 🏃‍♀️ **Animated guide for every move.** A figure shows each exercise, with form tips and an easier option.
- 🎙️ **A voice coach.** It announces each move, counts your reps, reminds you about form, and tells you when to breathe in and out.
- 🫁 **A breathing guide on every move.** "Exhale, drive up" in time with each rep, a steady rhythm on fast HIIT moves, and slow paced breathing on stretches.
- 📅 **Progress you can see.** A year-at-a-glance calendar, streaks (rest days don't break them), minutes, estimated calories and your workout mix.
- 📴 **Works offline**, installs to your Home Screen, and supports light and dark mode.

<p align="center">
  <img src="docs/images/screens.jpg" alt="Weekly plan, a HIIT interval with a breathing cue, a one-sided Pilates move, and per-move form progress" width="100%">
</p>

## The camera trainer

Prop up a second phone or open a laptop, and its camera becomes your personal trainer. It pairs with the phone running your workout.

<p align="center">
  <img src="docs/images/trainer.jpg" alt="The trainer tracking a shoulder press on a laptop, with the live form view on the paired phone" width="100%">
</p>

- 🔢 **Counts your reps** on 16 strength and Pilates moves. Your phone moves on when the set is done.
- 🧑‍🏫 **Checks your form** as you go: *"Sit a little deeper"*, *"Keep your elbows by your sides"*, *"Control the way down"*, *"Your last few reps got shallower."*
- ⚖️ **Compares left and right** on one-sided moves: *"Your left side moved about 20 percent less than your right."*
- 🔥 **Coaches effort and pace** on HIIT, gives a rough count of each round (*"That round: 38. More than last time!"*), and checks your position in stretches.
- 🪞 **Shows you your form** live on your workout phone, with the tracking lines drawn on.
- 🎯 **Fits your body.** Calibrate any move with three good reps, and choose Relaxed, Normal or Strict coaching.
- 🔄 **Keeps both phones in sync.** Use either phone in either role, and your history and progress match on both.

### Privacy

Everything runs on your devices. There are no accounts, no ads and no analytics. Pose tracking runs in the browser, and the camera picture stays on the trainer. If you turn on the live form view, it goes to your paired phone over an encrypted direct link, and nothing is recorded or saved. To introduce the two devices, a free public pairing service (PeerJS) sees the 6-digit code and the devices' network addresses, but never your video or workout data. Your history lives on your phones. Export a backup from Settings anytime.

## Install on iPhone

1. Open **[greenvalley86.github.io/pulse](https://greenvalley86.github.io/pulse/)** in **Safari**.
2. Tap **Share**, then **Add to Home Screen**.
3. Open PULSE from your Home Screen once while you're online. After that it works offline.

**To use the camera trainer:** on a second phone, open PULSE and go to **Settings → Use this phone as the trainer**. Or open the [Trainer](https://greenvalley86.github.io/pulse/trainer.html) on a laptop. Tap **Pair phone**, then enter the code on your workout phone under **Settings → Camera trainer → Pair**. An iPhone 12 or newer works well as the trainer. A recent phone tracks fastest.

PULSE is built for iPhone and also works in other modern browsers.

## Built with

- Plain HTML, CSS and JavaScript, with no frameworks and no build step
- [MediaPipe Pose Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker) for body tracking in the browser
- [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M), an open-source text-to-speech model, for the coach's voice (pre-recorded clips)
- [PeerJS](https://peerjs.com) (WebRTC) for the direct link between the trainer and your phone

Curious how it works or want to tinker? See the **[developer notes](DEVELOPMENT.md)**.

## Disclaimer

PULSE is a hobby project, not medical advice. The camera's form feedback is a helpful guide, not a guarantee. Single-camera tracking can be off by 10–15 degrees. Check with a professional before starting a new exercise program, and stop if something hurts.

## License

[GPL-3.0](LICENSE)
