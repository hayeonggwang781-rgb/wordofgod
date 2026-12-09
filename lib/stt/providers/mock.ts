import type { SttProvider, TranscribeResult } from "../types";
import { SttError } from "../types";

/**
 * 개발·시험용. 실제 음성을 듣지 않고 STT_MOCK_TRANSCRIPT 값을 돌려준다.
 * 운영(Vercel production)에서는 쓰지 못하게 막는다.
 */
export class MockSttProvider implements SttProvider {
  readonly name = "mock";
  async transcribe(): Promise<TranscribeResult> {
    if (process.env.VERCEL_ENV === "production") {
      throw new SttError("운영 환경에서는 mock 음성 인식을 쓸 수 없습니다. STT_PROVIDER 를 설정해 주세요.", false);
    }
    return { text: process.env.STT_MOCK_TRANSCRIPT ?? "", provider: this.name };
  }
}
