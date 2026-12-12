import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { currentWeekStart, formatWeekRange } from "@/lib/week";
import type { AppSettingsRow } from "@/lib/types";

/** 아이에게 보여 줄 말씀 1개. (장·절 맞히기 보너스가 켜져 있을 때만 장·절을 숨긴다) */
export type KidVerseItem = {
  id: string;
  title: string; // "이번 주 말씀 1" / "지난 말씀"
  preview: string; // 본문 첫 낱말들 (연습 화면에서 어차피 보이는 내용)
  talent: number;
  weekLabel: string;
  isThisWeek: boolean;
  /** 선생님이 정한 횟수만큼 다 읽었는지 */
  passed: boolean;
  /** 지금까지 읽은 횟수(음성 인식으로 확인된 것만) */
  readCount: number;
  /** 선생님이 정한 읽기 횟수 */
  requiredReads: number;
  reference: string | null; // 통과했고 장·절 맞히기 단계가 남지 않았을 때만
  guessPassId: string | null; // 장·절 맞히기가 남아 있으면 그 통과 id
};

type PassLite = {
  id: string;
  verse_id: string;
  kind: string;
  passed_at: string;
  reference_guessed_at: string | null;
  revoked_at: string | null;
};

export function previewOf(body: string): string {
  const words = body.trim().split(/\s+/);
  return words.slice(0, 2).join(" ") + (words.length > 2 ? " …" : "");
}

/** 아이가 볼 수 있는 말씀(공개 주간이 이번 주이거나 지난 주) */
export async function loadKidVerses(
  admin: SupabaseClient,
  childId: string,
  settings: AppSettingsRow,
): Promise<{ thisWeek: KidVerseItem[]; past: KidVerseItem[] }> {
  const week = currentWeekStart();
  const verseQuery = (columns: string) =>
    admin
      .from("verses")
      .select(columns)
      .lte("publish_week_start", week)
      .order("publish_week_start", { ascending: false })
      .order("created_at");
  type VerseLite = { id: string; body: string; talent: number; required_reads?: number; publish_week_start: string; reference_label: string };
  const [first, { data: passes }, { data: refBonus }] = await Promise.all([
    verseQuery("id, body, talent, required_reads, publish_week_start, reference_label, created_at"),
    admin
      .from("passes")
      .select("id, verse_id, kind, passed_at, reference_guessed_at, revoked_at")
      .eq("child_id", childId)
      .is("revoked_at", null)
      .order("passed_at", { ascending: false }),
    admin
      .from("talent_ledger")
      .select("verse_id")
      .eq("child_id", childId)
      .eq("reason", "reference_bonus")
      .is("revoked_at", null),
  ]);
  // DB에 읽기 횟수 칸(required_reads)이 아직 없으면(변경 SQL 실행 전) 그 칸 없이 다시 읽고 기본 3번으로 본다
  const res = first.error ? await verseQuery("id, body, talent, publish_week_start, reference_label, created_at") : first;
  if (res.error) throw new Error("말씀을 불러오지 못했습니다.");
  const verses = (res.data ?? []) as unknown as VerseLite[];

  const latestPass = new Map<string, PassLite>();
  const readCounts = new Map<string, number>();
  for (const p of (passes ?? []) as PassLite[]) {
    if (!latestPass.has(p.verse_id)) latestPass.set(p.verse_id, p);
    readCounts.set(p.verse_id, (readCounts.get(p.verse_id) ?? 0) + 1);
  }
  const bonusDone = new Set((refBonus ?? []).map((r) => r.verse_id as string));

  const thisWeek: KidVerseItem[] = [];
  const past: KidVerseItem[] = [];
  for (const v of verses) {
    const pass = latestPass.get(v.id);
    const guessPending =
      !!pass && settings.reference_bonus_enabled && !bonusDone.has(v.id) && !pass.reference_guessed_at;
    const isThisWeek = v.publish_week_start === week;
    const readCount = readCounts.get(v.id) ?? 0;
    const requiredReads = v.required_reads ?? 3;
    const list = isThisWeek ? thisWeek : past;
    list.push({
      id: v.id,
      title: isThisWeek ? `이번 주 말씀 ${thisWeek.length + 1}` : "지난 말씀",
      preview: previewOf(v.body),
      talent: v.talent,
      weekLabel: formatWeekRange(v.publish_week_start),
      isThisWeek,
      passed: readCount >= requiredReads,
      readCount,
      requiredReads,
      // 읽기 화면에는 장·절도 함께 보여 준다. 장·절 맞히기 보너스가 켜져 있을 때만 맞히기 전까지 숨긴다.
      reference: !settings.reference_bonus_enabled || (pass && !guessPending) ? v.reference_label : null,
      guessPassId: guessPending ? pass!.id : null,
    });
  }
  return { thisWeek, past };
}
