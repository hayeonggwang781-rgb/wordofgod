export type TranscribeInput = {
  audio: Uint8Array;
  mimeType: string; // 예: audio/webm, audio/mp4 (codecs 표기는 뺀 값)
  language: "ko";
  /** 옛 표현 낱말 힌트. 정답 본문은 절대 넣지 않는다(틀린 암송을 정답처럼 적게 될 위험). */
  hints?: string[];
};

export type TranscribeResult = { text: string; provider: string };

export interface SttProvider {
  readonly name: string;
  transcribe(input: TranscribeInput): Promise<TranscribeResult>;
}

export class SttError extends Error {
  constructor(message: string, readonly retryable = true) {
    super(message);
    this.name = "SttError";
  }
}

export function extensionFor(mimeType: string): string {
  if (mimeType.includes("webm")) return "webm";
  if (mimeType.includes("mp4") || mimeType.includes("m4a") || mimeType.includes("aac")) return "m4a";
  if (mimeType.includes("ogg")) return "ogg";
  if (mimeType.includes("wav")) return "wav";
  if (mimeType.includes("mpeg")) return "mp3";
  return "bin";
}
