import "server-only";

/** Supabase 관계 조회 결과(객체 또는 배열)를 하나로 */
export function one<T>(v: T | T[] | null | undefined): T | null {
  if (Array.isArray(v)) return v[0] ?? null;
  return v ?? null;
}

export function percent(score: number | string | null): string {
  if (score == null) return "-";
  return `${Math.round(Number(score) * 1000) / 10}%`;
}

export const REASON_LABEL: Record<string, string> = {
  verse: "말씀 통과",
  review: "복습",
  reference_bonus: "장·절 맞히기",
  presentation_bonus: "주일 발표",
};

export type TalentBreakdown = {
  child_id: string;
  name: string;
  class_id: string;
  class_name: string;
  verse: number;
  review: number;
  reference_bonus: number;
  presentation_bonus: number;
  total: number;
};

/** 아이별 달란트 합계(사유별). 취소된 달란트는 뺀다. RLS 적용된 선생님 클라이언트로 읽는다. */
export async function loadTalentBreakdown(
  supabase: import("@supabase/supabase-js").SupabaseClient,
): Promise<TalentBreakdown[]> {
  const [{ data: kids, error: e1 }, { data: ledger, error: e2 }] = await Promise.all([
    supabase.from("children").select("id, name, class_id, classes(name, sort_order)"),
    supabase.from("talent_ledger").select("child_id, amount, reason").is("revoked_at", null),
  ]);
  if (e1 || e2) throw new Error("달란트 정보를 읽지 못했습니다.");

  const map = new Map<string, TalentBreakdown & { sort: number }>();
  for (const k of (kids ?? []) as unknown as {
    id: string; name: string; class_id: string; classes: { name: string; sort_order: number } | { name: string; sort_order: number }[] | null;
  }[]) {
    const cls = one(k.classes);
    map.set(k.id, {
      child_id: k.id, name: k.name, class_id: k.class_id, class_name: cls?.name ?? "", sort: cls?.sort_order ?? 0,
      verse: 0, review: 0, reference_bonus: 0, presentation_bonus: 0, total: 0,
    });
  }
  for (const l of (ledger ?? []) as { child_id: string; amount: number; reason: keyof Omit<TalentBreakdown, "child_id" | "name" | "class_id" | "class_name" | "total"> }[]) {
    const row = map.get(l.child_id);
    if (!row) continue;
    row[l.reason] += l.amount;
    row.total += l.amount;
  }
  return [...map.values()]
    .sort((a, b) => a.sort - b.sort || a.class_name.localeCompare(b.class_name, "ko") || a.name.localeCompare(b.name, "ko"))
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    .map(({ sort, ...r }) => r);
}
