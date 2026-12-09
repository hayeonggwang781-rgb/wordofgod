"use client";

import { useEffect, useMemo, useState } from "react";
import { kidFetch } from "@/lib/kid/client";
import { PRACTICE_STAGES, chooseHidden, tokenize } from "@/lib/practice";
import { BigButton, ErrorBox, Loading } from "@/components/kid/ui";
import { BibleSourceNote } from "@/components/common/BibleSourceNote";

type Data = { id: string; body: string; translation: string; sourceLabel: string; talent: number };

export function Practice({ verseId }: { verseId: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [stage, setStage] = useState(0);
  const [shuffle, setShuffle] = useState(0);
  const [peek, setPeek] = useState<number | null>(null);

  useEffect(() => {
    kidFetch<Data>(`/api/kid/verses/${verseId}/practice`).then((r) => (r.ok ? setData(r.data) : setError(r.message)));
  }, [verseId]);

  const tokens = useMemo(() => (data ? tokenize(data.body) : []), [data]);
  const wordCount = tokens.filter((t) => t.isWord).length;
  // shuffle 이 바뀌면 새로 섞는다
  const hidden = useMemo(
    () => chooseHidden(wordCount, PRACTICE_STAGES[stage].ratio),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [wordCount, stage, shuffle],
  );

  useEffect(() => {
    if (peek === null) return;
    const t = setTimeout(() => setPeek(null), 1500);
    return () => clearTimeout(t);
  }, [peek]);

  if (error) return <ErrorBox message={error} />;
  if (!data) return <Loading />;

  const s = PRACTICE_STAGES[stage];
  const last = stage === PRACTICE_STAGES.length - 1;

  return (
    <div className="space-y-5">
      <div className="flex gap-1" aria-label="연습 단계">
        {PRACTICE_STAGES.map((_, i) => (
          <div key={i} className={`h-2 flex-1 rounded-full ${i <= stage ? "bg-amber-500" : "bg-amber-100"}`} />
        ))}
      </div>
      <div>
        <p className="text-lg font-extrabold text-amber-700">{s.title}</p>
        <p className="text-stone-600">{s.hint}</p>
      </div>

      <div className="rounded-3xl bg-white p-5 text-2xl leading-loose shadow-sm">
        {tokens.map((t, i) => {
          if (!t.isWord || !hidden.has(t.wordIndex) || peek === t.wordIndex) return <span key={i}>{t.text}</span>;
          return (
            <button
              key={i}
              type="button"
              onClick={() => setPeek(t.wordIndex)}
              aria-label="가려진 낱말 잠깐 보기"
              className="mx-0.5 inline-block rounded-md border-b-4 border-amber-400 bg-amber-50 align-baseline text-transparent"
            >
              {t.text}
            </button>
          );
        })}
      </div>
      {stage > 0 && <p className="text-center text-sm text-stone-500">빈칸을 누르면 잠깐 보여요.</p>}

      <div className="grid grid-cols-2 gap-2">
        <BigButton variant="secondary" disabled={stage === 0} onClick={() => setStage(stage - 1)}>이전 단계</BigButton>
        {last ? (
          <BigButton variant="secondary" onClick={() => setShuffle(shuffle + 1)}>한 번 더</BigButton>
        ) : (
          <BigButton onClick={() => setStage(stage + 1)}>다음 단계</BigButton>
        )}
      </div>
      {stage > 0 && !last && (
        <button type="button" className="w-full py-2 text-amber-800" onClick={() => setShuffle(shuffle + 1)}>빈칸 다시 섞기</button>
      )}
      {last && (
        <a href={`/verses/${verseId}/test`} className="block rounded-2xl bg-amber-500 py-4 text-center text-lg font-bold text-white shadow-sm active:bg-amber-600">
          다 외웠어요! 테스트하러 가기
        </a>
      )}

      <BibleSourceNote label={data.sourceLabel} />
    </div>
  );
}
