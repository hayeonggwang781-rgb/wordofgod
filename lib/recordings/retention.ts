/** 통과한 녹음 보관 기간 (DB의 record_grade 와 같은 값) */
export const RECORDING_RETENTION_DAYS = 14;

/** 삭제까지 남은 날짜 (한국 시간 날짜 기준). 0 = 오늘 삭제 예정 */
export function daysLeft(expiresAt: string | Date, now: Date = new Date()): number {
  const kstDay = (d: Date) => Math.floor((d.getTime() + 9 * 3600_000) / 86_400_000);
  return Math.max(0, kstDay(new Date(expiresAt)) - kstDay(now));
}

export function daysLeftLabel(n: number): string {
  return n === 0 ? "오늘 삭제 예정" : `${n}일 남음`;
}
