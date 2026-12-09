import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AppSettingsRow } from "@/lib/types";

export async function loadSettings(supabase: SupabaseClient): Promise<AppSettingsRow> {
  const { data, error } = await supabase.from("app_settings").select("*").eq("id", 1).single();
  if (error || !data) throw new Error("설정을 불러오지 못했습니다.");
  // numeric 컬럼은 문자열로 올 수 있어 숫자로 맞춘다
  return {
    ...data,
    default_threshold: Number(data.default_threshold),
    time_limit_per_char_sec: Number(data.time_limit_per_char_sec),
  } as AppSettingsRow;
}
