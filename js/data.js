/*
 * PULSE workout plan
 * ------------------
 * Edit this file to change exercises, reps, timings or cues.
 *   a     = animation id (see js/poses.js)
 *   t     = seconds (timed moves)
 *   reps  = rep count; duration = reps x tempo (rounded to 5 s)
 *   side  = 'split' -> two steps (left then right), 'alt' -> one step, alternate sides
 *   warmBreak / coolBreak = seconds of rest between warm-up / cool-down moves (default 10)
 * Spoken form and breathing tips live in js/coach.js.
 */
(function (global) {
  'use strict';

  const WORKOUTS = {
    // ------------------------------------------------------------------ HIIT
    hiit: {
      id: 'hiit', type: 'hiit', name: 'HIIT Mix', short: 'HIIT',
      tagline: 'A new move every interval',
      focus: 'Total-body cardio, legs and core',
      equipment: 'Mat only',
      work: 20, rest: 10, breakSec: 30, warmBreak: 5,
      warmupNote: 'Cardio warm-up, 25 seconds per move',
      warmup: [
        { n: 'Jog in place', a: 'jog', t: 25, cue: 'Start light. Get your feet moving.' },
        { n: 'High-knee march', a: 'highKneeMarch', t: 25, cue: 'Pull each knee up as high as you can. Bring your arms in.' },
        { n: 'Butt-kicker rows', a: 'buttKickRows', t: 25, cue: 'Reach forward, pull your elbows back and kick your heel toward your glutes.' },
        { n: 'Front kicks', a: 'frontKicks', t: 25, cue: 'Alternate easy kicks out in front.' },
        { n: 'Overhead reach + toe touch', a: 'overheadToeTouch', t: 25, cue: 'Windmill your arms up, then fold down with a flat back.' },
        { n: 'Walk-downs', a: 'walkDown', t: 25, cue: 'Walk your hands out to a tall plank, then walk back up.' },
        { n: 'Reverse lunges', a: 'reverseLunge', t: 25, cue: 'Step back and drop straight down. Squeeze your glutes.' },
        { n: 'Side lunges', a: 'sideLunge', t: 25, cue: 'Sink into one hip and keep the other leg straight.' },
        { n: 'Fast butt kickers', a: 'buttKicks', t: 25, cue: 'Light on your feet. Pick up the pace.' },
        { n: 'Squats', a: 'squat', t: 25, cue: 'Feet shoulder-width, weight in your heels, chest up.' },
        { n: 'Curtsy lunges', a: 'curtsyLunge', t: 25, cue: 'Step back and behind, then return to centre.' },
        { n: 'Jumping jacks', a: 'jumpingJacks', t: 25, cue: 'Full range of motion, then build speed.' }
      ],
      blocks: [
        { name: 'Block 1', items: [
          { n: 'High knees', a: 'highKnees', cue: 'Knees high, land softly, move fast.', easy: 'March with high knees.' },
          { n: 'Mountain climbers', a: 'mountainClimbers', cue: 'Drive your knees in fast and keep your core pulled in.', easy: 'Step one foot in at a time.' },
          { n: 'Ski squat to sumo squat', a: 'skiSumo', cue: 'Hop from narrow to wide, landing softly in a squat.', easy: 'Step out and in instead of jumping.' },
          { n: 'Lateral jumps', a: 'lateralJumps', cue: 'Jump as far as you can to each side.', easy: 'Big side steps.' },
          { n: 'Burpees', a: 'burpee', cue: 'Hands down, jump back, jump in, explode up.', easy: 'Step back and in; skip the jump.' },
          { n: 'Split jumps', a: 'splitJump', cue: 'Jump and switch your stance in the air.', easy: 'Alternating reverse lunges.' },
          { n: 'Side-step jumps', a: 'sideStepJump', cue: 'Squat, step to the side and explode upward.', easy: 'Squat and step without the jump.' },
          { n: 'Spider-Man push-ups', a: 'spiderPushup', cue: 'Bring a knee toward your elbow as you lower down.', easy: 'Knees down, or skip the knee drive.' },
          { n: 'Single-leg jackknives', a: 'jackknife', cue: 'Crunch up and reach for one raised leg, then switch.', easy: 'Bend the lower knee and keep the foot down.' },
          { n: 'Broad jumps', a: 'broadJump', cue: 'Swing your arms, jump forward as far as you can, then turn and go again.', easy: 'Long step forward instead of a jump.' },
          { n: 'Jumping lunges', a: 'splitJump', cue: 'Drop into a lunge and switch legs in the air.', easy: 'Come to centre, then lunge with the other leg.' },
          { n: 'Round of applause', a: 'roundOfApplause', cue: 'Sit down and clap your feet, then stand up and clap overhead.', easy: 'Squat to a chair height instead of the floor.' },
          { n: 'Fast feet', a: 'fastFeet', cue: 'Sink into a squat and move your feet as fast as you can.', easy: 'Stay a little taller.' },
          { n: 'Up & out jacks', a: 'upOutJacks', cue: 'Arms out, then in front. Build the pace.', easy: 'Step-out jacks.' },
          { n: 'Star jumps', a: 'starJump', cue: 'Crouch, then explode into a star shape.', easy: 'Jumping jacks or step jacks.' },
          { n: 'Two knees + switch', a: 'twoKneesSwitch', cue: 'Two knee drives on one side, then a quick hop to switch.', easy: 'Two marches and switch.' }
        ] },
        { name: 'Block 2', items: [
          { n: 'Get-ups', a: 'getUps', cue: 'Crunch up and tap a toe, lie back, then reach for the other toe.', easy: 'Keep the knees bent and reach to the knees.' },
          { n: 'Plank jacks', a: 'plankJacks', cue: 'Hop your feet apart and together in a straight-line plank.', easy: 'Step your feet out and in.' },
          { n: 'Power skips', a: 'powerSkips', cue: 'Drive a knee up and jump as high as you can, alternating.', easy: 'Skip without the jump.' },
          { n: 'Side lunge + centre jump', a: 'sideLungeJump', cue: 'Lunge to one side, then jump tall in the centre.', easy: 'Side lunge and rise onto your toes.' },
          { n: 'Squat-hold burpees', a: 'squatHoldBurpee', cue: 'Hold your squat between burpees and kick back each time.', easy: 'Step back to plank instead of jumping.' },
          { n: 'Push-ups', a: 'pushup', cue: 'Choose your level and keep your core tight.', easy: 'Knees down, or hold a high plank.' },
          { n: 'Russian twists', a: 'russianTwist', cue: 'Rotate your trunk with full range of motion. Range beats speed.', easy: 'Keep your feet on the floor.' },
          { n: 'Oz squats', a: 'ozSquat', cue: 'Squat, jump up hard and click your heels together.', easy: 'Squat and rise onto your toes.' },
          { n: 'Power curtsies', a: 'powerCurtsy', cue: 'Curtsy behind yourself, then jump in the centre.', easy: 'Curtsy lunges without the jump.' },
          { n: 'Two high kicks + jump', a: 'highKicksJump', cue: 'Kick, kick, then jump up hard on the same foot.', easy: 'Kick, kick, knee lift.' }
        ] },
        { name: 'Block 3', items: [
          { n: 'Rocket squats', a: 'rocketSquat', cue: 'Sink down in three stages, then jump as high as you can.', easy: 'Three-stage squat, stand tall.' },
          { n: 'Plank pike + knee tuck', a: 'plankPikeKnee', cue: 'Push your hips up, back to plank, then bring a knee in.', easy: 'Skip the pike and alternate knee tucks.' },
          { n: 'Butt-kicker drops', a: 'buttKickDrop', cue: 'Three butt kicks, then drop into a squat and touch the floor.', easy: 'Three kicks and a half squat.' },
          { n: 'Pulse lunges', a: 'pulseLunge', cue: 'Three small pulses in the lunge, then switch legs.', easy: 'Step to switch instead of jumping.' },
          { n: 'Tricep dip kicks', a: 'tricepDipKick', cue: 'Dip with your fingers pointing forward, press up and kick a foot out.', easy: 'Dips only, no kick.' },
          { n: 'Up-down plank', a: 'upDownPlank', cue: 'Elbows to hands, then back down. Lead with a different arm each time.', easy: 'Do it from your knees.' },
          { n: 'Front kick + squat', a: 'kickSquat', cue: 'One kick, one squat. Squeeze your glutes on the way up.', easy: 'Smaller kick, shallower squat.' },
          { n: 'Stutter jacks', a: 'stutterJacks', cue: 'Break each jack into small steps: one, two, three.', easy: 'Step it out.' },
          { n: 'Split jump squats', a: 'splitJumpSquat', cue: 'Apart, apart, and down. Lead with a different leg each time.', easy: 'Step wide and squat.' },
          { n: 'Fly jacks', a: 'flyJacks', cue: 'Light on your feet with a chest-fly arm swing.', easy: 'Step-out jacks with the arm swing.' },
          { n: 'Plyo side lunges', a: 'plyoSideLunge', cue: 'Lunge, tap your heel, then come back to centre.', easy: 'Side lunge without the hop.' },
          { n: 'Squat jumps', a: 'squatJump', cue: 'Finish strong. Jump as high as you can and land soft.', easy: 'Squats with a heel raise.' }
        ] }
      ],
      cooldown: [
        { n: 'Walk it out', a: 'walkInPlace', t: 60, cue: 'Slow your breathing and let your heart rate come down.' },
        { n: 'Standing quad stretch', a: 'quadStretch', t: 30, side: 'split', cue: 'Hold your ankle, knees together, hips tucked.' },
        { n: 'Forward fold', a: 'hamstringStretch', t: 30, cue: 'Soft knees. Let your head hang heavy.' },
        { n: 'Kneeling hip-flexor stretch', a: 'hipFlexorStretch', t: 30, side: 'split', cue: 'Tuck your pelvis and shift your hips forward gently.' },
        { n: 'Cross-body shoulder stretch', a: 'crossBodyShoulder', t: 20, side: 'split', cue: 'Draw your arm across your chest. Keep your shoulder down.' },
        { n: "Child's pose", a: 'childsPose', t: 30, cue: 'Sink your hips back and breathe into your back.' },
        { n: 'Deep breathing', a: 'breathingSeated', t: 20, cue: 'Inhale for 4, exhale for 6. Drink some water. Great work.' }
      ]
    },

    // ------------------------------------------------------------ STRENGTH A
    strengthA: {
      id: 'strengthA', type: 'strength', name: 'Strength A', short: 'Strength',
      tagline: 'Thighs, glutes, back & arms',
      focus: 'Full body, with extra work for thighs, glutes, back and arms',
      equipment: 'Resistance band + mat',
      rounds: 2, tempo: 3.5, roundBreak: 60,
      warmupNote: '4-minute warm-up',
      warmup: [
        { n: 'Marching in place', a: 'march', t: 60, cue: 'Easy pace. Swing your arms and lift your knees.' },
        { n: 'Arm circles', a: 'armCircles', t: 60, cue: 'Small circles that grow bigger. Reverse halfway.' },
        { n: 'Hip circles', a: 'hipCircles', t: 60, cue: 'Hands on hips, draw big slow circles. Switch direction halfway.' },
        { n: 'Gentle squats', a: 'gentleSquat', t: 60, cue: 'Half-depth squats to wake up your hips and knees.' }
      ],
      exercises: [
        { n: 'Resistance band squats', a: 'bandSquat', reps: 12, target: 'Thighs and glutes', cue: 'Push your hips backward as if sitting in a chair.' },
        { n: 'Bent-over rows', a: 'bentOverRow', reps: 12, target: 'Back and arms', cue: 'Keep your back neutral and pull your elbows backward.' },
        { n: 'Banded glute bridges', a: 'gluteBridge', reps: 15, tempo: 3, target: 'Glutes and hamstrings', cue: 'Lift your hips and squeeze your glutes at the top.' },
        { n: 'Shoulder presses', a: 'shoulderPress', reps: 12, repsLabel: '10–12 reps', target: 'Shoulders and triceps', cue: 'Press upward without arching your back.' },
        { n: 'Biceps curls', a: 'bicepCurl', reps: 12, target: 'Upper arms', cue: 'Keep your elbows close to your sides.' },
        { n: 'Wall push-ups', a: 'wallPushup', reps: 12, target: 'Chest and triceps', cue: 'Slowly lower your chest toward the wall and push back.' },
        { n: 'Dead bugs', a: 'deadBug', reps: 8, side: 'alt', tempo: 3, target: 'Abdominal muscles and stability', cue: 'Extend opposite arms and legs slowly.' }
      ],
      cooldown: [
        { n: 'Standing quad stretch', a: 'quadStretch', t: 25, side: 'split', cue: 'Hold your ankle, knees together, stand tall.' },
        { n: 'Forward fold', a: 'hamstringStretch', t: 30, cue: 'Soft knees. Let your upper body hang.' },
        { n: 'Cross-body shoulder stretch', a: 'crossBodyShoulder', t: 25, side: 'split', cue: 'Draw your arm across your chest to stretch the back of your shoulder.' },
        { n: "Child's pose", a: 'childsPose', t: 50, cue: 'Sink your hips back and breathe into your upper back.' }
      ]
    },

    // ------------------------------------------------------------- PILATES A
    pilatesA: {
      id: 'pilatesA', type: 'pilates', name: 'Pilates A', short: 'Pilates',
      tagline: 'Core, waist, glutes & posture',
      focus: 'Abdominals, waist, glutes and posture',
      equipment: 'Mat (band for clamshells optional)',
      rounds: 2, tempo: 4, transition: 15, roundBreak: 30,
      pace: 'Slow, controlled pace',
      warmupNote: '3-minute warm-up',
      warmup: [
        { n: 'Gentle breathing', a: 'breathingSupine', t: 60, cue: 'Breathe wide into your ribs. Let your belly soften on the exhale.' },
        { n: 'Pelvic tilts', a: 'pelvicTilt', t: 60, cue: 'Small, easy tilts to mobilise your lower back.' },
        { n: 'Shoulder rolls', a: 'shoulderRolls', t: 60, cue: 'Lift, roll back and drop. Reverse halfway.' }
      ],
      exercises: [
        { n: 'Pelvic tilts', a: 'pelvicTilt', reps: 12, cue: 'Gently tilt your pelvis to flatten your lower back toward the mat.' },
        { n: 'Pilates toe taps', a: 'toeTaps', reps: 10, side: 'alt', tempo: 3, cue: 'Lower one foot toward the floor while keeping your core stable.' },
        { n: 'Single-leg stretches', a: 'singleLegStretch', reps: 10, side: 'alt', tempo: 3, cue: 'Alternate extending each leg. Keep your head down if more comfortable.' },
        { n: 'Side-lying leg lifts', a: 'sideLyingLegLift', reps: 12, side: 'split', tempo: 3, cue: 'Lift your top leg without rotating your hips.' },
        { n: 'Clamshells', a: 'clamshell', reps: 15, side: 'split', tempo: 3, cue: 'Keep your feet together as you open your top knee.' },
        { n: 'Bird dogs', a: 'birdDog', reps: 10, side: 'alt', tempo: 3.5, cue: 'Extend your opposite arm and leg without rotating your torso.' },
        { n: 'Spine stretches', a: 'spineStretch', reps: 8, tempo: 5, cue: 'Sit tall and gently reach forward.' }
      ],
      cooldown: [
        { n: "Child's pose", a: 'childsPose', t: 45, cue: 'Let your hips sink and your back lengthen.' },
        { n: 'Knees to chest', a: 'kneesToChest', t: 45, cue: 'Hug your knees in and rock gently side to side.' },
        { n: 'Supine twist', a: 'supineTwist', t: 30, side: 'split', cue: 'Drop your knees to one side. Keep both shoulders on the mat.' },
        { n: 'Deep breathing', a: 'breathingSeated', t: 30, cue: 'Sit tall. Inhale for 4, exhale for 6.' }
      ]
    },

    // ------------------------------------------------------------ STRENGTH B
    strengthB: {
      id: 'strengthB', type: 'strength', name: 'Strength B', short: 'Strength',
      tagline: 'Glutes, hamstrings, chest & shoulders',
      focus: 'Full body, with extra work for glutes, hamstrings, chest and shoulders',
      equipment: 'Resistance band + mat (chair optional)',
      rounds: 2, tempo: 3.5, roundBreak: 60,
      warmupNote: '4-minute warm-up',
      warmup: [
        { n: 'Marching in place', a: 'march', t: 60, cue: 'Easy pace. Swing your arms and lift your knees.' },
        { n: 'Side steps', a: 'sideSteps', t: 60, cue: 'Step side to side with soft knees and an easy arm swing.' },
        { n: 'Arm circles', a: 'armCircles', t: 60, cue: 'Small circles that grow bigger. Reverse halfway.' },
        { n: 'Hip hinges', a: 'hipHinge', t: 60, cue: 'Hands on hips. Push your hips back with a flat back, then stand tall.' }
      ],
      exercises: [
        { n: 'Reverse lunges', a: 'reverseLunge', reps: 10, side: 'alt', tempo: 3.5, target: 'Thighs and glutes', cue: 'Step backward and gently lower your body. Use a chair for balance if needed.' },
        { n: 'Resistance band deadlifts', a: 'bandDeadlift', reps: 12, target: 'Hamstrings and glutes', cue: 'Hinge at your hips while keeping your back neutral.' },
        { n: 'Band chest presses', a: 'bandChestPress', reps: 12, target: 'Chest and triceps', cue: 'Press both arms forward in a controlled movement.' },
        { n: 'Lateral band walks', a: 'lateralBandWalk', reps: 12, side: 'split', sideLabels: ['To the right', 'To the left'], repsLabel: '12 steps each way', tempo: 2.5, target: 'Glutes and outer thighs', cue: 'Slightly bend your knees and take controlled sideways steps.' },
        { n: 'Band pull-aparts', a: 'bandPullApart', reps: 12, target: 'Upper back and shoulders', cue: 'Pull the band apart at chest height.' },
        { n: 'Standing calf raises', a: 'calfRaise', reps: 15, tempo: 2.7, target: 'Calves and balance', cue: 'Rise onto your toes and slowly lower your heels.' },
        { n: 'Standing cross crunches', a: 'crossCrunch', reps: 10, side: 'alt', tempo: 2.5, target: 'Core and obliques', cue: 'Bring your knee toward your opposite elbow.' }
      ],
      cooldown: [
        { n: 'Forward fold', a: 'hamstringStretch', t: 30, cue: 'Soft knees. Feel the stretch along the backs of your legs.' },
        { n: 'Standing quad stretch', a: 'quadStretch', t: 25, side: 'split', cue: 'Hold your ankle, knees together, stand tall.' },
        { n: 'Chest opener', a: 'chestOpener', t: 30, cue: 'Clasp your hands behind you and lift your chest.' },
        { n: 'Calf stretch', a: 'calfStretch', t: 20, side: 'split', cue: 'Press your back heel into the floor.' },
        { n: "Child's pose", a: 'childsPose', t: 30, cue: 'Sink your hips back and breathe.' }
      ]
    },

    // ------------------------------------------------------------- PILATES B
    pilatesB: {
      id: 'pilatesB', type: 'pilates', name: 'Pilates B', short: 'Pilates',
      tagline: 'Stability, flexibility & recovery',
      focus: 'Whole-body stability, legs, glutes, flexibility and recovery. Gentler than Pilates A.',
      equipment: 'Mat',
      rounds: 2, tempo: 4, transition: 15, roundBreak: 30,
      pace: 'Gentle. Take your time.',
      warmupNote: '3-minute warm-up',
      warmup: [
        { n: 'Gentle breathing', a: 'breathingSeated', t: 45, cue: 'Sit tall. Breathe slowly into your ribs and back.' },
        { n: 'Reach & roll down', a: 'reachRollDown', t: 45, cue: 'Reach tall, then roll down one vertebra at a time.' },
        { n: 'Standing side bends', a: 'sideBend', t: 45, cue: 'Reach up and over, alternating sides.' },
        { n: 'Hip circles', a: 'hipCircles', t: 45, cue: 'Slow circles. Switch direction halfway.' }
      ],
      exercises: [
        { n: 'Cat-cow stretches', a: 'catCow', reps: 10, tempo: 5, cue: 'Gently alternate rounding and extending your spine.' },
        { n: 'Pilates shoulder bridges', a: 'shoulderBridge', reps: 12, tempo: 5, cue: 'Slowly lift and lower your spine and hips.' },
        { n: 'Side-lying leg circles', a: 'legCircles', reps: 20, side: 'split', tempo: 2.5, repsLabel: '10 each direction', cue: 'Make small, controlled circles with your top leg. Reverse halfway.' },
        { n: 'Donkey kicks', a: 'donkeyKick', reps: 12, side: 'split', tempo: 3, cue: 'Lift your bent leg without arching your lower back.' },
        { n: 'Fire hydrants', a: 'fireHydrant', reps: 12, side: 'split', tempo: 3, cue: 'Lift your bent knee sideways while keeping your hips stable.' },
        { n: 'Seated spine twists', a: 'seatedTwist', reps: 8, side: 'alt', tempo: 4, cue: 'Sit tall and gently rotate your upper body.' },
        { n: 'Figure-four stretches', a: 'figureFour', t: 30, side: 'split', cue: 'Gently stretch your hips and glutes.' }
      ],
      cooldown: [
        { n: 'Knees to chest', a: 'kneesToChest', t: 40, cue: 'Hug your knees in and breathe into your lower back.' },
        { n: 'Supine twist', a: 'supineTwist', t: 30, side: 'split', cue: 'Let your knees fall to one side. Look the other way if comfortable.' },
        { n: "Child's pose", a: 'childsPose', t: 40, cue: 'Rest your forehead down and let go.' },
        { n: 'Deep breathing', a: 'breathingSeated', t: 40, cue: 'Inhale for 4, exhale for 6. Notice how you feel.' }
      ]
    }
  };

  // JS getDay(): 0 = Sunday
  const SCHEDULE = ['pilatesB', 'rest', 'hiit', 'strengthA', 'pilatesA', 'hiit', 'strengthB'];
  const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first

  const coachFor = n => (global.PulseCoach && global.PulseCoach[n]) || {};
  // Rep-based moves: the player counts reps down at the move's tempo instead of showing a timer.
  const repStep = (ex, count, perRep) => ({ reps: count, repDur: perRep, dur: Math.round(count * perRep * 10) / 10, isReps: true });

  // Expand a workout into a flat list of timed steps.
  function buildSteps(w, opts) {
    opts = opts || {};
    const steps = [];
    // breathGuide on timed moves: {pairs, per} in time with the animation, {rhythm} text, or {paced: [4, 6]} for holds
    const guide = (st, c) => st.isReps ? null : c.timedBreath || (st.a ? { paced: [4, 6] } : null);
    const push = st => { const c = coachFor(st.n); steps.push(Object.assign({}, st, { tips: c.tips || [], breath: c.breath || null, breathGuide: guide(st, c) })); };
    const pushTimed = (item, kind, section) => {
      if (item.side === 'split') {
        const labels = item.sideLabels || ['Left side', 'Right side'];
        push(Object.assign({}, item, { kind, section, dur: item.t, sideLabel: labels[0], mirror: false }));
        push(Object.assign({}, item, { kind, section, dur: item.t, sideLabel: labels[1], mirror: true }));
      } else push(Object.assign({}, item, { kind, section, dur: item.t }));
    };
    // Warm-up and cool-down moves with a short breather in between
    const pushFlow = (items, kind, section, gap) => items.forEach((it, i) => {
      pushTimed(it, kind, section);
      if (i < items.length - 1 && gap > 0) {
        const nx = items[i + 1];
        steps.push({ kind: 'rest', section, n: 'Short break', dur: gap, tips: [], breath: null,
          cue: kind === 'warmup' ? `Shake it out. Get ready for ${nx.n.toLowerCase()}.` : `Take a breath and set up for ${nx.n.toLowerCase()}.` });
      }
    });
    pushFlow(w.warmup, 'warmup', 'Warm-up', w.warmBreak === undefined ? 10 : w.warmBreak);

    if (w.type === 'hiit') {
      steps.push({ kind: 'ready', section: 'Get ready', n: 'Get ready', dur: 10, tips: [], breath: null, cue: 'Take a deep breath. 20 seconds on, 10 seconds rest.' });
      w.blocks.forEach((b, bi) => {
        b.items.forEach((it, i) => {
          push(Object.assign({}, it, { kind: 'work', section: b.name, dur: w.work, repsText: w.work + ' seconds', round: bi + 1 }));
          const lastInBlock = i === b.items.length - 1;
          if (!lastInBlock) steps.push({ kind: 'rest', section: b.name, tips: [], breath: null, n: 'Rest', dur: w.rest, cue: 'Keep your feet moving. A light boxer shuffle is fine.' });
          else if (bi < w.blocks.length - 1) steps.push({ kind: 'break', section: b.name, tips: [], breath: null, n: 'Water break', dur: w.breakSec, cue: "Grab a sip of water. Keep moving, you're doing great." });
        });
      });
    } else {
      const rest = w.type === 'strength' ? (opts.rest || 40) : (w.transition || 15);
      steps.push({ kind: 'ready', section: 'Get ready', n: 'Get ready', dur: 10, tips: [], breath: null, cue: w.type === 'strength' ? 'Grab your band. 2 rounds, rest between moves.' : 'Lie on your mat. Move slowly and with control.' });
      for (let r = 1; r <= w.rounds; r++) {
        w.exercises.forEach((ex, i) => {
          const tempo = ex.tempo || w.tempo;
          const section = 'Round ' + r + ' of ' + w.rounds;
          const base = { kind: 'work', section, round: r };
          if (ex.t) {
            const label = ex.t + ' seconds' + (ex.side === 'split' ? ' per side' : '');
            if (ex.side === 'split') {
              push(Object.assign({}, ex, base, { dur: ex.t, sideLabel: 'Left side', repsText: label, mirror: false }));
              push(Object.assign({}, ex, base, { dur: ex.t, sideLabel: 'Right side', repsText: label, mirror: true }));
            } else push(Object.assign({}, ex, base, { dur: ex.t, repsText: label }));
          } else if (ex.side === 'split') {
            const labels = ex.sideLabels || ['Left side', 'Right side'];
            const label = ex.repsLabel || (ex.reps + ' reps per side');
            push(Object.assign({}, ex, base, repStep(ex, ex.reps, tempo), { sideLabel: labels[0], repsText: label, mirror: false }));
            push(Object.assign({}, ex, base, repStep(ex, ex.reps, tempo), { sideLabel: labels[1], repsText: label, mirror: true }));
          } else if (ex.side === 'alt') {
            // one rep = one side, so 8 per side counts down from 16
            push(Object.assign({}, ex, base, repStep(ex, ex.reps * 2, tempo), { repsText: ex.reps + ' per side', sideLabel: 'Alternate sides' }));
          } else {
            push(Object.assign({}, ex, base, repStep(ex, ex.reps, tempo), { repsText: ex.repsLabel || (ex.reps + ' reps') }));
          }
          const lastEx = i === w.exercises.length - 1;
          if (!lastEx) steps.push({ kind: 'rest', section, tips: [], breath: null, n: w.type === 'strength' ? 'Rest' : 'Transition', dur: rest, cue: w.type === 'strength' ? 'Shake it out and breathe. Rest longer if you need to.' : 'Breathe and set up for the next move.' });
          else if (r < w.rounds) steps.push({ kind: 'break', section, tips: [], breath: null, n: 'Round ' + (r + 1) + ' next', dur: w.roundBreak, cue: 'Nice work. Sip some water. Round ' + (r + 1) + ' is coming up.' });
        });
      }
    }
    pushFlow(w.cooldown, 'cooldown', 'Cool-down', w.coolBreak === undefined ? 10 : w.coolBreak);
    steps.forEach((s, i) => { s.index = i; });
    return steps;
  }

  function totalSeconds(steps) { return steps.reduce((s, x) => s + x.dur, 0); }

  global.PulseData = { WORKOUTS, SCHEDULE, DAY_NAMES, WEEK_ORDER, buildSteps, totalSeconds, coachFor };
})(window);
