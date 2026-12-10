import "server-only";
import { createAdminClient, RECORDINGS_BUCKET } from "@/lib/supabase/admin";
import { isVideoPath, videoPathFor } from "@/lib/recordings/paths";

/**
 * 녹음 파일을 Storage API로 지운다. (SQL로 storage.objects 를 지우면 파일이 남는다)
 * 한 번에 최대 1000개까지 지울 수 있어 나눠서 처리한다.
 * 녹음마다 짝이 되는 '가면을 쓴 모습' 영상도 함께 지운다(없는 파일을 지워 달라고 해도 오류가 아니다).
 */
export async function removeRecordingFiles(paths: string[]): Promise<void> {
  const admin = createAdminClient();
  const base = paths.filter(Boolean);
  const unique = [...new Set([...base, ...base.filter((p) => !isVideoPath(p)).map(videoPathFor)])];
  for (let i = 0; i < unique.length; i += 1000) {
    const { error } = await admin.storage.from(RECORDINGS_BUCKET).remove(unique.slice(i, i + 1000));
    if (error) throw new Error(`녹음 삭제 실패: ${error.message}`);
  }
}
