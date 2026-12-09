import { requireTeacherPage } from "@/lib/auth/teacher";
import { loadSettings } from "@/lib/settings";
import { currentWeekStart } from "@/lib/week";
import { VerseForm } from "../VerseForm";

export const metadata = { title: "말씀 등록 · 말씀 암송" };

export default async function NewVersePage() {
  const { supabase } = await requireTeacherPage();
  const settings = await loadSettings(supabase);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">말씀 등록</h1>
      <VerseForm defaultWeek={currentWeekStart()} defaultThresholdPercent={Math.round(settings.default_threshold * 1000) / 10} />
    </div>
  );
}
