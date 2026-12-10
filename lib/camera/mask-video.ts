/**
 * '가면을 쓴 모습' 녹화.
 * 카메라 화면 위에 캐릭터 가면을 합친 그림을 작은 캔버스에 그리고, 그 캔버스만 녹화한다.
 * 올라가는 영상에는 가면이 이미 덮여 있어(눈 구멍만 뚫림) 나중에 가면을 벗겨 볼 수 없다. 얼굴 원본은 녹화하지 않는다.
 */
const SIZE = 240; // 가로·세로(px). 작게 잡아 파일 크기와 휴대폰 부담을 줄인다
const FPS = 8;
const BITRATE = 110_000;
const CANDIDATE_TYPES = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"];

export function isMaskVideoSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof MediaRecorder !== "undefined" &&
    typeof HTMLCanvasElement !== "undefined" &&
    typeof HTMLCanvasElement.prototype.captureStream === "function" &&
    CANDIDATE_TYPES.some((t) => MediaRecorder.isTypeSupported(t))
  );
}

/** 화면에 그려진 가면(svg)을 따로 떼어 그림 파일로 만든다 */
function svgToImage(svg: SVGSVGElement): Promise<HTMLImageElement> {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(SIZE));
  clone.setAttribute("height", String(SIZE));
  clone.removeAttribute("class");
  // 화면용 id 에는 특수 문자가 섞일 수 있어, 따로 뗀 그림에서는 단순한 이름으로 바꾼다
  const mask = clone.querySelector("mask");
  if (mask) {
    mask.setAttribute("id", "m");
    clone.querySelectorAll("[mask]").forEach((el) => el.setAttribute("mask", "url(#m)"));
  }
  const url = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(clone));
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("mask image"));
    img.src = url;
  });
}

export class MaskVideoRecorder {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private timer: ReturnType<typeof setInterval> | null = null;
  private recorder: MediaRecorder;
  private stream: MediaStream;
  private chunks: Blob[] = [];
  readonly mimeType: string;

  private constructor(private readonly video: HTMLVideoElement, private readonly maskImg: HTMLImageElement) {
    this.canvas = document.createElement("canvas");
    this.canvas.width = SIZE;
    this.canvas.height = SIZE;
    // 일부 브라우저는 화면에 붙어 있는 캔버스만 녹화한다. 보이지 않게 구석에 둔다.
    Object.assign(this.canvas.style, { position: "fixed", left: "0", bottom: "0", width: "2px", height: "2px", opacity: "0.01", pointerEvents: "none" });
    this.canvas.setAttribute("aria-hidden", "true");
    document.body.appendChild(this.canvas);
    const ctx = this.canvas.getContext("2d");
    if (!ctx) throw new Error("canvas");
    this.ctx = ctx;
    this.draw();

    const type = CANDIDATE_TYPES.find((t) => MediaRecorder.isTypeSupported(t));
    this.stream = this.canvas.captureStream(FPS);
    this.recorder = new MediaRecorder(this.stream, type ? { mimeType: type, videoBitsPerSecond: BITRATE } : { videoBitsPerSecond: BITRATE });
    this.mimeType = (this.recorder.mimeType || type || "video/webm").split(";")[0];
    this.recorder.ondataavailable = (e) => {
      if (e.data.size > 0) this.chunks.push(e.data);
    };
  }

  /** maskSvg: 화면에 보이는 가면(svg) 요소 */
  static async create(video: HTMLVideoElement, maskSvg: SVGSVGElement): Promise<MaskVideoRecorder> {
    return new MaskVideoRecorder(video, await svgToImage(maskSvg));
  }

  private draw() {
    const { ctx, video } = this;
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    ctx.fillStyle = "#57514a";
    ctx.fillRect(0, 0, SIZE, SIZE);
    if (vw && vh) {
      // 화면과 똑같이: 가운데를 정사각형으로 잘라 좌우를 뒤집어 그린다
      const s = Math.min(vw, vh);
      ctx.save();
      ctx.translate(SIZE, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, (vw - s) / 2, (vh - s) / 2, s, s, 0, 0, SIZE, SIZE);
      ctx.restore();
    }
    ctx.drawImage(this.maskImg, 0, 0, SIZE, SIZE);
  }

  start() {
    this.chunks = [];
    this.timer = setInterval(() => this.draw(), Math.round(1000 / FPS));
    this.recorder.start(1000);
  }

  private cleanup() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.stream.getTracks().forEach((t) => t.stop());
    this.canvas.remove();
  }

  stop(): Promise<{ blob: Blob; mimeType: string } | null> {
    return new Promise((resolve) => {
      const done = () => {
        this.cleanup();
        const blob = new Blob(this.chunks, { type: this.mimeType });
        resolve(blob.size > 0 ? { blob, mimeType: this.mimeType } : null);
      };
      if (this.recorder.state === "inactive") return done();
      this.recorder.onstop = done;
      try {
        this.recorder.stop();
      } catch {
        done();
      }
    });
  }

  /** 녹화를 버린다 */
  cancel() {
    this.recorder.onstop = null;
    try {
      if (this.recorder.state !== "inactive") this.recorder.stop();
    } catch {
      /* 이미 멈춤 */
    }
    this.chunks = [];
    this.cleanup();
  }
}
