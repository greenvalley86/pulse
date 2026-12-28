/*
 * PULSE coaching cues
 * -------------------
 * Spoken form and breathing tips for every move, keyed by the exercise name in data.js.
 *   breath = the two halves of one rep, in the order you move: [[breath, action], [breath, action]].
 *            Shown on screen in time with each rep, and spoken once at the start.
 *   tips   = short lines the voice coach says during the move (spread across it).
 * A move without an entry simply gets no extra narration.
 */
(function (global) {
  'use strict';

  const COACH = {
    // ---------------------------------------------------------------- HIIT warm-up
    'Jog in place': { tips: ['Breathe in through your nose and out through your mouth. Stay relaxed.'] },
    'High-knee march': { tips: ['Stand tall and brace your core as each knee comes up.'] },
    'Butt-kicker rows': { tips: ['Exhale as you pull your elbows back. Squeeze your shoulder blades.'] },
    'Front kicks': { tips: ['Kick from your hip, not your knee. Keep your chest up.'] },
    'Overhead reach + toe touch': { tips: ['Inhale as you reach up, exhale as you fold down.'] },
    'Walk-downs': { tips: ['Keep a soft bend in your knees. Brace your core in the plank.'] },
    'Reverse lunges': { tips: ['Torso tall, core braced.', 'Push through your front heel to stand.', 'Lower until both knees are at about 90 degrees.'],
      breath: [['Inhale', 'step back and lower'], ['Exhale', 'drive up']] },
    'Side lunges': { tips: ['Push your hips back into the bent leg. Keep your chest up.'] },
    'Fast butt kickers': { tips: ['Quick, light steps. Keep breathing steadily.'] },
    'Squats': { tips: ['Inhale as you sit back, exhale as you stand. Weight in your heels.'] },
    'Curtsy lunges': { tips: ['Keep your hips facing forward. Exhale as you come back up.'] },
    'Jumping jacks': { tips: ['Land softly on the balls of your feet. Find a steady breathing rhythm.'] },

    // ---------------------------------------------------------------- HIIT intervals
    'High knees': { tips: ['Exhale sharply as each knee drives up. Stay on the balls of your feet.'] },
    'Mountain climbers': { tips: ['Shoulders over wrists. Squeeze your core so your hips stay low.'] },
    'Ski squat to sumo squat': { tips: ['Land soft with bent knees. Exhale on every jump.'] },
    'Lateral jumps': { tips: ['Swing your arms for power and land with soft knees.'] },
    'Burpees': { tips: ['Brace your core as you jump back. Exhale as you explode up.'] },
    'Split jumps': { tips: ['Land softly, front knee over your ankle. Exhale on each jump.'] },
    'Side-step jumps': { tips: ['Sit back into the squat, then exhale and drive up.'] },
    'Spider-Man push-ups': { tips: ['Inhale as you lower, exhale as you push. Knee toward your elbow.'] },
    'Single-leg jackknives': { tips: ['Exhale as you crunch up. Keep your lower back on the mat.'] },
    'Broad jumps': { tips: ['Swing your arms back, then forward as you jump. Land soft and stick it.'] },
    'Jumping lunges': { tips: ['Keep your chest tall and land quietly. Exhale as you switch.'] },
    'Round of applause': { tips: ['Use your core to sit down with control. Exhale as you stand up.'] },
    'Fast feet': { tips: ['Stay low, chest up, and keep breathing. Tiny, quick steps.'] },
    'Up & out jacks': { tips: ['Squeeze your shoulder blades as your arms go out.'] },
    'Star jumps': { tips: ['Crouch low, then exhale and explode into a big star.'] },
    'Two knees + switch': { tips: ['Brace your core on each knee drive. Exhale on the switch.'] },
    'Get-ups': { tips: ['Exhale as you crunch up and reach. Inhale as you lie back.'] },
    'Plank jacks': { tips: ['Keep your hips level with your shoulders. Breathe steadily.'] },
    'Power skips': { tips: ['Drive the opposite arm with the knee. Exhale at the top of each skip.'] },
    'Side lunge + centre jump': { tips: ['Sit into the lunge, then exhale as you jump tall.'] },
    'Squat-hold burpees': { tips: ['Stay low between reps. Brace your core as you kick back.'] },
    'Push-ups': { tips: ['Inhale as you lower, exhale as you push. One straight line from head to heels.'] },
    'Russian twists': { tips: ['Exhale as you twist to each side. Turn from your ribs, not just your arms.'] },
    'Oz squats': { tips: ['Sit deep, then exhale and jump. Land soft back into the squat.'] },
    'Power curtsies': { tips: ['Keep your hips square in the curtsy. Exhale as you jump.'] },
    'Two high kicks + jump': { tips: ['Tall posture on the kicks. Exhale as you jump.'] },
    'Rocket squats': { tips: ['Inhale on the way down, then exhale and launch up.'] },
    'Plank pike + knee tuck': { tips: ['Exhale as your hips lift and as your knee comes in.'] },
    'Butt-kicker drops': { tips: ['Light kicks, then sit back and keep your chest up as you touch down.'] },
    'Pulse lunges': { tips: ['Small pulses, front knee over your ankle. Keep breathing.'] },
    'Tricep dip kicks': { tips: ['Elbows point back as you dip. Exhale as you press up and kick.'] },
    'Up-down plank': { tips: ['Squeeze your glutes to stop your hips rocking. Breathe steadily.'] },
    'Front kick + squat': { tips: ['Exhale on the kick. Sit back into the squat and squeeze your glutes up.'] },
    'Stutter jacks': { tips: ['Light, quick steps. Keep your core engaged.'] },
    'Split jump squats': { tips: ['Land with soft knees, then sit back. Exhale on each jump.'] },
    'Fly jacks': { tips: ['Open your chest wide on the fly. Stay light on your feet.'] },
    'Plyo side lunges': { tips: ['Push off the bent leg and exhale. Chest stays up.'] },
    'Squat jumps': { tips: ['Last one. Inhale down, exhale and jump as high as you can.'] },

    // ---------------------------------------------------------------- strength warm-ups
    'Marching in place': { tips: ['Breathe deeply and let your shoulders relax.', 'Lift your knees a little higher now.'] },
    'Arm circles': { tips: ['Keep your shoulders down, away from your ears.', 'Switch direction now.'] },
    'Hip circles': { tips: ['Keep your upper body still and breathe slowly.', 'Switch direction now.'] },
    'Gentle squats': { tips: ['Inhale as you sit back, exhale as you stand.', 'Push your knees out over your toes.'] },
    'Side steps': { tips: ['Soft knees and an easy breath.', 'Make the steps a little wider.'] },
    'Hip hinges': { tips: ['Inhale as you push your hips back, exhale as you stand tall.', 'Keep your back flat and neck long.'] },

    // ---------------------------------------------------------------- strength moves
    'Resistance band squats': { breath: [['Inhale', 'sit back'], ['Exhale', 'drive up']],
      tips: ['Brace your core before each rep.', 'Knees track over your toes. Push through your heels.', 'Squeeze your glutes at the top.'] },
    'Bent-over rows': { breath: [['Exhale', 'pull elbows back'], ['Inhale', 'lower slowly']],
      tips: ['Flat back, chest proud.', 'Squeeze your shoulder blades together at the top.', 'Keep your neck long and look at the floor ahead.'] },
    'Banded glute bridges': { breath: [['Exhale', 'lift your hips'], ['Inhale', 'lower down']],
      tips: ['Press through your heels and push your knees out against the band.', 'Squeeze your glutes at the top without arching your back.', 'Keep your ribs down and your core engaged.'] },
    'Shoulder presses': { breath: [['Exhale', 'press up'], ['Inhale', 'lower to shoulders']],
      tips: ['Tighten your core and glutes so your back stays neutral.', 'Press straight up until your arms are by your ears.', 'Control the way down.'] },
    'Biceps curls': { breath: [['Exhale', 'curl up'], ['Inhale', 'lower slowly']],
      tips: ['Elbows pinned to your sides.', 'No swinging. Stand tall and brace your core.', 'Take your time on the way down.'] },
    'Wall push-ups': { breath: [['Inhale', 'lower to the wall'], ['Exhale', 'push away']],
      tips: ['Body in one straight line from head to heels.', 'Elbows at about 45 degrees, not flared out.', 'Squeeze your core and glutes.'] },
    'Dead bugs': { breath: [['Exhale', 'reach arm and leg out'], ['Inhale', 'bring them back']],
      tips: ['Press your lower back into the mat the whole time.', 'Only go as low as you can keep your back flat.', 'Breathe out fully as you reach.'] },
    'Resistance band deadlifts': { breath: [['Inhale', 'hinge down'], ['Exhale', 'stand tall']],
      tips: ['Push your hips back and keep a soft bend in your knees.', 'Keep the band close to your legs and your back flat.', 'Squeeze your glutes to finish standing tall.'] },
    'Band chest presses': { breath: [['Exhale', 'press forward'], ['Inhale', 'return slowly']],
      tips: ['Keep your shoulders down and back.', 'Press straight out from your chest.', 'Brace your core so your body doesn\'t lean.'] },
    'Lateral band walks': { breath: [['Exhale', 'step out'], ['Inhale', 'step in']],
      tips: ['Stay low in a quarter squat.', 'Keep tension on the band. Don\'t let your feet snap together.', 'Toes forward, chest up.'] },
    'Band pull-aparts': { breath: [['Exhale', 'pull apart'], ['Inhale', 'return slowly']],
      tips: ['Arms straight at chest height.', 'Squeeze your shoulder blades together.', 'Keep your shoulders down, away from your ears.'] },
    'Standing calf raises': { breath: [['Exhale', 'rise up'], ['Inhale', 'lower slowly']],
      tips: ['Rise as high as you can onto the balls of your feet.', 'Pause at the top, then lower slowly.', 'Hold a wall for balance if you need to.'] },
    'Standing cross crunches': { breath: [['Exhale', 'knee to elbow'], ['Inhale', 'reach back up']],
      tips: ['Crunch through your side, not your neck.', 'Squeeze your core as the knee comes up.', 'Stand tall between reps.'] },

    // ---------------------------------------------------------------- Pilates warm-ups
    'Gentle breathing': { tips: ['Breathe in through your nose for four, wide into your ribs.', 'Breathe out slowly and let your shoulders soften.'] },
    'Pelvic tilts': { breath: [['Exhale', 'flatten your back'], ['Inhale', 'release']],
      tips: ['Exhale to flatten your lower back, inhale to release.', 'Small movement from your lower abs. Keep your glutes relaxed.', 'Feel your spine press gently into the mat.'] },
    'Shoulder rolls': { tips: ['Inhale as your shoulders lift, exhale as they roll back and down.', 'Switch direction now.'] },
    'Reach & roll down': { tips: ['Inhale to reach tall, exhale to roll down slowly.', 'Let your head hang and your knees soften.'] },
    'Standing side bends': { tips: ['Exhale as you reach over. Keep both feet grounded.', 'Lengthen up before you bend.'] },

    // ---------------------------------------------------------------- Pilates moves
    'Pilates toe taps': { breath: [['Exhale', 'tap the toe down'], ['Inhale', 'bring it back']],
      tips: ['Keep your knees bent at 90 degrees.', 'Lower back stays pressed into the mat.', 'Draw your navel toward your spine.'] },
    'Single-leg stretches': { breath: [['Exhale', 'extend one leg'], ['Inhale', 'switch']],
      tips: ['Shoulders lifted, lower back down.', 'Pull the bent knee toward your chest.', 'Reach the straight leg long and low.'] },
    'Side-lying leg lifts': { breath: [['Exhale', 'lift'], ['Inhale', 'lower with control']],
      tips: ['Stack your hips. Don\'t roll back.', 'Lead with your heel, toes pointing forward.', 'Keep your waist lifted off the mat.'] },
    'Clamshells': { breath: [['Exhale', 'open the knee'], ['Inhale', 'close slowly']],
      tips: ['Feet stay together.', 'Don\'t let your top hip roll back.', 'Squeeze the side of your glute.'] },
    'Bird dogs': { breath: [['Exhale', 'reach arm and leg'], ['Inhale', 'return']],
      tips: ['Keep your hips level, as if balancing a cup of water on your back.', 'Reach long rather than high.', 'Brace your core.'] },
    'Spine stretches': { breath: [['Exhale', 'round forward'], ['Inhale', 'sit tall']],
      tips: ['Roll forward one vertebra at a time.', 'Scoop your belly in as you reach.', 'Stack back up to sitting tall.'] },
    'Cat-cow stretches': { breath: [['Inhale', 'drop your belly, look up'], ['Exhale', 'round your spine']],
      tips: ['Move one vertebra at a time.', 'Press the floor away as you round.', 'Let your breath lead the movement.'] },
    'Pilates shoulder bridges': { breath: [['Exhale', 'peel up'], ['Inhale', 'roll down']],
      tips: ['Lift one vertebra at a time, tailbone first.', 'Stop at your shoulder blades. Don\'t arch at the top.', 'Roll down slowly, ribs first and tailbone last.'] },
    'Side-lying leg circles': { breath: [['Inhale', 'half circle'], ['Exhale', 'complete the circle']],
      tips: ['Small circles. Keep your hips still.', 'Reverse direction now.', 'Keep the leg long and your waist lifted.'] },
    'Donkey kicks': { breath: [['Exhale', 'press your heel up'], ['Inhale', 'lower']],
      tips: ['Keep your knee bent at 90 degrees.', 'Brace your core so your lower back doesn\'t arch.', 'Squeeze your glute at the top.'] },
    'Fire hydrants': { breath: [['Exhale', 'lift the knee out'], ['Inhale', 'lower']],
      tips: ['Hips stay square to the floor.', 'Lift only as high as you can without leaning.', 'Hands under shoulders, knees under hips.'] },
    'Seated spine twists': { breath: [['Exhale', 'twist'], ['Inhale', 'return to centre']],
      tips: ['Sit tall before you twist.', 'Turn from your waist. Hips stay still.', 'Grow a little taller on every inhale.'] },
    'Figure-four stretches': { tips: ['Breathe out and let your knee fall open.', 'Keep your head and shoulders relaxed on the mat.'] },

    // ---------------------------------------------------------------- cool-downs
    'Walk it out': { tips: ['Slow, deep breaths. In through your nose, out through your mouth.', 'Let your shoulders drop and your heart rate settle.'] },
    'Standing quad stretch': { tips: ['Knees together and hips tucked under. Breathe slowly.'] },
    'Forward fold': { tips: ['With each exhale, let your upper body hang a little lower.'] },
    'Kneeling hip-flexor stretch': { tips: ['Squeeze the glute of your back leg and breathe into the stretch.'] },
    'Cross-body shoulder stretch': { tips: ['Keep your shoulder down and breathe out to relax into it.'] },
    "Child's pose": { tips: ['Breathe into your back and feel it widen.', 'Let your hips sink a little further with every exhale.'] },
    'Deep breathing': { tips: ['Inhale for four.', 'Exhale for six. Notice how you feel.'] },
    'Knees to chest': { tips: ['Breathe into your lower back.', 'Rock gently from side to side.'] },
    'Supine twist': { tips: ['Exhale and let your knees sink toward the floor. Keep both shoulders down.'] },
    'Chest opener': { tips: ['Inhale to lift your chest, exhale to draw your shoulders down.'] },
    'Calf stretch': { tips: ['Press your back heel down and breathe slowly.'] }
  };

  // Breathing guide for timed moves (rep moves use breath above).
  //   pairs + per: an inhale/exhale pair shown in time with the animation; per = reps in one animation loop
  //   rhythm: one steady instruction for fast moves (too quick to cue each breath)
  // Holds, stretches and breathing moves without an entry get paced breathing: in for 4, out for 6.
  // rhythm phrases read after "Breathe": short enough for the pill on the exercise picture
  const R = { jump: 'out as you jump', fast: 'quick and steady', effort: 'out on the effort', plank: 'steady, core braced', easy: 'easy and steady' };
  const TIMED = {
    // warm-ups
    'Jog in place': { rhythm: 'in nose, out mouth' }, 'High-knee march': { rhythm: R.easy },
    'Butt-kicker rows': { rhythm: 'out on each pull' }, 'Front kicks': { rhythm: 'out on each kick' },
    'Overhead reach + toe touch': { pairs: [['Inhale', 'reach up'], ['Exhale', 'fold down']], per: 1 },
    'Walk-downs': { rhythm: 'out as you walk out' },
    'Reverse lunges': { pairs: [['Inhale', 'step back'], ['Exhale', 'drive up']], per: 2 },
    'Side lunges': { pairs: [['Inhale', 'lunge'], ['Exhale', 'push back']], per: 2 },
    'Fast butt kickers': { rhythm: R.fast }, 'Jumping jacks': { rhythm: 'find a steady rhythm' },
    'Squats': { pairs: [['Inhale', 'sit back'], ['Exhale', 'stand up']], per: 1 },
    'Curtsy lunges': { pairs: [['Inhale', 'lower'], ['Exhale', 'stand']], per: 2 },
    'Marching in place': { rhythm: 'deep and relaxed' }, 'Arm circles': { rhythm: R.easy },
    'Hip circles': { rhythm: 'slow and easy' }, 'Side steps': { rhythm: R.easy },
    'Gentle squats': { pairs: [['Inhale', 'sit back'], ['Exhale', 'stand up']], per: 1 },
    'Hip hinges': { pairs: [['Inhale', 'hips back'], ['Exhale', 'stand tall']], per: 1 },
    'Shoulder rolls': { pairs: [['Inhale', 'shoulders up'], ['Exhale', 'roll back and down']], per: 1 },
    'Reach & roll down': { pairs: [['Inhale', 'reach tall'], ['Exhale', 'roll down']], per: 1 },
    'Standing side bends': { pairs: [['Inhale', 'lengthen up'], ['Exhale', 'reach over']], per: 2 },
    // HIIT work
    'High knees': { rhythm: R.fast }, 'Mountain climbers': { rhythm: R.fast }, 'Fast feet': { rhythm: R.fast },
    'Ski squat to sumo squat': { rhythm: R.jump }, 'Lateral jumps': { rhythm: R.jump }, 'Side-step jumps': { rhythm: R.jump },
    'Burpees': { rhythm: 'out as you jump up' }, 'Squat-hold burpees': { rhythm: 'out as you jump up' },
    'Split jumps': { rhythm: R.jump }, 'Jumping lunges': { rhythm: R.jump }, 'Split jump squats': { rhythm: R.jump },
    'Broad jumps': { rhythm: 'out as you jump' }, 'Star jumps': { rhythm: 'out as you explode up' },
    'Squat jumps': { rhythm: 'in down, out up' }, 'Rocket squats': { rhythm: 'out as you jump' },
    'Power skips': { rhythm: R.jump }, 'Plyo side lunges': { rhythm: R.jump }, 'Side lunge + centre jump': { rhythm: R.jump },
    'Up & out jacks': { rhythm: R.fast }, 'Fly jacks': { rhythm: R.fast }, 'Stutter jacks': { rhythm: R.fast }, 'Plank jacks': { rhythm: R.plank },
    'Spider-Man push-ups': { rhythm: 'in down, out up' }, 'Push-ups': { pairs: [['Inhale', 'lower'], ['Exhale', 'push up']], per: 1 },
    'Single-leg jackknives': { rhythm: 'out as you crunch' }, 'Russian twists': { rhythm: 'out on each twist' },
    'Plank pike + knee tuck': { rhythm: R.plank }, 'Up-down plank': { rhythm: R.plank },
    'Round of applause': { rhythm: R.effort }, 'Two knees + switch': { rhythm: R.effort }, 'Get-ups': { rhythm: R.effort },
    'Oz squats': { rhythm: R.effort }, 'Power curtsies': { rhythm: R.jump }, 'Two high kicks + jump': { rhythm: R.effort },
    'Butt-kicker drops': { rhythm: R.effort }, 'Pulse lunges': { rhythm: 'short and steady' },
    'Tricep dip kicks': { rhythm: 'in down, out up' }, 'Front kick + squat': { rhythm: R.effort },
    // cool-down walk
    'Walk it out': { rhythm: 'slow it down' }
  };
  Object.entries(TIMED).forEach(([n, b]) => { COACH[n] = Object.assign({}, COACH[n] || {}, { timedBreath: b }); });

  global.PulseCoach = COACH;
})(window);
