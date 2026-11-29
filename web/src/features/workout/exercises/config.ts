// Every tunable limit lives here. All values are STARTING POINTS:
// squat numbers follow common open tutorials (hobby-level, not research);
// lunge and jumping-jack numbers are our own guesses. Tune them by recording
// good and bad reps of your own and watching the on-screen angle.

export const SQUAT = {
  enterBelow: 130, // knee angle: rep starts below this
  exitAbove: 160, // knee angle: rep counts when back above this
  depthGood: 100, // deepest knee angle must reach this, else "shallow"
  depthGoodEasier: 120, // chair squat / beginner
  torsoMaxDeg: 50, // torso lean from vertical at the bottom
};

// Push-up thresholds: elbow angle from common open-source checkers (hobby
// level, elbow above ~160 = top, below ~90-95 = bottom); body line from the
// plank rule. To be refined from the research notes.
export const PUSHUP = {
  enterBelow: 120, // elbow angle: rep starts below this
  exitAbove: 155, // elbow angle: rep counts when arms are straight again
  depthGood: 100, // deepest elbow angle must reach this, else "shallow"
  depthGoodEasier: 115, // knee / incline push-ups
  sagMaxDeg: 15, // hips may drop this far below the shoulder-ankle line
  pikeMaxDeg: 20, // hips may rise this far above it
  maxBodyTiltDeg: 50, // body line within this of horizontal (allows incline push-ups)
};

export const LUNGE = {
  enterBelow: 125, // front knee angle
  exitAbove: 155,
  depthGood: 105,
  depthGoodEasier: 120,
  torsoMaxDeg: 40, // only extreme lean: some lean is normal, more so in reverse lunges (research notes)
};

export const JUMPING_JACK = {
  legsOpenRatio: 1.15, // ankle gap / shoulder width to count as "open" (counting is generous)
  legsOpenRatioEasier: 1.05, // step jacks
  legsWideRatio: 1.3, // below this at the widest point = "feet a bit wider" (research: ~1.2x)
  legsClosedRatio: 0.95, // ankle gap / shoulder width to count as "closed"
  footOutRatio: 0.45, // each ankle must move this far (x shoulder width) from the hip centre: both feet, not one
  rejectShowFrames: 40, // keep a "did not count" fault live this many frames (~1.3 s) so it is spoken at once
};

export const PLANK = {
  maxBodyTiltDeg: 35, // shoulder-ankle line must be within this of horizontal
  bendMaxDeg: 15, // hips may bend this far off the straight line
  bendMaxDegEasier: 22,
  targetSec: 30,
  targetSecEasier: 15, // NASM: beginners hold 10-15 s
};

export const FRAMING = {
  minVisibility: 0.5,
  edgeMargin: 0.02, // fraction of the frame
  sideMaxShoulderRatio: 0.45, // shoulder spread / torso length in a side view
  frontMinShoulderRatio: 0.5,
  readyAfterMs: 1000, // must be framed this long before counting starts
  lostAfterMs: 1500, // pause counting after this long out of frame
};

export const CUES = {
  minGapMs: 2500, // at most one spoken correction every 2.5 s
  sameCueGapMs: 5000, // do not repeat the same correction within 5 s
};
