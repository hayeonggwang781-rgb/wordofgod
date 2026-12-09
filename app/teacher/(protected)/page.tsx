import Link from "next/link";
import { requireTeacherPage } from "@/lib/auth/teacher";
import { addDays, currentWeekStart, formatKstDateTime, formatWeekRange } from "@/lib/week";

export const metadata = { title: "선생님 · 말씀 암송" };

const DAY_MS = 86_400_000;

/** 렌더 밖에서 현재 시각 기준 값을 만든다 (서버에서 요청마다 한 번 계산) */
function timeRefs() {
  const now = Date.now();
  return {
    soon: new Date(now + 3 * DAY_MS).toISOString(),
    isStale: (ts: string | undefined) => !ts || now - new Date(ts).getTime() > 2 * DAY_MS,
  };
}

export default async function TeacherHome() {
  const { supabase } = await requireTeacherPage();
  const week = currentWeekStart();
  const { soon, isStale } = timeRefs();
  const [children, noConsent, verses, passes, expiring, lastCron] = await Promise.all([
    supabase.from("children").select("id", { count: "exact", head: true }),
    supabase.from("children").select("id", { count: "exact", head: true }).eq("parental_consent", false),
    supabase.from("verses").select("id", { count: "exact", head: true }).eq("publish_week_start", week),
    supabase
      .from("passes")
      .select("id", { count: "exact", head: true })
      .is("revoked_at", null)
      .gte("passed_at", `${week}T00:00:00+09:00`)
      .lt("passed_at", `${addDays(week, 7)}T00:00:00+09:00`),
    supabase
      .from("passes")
      .select("id", { count: "exact", head: true })
      .not("recording_path", "is", null)
      .is("revoked_at", null)
      .lte("recording_expires_at", soon),
    supabase.from("cron_runs").select("ran_at").order("ran_at", { ascending: false }).limit(1).maybeSingle(),
  ]);

  const cards = [
    { label: "등록된 아이", value: `${children.count ?? 0}명`, href: "/teacher/children" },
    { label: "부모님 동의 없음", value: `${noConsent.count ?? 0}명`, href: "/teacher/children" },
    { label: "이번 주 말씀", value: `${verses.count ?? 0}개`, href: "/teacher/verses" },
    { label: "이번 주 통과", value: `${passes.count ?? 0}건`, href: "/teacher/passes" },
    { label: "3일 안에 지워질 녹음", value: `${expiring.count ?? 0}개`, href: "/teacher/recordings" },
  ];
  const cronAt = lastCron.data?.ran_at as string | undefined;
  const cronStale = isStale(cronAt);

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold">이번 주 · {formatWeekRange(week)}</h1>
      <div className="grid gap-3 sm:grid-cols-3">
        {cards.map((c) => (
          <Link key={c.label} href={c.href} className="rounded-2xl bg-white p-4 shadow-sm hover:ring-2 hover:ring-amber-300">
            <p className="text-sm text-stone-600">{c.label}</p>
            <p className="mt-1 text-2xl font-bold">{c.value}</p>
          </Link>
        ))}
      </div>
      <p className={`text-sm ${cronStale ? "text-red-700" : "text-stone-500"}`}>
        녹음 자동 삭제 작업 마지막 실행: {cronAt ? formatKstDateTime(cronAt) : "아직 없음"}
        {cronStale && " — 이틀 넘게 실행되지 않았습니다. 배포 설정(Cron)을 확인해 주세요."}
      </p>
    </div>
  );
}
