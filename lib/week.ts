// 한 주 = 주일 0시 ~ 토요일 밤 (한국 시간). DB의 public.kst_week_start 와 같은 규칙.
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** 'YYYY-MM-DD' 날짜가 속한 주의 주일 날짜 */
export function weekStartOfDate(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) throw new Error("날짜 형식이 올바르지 않습니다.");
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) throw new Error("날짜 형식이 올바르지 않습니다.");
  d.setUTCDate(d.getUTCDate() - d.getUTCDay());
  return toIsoDate(d);
}

/** 지금(한국 시간)이 속한 주의 주일 날짜 */
export function currentWeekStart(now: Date = new Date()): string {
  const kst = new Date(now.getTime() + KST_OFFSET_MS);
  return weekStartOfDate(toIsoDate(kst));
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return toIsoDate(d);
}

/** "12월 6일(주일) ~ 12월 12일" */
export function formatWeekRange(weekStart: string): string {
  const [, sm, sd] = weekStart.split("-").map(Number);
  const [, em, ed] = addDays(weekStart, 6).split("-").map(Number);
  return `${sm}월 ${sd}일(주일) ~ ${em}월 ${ed}일`;
}

/** 한국 시간 기준 "2026. 12. 9." 형식 */
export function formatKstDate(ts: string | Date): string {
  return new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "medium" }).format(new Date(ts));
}

export function formatKstDateTime(ts: string | Date): string {
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(ts));
}
