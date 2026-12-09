import "server-only";
import { createAdminClient, RECORDINGS_BUCKET } from "@/lib/supabase/admin";

/**
 * 녹음 파일을 Storage API로 지운다. (SQL로 storage.objects 를 지우면 파일이 남는다)
 * 한 번에 최대 1000개까지 지울 수 있어 나눠서 처리한다.
 */
export async function removeRecordingFiles(paths: string[]): Promise<void> {
  const admin = createAdminClient();
  const unique = [...new Set(paths.filter(Boolean))];
  for (let i = 0; i < unique.length; i += 1000) {
    const { error } = await admin.storage.from(RECORDINGS_BUCKET).remove(unique.slice(i, i + 1000));
    if (error) throw new Error(`녹음 삭제 실패: ${error.message}`);
  }
}
