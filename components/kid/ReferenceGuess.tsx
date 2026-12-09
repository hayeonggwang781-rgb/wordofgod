"use client";

import { useState } from "react";
import { kidFetch } from "@/lib/kid/client";
import { NEW_TESTAMENT, OLD_TESTAMENT } from "@/lib/bible-books";
import { BigButton } from "./ui";
import { TALENT_LABEL, type TalentGain } from "./talents";

type GuessResult = { correct: boolean; reference: string; talents: TalentGain[] };

export function ReferenceGuess({ passId, onDone }: { passId: string; onDone?: (r: GuessResult) => void }) {
  const [book, setBook] = useState("");
  const [chapter, setChapter] = useState("");
  const [verse, setVerse] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<GuessResult | null>(null);
  const [error, setError] = useState("");

  async function submit() {
    if (!book || !chapter || !verse) {
      setError("책, 장, 절을 모두 골라 주세요.");
      return;
    }
    setBusy(true);
    setError("");
    const r = await kidFetch<GuessResult>(`/api/kid/passes/${passId}/guess`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ book, chapter: Number(chapter), verse: Number(verse) }),
    });
    setBusy(false);
    if (!r.ok) return setError(r.message);
    setResult(r.data);
    onDone?.(r.data);
  }

  if (result) {
    return (
      <div className="rounded-3xl bg-white p-5 text-center shadow-sm">
        <p className="text-xl font-extrabold">{result.correct ? "정답이에요! 👏" : "아쉬워요!"}</p>
        <p className="mt-2 text-lg">이 말씀은 <b>{result.reference}</b> 이에요.</p>
        {result.talents.map((t) => (
          <p key={t.reason} className="mt-1 font-bold text-amber-700">{TALENT_LABEL[t.reason] ?? t.reason} +{t.amount}</p>
        ))}
      </div>
    );
  }

  const field = "w-full rounded-2xl border-2 border-amber-200 bg-white px-3 py-3 text-lg";
  return (
    <div className="space-y-3 rounded-3xl bg-white p-5 shadow-sm">
      <p className="text-center text-lg font-bold">이 말씀은 성경 어디에 있을까요?</p>
      <select value={book} onChange={(e) => setBook(e.target.value)} className={field} aria-label="책">
        <option value="">책 고르기</option>
        <optgroup label="구약">{OLD_TESTAMENT.map((b) => <option key={b}>{b}</option>)}</optgroup>
        <optgroup label="신약">{NEW_TESTAMENT.map((b) => <option key={b}>{b}</option>)}</optgroup>
      </select>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex items-center gap-2">
          <input inputMode="numeric" value={chapter} onChange={(e) => setChapter(e.target.value.replace(/\D/g, ""))} className={field} aria-label="장" />
          <span className="text-lg">장</span>
        </label>
        <label className="flex items-center gap-2">
          <input inputMode="numeric" value={verse} onChange={(e) => setVerse(e.target.value.replace(/\D/g, ""))} className={field} aria-label="절" />
          <span className="text-lg">절</span>
        </label>
      </div>
      <BigButton onClick={submit} disabled={busy}>{busy ? "확인 중…" : "정답 확인"}</BigButton>
      <p className="text-center text-sm text-stone-500">한 번만 맞힐 수 있어요.</p>
      {error && <p className="text-center text-rose-700">{error}</p>}
    </div>
  );
}
