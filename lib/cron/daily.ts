import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { RECORDINGS_BUCKET } from "@/lib/supabase/admin";
import { removeRecordingFiles } from "@/lib/recordings/delete";
import { isVideoPath, recordingStem } from "@/lib/recordings/paths";

export type DailyResult = {
  recordingsDeleted: number;
  orphansDeleted: number;
  attemptsExpired: number;
  rateLimitRowsDeleted: number;
};

/** 시작만 하고 제출하지 않은 도전을 '시간 초과'로 바꾸는 여유 시간 */
const STALE_ATTEMPT_GRACE_MIN = 30;
/** 기록에 없는 녹음 파일(업로드 직후 오류 등)을 지우기 전 기다리는 시간 */
const ORPHAN_MIN_AGE_HOURS = 24;

/**
 * 매일 한 번:
 * 1) 통과 후 2주가 지난 녹음을 Storage API로 지우고 경로를 비운다 (통과 기록·달란트는 남김)
 * 2) 어느 통과에도 연결되지 않은 녹음 파일을 지운다 (안전망)
 * 3) 오래 방치된 도전을 '시간 초과'로 정리
 * 4) 오래된 요청 제한 기록 삭제
 * 5) 실행 기록 남김 (무료 플랜 일시정지 방지용 DB 활동도 겸함)
 */
export async function runDailyMaintenance(admin: SupabaseClient, now = new Date()): Promise<DailyResult> {
  const nowIso = now.toISOString();

  // 1) 만료된 녹음
  const { data: expired, error: e1 } = await admin
    .from("passes")
    .select("id, recording_path")
    .not("recording_path", "is", null)
    .lte("recording_expires_at", nowIso)
    .limit(5000);
  if (e1) throw new Error(`만료 녹음 조회 실패: ${e1.message}`);
  const expiredRows = (expired ?? []) as { id: string; recording_path: string }[];
  if (expiredRows.length) {
    // 파일을 먼저 지우고, 성공한 뒤에 경로를 비운다 (실패하면 다음 날 다시 시도)
    await removeRecordingFiles(expiredRows.map((r) => r.recording_path));
    const { error } = await admin
      .from("passes")
      .update({ recording_path: null, recording_deleted_at: nowIso })
      .in("id", expiredRows.map((r) => r.id));
    if (error) throw new Error(`녹음 경로 정리 실패: ${error.message}`);
  }

  // 2) 연결되지 않은 파일
  const orphansDeleted = await removeOrphanRecordings(admin, now);

  // 3) 방치된 도전
  const staleBefore = new Date(now.getTime() - STALE_ATTEMPT_GRACE_MIN * 60_000).toISOString();
  const { data: stale, error: e3 } = await admin
    .from("attempts")
    .update({ status: "expired" })
    .eq("status", "started")
    .lt("deadline_at", staleBefore)
    .select("id");
  if (e3) throw new Error(`도전 정리 실패: ${e3.message}`);

  // 4) 요청 제한 기록 (2일 이전)
  const { data: rl, error: e4 } = await admin
    .from("rate_limits")
    .delete()
    .lt("window_start", new Date(now.getTime() - 2 * 86_400_000).toISOString())
    .select("key");
  if (e4) throw new Error(`요청 제한 정리 실패: ${e4.message}`);

  const result: DailyResult = {
    recordingsDeleted: expiredRows.length,
    orphansDeleted,
    attemptsExpired: stale?.length ?? 0,
    rateLimitRowsDeleted: rl?.length ?? 0,
  };

  await admin.from("cron_runs").insert({
    job: "daily",
    recordings_deleted: result.recordingsDeleted + result.orphansDeleted,
    attempts_expired: result.attemptsExpired,
    note: `orphans=${orphansDeleted}, rate_limits=${result.rateLimitRowsDeleted}`,
  });
  return result;
}

async function removeOrphanRecordings(admin: SupabaseClient, now: Date): Promise<number> {
  const bucket = admin.storage.from(RECORDINGS_BUCKET);
  const { data: folders, error } = await bucket.list("", { limit: 1000 });
  if (error) throw new Error(`녹음 폴더 조회 실패: ${error.message}`);

  const candidates: string[] = [];
  const cutoff = now.getTime() - ORPHAN_MIN_AGE_HOURS * 3600_000;
  for (const folder of folders ?? []) {
    // 폴더(아이 id)는 id 가 null 로 온다
    if (folder.id !== null) continue;
    const { data: files, error: fe } = await bucket.list(folder.name, { limit: 1000 });
    if (fe) throw new Error(`녹음 파일 조회 실패: ${fe.message}`);
    for (const f of files ?? []) {
      if (!f.id) continue;
      const created = f.created_at ? new Date(f.created_at).getTime() : 0;
      if (created && created < cutoff) candidates.push(`${folder.name}/${f.name}`);
    }
  }
  if (!candidates.length) return 0;

  // 아직 통과 기록에 연결된 파일은 남긴다
  const keep = new Set<string>();
  const audioCandidates = candidates.filter((p) => !isVideoPath(p));
  for (let i = 0; i < audioCandidates.length; i += 200) {
    const { data, error: ke } = await admin
      .from("passes")
      .select("recording_path")
      .in("recording_path", audioCandidates.slice(i, i + 200));
    if (ke) throw new Error(`녹음 연결 확인 실패: ${ke.message}`);
    for (const r of data ?? []) keep.add(r.recording_path as string);
  }
  // 영상(.video)은 짝이 되는 녹음이 남아 있으면 함께 남긴다
  const keptStems = new Set([...keep].map(recordingStem));
  const orphans = candidates.filter((p) => (isVideoPath(p) ? !keptStems.has(recordingStem(p)) : !keep.has(p)));
  if (orphans.length) await removeRecordingFiles(orphans);
  return orphans.length;
}
