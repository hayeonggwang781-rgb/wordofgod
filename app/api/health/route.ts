export const dynamic = "force-dynamic";

/** 배포가 살아 있는지만 알려 준다. DB 정보는 내보내지 않는다. */
export function GET() {
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
