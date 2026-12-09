import { describe, expect, it } from "vitest";
import { normalizeTranscript, normalizeWithMap, sinoKorean } from "../normalize";

describe("normalize", () => {
  it("띄어쓰기와 문장부호를 뺀다", () => {
    expect(normalizeWithMap("항상, 기뻐하라!").chars.join("")).toBe("항상기뻐하라");
  });
  it("원래 위치를 기억한다", () => {
    expect(normalizeWithMap("가 나").origIndex).toEqual([0, 2]);
  });
  it("인식 결과의 숫자는 한자어 읽기로 바꾼다", () => {
    expect(normalizeTranscript("요한복음 3장 16절").join("")).toBe("요한복음삼장십육절");
  });
  it("sinoKorean", () => {
    expect(sinoKorean("1")).toBe("일");
    expect(sinoKorean("10")).toBe("십");
    expect(sinoKorean("23")).toBe("이십삼");
    expect(sinoKorean("100")).toBe("백");
    expect(sinoKorean("150")).toBe("백오십");
    expect(sinoKorean("2026")).toBe("이천이십육");
  });
  it("낱자모(ㅋㅋ)는 버린다", () => {
    expect(normalizeTranscript("ㅋㅋ 아멘").join("")).toBe("아멘");
  });
});
