"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireTeacherAction } from "@/lib/auth/teacher";
import { friendlyDbError } from "@/lib/db-errors";
import type { ActionResult } from "@/lib/types";

const num = (min: number, max: number, msg: string) => z.coerce.number().min(min, msg).max(max, msg);

const schema = z.object({
  default_threshold_percent: num(50, 100, "전체 통과 기준은 50~100% 사이로 적어 주세요."),
  daily_attempt_cap: num(1, 1000, "하루 도전 상한은 1~1000 사이로 적어 주세요.").int(),
  time_limit_base_sec: num(0, 300, "기본 시간은 0~300초 사이로 적어 주세요.").int(),
  time_limit_per_char_sec: num(0.1, 5, "글자당 시간은 0.1~5초 사이로 적어 주세요."),
  review_bonus_amount: num(0, 1000, "달란트 수를 확인해 주세요.").int(),
  reference_bonus_amount: num(0, 1000, "달란트 수를 확인해 주세요.").int(),
  presentation_bonus_amount: num(0, 1000, "달란트 수를 확인해 주세요.").int(),
});

export async function saveSettings(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { supabase } = await requireTeacherAction();
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  const v = parsed.data;

  const { error } = await supabase
    .from("app_settings")
    .update({
      default_threshold: Math.round(v.default_threshold_percent * 10) / 1000,
      daily_attempt_cap: v.daily_attempt_cap,
      time_limit_base_sec: v.time_limit_base_sec,
      time_limit_per_char_sec: Math.round(v.time_limit_per_char_sec * 100) / 100,
      camera_check_enabled: formData.get("camera_check_enabled") === "on",
      camera_video_enabled: formData.get("camera_video_enabled") === "on",
      review_bonus_enabled: formData.get("review_bonus_enabled") === "on",
      review_bonus_amount: v.review_bonus_amount,
      reference_bonus_enabled: formData.get("reference_bonus_enabled") === "on",
      reference_bonus_amount: v.reference_bonus_amount,
      presentation_bonus_enabled: formData.get("presentation_bonus_enabled") === "on",
      presentation_bonus_amount: v.presentation_bonus_amount,
    })
    .eq("id", 1);
  if (error) return { ok: false, message: friendlyDbError(error) };
  revalidatePath("/teacher", "layout");
  return { ok: true, message: "설정을 저장했습니다." };
}
