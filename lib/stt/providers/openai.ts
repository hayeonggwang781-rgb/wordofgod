import type { SttProvider, TranscribeInput, TranscribeResult } from "../types";
import { SttError, extensionFor } from "../types";

/**
 * OpenAI 음성 인식 (POST /v1/audio/transcriptions).
 * - 모델은 OPENAI_STT_MODEL 로 바꿀 수 있다. (기존 gpt-4o-transcribe 계열은 2027-02 제거 예정이라는 2차 자료가 있어,
 *   운영 전 공식 문서로 현재 권장 모델명을 확인하고 바꿀 것)
 * - ※ 이 어댑터는 실제 키로 아직 시험하지 못했다. 비교 시험 때 확인한다.
 */
export class OpenAiSttProvider implements SttProvider {
  readonly name = "openai";
  constructor(
    private readonly apiKey: string,
    private readonly model: string = process.env.OPENAI_STT_MODEL ?? "gpt-4o-transcribe",
  ) {}

  async transcribe(input: TranscribeInput): Promise<TranscribeResult> {
    const form = new FormData();
    const blob = new Blob([input.audio as BlobPart], { type: input.mimeType });
    form.append("file", blob, `recording.${extensionFor(input.mimeType)}`);
    form.append("model", this.model);
    form.append("language", input.language);
    form.append("response_format", "json");
    if (input.hints?.length) form.append("prompt", `성경 암송(개역한글). 낱말: ${input.hints.join(", ")}`);

    let res: Response;
    try {
      res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
        method: "POST",
        headers: { Authorization: `Bearer ${this.apiKey}` },
        body: form,
        signal: AbortSignal.timeout(40_000),
      });
    } catch (e) {
      throw new SttError(`OpenAI 연결 실패: ${(e as Error).message}`);
    }
    if (!res.ok) throw new SttError(`OpenAI 오류 ${res.status}`, res.status >= 500 || res.status === 429);
    const data = (await res.json()) as { text?: string };
    return { text: data.text ?? "", provider: this.name };
  }
}
