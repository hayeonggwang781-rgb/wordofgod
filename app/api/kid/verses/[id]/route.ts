import type { NextRequest } from "next/server";
import { getKidContext } from "@/lib/kid/context";
import { fail, ok, unauthorized } from "@/lib/kid/http";
import { loadKidVerses } from "@/lib/kid/verses";
import { loadSettings } from "@/lib/settings";

/** 테스트 화면용 말씀 정보: 본문·장·절 없음 */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/kid/verses/[id]">) {
  const { id } = await ctx.params;
  const kid = await getKidContext();
  if (!kid) return unauthorized();
  const settings = await loadSettings(kid.admin);
  const { thisWeek, past } = await loadKidVerses(kid.admin, kid.child.id, settings);
  const item = [...thisWeek, ...past].find((v) => v.id === id);
  if (!item) return fail(404, "not_found", "이 말씀을 찾을 수 없어요.");
  return ok({
    verse: item,
    consentOk: kid.child.parental_consent,
    cameraCheck: settings.camera_check_enabled,
    cameraVideo: settings.camera_check_enabled && !!settings.camera_video_enabled,
  });
}
