// 말씀 길이에 맞춘 테스트 제한 시간(초). 기본: 10초 + 글자당 0.6초 (설정에서 바꿀 수 있음)
export const MIN_TIME_LIMIT_SEC = 15;
export const MAX_TIME_LIMIT_SEC = 300;
/** 녹음이 끝난 뒤 파일을 올리는 데 주는 여유 */
export const UPLOAD_GRACE_SEC = 45;

export function computeTimeLimitSec(letters: number, baseSec: number, perCharSec: number): number {
  const raw = Math.ceil(baseSec + perCharSec * letters);
  return Math.min(MAX_TIME_LIMIT_SEC, Math.max(MIN_TIME_LIMIT_SEC, raw));
}
