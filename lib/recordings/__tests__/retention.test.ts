import { describe, expect, it } from "vitest";
import { daysLeft, daysLeftLabel } from "../retention";

describe("녹음 남은 날짜", () => {
  const now = new Date("2026-12-09T03:00:00Z"); // 한국 12월 9일 낮 12시
  it("14일 뒤 만료면 14일 남음", () => {
    expect(daysLeft("2026-12-23T03:00:00Z", now)).toBe(14);
  });
  it("한국 날짜 기준으로 센다 (오늘 밤 = 0)", () => {
    expect(daysLeft("2026-12-09T14:00:00Z", now)).toBe(0); // 한국 23시
    expect(daysLeft("2026-12-09T15:30:00Z", now)).toBe(1); // 한국 다음날 0시 30분
  });
  it("이미 지났어도 음수가 아님", () => {
    expect(daysLeft("2026-12-01T00:00:00Z", now)).toBe(0);
    expect(daysLeftLabel(0)).toBe("오늘 삭제 예정");
    expect(daysLeftLabel(3)).toBe("3일 남음");
  });
});
