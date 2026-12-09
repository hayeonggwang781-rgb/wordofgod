import { timingSafeEqual } from "node:crypto";
import { serverEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { runDailyMaintenance } from "@/lib/cron/daily";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(req: Request): boolean {
  // Vercel Cron 은 CRON_SECRET 환경 변수가 있으면 'Authorization: Bearer <값>' 을 붙여 호출한다
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${serverEnv.cronSecret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

export async function GET(req: Request) {
  if (!authorized(req)) return new Response("unauthorized", { status: 401 });
  try {
    const result = await runDailyMaintenance(createAdminClient());
    return Response.json({ ok: true, ...result }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[cron/daily]", e);
    return Response.json({ ok: false }, { status: 500 });
  }
}
