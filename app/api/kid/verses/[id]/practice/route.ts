import type { NextRequest } from "next/server";
import { getKidContext } from "@/lib/kid/context";
import { fail, ok, unauthorized } from "@/lib/kid/http";
import { loadPublishedVerse } from "@/lib/kid/verse-access";

/** 연습용 본문. 장·절은 넣지 않는다. (테스트 화면에서는 이 API를 부르지 않는다) */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/kid/verses/[id]/practice">) {
  const { id } = await ctx.params;
  const kid = await getKidContext();
  if (!kid) return unauthorized();
  const verse = await loadPublishedVerse(kid.admin, id, "id, body, translation, source_label, talent");
  if (!verse) return fail(404, "not_found", "이 말씀을 찾을 수 없어요.");
  return ok({
    id: verse.id,
    body: verse.body,
    translation: verse.translation,
    sourceLabel: verse.source_label,
    talent: verse.talent,
  });
}
