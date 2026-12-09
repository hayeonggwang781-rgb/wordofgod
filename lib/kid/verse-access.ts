import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { currentWeekStart } from "@/lib/week";

/** 아이가 볼 수 있는(공개된) 말씀인지 확인하고 가져온다. 공개 전 말씀은 없는 것처럼 다룬다. */
export async function loadPublishedVerse<T extends string>(admin: SupabaseClient, id: string, columns: T) {
  if (!z.uuid().safeParse(id).success) return null;
  const { data } = await admin
    .from("verses")
    .select(columns)
    .eq("id", id)
    .lte("publish_week_start", currentWeekStart())
    .maybeSingle();
  return data as Record<string, unknown> | null;
}
