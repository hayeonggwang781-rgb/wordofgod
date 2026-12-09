import "server-only";
import type { SttProvider } from "./types";
import { MockSttProvider } from "./providers/mock";
import { OpenAiSttProvider } from "./providers/openai";
import { RtzrSttProvider } from "./providers/rtzr";

export * from "./types";

/** STT_PROVIDER 환경 변수로 음성 인식 서비스를 고른다. 서비스를 바꿀 때 이 파일과 providers/ 만 손대면 된다. */
export function getSttProvider(): SttProvider {
  const name = process.env.STT_PROVIDER ?? "mock";
  switch (name) {
    case "openai": {
      const key = process.env.OPENAI_API_KEY;
      if (!key) throw new Error("OPENAI_API_KEY 가 없습니다.");
      return new OpenAiSttProvider(key);
    }
    case "rtzr": {
      const id = process.env.RTZR_CLIENT_ID;
      const secret = process.env.RTZR_CLIENT_SECRET;
      if (!id || !secret) throw new Error("RTZR_CLIENT_ID / RTZR_CLIENT_SECRET 이 없습니다.");
      return new RtzrSttProvider(id, secret);
    }
    case "mock":
      return new MockSttProvider();
    default:
      throw new Error(`알 수 없는 STT_PROVIDER: ${name}`);
  }
}
