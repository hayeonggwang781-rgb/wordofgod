import type { SttProvider, TranscribeInput, TranscribeResult } from "../types";
import { SttError, extensionFor } from "../types";

/**
 * 리턴제로(RTZR) 파일 음성 인식: 인증 → 파일 전송 → 결과 조회(폴링).
 * - API 주소는 RTZR_API_BASE 로 바꿀 수 있다.
 * - ※ 이 어댑터는 실제 키로 아직 시험하지 못했다. 요청 형식(특히 config 항목, 지원 파일 형식 webm 여부)은
 *   비교 시험 때 공식 문서와 대조해 확인한다.
 */
const BASE = process.env.RTZR_API_BASE ?? "https://openapi.vito.ai";

type Token = { value: string; expiresAt: number };
let cachedToken: Token | null = null;

export class RtzrSttProvider implements SttProvider {
  readonly name = "rtzr";
  constructor(private readonly clientId: string, private readonly clientSecret: string) {}

  private async token(): Promise<string> {
    if (cachedToken && cachedToken.expiresAt - 60_000 > Date.now()) return cachedToken.value;
    const res = await fetch(`${BASE}/v1/authenticate`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: this.clientId, client_secret: this.clientSecret }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new SttError(`RTZR 인증 오류 ${res.status}`, res.status >= 500);
    const data = (await res.json()) as { access_token: string; expire_at: number };
    cachedToken = { value: data.access_token, expiresAt: data.expire_at * 1000 };
    return data.access_token;
  }

  async transcribe(input: TranscribeInput): Promise<TranscribeResult> {
    const token = await this.token();
    const config: Record<string, unknown> = {
      use_diarization: false,
      use_itn: false, // 숫자·영어 변환 끔 (말한 그대로)
      use_disfluency_filter: true, // "음, 어" 같은 군말 제거
      use_profanity_filter: false,
      use_paragraph_splitter: false,
    };
    if (process.env.RTZR_USE_KEYWORDS === "1" && input.hints?.length) config.keywords = input.hints;

    const form = new FormData();
    form.append("file", new Blob([input.audio as BlobPart], { type: input.mimeType }), `recording.${extensionFor(input.mimeType)}`);
    form.append("config", JSON.stringify(config));

    const start = await fetch(`${BASE}/v1/transcribe`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: form,
      signal: AbortSignal.timeout(20_000),
    });
    if (!start.ok) throw new SttError(`RTZR 전송 오류 ${start.status}`, start.status >= 500 || start.status === 429);
    const { id } = (await start.json()) as { id: string };

    const deadline = Date.now() + 40_000;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 1000));
      const res = await fetch(`${BASE}/v1/transcribe/${encodeURIComponent(id)}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new SttError(`RTZR 조회 오류 ${res.status}`, res.status >= 500);
      const data = (await res.json()) as { status: string; results?: { utterances?: { msg: string }[] } };
      if (data.status === "completed") {
        return { text: (data.results?.utterances ?? []).map((u) => u.msg).join(" "), provider: this.name };
      }
      if (data.status === "failed") throw new SttError("RTZR 인식 실패");
    }
    throw new SttError("RTZR 응답 시간 초과");
  }
}
