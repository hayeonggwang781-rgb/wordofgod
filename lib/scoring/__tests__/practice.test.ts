import { describe, expect, it } from "vitest";
import { chooseHidden, tokenize } from "../../practice";
import { computeTimeLimitSec } from "../../time-limit";
import { PSALM_23_1 } from "./fixtures";

describe("practice", () => {
  it("띄어쓰기를 살려 나누고 다시 합치면 원문과 같다", () => {
    const tokens = tokenize(PSALM_23_1);
    expect(tokens.map((t) => t.text).join("")).toBe(PSALM_23_1);
    expect(tokens.filter((t) => t.isWord).length).toBe(6);
  });
  it("단계별 가리는 낱말 수", () => {
    expect(chooseHidden(8, 0).size).toBe(0);
    expect(chooseHidden(8, 0.25).size).toBe(2);
    expect(chooseHidden(8, 0.5).size).toBe(4);
    expect(chooseHidden(8, 1).size).toBe(8);
  });
});

describe("time limit", () => {
  it("10초 + 글자당 0.6초, 최소 15초", () => {
    expect(computeTimeLimitSec(6, 10, 0.6)).toBe(15);
    expect(computeTimeLimitSec(60, 10, 0.6)).toBe(46);
    expect(computeTimeLimitSec(10000, 10, 0.6)).toBe(300);
  });
});
