import { describe, expect, it } from "vitest";
import { isVideoPath, recordingStem, videoPathFor } from "../paths";

describe("가면 영상 경로", () => {
  it("녹음 경로에서 확장자를 떼고 .video 를 붙인다", () => {
    expect(videoPathFor("child-1/attempt-9.webm")).toBe("child-1/attempt-9.video");
    expect(videoPathFor("child-1/attempt-9.m4a")).toBe("child-1/attempt-9.video");
  });
  it("폴더 이름에 점이 있어도 파일 이름의 확장자만 뗀다", () => {
    expect(recordingStem("a.b/c")).toBe("a.b/c");
    expect(recordingStem("a.b/c.webm")).toBe("a.b/c");
  });
  it("영상과 녹음의 줄기가 같다(함께 지우고 함께 남기는 기준)", () => {
    const rec = "child-1/attempt-9.webm";
    expect(recordingStem(videoPathFor(rec))).toBe(recordingStem(rec));
    expect(isVideoPath(videoPathFor(rec))).toBe(true);
    expect(isVideoPath(rec)).toBe(false);
  });
});
