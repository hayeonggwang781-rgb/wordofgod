import type { NextRequest } from "next/server";
import { z } from "zod";
import { getKidContext } from "@/lib/kid/context";
import { fail, ok, unauthorized } from "@/lib/kid/http";
import { loadSettings } from "@/lib/settings";
import { gradeRecitation, STT_HINT_WORDS } from "@/lib/scoring";
import { getSttProvider, extensionFor, SttError } from "@/lib/stt";
import { RECORDINGS_BUCKET } from "@/lib/supabase/admin";

export const maxDuration = 60;

const MAX_AUDIO_BYTES = 5 * 1024 * 1024;
const ALLOWED_AUDIO = ["audio/webm", "audio/mp4", "audio/ogg", "audio/mpeg", "audio/wav", "audio/x-m4a", "audio/aac"];

type GradeRpc = {
  passed: boolean;
  expired: boolean;
  pass_id?: string;
  kind?: "first" | "review";
  talents?: { reason: string; amount: number }[];
  reference_label?: string | null;
  reference_guess_pending?: boolean;
};

/**
 * 녹음 제출 → 음성 인식 → 서버에서 채점.
 *  - 정답 본문은 서버에서만 다룬다.
 *  - 떨어진 녹음은 저장하지 않는다(메모리에서 채점 후 버림).
 *  - 통과한 녹음만 비공개 버킷에 저장(14일 뒤 예약 작업이 삭제).
 */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/kid/attempts/[id]/submit">) {
  const receivedAt = new Date();
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) return fail(404, "not_found", "도전 기록을 찾을 수 없어요.");
  const kid = await getKidContext();
  if (!kid) return unauthorized();
  const { admin, child } = kid;

  const { data: attempt } = await admin
    .from("attempts")
    .select("id, child_id, verse_id, status, deadline_at")
    .eq("id", id)
    .maybeSingle();
  if (!attempt || attempt.child_id !== child.id) return fail(404, "not_found", "도전 기록을 찾을 수 없어요.");
  if (attempt.status !== "started") return fail(409, "closed", "이미 채점한 도전이에요. 다시 도전해 주세요.");
  if (receivedAt > new Date(attempt.deadline_at)) {
    await admin.from("attempts").update({ status: "expired" }).eq("id", id).eq("status", "started");
    return fail(410, "expired", "시간이 지났어요. 다시 도전해 볼까요?");
  }

  // ----- 녹음 파일 확인 -----
  const form = await req.formData().catch(() => null);
  const file = form?.get("audio");
  if (!(file instanceof File) || file.size === 0) return fail(400, "no_audio", "녹음이 잘 안 됐어요. 다시 해 볼까요?");
  if (file.size > MAX_AUDIO_BYTES) return fail(413, "too_big", "녹음이 너무 길어요. 다시 해 볼까요?");
  const mimeType = (file.type || "").split(";")[0].trim().toLowerCase();
  if (!ALLOWED_AUDIO.includes(mimeType)) return fail(415, "bad_type", "이 기기의 녹음 형식은 아직 지원하지 않아요. 선생님께 알려 주세요.");
  const audio = new Uint8Array(await file.arrayBuffer());

  // ----- 정답(서버에서만) -----
  const [{ data: verse }, settings] = await Promise.all([
    admin.from("verses").select("body, pass_threshold").eq("id", attempt.verse_id).single(),
    loadSettings(admin),
  ]);
  if (!verse) return fail(404, "not_found", "이 말씀을 찾을 수 없어요.");
  const threshold = verse.pass_threshold != null ? Number(verse.pass_threshold) : settings.default_threshold;

  // ----- 음성 인식 -----
  let transcript: string;
  try {
    const stt = getSttProvider();
    transcript = (await stt.transcribe({ audio, mimeType, language: "ko", hints: STT_HINT_WORDS })).text;
  } catch (e) {
    console.error("[stt]", e instanceof SttError ? e.message : e);
    await admin.from("attempts").update({ status: "error" }).eq("id", id).eq("status", "started");
    return fail(502, "stt_failed", "잘 듣지 못했어요. 잠시 뒤에 다시 도전해 볼까요?");
  }

  if (!transcript.replace(/[\s\p{P}]/gu, "")) {
    await admin.from("attempts").update({ status: "error" }).eq("id", id).eq("status", "started");
    return fail(422, "no_voice", "목소리가 잘 들리지 않았어요. 조금 더 크게 다시 해 볼까요?");
  }

  const grade = gradeRecitation({ answer: verse.body, transcript, threshold });

  // ----- 통과한 녹음만 저장 -----
  let path: string | null = null;
  if (grade.passed) {
    path = `${child.id}/${attempt.id}.${extensionFor(mimeType)}`;
    const { error: upErr } = await admin.storage
      .from(RECORDINGS_BUCKET)
      .upload(path, audio, { contentType: mimeType, upsert: false });
    if (upErr) {
      console.error("[upload]", upErr.message);
      await admin.from("attempts").update({ status: "error" }).eq("id", id).eq("status", "started");
      return fail(500, "upload_failed", "저장하지 못했어요. 다시 도전해 볼까요?");
    }
  }

  const { data: rpc, error: rpcErr } = await admin.rpc("record_grade", {
    p_attempt_id: attempt.id,
    p_score: grade.score,
    p_passed: grade.passed,
    p_recording_path: path,
    p_received_at: receivedAt.toISOString(),
  });
  const result = rpc as GradeRpc | null;

  if (rpcErr || !result || result.expired) {
    if (path) await admin.storage.from(RECORDINGS_BUCKET).remove([path]);
    if (result?.expired) return fail(410, "expired", "시간이 지났어요. 다시 도전해 볼까요?");
    if (rpcErr?.message?.includes("attempt_already_closed")) return fail(409, "closed", "이미 채점한 도전이에요.");
    console.error("[record_grade]", rpcErr?.message);
    return fail(500, "server", "잠시 뒤에 다시 해 주세요.");
  }

  return ok({
    passed: grade.passed,
    scorePercent: Math.round(grade.score * 1000) / 10,
    thresholdPercent: Math.round(threshold * 1000) / 10,
    segments: grade.segments,
    passId: result.pass_id ?? null,
    kind: result.kind ?? null,
    talents: result.talents ?? [],
    reference: result.passed ? (result.reference_label ?? null) : null,
    referenceGuessPending: !!result.reference_guess_pending,
  });
}
