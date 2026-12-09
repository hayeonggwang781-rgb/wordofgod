"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireTeacherAction } from "@/lib/auth/teacher";
import { friendlyDbError } from "@/lib/db-errors";
import { removeRecordingFiles } from "@/lib/recordings/delete";
import type { ActionResult } from "@/lib/types";

const childSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "이름을 적어 주세요.")
    .max(20, "이름은 20자까지입니다.")
    .transform((s) => s.replace(/\s+/g, " ")),
  class_id: z.uuid("반을 골라 주세요."),
  parental_consent: z.boolean(),
});

function parseChild(formData: FormData) {
  return childSchema.safeParse({
    name: formData.get("name"),
    class_id: formData.get("class_id"),
    parental_consent: formData.get("parental_consent") === "on",
  });
}

const DUPLICATE = "같은 반에 같은 이름의 아이가 이미 있습니다. 구분할 수 있게 이름 뒤에 표시를 붙여 주세요(예: 김하늘B).";

export async function createChild(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { supabase } = await requireTeacherAction();
  const parsed = parseChild(formData);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };

  const { error } = await supabase.from("children").insert(parsed.data);
  if (error) return { ok: false, message: error.code === "23505" ? DUPLICATE : friendlyDbError(error) };
  revalidatePath("/teacher", "layout");
  return { ok: true, message: `${parsed.data.name} 어린이를 등록했습니다.` };
}

export async function updateChild(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { supabase } = await requireTeacherAction();
  const id = z.uuid().safeParse(formData.get("id"));
  const parsed = parseChild(formData);
  if (!id.success) return { ok: false, message: "잘못된 요청입니다." };
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };

  const { error } = await supabase.from("children").update(parsed.data).eq("id", id.data);
  if (error) return { ok: false, message: error.code === "23505" ? DUPLICATE : friendlyDbError(error) };
  revalidatePath("/teacher", "layout");
  return { ok: true, message: "저장했습니다." };
}

/**
 * 아이 삭제: 남아 있는 녹음 파일을 먼저 Storage에서 지우고,
 * 아이 행을 지우면 도전·통과·달란트 기록이 함께 지워진다(ON DELETE CASCADE).
 */
export async function deleteChild(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { supabase } = await requireTeacherAction();
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { ok: false, message: "잘못된 요청입니다." };

  const { data: passes, error: readError } = await supabase
    .from("passes")
    .select("recording_path")
    .eq("child_id", id.data)
    .not("recording_path", "is", null);
  if (readError) return { ok: false, message: friendlyDbError(readError) };

  try {
    await removeRecordingFiles((passes ?? []).map((p) => p.recording_path as string));
  } catch {
    return { ok: false, message: "녹음을 지우지 못해 삭제를 멈췄습니다. 잠시 뒤 다시 해 주세요." };
  }

  const { error } = await supabase.from("children").delete().eq("id", id.data);
  if (error) return { ok: false, message: friendlyDbError(error) };
  revalidatePath("/teacher", "layout");
  return { ok: true, message: "지웠습니다." };
}
