import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTeacherPage } from "@/lib/auth/teacher";
import { loadSettings } from "@/lib/settings";
import { one, REASON_LABEL } from "@/lib/teacher/queries";
import { formatKstDate } from "@/lib/week";
import { CancelBonus, GrantBonus } from "./BonusButtons";

export const metadata = { title: "달란트 내역 · 말씀 암송" };

type LedgerRow = {
  id: string;
  amount: number;
  reason: string;
  created_at: string;
  revoked_at: string | null;
  verse_id: string;
  verses: { reference_label: string } | null;
};

export default async function ChildTalentsPage(props: PageProps<"/teacher/talents/[childId]">) {
  const { childId } = await props.params;
  const { supabase } = await requireTeacherPage();
  if (!/^[0-9a-f-]{36}$/i.test(childId)) notFound();

  const [{ data: child }, { data: ledgerData }, { data: passData }, settings] = await Promise.all([
    supabase.from("children").select("id, name, classes(name)").eq("id", childId).maybeSingle(),
    supabase
      .from("talent_ledger")
      .select("id, amount, reason, created_at, revoked_at, verse_id, verses(reference_label)")
      .eq("child_id", childId)
      .order("created_at", { ascending: false }),
    supabase
      .from("passes")
      .select("verse_id, passed_at, verses(reference_label)")
      .eq("child_id", childId)
      .eq("kind", "first")
      .is("revoked_at", null)
      .order("passed_at", { ascending: false }),
    loadSettings(supabase),
  ]);
  if (!child) notFound();

  const ledger = ((ledgerData ?? []) as unknown as LedgerRow[]).map((l) => ({ ...l, verses: one(l.verses) }));
  const total = ledger.filter((l) => !l.revoked_at).reduce((s, l) => s + l.amount, 0);
  const presented = new Set(ledger.filter((l) => l.reason === "presentation_bonus" && !l.revoked_at).map((l) => l.verse_id));
  const passes = ((passData ?? []) as unknown as { verse_id: string; passed_at: string; verses: { reference_label: string } | { reference_label: string }[] | null }[])
    .map((p) => ({ ...p, verses: one(p.verses) }));
  const className = one((child as unknown as { classes: { name: string } | { name: string }[] | null }).classes)?.name ?? "";

  return (
    <div className="space-y-4">
      <Link href="/teacher/talents" className="text-sm text-stone-600">← 달란트 목록</Link>
      <h1 className="text-xl font-bold">
        {child.name as string} <span className="text-base font-normal text-stone-500">{className}</span>
        <span className="ml-3 text-amber-700">{total} 달란트</span>
      </h1>

      <section className="space-y-2 rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="font-semibold">통과한 말씀 · 주일 발표 보너스</h2>
        {!settings.presentation_bonus_enabled && (
          <p className="text-sm text-stone-500">설정에서 주일 발표 보너스가 꺼져 있습니다.</p>
        )}
        <ul className="divide-y divide-stone-100">
          {passes.map((p) => (
            <li key={p.verse_id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>
                {p.verses?.reference_label}
                <span className="ml-2 text-xs text-stone-500">{formatKstDate(p.passed_at)} 통과</span>
              </span>
              {presented.has(p.verse_id) ? (
                <span className="text-sm text-green-700">발표 보너스 받음</span>
              ) : settings.presentation_bonus_enabled ? (
                <GrantBonus childId={childId} verseId={p.verse_id} amount={settings.presentation_bonus_amount} />
              ) : null}
            </li>
          ))}
          {!passes.length && <li className="py-2 text-sm text-stone-500">아직 통과한 말씀이 없습니다.</li>}
        </ul>
      </section>

      <section className="overflow-x-auto rounded-2xl bg-white shadow-sm">
        <h2 className="border-b border-stone-100 px-4 py-3 font-semibold">받은 내역</h2>
        <table className="w-full min-w-[480px] text-sm">
          <tbody>
            {ledger.map((l) => (
              <tr key={l.id} className={`border-t border-stone-100 ${l.revoked_at ? "text-stone-400 line-through" : ""}`}>
                <td className="px-4 py-2 whitespace-nowrap">{formatKstDate(l.created_at)}</td>
                <td className="px-2 py-2">{REASON_LABEL[l.reason] ?? l.reason}</td>
                <td className="px-2 py-2">{l.verses?.reference_label}</td>
                <td className="px-2 py-2 text-right">+{l.amount}</td>
                <td className="px-4 py-2 text-right no-underline">
                  {l.revoked_at ? <span className="text-xs">취소됨</span> : l.reason === "presentation_bonus" ? <CancelBonus id={l.id} /> : null}
                </td>
              </tr>
            ))}
            {!ledger.length && <tr><td className="p-4 text-center text-stone-500">받은 달란트가 없습니다.</td></tr>}
          </tbody>
        </table>
      </section>
    </div>
  );
}
