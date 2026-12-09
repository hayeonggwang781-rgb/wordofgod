"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireTeacherAction } from "@/lib/auth/teacher";
import { friendlyDbError } from "@/lib/db-errors";
import type { ActionResult } from "@/lib/types";

const nameSchema = z.string().trim().min(1, "반 이름을 적어 주세요.").max(30, "반 이름은 30자까지입니다.");
const idSchema = z.uuid();

export async function createClass(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { supabase } = await requireTeacherAction();
  const name = nameSchema.safeParse(formData.get("name"));
  if (!name.success) return { ok: false, message: name.error.issues[0].message };
  const sortOrder = Number(formData.get("sort_order") ?? 0) || 0;

  const { error } = await supabase.from("classes").insert({ name: name.data, sort_order: sortOrder });
  if (error) return { ok: false, message: error.code === "23505" ? "같은 이름의 반이 이미 있습니다." : friendlyDbError(error) };
  revalidatePath("/teacher", "layout");
  return { ok: true, message: `'${name.data}'을(를) 추가했습니다.` };
}

export async function updateClass(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { supabase } = await requireTeacherAction();
  const id = idSchema.safeParse(formData.get("id"));
  const name = nameSchema.safeParse(formData.get("name"));
  if (!id.success) return { ok: false, message: "잘못된 요청입니다." };
  if (!name.success) return { ok: false, message: name.error.issues[0].message };
  const sortOrder = Number(formData.get("sort_order") ?? 0) || 0;

  const { error } = await supabase.from("classes").update({ name: name.data, sort_order: sortOrder }).eq("id", id.data);
  if (error) return { ok: false, message: error.code === "23505" ? "같은 이름의 반이 이미 있습니다." : friendlyDbError(error) };
  revalidatePath("/teacher", "layout");
  return { ok: true, message: "저장했습니다." };
}

export async function deleteClass(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { supabase } = await requireTeacherAction();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return { ok: false, message: "잘못된 요청입니다." };

  const { error } = await supabase.from("classes").delete().eq("id", id.data);
  if (error) {
    return {
      ok: false,
      message: error.code === "23503" ? "이 반에 아이가 있어서 지울 수 없습니다. 아이를 다른 반으로 옮긴 뒤 지워 주세요." : friendlyDbError(error),
    };
  }
  revalidatePath("/teacher", "layout");
  return { ok: true, message: "지웠습니다." };
}
