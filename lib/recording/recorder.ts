"use client";

const CANDIDATE_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4;codecs=mp4a.40.2", "audio/mp4"];

/** 이 브라우저가 녹음할 수 있는 형식 (아이폰 사파리는 보통 audio/mp4, 안드로이드 크롬은 audio/webm) */
export function pickMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  return CANDIDATE_TYPES.find((t) => MediaRecorder.isTypeSupported(t));
}

export function isRecordingSupported(): boolean {
  return typeof window !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined";
}

type Options = {
  onLevel?: (level: number) => void; // 0~1 (화면 표시용)
  /** 말을 한 뒤 silenceMs 동안 조용하면 호출 (카메라 확인 모드에서 자동 끝내기) */
  onSilenceAfterSpeech?: () => void;
  silenceMs?: number;
};

export class VoiceRecorder {
  private recorder: MediaRecorder;
  private chunks: Blob[] = [];
  private audioCtx: AudioContext | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private startedAt = 0;
  readonly mimeType: string;

  constructor(private readonly stream: MediaStream, private readonly opts: Options = {}) {
    const type = pickMimeType();
    // 32kbps 정도면 말소리에 충분하고 파일이 작다
    this.recorder = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : undefined);
    this.mimeType = (this.recorder.mimeType || type || "audio/webm").split(";")[0];
    this.recorder.ondataavailable = (e) => {
      if (e.data.size > 0) this.chunks.push(e.data);
    };
  }

  start() {
    this.chunks = [];
    this.startedAt = Date.now();
    this.recorder.start(1000);
    this.watchLevel();
  }

  private watchLevel() {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    this.audioCtx = new Ctx();
    const source = this.audioCtx.createMediaStreamSource(this.stream);
    const analyser = this.audioCtx.createAnalyser();
    analyser.fftSize = 1024;
    source.connect(analyser);
    const buf = new Float32Array(analyser.fftSize);

    let floorSum = 0;
    let floorN = 0;
    let speechMs = 0;
    let silentMs = 0;
    const STEP = 100;
    const silenceMs = this.opts.silenceMs ?? 4000;

    this.timer = setInterval(() => {
      analyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
      const rms = Math.sqrt(sum / buf.length);
      this.opts.onLevel?.(Math.min(1, rms * 8));

      const elapsed = Date.now() - this.startedAt;
      if (elapsed < 600) {
        floorSum += rms;
        floorN++;
        return;
      }
      const floor = floorN ? floorSum / floorN : 0.005;
      const speaking = rms > Math.max(0.015, floor * 2.5);
      if (speaking) {
        speechMs += STEP;
        silentMs = 0;
      } else {
        silentMs += STEP;
      }
      if (speechMs >= 1000 && silentMs >= silenceMs) {
        this.opts.onSilenceAfterSpeech?.();
        speechMs = 0; // 한 번만
      }
    }, STEP);
  }

  private cleanup() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    void this.audioCtx?.close();
    this.audioCtx = null;
  }

  stop(): Promise<{ blob: Blob; mimeType: string; durationMs: number }> {
    this.cleanup();
    return new Promise((resolve) => {
      const done = () => resolve({ blob: new Blob(this.chunks, { type: this.mimeType }), mimeType: this.mimeType, durationMs: Date.now() - this.startedAt });
      if (this.recorder.state === "inactive") return done();
      this.recorder.onstop = done;
      this.recorder.stop();
    });
  }

  /** 녹음을 버린다(눈을 떴을 때 등) */
  cancel() {
    this.cleanup();
    if (this.recorder.state !== "inactive") {
      this.recorder.onstop = null;
      this.recorder.stop();
    }
    this.chunks = [];
  }
}

export function stopStream(stream: MediaStream | null | undefined) {
  stream?.getTracks().forEach((t) => t.stop());
}
