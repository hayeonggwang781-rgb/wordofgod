import { describe, expect, it } from "vitest";
import { gradeRecitation } from "../score";

// 구절 순서 표시 시험용 문장(성경 본문이 아님): 같은 낱말이 여러 번 나오는 꼴
const ANSWER = "아침에 노래가 들리니라 이 노래가 바람과 함께 들렸으니 이 노래는 곧 바람이니라";
const show = (transcript: string) =>
  gradeRecitation({ answer: ANSWER, transcript, threshold: 0.85 })
    .segments.map((s) => `[${s.status}:${s.text}]`)
    .join("");

describe("읽는 순서대로 맞춰 보여 주기", () => {
  it("앞 구절만 말하고 멈추면: 앞 구절은 맞음, 뒤는 모두 빠뜨림", () => {
    expect(show("아침에 노래가 들리니라")).toBe("[ok:아침에 노래가 들리니라 ][missing:이][ok: ][missing:노래가][ok: ][missing:바람과][ok: ][missing:함께][ok: ][missing:들렸으니][ok: ][missing:이][ok: ][missing:노래는][ok: ][missing:곧][ok: ][missing:바람이니라]");
  });

  it("끝 구절만 말하면: 끝 구절이 한 덩어리로 맞음", () => {
    const out = show("이 노래는 곧 바람이니라");
    expect(out.endsWith("[ok: 이 노래는 곧 바람이니라]")).toBe(true);
    expect(out.startsWith("[missing:아침에]")).toBe(true);
  });

  it("표시 방식이 바뀌어도 점수는 그대로", () => {
    const g = gradeRecitation({ answer: ANSWER, transcript: "아침에 노래가 들리니라", threshold: 0.85 });
    expect(g.cost).toBe(23); // 33글자 중 뒤 23글자를 빠뜨림
    expect(g.passed).toBe(false);
  });
});
