"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireTeacherAction } from "@/lib/auth/teacher";
import { removeRecordingFiles } from "@/lib/recordings/delete";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ActionResult } from "@/lib/types";

const schema = z.object({
  id: z.uuid(),
  reason: z.string().trim().min(1, "취소 이유를 적어 주세요.").max(200),
});

/**
 * 통과 취소(대리 암송 확인 등): 녹음 파일을 먼저 지우고, 통과와 그 통과로 받은 달란트를 되돌린다.
 * 녹음을 먼저 지우는 이유: 반대로 하면 실패 시 경로를 잃은 파일이 남아 자동 삭제에서 빠질 수 있다.
 */
export async function revokePass(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { supabase, userId } = await requireTeacherAction();
  const parsed = schema.safeParse({ id: formData.get("id"), reason: formData.get("reason") });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };

  const { data: pass } = await supabase
    .from("passes")
    .select("id, recording_path, revoked_at")
    .eq("id", parsed.data.id)
    .maybeSingle();
  if (!pass) return { ok: false, message: "통과 기록을 찾을 수 없습니다." };
  if (pass.revoked_at) return { ok: false, message: "이미 취소된 통과입니다." };

  try {
    if (pass.recording_path) await removeRecordingFiles([pass.recording_path]);
  } catch {
    return { ok: false, message: "녹음을 지우지 못해 취소를 멈췄습니다. 잠시 뒤 다시 해 주세요." };
  }

  const { error } = await createAdminClient().rpc("revoke_pass", {
    p_pass_id: pass.id,
    p_teacher_id: userId,
    p_reason: parsed.data.reason,
  });
  if (error) return { ok: false, message: "취소하지 못했습니다. 잠시 뒤 다시 해 주세요." };

  revalidatePath("/teacher", "layout");
  return { ok: true, message: "통과와 달란트를 되돌렸습니다." };
}
