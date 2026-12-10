"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireTeacherAction } from "@/lib/auth/teacher";
import { createAdminClient, RECORDINGS_BUCKET } from "@/lib/supabase/admin";
import { removeRecordingFiles } from "@/lib/recordings/delete";
import { videoPathFor } from "@/lib/recordings/paths";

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

/** 내려받는 파일 이름: 아이 이름_장절_통과날짜.확장자 (파일 이름에 쓸 수 없는 글자는 뺀다) */
function downloadName(childName: string, reference: string, passedAt: string, path: string): string {
  const ext = path.includes(".") ? path.slice(path.lastIndexOf(".") + 1) : "webm";
  const day = new Date(new Date(passedAt).getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10); // 한국 날짜
  const clean = (v: string) => v.replace(/[\\/:*?"<>|\s]+/g, " ").trim().replace(/ /g, "");
  return `${clean(childName) || "녹음"}_${clean(reference) || "말씀"}_${day}.${ext}`;
}

/**
 * 녹음 내려받기용 서명 주소(60초).
 * 내려받은 파일은 이 앱의 '2주 뒤 자동 삭제'가 닿지 않으므로, 받은 사람이 직접 관리해야 한다.
 */
export async function getDownloadUrl(passId: string): Promise<PlayResult> {
  const { supabase } = await requireTeacherAction();
  const id = z.uuid().safeParse(passId);
  if (!id.success) return { ok: false, message: "요청이 올바르지 않습니다." };

  const { data: pass } = await supabase
    .from("passes")
    .select("recording_path, recording_expires_at, revoked_at, passed_at, children(name), verses(reference_label)")
    .eq("id", id.data)
    .maybeSingle();
  if (!pass?.recording_path || pass.revoked_at) return { ok: false, message: "녹음이 없습니다." };
  if (new Date(pass.recording_expires_at as string).getTime() <= Date.now()) {
    return { ok: false, message: "보관 기간이 지나 곧 삭제될 녹음입니다." };
  }
  const first = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));
  const child = first(pass.children as { name: string } | { name: string }[] | null);
  const verse = first(pass.verses as { reference_label: string } | { reference_label: string }[] | null);
  const name = downloadName(child?.name ?? "", verse?.reference_label ?? "", pass.passed_at as string, pass.recording_path as string);

  const { data, error } = await createAdminClient()
    .storage.from(RECORDINGS_BUCKET)
    .createSignedUrl(pass.recording_path as string, SIGNED_URL_TTL_SEC, { download: name });
  if (error || !data?.signedUrl) return { ok: false, message: "녹음을 불러오지 못했습니다." };
  return { ok: true, url: data.signedUrl };
}

export type DeleteResult = { ok: boolean; message: string };

/**
 * 녹음 파일만 지운다. 통과 기록과 달란트는 그대로 남는다(자동 삭제와 같은 결과).
 * 파일은 반드시 Storage API 로 지운 뒤에 기록을 고친다(SQL 로 행만 고치면 파일이 남는다).
 */
export async function deleteRecording(passId: string): Promise<DeleteResult> {
  const { supabase } = await requireTeacherAction();
  const id = z.uuid().safeParse(passId);
  if (!id.success) return { ok: false, message: "요청이 올바르지 않습니다." };

  // 선생님 권한(RLS)으로 통과 기록을 확인한 뒤에만 지운다
  const { data: pass } = await supabase.from("passes").select("id, recording_path").eq("id", id.data).maybeSingle();
  if (!pass?.recording_path) return { ok: false, message: "이미 지워진 녹음입니다." };

  const admin = createAdminClient();
  try {
    await removeRecordingFiles([pass.recording_path as string]); // 가면 영상이 있으면 함께 지운다
  } catch {
    return { ok: false, message: "녹음을 지우지 못했습니다. 잠시 뒤에 다시 해 주세요." };
  }

  const { error: upErr } = await admin
    .from("passes")
    .update({ recording_path: null, recording_deleted_at: new Date().toISOString(), has_video: false })
    .eq("id", pass.id);
  if (upErr) return { ok: false, message: "녹음 파일은 지웠지만 기록을 고치지 못했습니다. 새로 고침해 주세요." };

  revalidatePath("/teacher/recordings");
  return { ok: true, message: "녹음(과 가면 영상)을 지웠습니다. 통과 기록과 달란트는 그대로입니다." };
}

/** 가면을 쓴 모습 영상 재생용 서명 주소(60초) */
export async function getMaskVideoUrl(passId: string): Promise<PlayResult> {
  const { supabase } = await requireTeacherAction();
  const id = z.uuid().safeParse(passId);
  if (!id.success) return { ok: false, message: "요청이 올바르지 않습니다." };

  const { data: pass } = await supabase
    .from("passes")
    .select("recording_path, recording_expires_at, revoked_at, has_video")
    .eq("id", id.data)
    .maybeSingle();
  if (!pass?.recording_path || pass.revoked_at || !pass.has_video) return { ok: false, message: "영상이 없습니다." };
  if (new Date(pass.recording_expires_at as string).getTime() <= Date.now()) {
    return { ok: false, message: "보관 기간이 지나 곧 삭제될 영상입니다." };
  }
  const { data, error } = await createAdminClient()
    .storage.from(RECORDINGS_BUCKET)
    .createSignedUrl(videoPathFor(pass.recording_path as string), SIGNED_URL_TTL_SEC);
  if (error || !data?.signedUrl) return { ok: false, message: "영상을 불러오지 못했습니다." };
  return { ok: true, url: data.signedUrl };
}
