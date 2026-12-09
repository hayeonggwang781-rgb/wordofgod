import Link from "next/link";
import { requireTeacherPage } from "@/lib/auth/teacher";
import { currentWeekStart, formatWeekRange } from "@/lib/week";

export const metadata = { title: "선생님 · 말씀 암송" };

export default async function TeacherHome() {
  const { supabase } = await requireTeacherPage();
  const week = currentWeekStart();
  const [children, noConsent, verses] = await Promise.all([
    supabase.from("children").select("id", { count: "exact", head: true }),
    supabase.from("children").select("id", { count: "exact", head: true }).eq("parental_consent", false),
    supabase.from("verses").select("id", { count: "exact", head: true }).eq("publish_week_start", week),
  ]);

  const cards = [
    { label: "등록된 아이", value: `${children.count ?? 0}명`, href: "/teacher/children" },
    { label: "부모님 동의 없음", value: `${noConsent.count ?? 0}명`, href: "/teacher/children" },
    { label: "이번 주 말씀", value: `${verses.count ?? 0}개`, href: "/teacher/verses" },
  ];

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
    </div>
  );
}
