import { describe, expect, it } from "vitest";
import { decompose, substitutionCost } from "../hangul";

describe("decompose", () => {
  it("한글 음절을 초성·중성·종성으로 나눈다", () => {
    expect(decompose("한")).toEqual({ cho: 18, jung: 0, jong: 4 });
    expect(decompose("가")).toEqual({ cho: 0, jung: 0, jong: 0 });
    expect(decompose("a")).toBeNull();
  });
});

describe("substitutionCost", () => {
  it("같은 글자는 0", () => expect(substitutionCost("말", "말")).toBe(0));
  it("ㅐ/ㅔ 처럼 같게 들리는 모음은 아주 작다", () => expect(substitutionCost("대", "데")).toBeCloseTo(0.1));
  it("받침 대표음이 같으면 아주 작다 (낮/낟)", () => expect(substitutionCost("낮", "낟")).toBeCloseTo(0.05));
  it("을/를 은 초성 하나 차이", () => expect(substitutionCost("을", "를")).toBeCloseTo(0.4));
  it("완전히 다른 글자는 1", () => expect(substitutionCost("가", "흥")).toBe(1));
  it("한글이 아닌 글자와는 1", () => expect(substitutionCost("가", "a")).toBe(1));
});
