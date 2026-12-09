import { describe, expect, it } from "vitest";
import { gradeRecitation, letterCount } from "../score";
import { JOHN_14_6, JOHN_3_16, PSALM_23_1, THESS1_5_16 } from "./fixtures";

const T = 0.85;
const grade = (answer: string, transcript: string, threshold = T) => gradeRecitation({ answer, transcript, threshold });

describe("gradeRecitation — 기본", () => {
  it("완전히 같으면 100%", () => {
    const r = grade(JOHN_3_16, JOHN_3_16);
    expect(r.score).toBe(1);
    expect(r.passed).toBe(true);
    expect(r.segments.every((s) => s.status === "ok")).toBe(true);
  });

  it("띄어쓰기·문장부호가 달라도 100%", () => {
    const r = grade(PSALM_23_1, "여호와는, 나의목자시니. 내가부족함이 없으리로다!");
    expect(r.score).toBe(1);
  });

  it("조사 하나가 달라도 통과한다", () => {
    const r = grade(JOHN_3_16, JOHN_3_16.replace("세상을", "세상이"));
    expect(r.passed).toBe(true);
    expect(r.score).toBeGreaterThan(0.98);
  });

  it("조사 하나를 빠뜨려도 통과한다", () => {
    const r = grade(JOHN_3_16, JOHN_3_16.replace("독생자를", "독생자"));
    expect(r.passed).toBe(true);
    expect(r.segments.some((s) => s.status === "missing" && s.text === "를")).toBe(true);
  });

  it("한 구절을 통째로 빠뜨리면 떨어진다", () => {
    const r = grade(JOHN_3_16, "하나님이 세상을 이처럼 사랑하사 독생자를 주셨으니");
    expect(r.passed).toBe(false);
    expect(r.score).toBeLessThan(0.6);
  });

  it("아무 말도 인식되지 않으면 떨어진다", () => {
    const r = grade(THESS1_5_16, "");
    expect(r.passed).toBe(false);
    expect(r.score).toBe(0);
  });

  it("전혀 다른 말이면 떨어진다", () => {
    expect(grade(PSALM_23_1, "오늘은 날씨가 참 좋아서 놀이터에 갔어요").passed).toBe(false);
  });
});

describe("gradeRecitation — 앞뒤 군더더기", () => {
  it("앞에 장·절, 뒤에 아멘을 말해도 깎지 않는다", () => {
    const r = grade(JOHN_3_16, `요한복음 3장 16절 ${JOHN_3_16} 아멘`);
    expect(r.score).toBe(1);
    expect(r.segments.every((s) => s.status === "ok")).toBe(true);
  });

  it("중간에 끼어든 말은 '더 말함'으로 표시하고 깎는다", () => {
    const r = grade(PSALM_23_1, "여호와는 나의 목자시니 음 내가 부족함이 없으리로다");
    expect(r.segments.some((s) => s.status === "extra" && s.text === "음")).toBe(true);
    expect(r.score).toBeLessThan(1);
  });
});

describe("gradeRecitation — 옛 표현과 음성 인식 오류", () => {
  it("'가라사대'를 '가라사데'로 적어도 거의 감점이 없다", () => {
    const r = grade(JOHN_14_6, JOHN_14_6.replace("가라사대", "가라사데"));
    expect(r.passed).toBe(true);
    expect(r.score).toBeGreaterThan(0.99);
    // 화면에서는 '맞음'으로 보인다
    expect(r.segments.some((s) => s.status === "wrong")).toBe(false);
  });

  it("'가라사대' 를 띄어 적어도 같다", () => {
    expect(grade(JOHN_14_6, JOHN_14_6.replace("가라사대", "가라 사대")).score).toBe(1);
  });

  it("받침 소리가 같은 표기 차이(않고/안코 같은 경우)는 작게 깎는다", () => {
    const r = grade(JOHN_3_16, JOHN_3_16.replace("멸망치 않고", "멸망치 안코"));
    expect(r.passed).toBe(true);
  });

  it("정답 본문 자체는 절대 바뀌지 않는다(원문 그대로 조각에 남는다)", () => {
    const r = grade(JOHN_14_6, "아무말");
    expect(r.segments.filter((s) => s.status !== "extra").map((s) => s.text).join("")).toBe(JOHN_14_6);
  });
});

describe("gradeRecitation — 짧은 말씀 보호", () => {
  it("6글자 말씀에서 한 글자 빠뜨려도 통과(83%라도)", () => {
    const r = grade(THESS1_5_16, "항상 기뻐하");
    expect(r.score).toBeLessThan(0.85);
    expect(r.passed).toBe(true);
  });

  it("통과 기준 100%인 말씀에는 적용하지 않는다", () => {
    expect(grade(THESS1_5_16, "항상 기뻐하", 1.0).passed).toBe(false);
  });

  it("6글자 말씀에서 두 글자 이상 틀리면 떨어진다", () => {
    expect(grade(THESS1_5_16, "항상 기도하자").passed).toBe(false);
  });
});

describe("gradeRecitation — 통과 기준", () => {
  it("기준을 높이면 같은 결과도 떨어질 수 있다", () => {
    const transcript = JOHN_3_16.replace("이처럼 사랑하사", "이처럼 사랑해서");
    expect(grade(JOHN_3_16, transcript, 0.85).passed).toBe(true);
    expect(grade(JOHN_3_16, transcript, 1.0).passed).toBe(false);
  });

  it("기준과 정확히 같은 일치율은 통과", () => {
    // 20글자 중 3글자 빠짐 → 0.85
    const answer = "가나다라마바사아자차카타파하가나다라마바";
    const transcript = "가나다라마바사아자차카타파하가나다";
    const r = grade(answer, transcript, 0.85);
    expect(r.score).toBe(0.85);
    expect(r.passed).toBe(true);
  });
});

describe("letterCount", () => {
  it("띄어쓰기·문장부호 제외 글자 수", () => {
    expect(letterCount(THESS1_5_16)).toBe(6);
    expect(letterCount(PSALM_23_1)).toBe(21);
  });
});
