import "server-only";
import type { NextRequest } from "next/server";

const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

export function ok<T>(data: T, status = 200): Response {
  return Response.json(data, { status, headers: NO_STORE });
}

/** 아이에게 보여 줄 수 있는 쉬운 말로 된 오류 */
export function fail(status: number, code: string, message: string): Response {
  return Response.json({ error: code, message }, { status, headers: NO_STORE });
}

export const unauthorized = () => fail(401, "not_signed_in", "다시 이름을 입력해 주세요.");

export function clientIp(req: NextRequest): string {
  return (
    req.headers.get("x-real-ip") ??
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  );
}
