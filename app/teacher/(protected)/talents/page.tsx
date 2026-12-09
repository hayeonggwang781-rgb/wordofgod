import Link from "next/link";
import { requireTeacherPage } from "@/lib/auth/teacher";
import { loadTalentBreakdown } from "@/lib/teacher/queries";

export const metadata = { title: "달란트 · 말씀 암송" };

export default async function TalentsPage() {
  const { supabase } = await requireTeacherPage();
  const rows = await loadTalentBreakdown(supabase);

  const groups = new Map<string, typeof rows>();
  for (const r of rows) {
    const g = groups.get(r.class_name) ?? [];
    g.push(r);
    groups.set(r.class_name, g);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold">달란트</h1>
        <a href="/api/teacher/talents/export" className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700">
          표 내보내기 (CSV)
        </a>
      </div>
      <p className="text-sm text-stone-600">이름을 누르면 받은 내역을 보고, 주일 발표 보너스를 줄 수 있습니다.</p>

      {[...groups.entries()].map(([className, list]) => (
        <section key={className} className="overflow-x-auto rounded-2xl bg-white shadow-sm">
          <h2 className="border-b border-stone-100 px-4 py-3 font-semibold">{className}</h2>
          <table className="w-full min-w-[520px] text-sm">
            <thead className="text-left text-stone-500">
              <tr>
                <th className="px-4 py-2">이름</th>
                <th className="px-2 py-2 text-right">말씀 통과</th>
                <th className="px-2 py-2 text-right">복습</th>
                <th className="px-2 py-2 text-right">장·절</th>
                <th className="px-2 py-2 text-right">발표</th>
                <th className="px-4 py-2 text-right">합계</th>
              </tr>
            </thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.child_id} className="border-t border-stone-100">
                  <td className="px-4 py-2">
                    <Link href={`/teacher/talents/${r.child_id}`} className="font-medium text-amber-800 underline-offset-2 hover:underline">{r.name}</Link>
                  </td>
                  <td className="px-2 py-2 text-right">{r.verse}</td>
                  <td className="px-2 py-2 text-right">{r.review}</td>
                  <td className="px-2 py-2 text-right">{r.reference_bonus}</td>
                  <td className="px-2 py-2 text-right">{r.presentation_bonus}</td>
                  <td className="px-4 py-2 text-right font-bold">{r.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
      {!rows.length && <p className="rounded-2xl bg-white p-6 text-center text-stone-500 shadow-sm">등록된 아이가 없습니다.</p>}
    </div>
  );
}
