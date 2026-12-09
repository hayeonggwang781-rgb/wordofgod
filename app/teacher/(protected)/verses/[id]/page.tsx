import { notFound } from "next/navigation";
import Link from "next/link";
import { z } from "zod";
import { requireTeacherPage } from "@/lib/auth/teacher";
import { loadSettings } from "@/lib/settings";
import { currentWeekStart } from "@/lib/week";
import type { VerseRow } from "@/lib/types";
import { VerseForm } from "../VerseForm";

export const metadata = { title: "말씀 고치기 · 말씀 암송" };

export default async function EditVersePage(props: PageProps<"/teacher/verses/[id]">) {
  const { id } = await props.params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { supabase } = await requireTeacherPage();
  const [{ data: verse }, settings, { count }] = await Promise.all([
    supabase.from("verses").select("*").eq("id", id).maybeSingle(),
    loadSettings(supabase),
    supabase.from("passes").select("id", { count: "exact", head: true }).eq("verse_id", id),
  ]);
  if (!verse) notFound();

  return (
    <div className="space-y-4">
      <Link href="/teacher/verses" className="text-sm text-amber-700">← 말씀 목록</Link>
      <h1 className="text-xl font-bold">말씀 고치기 · {verse.reference_label}</h1>
      <VerseForm
        verse={{ ...(verse as VerseRow), pass_threshold: verse.pass_threshold == null ? null : Number(verse.pass_threshold) }}
        defaultWeek={currentWeekStart()}
        defaultThresholdPercent={Math.round(settings.default_threshold * 1000) / 10}
        passCount={count ?? 0}
      />
    </div>
  );
}
