"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createTeacherClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";

const schema = z.object({
  email: z.email(),
  password: z.string().min(1),
});

export async function signIn(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const parsed = schema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return { ok: false, message: "이메일과 비밀번호를 확인해 주세요." };

  const supabase = await createTeacherClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error || !data.user) return { ok: false, message: "로그인하지 못했습니다. 이메일과 비밀번호를 확인해 주세요." };

  const { data: teacher } = await supabase.from("teachers").select("user_id").eq("user_id", data.user.id).maybeSingle();
  if (!teacher) {
    await supabase.auth.signOut();
    return { ok: false, message: "선생님으로 등록된 계정이 아닙니다. 관리자에게 문의해 주세요." };
  }
  redirect("/teacher");
}

export async function signOut() {
  const supabase = await createTeacherClient();
  await supabase.auth.signOut();
  redirect("/teacher/login");
}
