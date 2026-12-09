import { getKidContext } from "@/lib/kid/context";
import { fail, ok, unauthorized } from "@/lib/kid/http";
import { loadSettings } from "@/lib/settings";

/** 내 달란트: 합계 + 외운 말씀(통과한 말씀만 장·절 포함) */
export async function GET() {
  const kid = await getKidContext();
  if (!kid) return unauthorized();
  const { admin, child } = kid;
  try {
    const settings = await loadSettings(admin);
    const [{ data: ledger }, { data: passes }] = await Promise.all([
      admin.from("talent_ledger").select("amount, reason, verse_id").eq("child_id", child.id).is("revoked_at", null),
      admin
        .from("passes")
        .select("id, verse_id, passed_at, reference_guessed_at, verses(reference_label)")
        .eq("child_id", child.id)
        .is("revoked_at", null)
        .order("passed_at", { ascending: true }),
    ]);

    const total = (ledger ?? []).reduce((s, r) => s + (r.amount as number), 0);
    const bonusDone = new Set((ledger ?? []).filter((r) => r.reason === "reference_bonus").map((r) => r.verse_id));
    const perVerse = new Map<string, number>();
    for (const r of ledger ?? []) perVerse.set(r.verse_id, (perVerse.get(r.verse_id) ?? 0) + (r.amount as number));

    // 말씀마다 처음 통과한 날짜 + 장·절(맞히기 단계가 남아 있으면 숨김)
    const verses = new Map<string, { verseId: string; reference: string | null; firstPassedAt: string; talents: number; guessPassId: string | null }>();
    const latest = new Map<string, { id: string; guessed: boolean }>();
    for (const p of passes ?? []) latest.set(p.verse_id, { id: p.id, guessed: !!p.reference_guessed_at });
    for (const p of passes ?? []) {
      if (verses.has(p.verse_id)) continue;
      const last = latest.get(p.verse_id)!;
      const pending = settings.reference_bonus_enabled && !bonusDone.has(p.verse_id) && !last.guessed;
      const ref = (p.verses as unknown as { reference_label: string } | null)?.reference_label ?? null;
      verses.set(p.verse_id, {
        verseId: p.verse_id,
        reference: pending ? null : ref,
        firstPassedAt: p.passed_at,
        talents: perVerse.get(p.verse_id) ?? 0,
        guessPassId: pending ? last.id : null,
      });
    }

    // 발표 보너스 등 통과와 무관한 달란트도 합계에 포함된다
    return ok({
      child: { name: child.name, className: child.class_name },
      total,
      verses: [...verses.values()],
    });
  } catch {
    return fail(500, "server", "잠시 뒤에 다시 해 주세요.");
  }
}
