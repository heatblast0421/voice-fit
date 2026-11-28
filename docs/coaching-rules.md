# Bolo Fit coaching rules

How the coach decides when to speak, what to correct, how to explain it, and when to stop. Every rule here is implemented in code and covered by tests:

- Feedback rules R1-R9: `web/src/coach/policy.ts` (tests: `policy.test.ts`)
- What each fault means and how it is explained: `web/src/coach/faults.ts`
- Detection thresholds: `web/src/exercises/config.ts`
- Safety rules S1-S4: `web/src/voice/commands.ts` (symptoms), `web/src/App.tsx` (stop screen), `web/src/coach/lines.ts` (wording)

Evidence labels: **[Strong]** meta-analysis or guideline; **[Moderate]** published studies; **[Expert]** professional bodies or published expert-set systems; **[Ours]** our own choice, to be tuned with real users.

## Principles

1. **A wrong correction is worse than a missed one.** False alarms damage trust in automated systems more than misses do ("cry wolf" effect) [Strong, human factors]. Even physiotherapists agree on form faults only about 83% of the time (Kaia Motion Coach study, JMIR 2021) [Moderate]. So the coach corrects only what it sees clearly and repeatedly.
2. **External-focus cues.** "Push the floor away" beats "straighten your elbows". A 2021 meta-analysis (Chua et al., *Psychological Bulletin*) found external focus improves performance (g = 0.26) and learning (g = 0.58) [Strong].
3. **One thing at a time.** One correction per rep, one focus per set [Expert: ACE, human coach data (Qualcomm QEVD), CMU coach robot].
4. **Explain only when needed.** A short cue first; the "why" only if the fault persists [Ours, built on the above].
5. **Never judge what one camera cannot see.** See "Never judged" below.
6. **Safety overrides everything.** Symptoms stop the workout at once, whatever else is happening.

## Feedback rules

| Rule | What the coach does | Source |
|---|---|---|
| R1 Speed | Corrects a form fault on the **first** confidently tracked rep that shows it, and **mid-rep** when a fault is visible for 0.25 s (torso lean, not low enough while rising). Plank: held for **2 s**. The correction replaces the spoken count (the count stays on screen), plays at full volume, and is never cut off by the next count. | Changed after user testing: waiting for 2 of 3 reps felt like no coaching at all. CMU coach robot 2026 [Expert] used 2 reps |
| R2 Spacing | At least **2.5 s** between spoken cues; a fault that stays gets its cue again every **5 s**. | Tuned in user testing |
| R3 Order | No cap on how many faults are corrected per set (user testing: more corrections, better form). When several appear together, the **root cause** comes first: hips sag > hips pike > torso lean > depth > lockout > arms > feet. | Practical coaching guidance (Winkelman; ACE) [Expert] |
| R4 Praise the fix | The first rep without the corrected fault gets immediate praise ("That's it!"). | CMU coach robot; QEVD human coaches acknowledge corrections [Expert] |
| R5 Explain | Fault still there **2 reps** after the cue (plank: **4 s**): the coach explains what is going wrong and why it matters, in one or two sentences. | [Ours] |
| R6 Regress or stop | Still there **2 reps** after the explanation: the coach switches to the easier version (chair squats, knee push-ups, short lunges, step jacks, short plank). Plank: after **6 s** more, the hold ends ("a short plank with good form beats a long sagging one"). | ACSM push-up test stops after 2 consecutive bad reps [Expert]; NASM: end the plank when posture breaks [Expert] |
| R7 Encourage | A motivating line after every **5 good reps**, rotating phrases. Corrections always come first. | CMU robot (praise after 2-4 good reps); users rated low feedback frequency worse [Expert] |
| R8 Tracking confidence | Reps where the key joints were tracked with average visibility below **0.65** are counted but never trigger a correction. If tracking is lost, the coach gives a setup cue instead ("step back"). | Pose accuracy drops sharply on low-confidence frames (JMIR 2026: ICC 0.77 vs 0.43) [Moderate] |
| R9 Fatigue | Two reps in a row that take **30% longer** than the user's own first reps, or get **15° shallower**: "You're slowing down. Last two reps with good form, then we rest." Once per set. | Velocity loss tracks fatigue closely (r = 0.93-0.97); stopping a set at 20% velocity loss gives similar strength gains to 40% with ~40% fewer reps [Moderate, loaded lifts]. 30% longer rep time ≈ 23% velocity loss [Ours: adapted to camera rep timing] |
| Partial reps | When the user comes part-way up and goes down again, the coach says why the rep did not count ("Push the floor all the way away"), at most every 8 s. | [Ours] |
| Not doing the exercise | Moving for **4 s** without a counted rep (for example only one leg shuffling): an exercise-specific how-to cue, then one every 7 s. Standing still for **5 s**: a prompt, then every 8 s, up to 3 per pause. Lunges count only when **both** knees bend. | Added after user testing [Ours] |
| After the set | Spoken summary: reps, progress against the last set, and **one** focus point for next time. | QEVD human coaches summarise at the end [Expert] |

## Faults per exercise

Thresholds already include a margin of roughly 10° for 2D pose error (MediaPipe angles are off by 5-15°; JMIR 2026 RMSE 8.8° for squat knee angle) [Moderate].

| Exercise (view) | Fault | Detected when | Class | Short cue | Why (spoken on R5) |
|---|---|---|---|---|---|
| Squat (side) | Shallow | Knee angle never below 100° (beginner 120°) | Effectiveness | "Sit a little lower." | Reaching back as if to a chair works the legs through their full range. |
| | Torso lean | Torso more than 50° from vertical at the bottom | Effectiveness (extreme only: some lean is anatomy) | "Chest up, show me your shirt." | Folding far forward shifts the work away from the legs. |
| | Not standing up | Came part-way up and went down again | Rep not counted | "Stand all the way up." | The rep only counts when you finish standing tall. |
| Push-up (side, phone on floor) | Hips sag | Hip more than 15° below the shoulder-ankle line | Effectiveness (core switches off) | "Squeeze your glutes, straight line." | The core switches off and the lower back takes over. |
| | Hips pike | Hip more than 20° above the line | Effectiveness | "Hips down, one straight line." | Takes work away from the chest and arms. |
| | Shallow | Elbow never below 100° (ACSM standard: 90°; knee push-ups 115°) | Effectiveness | "Chest closer to the floor." | Chest about a fist from the floor works the chest much more (ACE standard). |
| | No lockout | Came part-way up and went down again | Rep not counted | "Push the floor all the way away." | Arms must be straight at the top. |
| Lunge (side) | Shallow | Front knee never below 105° (beginner 120°) | Effectiveness | "Back knee toward the floor." | Works the front leg through its full range. |
| | Torso lean | Torso more than 40° from vertical | Effectiveness (extreme only; reverse lunges lean more) | "Head up to the ceiling." | Helps balance and keeps the work on the legs. |
| Jumping jacks (front) | Arms low | Wrists never above the nose | Effectiveness | "Hands meet overhead." | Reaching fully up gets more of the body working. |
| | Feet narrow | Feet open less than 1.3x shoulder width | Effectiveness | "Feet past your shoulders." | A wider jump raises the heart rate more. |
| Plank (side, phone on floor) | Hips sag | Hip more than 15° below the line (beginner 22°) | Effectiveness (load moves to lower back) | "Squeeze your glutes, ribs down." | Sagging hips put the work on the lower back instead of the abs (NASM). |
| | Hips pike | Hip more than 15° above the line | Effectiveness | "Hips down, one straight line." | Makes the plank easier than it should be (NASM). |

Things the camera cannot measure get one **pre-set cue** at the start of the set instead: jumping jacks "land quietly with soft knees"; plank "elbows under shoulders, squeeze your glutes, keep breathing"; push-ups "hands just wider than shoulders, body in one line".

## Never judged

| Not voiced | Why |
|---|---|
| Knees past toes (squat, lunge) | A myth: restricting it lowered knee torque but raised hip torque roughly tenfold (Fry et al. 2003) [Moderate] |
| Lower-back rounding ("butt wink") | No spine landmarks in the 33 points; low-quality evidence that lumbar flexion causes back pain (Saraceni 2020, JOSPT meta-analysis) [Moderate] |
| Knee cave from a side view | Out of the camera's plane; 2D valgus correlates poorly with 3D (r = 0.13 in one study) [Moderate] |
| Elbow flare from a side view | Out of plane; the shoulder-impingement concern (Suprak 2013) needs a front view [Moderate] |
| Landing force, breathing, "engagement" | Not visible; covered by pre-set cues |
| Anything on low-confidence frames | See R8 |

## Safety rules

| Rule | Trigger | What happens | Source |
|---|---|---|---|
| S1 Red flags | User says chest pain, dizziness, faint, can't breathe, heart racing (English or Hinglish, either script) | Workout stops at once. Safety screen: sit down, call **112** if symptoms don't settle within a few minutes or come with sweating, nausea or breathlessness; no more exercise today; see a doctor before the next workout. | American Heart Association warning signs; UK NHS-trust advice not to resume that day [Strong/Expert] |
| S2 Pain | User says pain, hurts, dard, moch | The set pauses. "A mild muscle burn is normal, but anything sharp or in a joint is not." Offers the easier version or finishing. | Pain-monitoring model (0-2 safe, 2-5 acceptable, >5 stop) [Expert, physiotherapy]; Hinge/Kaia stop on severe pain [Expert] |
| S3 Pre-workout check | Every planned workout | Spoken and shown: anyone with a heart condition or medical advice to limit exercise checks with their doctor first; "tell me if anything feels wrong". We do not reword the official PAR-Q+ questions, which its licence forbids. | ACSM 2015 pre-participation screening; PAR-Q+ [Strong] |
| S4 Gentler defaults | Beginner mode | Lower targets, longer rest, plank 15 s (NASM: beginners 10-15 s), step jacks instead of jumping, knee push-ups, chair squats. | NASM; force-plate data: knee push-ups load ~49% of body weight vs ~64% for full push-ups [Moderate] |

The coach never diagnoses. Wording follows "coach, not a medical device" (FDA general wellness guidance 2026; CDSCO software guidance 2026: no disease claims) [Expert].

Coach lines are checked by a test so they never contain a symptom phrase that could echo back through the mic and trigger S1 or S2 by mistake.

## Known limits

- No published validation of MediaPipe against motion capture exists for floor exercises (push-ups, planks); those thresholds are the least certain.
- Fatigue evidence comes from loaded barbell lifts measured with sensors, not bodyweight moves on camera.
- No study has tested this exact combination of rules; numbers marked [Ours] should be tuned with real users. A first pilot should log every correction and ask users to rate whether it was right.

Full research notes, with a link for every claim: `research_notes/Exercise form feedback rules/` (feedback timing, faults and explanations, safety and fatigue).
