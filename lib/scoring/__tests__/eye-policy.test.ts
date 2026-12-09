import { describe, expect, it, vi } from "vitest";
import { classifyEyes, createEyePolicy } from "../../camera/eye-watcher";

describe("classifyEyes (너그러운 판정)", () => {
  it("확실히 뜬 것만 open", () => {
    expect(classifyEyes(0.05, 0.1)).toBe("open");
    expect(classifyEyes(0.3, 0.2)).toBe("closed"); // 애매하면 감은 것으로
    expect(classifyEyes(0.9, 0.8)).toBe("closed");
  });
});

describe("createEyePolicy", () => {
  it("1.5초 이상 계속 뜨면 실패, 순간 깜빡임은 무시", () => {
    const onFail = vi.fn();
    const feed = createEyePolicy({ openMs: 1500, noFaceMs: 5000, onFail });
    feed("closed", 0);
    feed("open", 100);
    feed("open", 900);
    feed("closed", 1000); // 1초 미만으로 떴다 감음
    feed("open", 2000);
    feed("open", 3000);
    expect(onFail).not.toHaveBeenCalled();
    feed("open", 3600);
    expect(onFail).toHaveBeenCalledWith("open");
  });
  it("얼굴이 5초 이상 안 보이면 실패", () => {
    const onFail = vi.fn();
    const feed = createEyePolicy({ openMs: 1500, noFaceMs: 5000, onFail });
    feed("no-face", 0);
    feed("no-face", 4900);
    expect(onFail).not.toHaveBeenCalled();
    feed("no-face", 5100);
    expect(onFail).toHaveBeenCalledWith("no-face");
  });
});
