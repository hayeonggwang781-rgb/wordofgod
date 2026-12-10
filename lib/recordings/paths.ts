/**
 * 가면을 쓴 모습 영상의 저장 경로. 녹음 경로에서 확장자를 떼고 '.video' 를 붙인다.
 * (형식은 파일의 contentType 으로 구분한다. 경로가 녹음 경로에서 바로 정해지므로, 녹음을 지울 때 영상도 빠짐없이 함께 지울 수 있다.)
 */
export const VIDEO_SUFFIX = ".video";

export function recordingStem(recordingPath: string): string {
  const slash = recordingPath.lastIndexOf("/");
  const dot = recordingPath.lastIndexOf(".");
  return dot > slash ? recordingPath.slice(0, dot) : recordingPath;
}

export function videoPathFor(recordingPath: string): string {
  return recordingStem(recordingPath) + VIDEO_SUFFIX;
}

export function isVideoPath(path: string): boolean {
  return path.endsWith(VIDEO_SUFFIX);
}
