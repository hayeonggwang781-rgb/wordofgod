import { clearKidCookie } from "@/lib/kid/session";
import { ok } from "@/lib/kid/http";

export async function POST() {
  await clearKidCookie();
  return ok({ status: "ok" });
}
