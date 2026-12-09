import type { NextRequest } from "next/server";
import { z } from "zod";
import { getKidContext } from "@/lib/kid/context";
import { fail, ok, unauthorized } from "@/lib/kid/http";
import { isBibleBook } from "@/lib/bible-books";

const bodySchema = z.object({
  book: z.string().refine(isBibleBook),
  chapter: z.coerce.number().int().min(1).max(150),
  verse: z.coerce.number().int().min(1).max(200),
});

/** 장·절 맞히기 (통과 1건당 1번). 맞히든 틀리든 장·절을 알려 준다. */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/kid/passes/[id]/guess">) {
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) return fail(404, "not_found", "찾을 수 없어요.");
  const kid = await getKidContext();
  if (!kid) return unauthorized();
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(400, "bad_request", "책, 장, 절을 모두 골라 주세요.");

  const { data, error } = await kid.admin.rpc("guess_reference", {
    p_pass_id: id,
    p_child_id: kid.child.id,
    p_book: parsed.data.book,
    p_chapter: parsed.data.chapter,
    p_verse: parsed.data.verse,
  });
  if (error) {
    if (error.message.includes("already_guessed")) return fail(409, "already", "이미 맞히기를 했어요.");
    if (error.message.includes("pass_not_found") || error.message.includes("pass_revoked")) return fail(404, "not_found", "찾을 수 없어요.");
    return fail(500, "server", "잠시 뒤에 다시 해 주세요.");
  }
  const r = data as { correct: boolean; reference_label: string; talents: { reason: string; amount: number }[] };
  return ok({ correct: r.correct, reference: r.reference_label, talents: r.talents });
}
