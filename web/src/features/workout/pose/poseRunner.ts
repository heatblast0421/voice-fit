import { FilesetResolver, PoseLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision';

// Loads MediaPipe Pose Landmarker (lite) from files bundled with the app
// (/mediapipe/wasm and /models) and runs it on every new video frame.

export type PoseFrame = {
  landmarks: NormalizedLandmark[] | null;
  tMs: number;
  fps: number;
};

let shared: Promise<{ lm: PoseLandmarker; delegate: 'GPU' | 'CPU' }> | null = null;

async function create(delegate: 'GPU' | 'CPU') {
  const fileset = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
  const lm = await PoseLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: '/models/pose_landmarker_lite.task', delegate },
    runningMode: 'VIDEO',
    numPoses: 1,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
  return { lm, delegate };
}

/**
 * Loads the model once, on the user's own device. Tries the device's graphics
 * chip (WebGL) first and falls back to the CPU (WebAssembly) if that fails.
 * Add `?delegate=cpu` to the URL to force the CPU path for testing.
 */
export function loadPoseModel() {
  if (!shared) {
    const forced = new URLSearchParams(location.search).get('delegate')?.toUpperCase();
    if (forced === 'CPU') {
      shared = create('CPU');
      return shared;
    }
    shared = create('GPU').catch((err) => {
      console.warn('GPU pose model failed, using CPU', err);
      return create('CPU');
    });
  }
  return shared;
}

export class PoseRunner {
  private running = false;
  private lastVideoTime = -1;
  private frames: number[] = [];
  private handle = 0;

  constructor(
    private video: HTMLVideoElement,
    private landmarker: PoseLandmarker,
    private onFrame: (f: PoseFrame) => void,
  ) {}

  start(): void {
    this.running = true;
    this.tick();
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.handle);
  }

  private tick = (): void => {
    if (!this.running) return;
    const v = this.video;
    if (v.readyState >= 2 && v.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = v.currentTime;
      const now = performance.now();
      const res = this.landmarker.detectForVideo(v, now);
      this.frames.push(now);
      while (this.frames.length && now - this.frames[0] > 1000) this.frames.shift();
      this.onFrame({ landmarks: res.landmarks[0] ?? null, tMs: now, fps: this.frames.length });
    }
    this.handle = requestAnimationFrame(this.tick);
  };
}

export const POSE_CONNECTIONS = PoseLandmarker.POSE_CONNECTIONS;
