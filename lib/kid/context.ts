import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { readKidChildId } from "./session";

export type KidContext = {
  admin: SupabaseClient;
  child: { id: string; name: string; class_id: string; class_name: string; parental_consent: boolean };
};

/**
 * 쿠키의 아이가 지금도 등록되어 있는지 확인한다.
 * (선생님이 아이를 지웠다면 바로 막힌다)
 */
export async function getKidContext(): Promise<KidContext | null> {
  const childId = await readKidChildId();
  if (!childId) return null;
  const admin = createAdminClient();
  const { data } = await admin
    .from("children")
    .select("id, name, class_id, parental_consent, classes(name)")
    .eq("id", childId)
    .maybeSingle();
  if (!data) return null;
  const cls = data.classes as unknown as { name: string } | null;
  return {
    admin,
    child: {
      id: data.id,
      name: data.name,
      class_id: data.class_id,
      class_name: cls?.name ?? "",
      parental_consent: data.parental_consent,
    },
  };
}
