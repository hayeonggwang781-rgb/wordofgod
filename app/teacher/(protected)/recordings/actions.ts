"use server";

import { z } from "zod";
import { requireTeacherAction } from "@/lib/auth/teacher";
import { createAdminClient, RECORDINGS_BUCKET } from "@/lib/supabase/admin";

/** 재생용 서명 주소의 유효 시간(초). 짧게 두고, 재생 버튼을 누를 때마다 새로 받는다. */
const SIGNED_URL_TTL_SEC = 60;

export type PlayResult = { ok: true; url: string } | { ok: false; message: string };

export async function getPlaybackUrl(passId: string): Promise<PlayResult> {
  const { supabase } = await requireTeacherAction();
  const id = z.uuid().safeParse(passId);
  if (!id.success) return { ok: false, message: "요청이 올바르지 않습니다." };

  // 선생님 권한(RLS)으로 통과 기록을 확인한 뒤에만 서명 주소를 만든다
  const { data: pass } = await supabase
    .from("passes")
    .select("recording_path, recording_expires_at, revoked_at")
    .eq("id", id.data)
    .maybeSingle();
  if (!pass?.recording_path || pass.revoked_at) return { ok: false, message: "녹음이 없습니다." };
  if (new Date(pass.recording_expires_at as string).getTime() <= Date.now()) {
    return { ok: false, message: "보관 기간이 지나 곧 삭제될 녹음입니다." };
  }

  const { data, error } = await createAdminClient()
    .storage.from(RECORDINGS_BUCKET)
    .createSignedUrl(pass.recording_path as string, SIGNED_URL_TTL_SEC);
  if (error || !data?.signedUrl) return { ok: false, message: "녹음을 불러오지 못했습니다." };
  return { ok: true, url: data.signedUrl };
}
