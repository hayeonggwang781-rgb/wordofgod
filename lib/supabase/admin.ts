import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { serverEnv } from "@/lib/env";

/**
 * RLS를 우회하는 서버 전용 클라이언트.
 * - 아이 API(이름만으로 들어오는 화면)와, 선생님 확인을 마친 뒤의 Storage 작업에만 쓴다.
 * - 'server-only' 덕분에 브라우저 코드에 섞이면 빌드가 실패한다.
 */
export function createAdminClient(): SupabaseClient {
  return createClient(serverEnv.supabaseUrl, serverEnv.supabaseSecretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export const RECORDINGS_BUCKET = "recordings";
