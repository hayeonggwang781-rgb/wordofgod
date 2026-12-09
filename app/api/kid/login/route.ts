import type { NextRequest } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { setKidCookie } from "@/lib/kid/session";
import { clientIp, fail, ok } from "@/lib/kid/http";

const bodySchema = z.object({
  name: z.string().trim().min(1).max(20),
  classId: z.uuid().optional(),
});

/**
 * 이름만으로 들어오기.
 *  - 등록된 이름이 아니면 not_found
 *  - 같은 이름이 여러 반에 있으면 choose_class (반 이름 목록)
 */
export async function POST(req: NextRequest) {
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(400, "bad_request", "이름을 다시 적어 주세요.");
  const name = parsed.data.name.replace(/\s+/g, " ");

  const admin = createAdminClient();
  const { data: allowed } = await admin.rpc("hit_rate_limit", {
    p_key: `login:${clientIp(req)}`,
    p_window_seconds: 600,
    p_max: 30,
  });
  if (allowed === false) return fail(429, "too_many", "잠깐 쉬었다가 다시 해 주세요.");

  const { data: matches, error } = await admin
    .from("children")
    .select("id, name, class_id, classes(name, sort_order)")
    .eq("name", name);
  if (error) return fail(500, "server", "잠시 뒤에 다시 해 주세요.");

  if (!matches?.length) {
    return ok({ status: "not_found" as const }, 404);
  }

  let chosen = matches[0];
  if (matches.length > 1) {
    const picked = parsed.data.classId ? matches.find((m) => m.class_id === parsed.data.classId) : undefined;
    if (!picked) {
      const classes = matches
        .map((m) => {
          const c = m.classes as unknown as { name: string; sort_order: number } | null;
          return { id: m.class_id, name: c?.name ?? "", sortOrder: c?.sort_order ?? 0 };
        })
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "ko"))
        .map(({ id, name }) => ({ id, name }));
      return ok({ status: "choose_class" as const, classes });
    }
    chosen = picked;
  }

  await setKidCookie(chosen.id);
  return ok({ status: "ok" as const, name: chosen.name });
}
