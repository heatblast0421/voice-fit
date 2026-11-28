import { LM, type Point, type Pose } from '../pose/geometry';

const W = 640;
const H = 480;
const rad = (d: number) => (d * Math.PI) / 180;

/** An empty pose (all 33 points invisible) that tests fill in. */
export function blankPose(): Pose {
  return { width: W, height: H, pts: Array.from({ length: 33 }, () => ({ x: W / 2, y: H / 2, v: 0 })) };
}

const P = (x: number, y: number, v = 0.99): Point => ({ x, y, v });

/**
 * Side-view standing/squatting figure facing right, left side visible.
 * kneeDeg = angle at the knee (180 = straight leg); torsoDeg = lean from vertical.
 */
export function sideFigure(kneeDeg: number, torsoDeg = 10): Pose {
  const pose = blankPose();
  const ankle = P(300, 440);
  const knee = P(300, 360); // shin straight up from the ankle
  const dir = rad(-90 - (180 - kneeDeg)); // rotate thigh away from straight up
  const hip = P(knee.x + 80 * Math.cos(dir), knee.y + 80 * Math.sin(dir));
  const shoulder = P(hip.x + 110 * Math.sin(rad(torsoDeg)), hip.y - 110 * Math.cos(rad(torsoDeg)));
  pose.pts[LM.lAnkle] = ankle;
  pose.pts[LM.lKnee] = knee;
  pose.pts[LM.lHip] = hip;
  pose.pts[LM.lShoulder] = shoulder;
  // Far side: slightly offset, low visibility (as in a real side view).
  pose.pts[LM.rAnkle] = P(ankle.x + 4, ankle.y, 0.3);
  pose.pts[LM.rKnee] = P(knee.x + 4, knee.y, 0.3);
  pose.pts[LM.rHip] = P(hip.x + 4, hip.y, 0.3);
  pose.pts[LM.rShoulder] = P(shoulder.x + 4, shoulder.y, 0.3);
  pose.pts[LM.nose] = P(shoulder.x + 10, shoulder.y - 40);
  return pose;
}

/** Side-view plank: body along the x axis; hipOffset > 0 moves the hip DOWN (sag). */
export function plankFigure(hipOffset: number, tiltDeg = 5): Pose {
  const pose = blankPose();
  const t = rad(tiltDeg);
  const shoulder = P(150, 300);
  const ankle = P(150 + 360 * Math.cos(t), 300 + 360 * Math.sin(t));
  const hip = P((shoulder.x + ankle.x) / 2, (shoulder.y + ankle.y) / 2 + hipOffset);
  pose.pts[LM.lShoulder] = shoulder;
  pose.pts[LM.lHip] = hip;
  pose.pts[LM.lAnkle] = ankle;
  pose.pts[LM.lKnee] = P((hip.x + ankle.x) / 2, (hip.y + ankle.y) / 2);
  pose.pts[LM.rShoulder] = P(shoulder.x, shoulder.y + 3, 0.3);
  pose.pts[LM.rHip] = P(hip.x, hip.y + 3, 0.3);
  pose.pts[LM.rAnkle] = P(ankle.x, ankle.y + 3, 0.3);
  pose.pts[LM.rKnee] = P((hip.x + ankle.x) / 2, (hip.y + ankle.y) / 2 + 3, 0.3);
  return pose;
}

/** Front-view figure for jumping jacks. */
export function frontFigure(legsOpen: boolean, armsUp: boolean): Pose {
  const pose = blankPose();
  const cx = 320;
  pose.pts[LM.nose] = P(cx, 100);
  pose.pts[LM.lShoulder] = P(cx + 40, 140);
  pose.pts[LM.rShoulder] = P(cx - 40, 140);
  pose.pts[LM.lHip] = P(cx + 25, 260);
  pose.pts[LM.rHip] = P(cx - 25, 260);
  const legX = legsOpen ? 70 : 20;
  pose.pts[LM.lKnee] = P(cx + legX * 0.7, 350);
  pose.pts[LM.rKnee] = P(cx - legX * 0.7, 350);
  pose.pts[LM.lAnkle] = P(cx + legX, 440);
  pose.pts[LM.rAnkle] = P(cx - legX, 440);
  const wy = armsUp ? 60 : 250;
  const wx = armsUp ? 50 : 60;
  pose.pts[LM.lWrist] = P(cx + wx, wy);
  pose.pts[LM.rWrist] = P(cx - wx, wy);
  return pose;
}

/**
 * Side-view push-up, body along the x axis facing left, left side visible.
 * elbowDeg = angle at the elbow (180 = straight arm); hipOffset > 0 = hips sag.
 */
export function pushupFigure(elbowDeg: number, hipOffset = 0): Pose {
  const pose = blankPose();
  const wrist = P(150, 420);
  const elbow = P(150, 370); // forearm vertical above the wrist
  const dir = rad(-90 - (180 - elbowDeg));
  const shoulder = P(elbow.x + 55 * Math.cos(dir), elbow.y + 55 * Math.sin(dir));
  const ankle = P(shoulder.x + 380, shoulder.y + 40);
  const hip = P((shoulder.x + ankle.x) / 2, (shoulder.y + ankle.y) / 2 + hipOffset);
  const knee = P((hip.x + ankle.x) / 2, (hip.y + ankle.y) / 2);
  pose.pts[LM.lWrist] = wrist;
  pose.pts[LM.lElbow] = elbow;
  pose.pts[LM.lShoulder] = shoulder;
  pose.pts[LM.lHip] = hip;
  pose.pts[LM.lKnee] = knee;
  pose.pts[LM.lAnkle] = ankle;
  for (const [l, r] of [[LM.lWrist, LM.rWrist], [LM.lElbow, LM.rElbow], [LM.lShoulder, LM.rShoulder], [LM.lHip, LM.rHip], [LM.lKnee, LM.rKnee], [LM.lAnkle, LM.rAnkle]]) {
    pose.pts[r] = P(pose.pts[l].x + 3, pose.pts[l].y + 3, 0.3);
  }
  pose.pts[LM.nose] = P(shoulder.x - 40, shoulder.y);
  return pose;
}
