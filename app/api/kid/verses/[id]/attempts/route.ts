import type { NextRequest } from "next/server";
import { getKidContext } from "@/lib/kid/context";
import { fail, ok, unauthorized } from "@/lib/kid/http";
import { loadPublishedVerse } from "@/lib/kid/verse-access";
import { loadSettings } from "@/lib/settings";
import { letterCount } from "@/lib/scoring";
import { UPLOAD_GRACE_SEC, computeTimeLimitSec } from "@/lib/time-limit";

function kstTodayStartIso(now = new Date()): string {
  const kst = new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
  return `${kst}T00:00:00+09:00`;
}

/**
 * 테스트 시작. 응답에는 본문도 장·절도 넣지 않는다(도전 id 와 제한 시간만).
 * - 부모님 동의가 없으면 시작할 수 없다.
 */
export async function POST(_req: NextRequest, ctx: RouteContext<"/api/kid/verses/[id]/attempts">) {
  const { id } = await ctx.params;
  const kid = await getKidContext();
  if (!kid) return unauthorized();
  const { admin, child } = kid;

  if (!child.parental_consent) {
    return fail(403, "no_consent", "부모님 동의가 필요해요. 선생님께 말씀드려 주세요.");
  }

  const verse = await loadPublishedVerse(admin, id, "id, body");
  if (!verse) return fail(404, "not_found", "이 말씀을 찾을 수 없어요.");
  const settings = await loadSettings(admin);

  const { data: burstOk } = await admin.rpc("hit_rate_limit", {
    p_key: `attempt:${child.id}`,
    p_window_seconds: 60,
    p_max: 10,
  });
  if (burstOk === false) return fail(429, "too_fast", "잠깐 쉬었다가 다시 해 주세요.");

  const { count } = await admin
    .from("attempts")
    .select("id", { count: "exact", head: true })
    .eq("child_id", child.id)
    .gte("started_at", kstTodayStartIso());
  if ((count ?? 0) >= settings.daily_attempt_cap) {
    return fail(429, "daily_cap", "오늘은 정말 많이 도전했어요! 내일 다시 해 볼까요?");
  }

  const timeLimitSec = computeTimeLimitSec(
    letterCount(verse.body as string),
    settings.time_limit_base_sec,
    settings.time_limit_per_char_sec,
  );
  const deadline = new Date(Date.now() + (timeLimitSec + UPLOAD_GRACE_SEC) * 1000).toISOString();

  const { data: attempt, error } = await admin
    .from("attempts")
    .insert({ child_id: child.id, verse_id: verse.id, deadline_at: deadline })
    .select("id")
    .single();
  if (error || !attempt) return fail(500, "server", "잠시 뒤에 다시 해 주세요.");

  return ok({ attemptId: attempt.id, timeLimitSec, cameraCheck: settings.camera_check_enabled });
}
