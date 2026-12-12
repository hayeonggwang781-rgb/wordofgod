import type { NextRequest } from "next/server";
import { getKidContext } from "@/lib/kid/context";
import { fail, ok, unauthorized } from "@/lib/kid/http";
import { loadKidVerses } from "@/lib/kid/verses";
import { loadSettings } from "@/lib/settings";
import { loadPublishedVerse } from "@/lib/kid/verse-access";

/** 읽기 화면용 말씀 정보: 보고 읽을 본문을 함께 내려 준다 */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/kid/verses/[id]">) {
  const { id } = await ctx.params;
  const kid = await getKidContext();
  if (!kid) return unauthorized();
  const settings = await loadSettings(kid.admin);
  const { thisWeek, past } = await loadKidVerses(kid.admin, kid.child.id, settings);
  const item = [...thisWeek, ...past].find((v) => v.id === id);
  if (!item) return fail(404, "not_found", "이 말씀을 찾을 수 없어요.");
  const full = await loadPublishedVerse(kid.admin, id, "id, body");
  if (!full) return fail(404, "not_found", "이 말씀을 찾을 수 없어요.");
  return ok({
    verse: item,
    body: full.body as string,
    // 부모님 동의 체크는 기록용. 체크가 없어도 테스트할 수 있다(2026-12-10, 교회 결정으로 잠금 해제)
    consentOk: true,
    cameraCheck: settings.camera_check_enabled,
    cameraVideo: settings.camera_check_enabled && !!settings.camera_video_enabled,
  });
}
