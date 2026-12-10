import Link from "next/link";
import { requireTeacherPage } from "@/lib/auth/teacher";
import { addDays, currentWeekStart, formatKstDateTime, formatWeekRange, weekStartOfDate } from "@/lib/week";
import { one, percent } from "@/lib/teacher/queries";
import type { ClassRow } from "@/lib/types";
import { RevokeButton } from "./RevokeButton";

export const metadata = { title: "통과 목록 · 말씀 암송" };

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

  const [{ data: classData }, { data }] = await Promise.all([
    supabase.from("classes").select("*").order("sort_order").order("name"),
    supabase
      .from("passes")
      .select("id, kind, score, attempt_count, passed_at, revoked_at, revoke_reason, children(name, class_id), verses(reference_label)")
      .gte("passed_at", from)
      .lt("passed_at", to)
      .order("passed_at", { ascending: false })
      .limit(500),
  ]);
  const classes = (classData ?? []) as ClassRow[];
  const className = new Map(classes.map((c) => [c.id, c.name]));
  const rows = ((data ?? []) as unknown as Row[])
    .map((r) => ({ ...r, children: one(r.children), verses: one(r.verses) }))
    .filter((r) => !classId || r.children?.class_id === classId);

  const link = (w: string, c = classId) => `/teacher/passes?week=${w}${c ? `&class=${c}` : ""}`;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">통과 목록</h1>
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
              {r.kind === "review" && <span className="ml-1 rounded bg-sky-100 px-1.5 text-xs text-sky-800">복습</span>}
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
        {!rows.length && <li className="rounded-2xl bg-white p-6 text-center text-stone-500 shadow-sm">이 주에 통과한 기록이 없습니다.</li>}
      </ul>

      <div className="hidden overflow-x-auto rounded-2xl bg-white shadow-sm sm:block">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-stone-100 text-left text-stone-600">
            <tr>
              <th className="p-3">이름</th>
              <th className="p-3">말씀</th>
              <th className="p-3">통과 날짜</th>
              <th className="p-3">일치율</th>
              <th className="p-3">도전 횟수</th>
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
                  {r.kind === "review" && <span className="ml-1 rounded bg-sky-100 px-1.5 text-xs text-sky-800">복습</span>}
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
              <tr><td colSpan={6} className="p-6 text-center text-stone-500">이 주에 통과한 기록이 없습니다.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-stone-500">도전 횟수: 그 통과까지 채점된 도전 수(직전 통과 이후). 통과 취소 시 그 통과로 받은 달란트(기본·복습·장절 보너스)가 빠지고 녹음이 지워집니다.</p>
    </div>
  );
}
