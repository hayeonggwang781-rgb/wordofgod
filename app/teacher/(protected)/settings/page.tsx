import { requireTeacherPage } from "@/lib/auth/teacher";
import { loadSettings } from "@/lib/settings";
import { SettingsForm } from "./SettingsForm";

export const metadata = { title: "설정 · 말씀 암송" };

export default async function SettingsPage() {
  const { supabase } = await requireTeacherPage();
  const settings = await loadSettings(supabase);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">설정</h1>
      <SettingsForm s={settings} />
    </div>
  );
}
