import { getKidContext } from "@/lib/kid/context";
import { fail, ok, unauthorized } from "@/lib/kid/http";
import { loadKidVerses } from "@/lib/kid/verses";
import { loadSettings } from "@/lib/settings";

/** 말씀 목록. 통과하지 않은 말씀의 장·절과 본문 전체는 넣지 않는다. */
export async function GET() {
  const ctx = await getKidContext();
  if (!ctx) return unauthorized();
  try {
    const settings = await loadSettings(ctx.admin);
    const { thisWeek, past } = await loadKidVerses(ctx.admin, ctx.child.id, settings);
    return ok({ child: { name: ctx.child.name, className: ctx.child.class_name }, thisWeek, past });
  } catch {
    return fail(500, "server", "말씀을 불러오지 못했어요. 잠시 뒤에 다시 해 주세요.");
  }
}
