"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireTeacherAction } from "@/lib/auth/teacher";
import { friendlyDbError } from "@/lib/db-errors";
import { loadSettings } from "@/lib/settings";
import { currentWeekStart } from "@/lib/week";
import type { ActionResult } from "@/lib/types";

const grantSchema = z.object({ child_id: z.uuid(), verse_id: z.uuid() });

/** 주일 발표 보너스: 선생님이 직접 준다. 아이·말씀당 1번 (DB 고유 인덱스로도 막힘) */
export async function grantPresentationBonus(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { supabase, userId } = await requireTeacherAction();
  const parsed = grantSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: "요청이 올바르지 않습니다." };

  const settings = await loadSettings(supabase);
  if (!settings.presentation_bonus_enabled) return { ok: false, message: "설정에서 주일 발표 보너스가 꺼져 있습니다." };

  // 그 말씀을 통과한 아이에게만 준다
  const { data: pass } = await supabase
    .from("passes")
    .select("id")
    .eq("child_id", parsed.data.child_id)
    .eq("verse_id", parsed.data.verse_id)
    .eq("kind", "first")
    .is("revoked_at", null)
    .maybeSingle();
  if (!pass) return { ok: false, message: "이 말씀을 통과한 기록이 없어 줄 수 없습니다." };

  const { error } = await supabase.from("talent_ledger").insert({
    child_id: parsed.data.child_id,
    verse_id: parsed.data.verse_id,
    amount: settings.presentation_bonus_amount,
    reason: "presentation_bonus",
    week_start: currentWeekStart(),
    created_by: userId,
  });
  if (error) {
    return { ok: false, message: error.code === "23505" ? "이 말씀의 발표 보너스는 이미 주었습니다." : friendlyDbError(error) };
  }
  revalidatePath("/teacher/talents", "layout");
  return { ok: true, message: `발표 보너스 ${settings.presentation_bonus_amount}달란트를 주었습니다.` };
}

/** 잘못 준 발표 보너스 취소 (기록은 남기고 취소 표시) */
export async function cancelPresentationBonus(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { supabase } = await requireTeacherAction();
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { ok: false, message: "요청이 올바르지 않습니다." };
  const { data, error } = await supabase
    .from("talent_ledger")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", id.data)
    .eq("reason", "presentation_bonus")
    .is("revoked_at", null)
    .select("id");
  if (error) return { ok: false, message: friendlyDbError(error) };
  if (!data?.length) return { ok: false, message: "이미 취소되었거나 찾을 수 없습니다." };
  revalidatePath("/teacher/talents", "layout");
  return { ok: true, message: "발표 보너스를 취소했습니다." };
}
