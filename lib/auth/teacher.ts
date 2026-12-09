import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createTeacherClient } from "@/lib/supabase/server";

export type TeacherSession = {
  userId: string;
  displayName: string;
  supabase: Awaited<ReturnType<typeof createTeacherClient>>;
};

/**
 * 로그인했고 teachers 표에 등록된 사람인지 확인한다. (렌더 1회 동안 결과를 재사용)
 * 아니면 null.
 */
export const getTeacher = cache(async (): Promise<TeacherSession | null> => {
  const supabase = await createTeacherClient();
  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (error || !userId) return null;

  const { data: row } = await supabase
    .from("teachers")
    .select("user_id, display_name")
    .eq("user_id", userId)
    .maybeSingle();
  if (!row) return null;

  return { userId, displayName: row.display_name as string, supabase };
});

/** 페이지에서 사용: 선생님이 아니면 로그인 화면으로 */
export async function requireTeacherPage(): Promise<TeacherSession> {
  const teacher = await getTeacher();
  if (!teacher) redirect("/teacher/login");
  return teacher;
}

/** Server Action / Route Handler 에서 사용: 선생님이 아니면 예외 */
export async function requireTeacherAction(): Promise<TeacherSession> {
  const teacher = await getTeacher();
  if (!teacher) throw new Error("선생님 로그인이 필요합니다.");
  return teacher;
}
