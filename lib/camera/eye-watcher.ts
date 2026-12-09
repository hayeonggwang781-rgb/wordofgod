"use client";

import type { FaceLandmarker } from "@mediapipe/tasks-vision";

/**
 * 카메라로 눈을 감았는지 '아이 기기 안에서만' 판정한다.
 * - 영상은 저장하지도, 서버로 보내지도 않는다. (모델·실행 파일도 우리 사이트에서 받음)
 * - 안경·조명·각도 때문에 틀릴 수 있어 너그럽게: '확실히 뜬 것'만 open 으로 본다.
 */
export type EyeState = "closed" | "open" | "no-face";

/** eyeBlink 점수(0=뜸, 1=감음)의 평균이 이 값보다 작을 때만 '눈 뜸'. 애매하면 감은 것으로 본다. */
export const OPEN_BELOW = 0.2;

let landmarkerPromise: Promise<FaceLandmarker> | null = null;

async function loadLandmarker(): Promise<FaceLandmarker> {
  const { FaceLandmarker, FilesetResolver } = await import("@mediapipe/tasks-vision");
  const fileset = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
  const make = (delegate: "GPU" | "CPU") =>
    FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: "/mediapipe/face_landmarker.task", delegate },
      runningMode: "VIDEO",
      numFaces: 1,
      outputFaceBlendshapes: true,
    });
  try {
    return await make("GPU");
  } catch {
    return make("CPU");
  }
}

export function classifyEyes(blinkLeft: number, blinkRight: number): EyeState {
  const avg = (blinkLeft + blinkRight) / 2;
  return avg < OPEN_BELOW ? "open" : "closed";
}

export class EyeWatcher {
  private raf = 0;
  private lastTs = -1;
  private stopped = false;

  private constructor(private readonly video: HTMLVideoElement, private readonly landmarker: FaceLandmarker) {}

  static async create(video: HTMLVideoElement): Promise<EyeWatcher> {
    landmarkerPromise ??= loadLandmarker();
    try {
      return new EyeWatcher(video, await landmarkerPromise);
    } catch (e) {
      landmarkerPromise = null;
      throw e;
    }
  }

  start(onState: (s: EyeState) => void) {
    this.stopped = false;
    let lastRun = 0;
    const loop = () => {
      if (this.stopped) return;
      const now = performance.now();
      // 초당 8번 정도만 확인 (배터리 아끼기)
      if (now - lastRun >= 120 && this.video.readyState >= 2) {
        lastRun = now;
        const ts = Math.max(now, this.lastTs + 1);
        this.lastTs = ts;
        const res = this.landmarker.detectForVideo(this.video, ts);
        const shapes = res.faceBlendshapes?.[0]?.categories;
        if (!shapes) onState("no-face");
        else {
          const score = (name: string) => shapes.find((c) => c.categoryName === name)?.score ?? 0;
          onState(classifyEyes(score("eyeBlinkLeft"), score("eyeBlinkRight")));
        }
      }
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
  }
}

/**
 * 상태가 얼마나 '계속' 이어졌는지 재는 도우미.
 * openMs 이상 계속 눈을 뜨거나, noFaceMs 이상 얼굴이 안 보이면 onFail.
 */
export function createEyePolicy(opts: { openMs: number; noFaceMs: number; onFail: (reason: "open" | "no-face") => void }) {
  let state: EyeState = "closed";
  let since = 0;
  let fired = false;
  return (s: EyeState, now = Date.now()) => {
    if (fired) return;
    if (s !== state) {
      state = s;
      since = now;
      return;
    }
    if (state === "open" && now - since >= opts.openMs) { fired = true; opts.onFail("open"); }
    if (state === "no-face" && now - since >= opts.noFaceMs) { fired = true; opts.onFail("no-face"); }
  };
}
