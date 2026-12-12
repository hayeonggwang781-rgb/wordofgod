import Link from "next/link";
import { requireTeacherPage } from "@/lib/auth/teacher";
import { loadSettings } from "@/lib/settings";
import { currentWeekStart, formatWeekRange } from "@/lib/week";
import type { VerseRow } from "@/lib/types";

export const metadata = { title: "말씀 관리 · 말씀 암송" };

export default async function VersesPage(props: PageProps<"/teacher/verses">) {
  const sp = await props.searchParams;
  const { supabase } = await requireTeacherPage();
  const [{ data }, settings] = await Promise.all([
    supabase.from("verses").select("*").order("publish_week_start", { ascending: false }).order("created_at"),
    loadSettings(supabase),
  ]);
  const verses = (data ?? []) as VerseRow[];
  const thisWeek = currentWeekStart();

  const weeks = new Map<string, VerseRow[]>();
  for (const v of verses) weeks.set(v.publish_week_start, [...(weeks.get(v.publish_week_start) ?? []), v]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">말씀 관리</h1>
        <Link href="/teacher/verses/new" className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700">
          + 말씀 등록
        </Link>
      </div>
      {sp.saved && <p className="text-sm text-green-700">말씀을 등록했습니다.</p>}
      {sp.deleted && <p className="text-sm text-green-700">말씀을 지웠습니다.</p>}
      <p className="text-sm text-stone-600">읽기 인정 기준(전체): {Math.round(settings.default_threshold * 1000) / 10}%</p>

      {[...weeks.entries()].map(([week, list]) => (
        <section key={week}>
          <h2 className="mb-2 font-semibold">
            {formatWeekRange(week)}
            {week === thisWeek && <span className="ml-2 rounded bg-amber-200 px-2 py-0.5 text-xs">이번 주</span>}
            {week > thisWeek && <span className="ml-2 rounded bg-stone-200 px-2 py-0.5 text-xs">공개 전</span>}
          </h2>
          <ul className="space-y-2">
            {list.map((v) => (
              <li key={v.id}>
                <Link href={`/teacher/verses/${v.id}`} className="block rounded-xl border border-stone-200 bg-white p-3 hover:border-amber-400">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">{v.reference_label}</span>
                    <span className="text-sm text-stone-600">
                      {v.required_reads ?? 3}번 읽기 · {v.talent}달란트 · 기준 {v.pass_threshold != null ? `${Math.round(Number(v.pass_threshold) * 1000) / 10}%` : "전체"} · {v.translation}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm text-stone-600">{v.body}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {!verses.length && <p className="text-sm text-stone-500">아직 등록된 말씀이 없습니다.</p>}
    </div>
  );
}
