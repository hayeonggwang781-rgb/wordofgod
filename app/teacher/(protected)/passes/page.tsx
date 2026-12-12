import Link from "next/link";
import { requireTeacherPage } from "@/lib/auth/teacher";
import { addDays, currentWeekStart, formatKstDateTime, formatWeekRange, weekStartOfDate } from "@/lib/week";
import { one, percent } from "@/lib/teacher/queries";
import type { ClassRow } from "@/lib/types";
import { RevokeButton } from "./RevokeButton";

export const metadata = { title: "읽기 기록 · 말씀 암송" };

type Row = {
  id: string;
  kind: "first" | "review";
  score: number;
  attempt_count: number;
  passed_at: string;
  revoked_at: string | null;
  revoke_reason: string | null;
  children: { name: string; class_id: string } | null;
  verses: { reference_label: string } | null;
};

export default async function PassesPage(props: PageProps<"/teacher/passes">) {
  const sp = await props.searchParams;
  const { supabase } = await requireTeacherPage();

  let week = currentWeekStart();
  if (typeof sp.week === "string") {
    try { week = weekStartOfDate(sp.week); } catch { /* 기본값 유지 */ }
  }
  const classId = typeof sp.class === "string" ? sp.class : "";
  // 주 범위: 주일 0시 ~ 다음 주일 0시 (한국 시간)
  const from = `${week}T00:00:00+09:00`;
  const to = `${addDays(week, 7)}T00:00:00+09:00`;

  const [{ data: classData }, { data }, { data: weekVerses }, { data: kids }] = await Promise.all([
    supabase.from("classes").select("*").order("sort_order").order("name"),
    supabase
      .from("passes")
      .select("id, kind, score, attempt_count, passed_at, revoked_at, revoke_reason, children(name, class_id), verses(reference_label)")
      .gte("passed_at", from)
      .lt("passed_at", to)
      .order("passed_at", { ascending: false })
      .limit(500),
    supabase.from("verses").select("id, reference_label, required_reads").eq("publish_week_start", week).order("created_at"),
    supabase.from("children").select("id, name, class_id").order("name"),
  ]);
  // 읽기 현황: 이 주 말씀을 아이마다 몇 번 읽었는지(취소된 것 제외, 날짜와 상관없이 전부)
  const verseList = (weekVerses ?? []) as { id: string; reference_label: string; required_reads: number }[];
  const { data: readRows } = verseList.length
    ? await supabase.from("passes").select("child_id, verse_id").is("revoked_at", null).in("verse_id", verseList.map((v) => v.id)).limit(5000)
    : { data: [] };
  const readMap = new Map<string, number>();
  for (const r of (readRows ?? []) as { child_id: string; verse_id: string }[]) {
    const k = `${r.child_id}:${r.verse_id}`;
    readMap.set(k, (readMap.get(k) ?? 0) + 1);
  }
  const classes = (classData ?? []) as ClassRow[];
  const className = new Map(classes.map((c) => [c.id, c.name]));
  const rows = ((data ?? []) as unknown as Row[])
    .map((r) => ({ ...r, children: one(r.children), verses: one(r.verses) }))
    .filter((r) => !classId || r.children?.class_id === classId);

  const kidList = ((kids ?? []) as { id: string; name: string; class_id: string }[])
    .filter((k) => !classId || k.class_id === classId)
    .sort((a, b) => (className.get(a.class_id) ?? "").localeCompare(className.get(b.class_id) ?? "", "ko") || a.name.localeCompare(b.name, "ko"));

  const link = (w: string, c = classId) => `/teacher/passes?week=${w}${c ? `&class=${c}` : ""}`;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">읽기 기록</h1>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Link href={link(addDays(week, -7))} className="rounded-lg border px-3 py-1">← 지난주</Link>
        <span className="font-semibold">{formatWeekRange(week)}</span>
        <Link href={link(addDays(week, 7))} className="rounded-lg border px-3 py-1">다음주 →</Link>
        <span className="mx-2 hidden text-stone-300 sm:inline">|</span>
        <Link href={link(week, "")} className={`rounded-lg px-3 py-1 ${!classId ? "bg-amber-600 text-white" : "border"}`}>전체</Link>
        {classes.map((c) => (
          <Link key={c.id} href={link(week, c.id)} className={`rounded-lg px-3 py-1 ${classId === c.id ? "bg-amber-600 text-white" : "border"}`}>{c.name}</Link>
        ))}
      </div>

      <section className="space-y-2">
        <h2 className="font-semibold">읽기 현황 <span className="text-sm font-normal text-stone-500">(이 주 말씀 · 읽은 횟수 / 정한 횟수)</span></h2>
        {verseList.length ? (
          <div className="overflow-x-auto rounded-2xl bg-white shadow-sm">
            <table className="w-full text-sm">
              <thead className="bg-stone-100 text-left text-stone-600">
                <tr>
                  <th className="p-3">이름</th>
                  {verseList.map((v) => <th key={v.id} className="p-3 whitespace-nowrap">{v.reference_label}</th>)}
                </tr>
              </thead>
              <tbody>
                {kidList.map((k) => (
                  <tr key={k.id} className="border-t border-stone-100">
                    <td className="p-3 whitespace-nowrap">
                      <span className="font-medium">{k.name}</span>
                      <span className="ml-1 text-xs text-stone-500">{className.get(k.class_id)}</span>
                    </td>
                    {verseList.map((v) => {
                      const n = readMap.get(`${k.id}:${v.id}`) ?? 0;
                      const done = n >= v.required_reads;
                      return (
                        <td key={v.id} className="p-3 whitespace-nowrap">
                          <span className={`rounded-full px-2.5 py-1 font-semibold ${done ? "bg-green-100 text-green-800" : n > 0 ? "bg-amber-100 text-amber-900" : "bg-stone-100 text-stone-500"}`}>
                            {n} / {v.required_reads}{done ? " ✓" : ""}
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
                {!kidList.length && <tr><td colSpan={verseList.length + 1} className="p-6 text-center text-stone-500">등록된 아이가 없습니다.</td></tr>}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="rounded-2xl bg-white p-4 text-sm text-stone-500 shadow-sm">이 주에 공개된 말씀이 없습니다.</p>
        )}
      </section>

      <h2 className="font-semibold">읽은 기록 <span className="text-sm font-normal text-stone-500">(이 주에 읽은 것, 한 번 읽을 때마다 한 줄)</span></h2>

      {/* 휴대폰: 카드 목록 */}
      <ul className="space-y-2 sm:hidden">
        {rows.map((r) => (
          <li key={r.id} className={`rounded-2xl bg-white p-4 shadow-sm ${r.revoked_at ? "text-stone-400" : ""}`}>
            <div className="flex items-baseline justify-between gap-2">
              <p>
                <span className="font-semibold">{r.children?.name ?? "(삭제됨)"}</span>
                <span className="ml-1 text-xs text-stone-500">{r.children ? className.get(r.children.class_id) : ""}</span>
              </p>
              <span className="text-sm font-semibold">{percent(r.score)}</span>
            </div>
            <p className="mt-1 text-sm">
              {r.verses?.reference_label}
            </p>
            <p className="mt-1 text-xs text-stone-500">{formatKstDateTime(r.passed_at)} · 도전 {r.attempt_count}번</p>
            <div className="mt-2">
              {r.revoked_at ? (
                <span className="text-xs">취소됨 · {r.revoke_reason}</span>
              ) : (
                <RevokeButton passId={r.id} label={`${r.children?.name ?? ""} · ${r.verses?.reference_label ?? ""}`} />
              )}
            </div>
          </li>
        ))}
        {!rows.length && <li className="rounded-2xl bg-white p-6 text-center text-stone-500 shadow-sm">이 주에 읽은 기록이 없습니다.</li>}
      </ul>

      <div className="hidden overflow-x-auto rounded-2xl bg-white shadow-sm sm:block">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-stone-100 text-left text-stone-600">
            <tr>
              <th className="p-3">이름</th>
              <th className="p-3">말씀</th>
              <th className="p-3">읽은 날짜</th>
              <th className="p-3">일치율</th>
              <th className="p-3">시도</th>
              <th className="p-3"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={`border-t border-stone-100 align-top ${r.revoked_at ? "text-stone-400" : ""}`}>
                <td className="p-3">
                  <span className="font-medium">{r.children?.name ?? "(삭제됨)"}</span>
                  <span className="block text-xs text-stone-500">{r.children ? className.get(r.children.class_id) : ""}</span>
                </td>
                <td className="p-3">
                  {r.verses?.reference_label}
                    </td>
                <td className="p-3 whitespace-nowrap">{formatKstDateTime(r.passed_at)}</td>
                <td className="p-3">{percent(r.score)}</td>
                <td className="p-3">{r.attempt_count}번</td>
                <td className="p-3">
                  {r.revoked_at ? (
                    <span className="text-xs">취소됨 · {r.revoke_reason}</span>
                  ) : (
                    <RevokeButton passId={r.id} label={`${r.children?.name ?? ""} · ${r.verses?.reference_label ?? ""}`} />
                  )}
                </td>
              </tr>
            ))}
            {!rows.length && (
              <tr><td colSpan={6} className="p-6 text-center text-stone-500">이 주에 읽은 기록이 없습니다.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-stone-500">시도: 직전에 읽은 뒤로 이번 읽기가 인정될 때까지 녹음한 횟수. 취소하면 그 읽기가 횟수에서 빠지고 녹음이 지워지며, 그 읽기로 받은 달란트도 함께 빠집니다.</p>
    </div>
  );
}
