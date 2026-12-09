import { requireTeacherPage } from "@/lib/auth/teacher";
import type { ClassRow } from "@/lib/types";
import { ClassRowForm, NewClassForm } from "./ClassForms";

export const metadata = { title: "반 관리 · 말씀 암송" };

export default async function ClassesPage() {
  const { supabase } = await requireTeacherPage();
  const [{ data: classes }, { data: children }] = await Promise.all([
    supabase.from("classes").select("*").order("sort_order").order("name"),
    supabase.from("children").select("class_id"),
  ]);
  const counts = new Map<string, number>();
  for (const c of children ?? []) counts.set(c.class_id, (counts.get(c.class_id) ?? 0) + 1);

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold">반 관리</h1>
      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <NewClassForm />
        <p className="mt-2 text-xs text-stone-500">숫자는 목록에 보이는 순서입니다(작을수록 위).</p>
      </section>
      <ul className="space-y-2">
        {(classes as ClassRow[] | null)?.map((row) => (
          <ClassRowForm key={row.id} row={row} childCount={counts.get(row.id) ?? 0} />
        ))}
        {!classes?.length && <li className="text-sm text-stone-500">아직 반이 없습니다. 먼저 반을 추가해 주세요.</li>}
      </ul>
    </div>
  );
}
