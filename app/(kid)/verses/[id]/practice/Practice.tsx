"use client";

import { useEffect, useMemo, useState } from "react";
import { kidFetch } from "@/lib/kid/client";
import { PRACTICE_STAGES, chooseHidden, tokenize } from "@/lib/practice";
import { BigButton, ErrorBox, Loading, buttonClass } from "@/components/kid/ui";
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
      {/* 단계 표시: 지난 단계는 풀빛 ✓, 지금 단계는 꿀색 */}
      <ol className="flex items-center" aria-label={`연습 ${stage + 1}단계 / ${PRACTICE_STAGES.length}단계`}>
        {PRACTICE_STAGES.map((_, i) => (
          <li key={i} className="flex flex-1 items-center last:flex-none">
            <span
              className={`grid h-9 w-9 shrink-0 place-items-center rounded-full font-display text-base ${
                i < stage
                  ? "bg-meadow-400 text-white"
                  : i === stage
                    ? "bg-honey-400 text-honey-900 ring-4 ring-honey-100"
                    : "bg-white text-stone-400"
              }`}
            >
              {i < stage ? "✓" : i + 1}
            </span>
            {i < PRACTICE_STAGES.length - 1 && <span className={`mx-1 h-1 flex-1 rounded-full ${i < stage ? "bg-meadow-200" : "bg-white"}`} />}
          </li>
        ))}
      </ol>
      <div>
        <p className="font-display text-2xl text-honey-700">{s.title}</p>
        <p className="text-stone-600">{s.hint}</p>
      </div>

      <div className="relative rounded-[1.75rem] bg-white px-5 pb-6 pt-7 text-2xl leading-[2.4] shadow-sm">
        {/* 책갈피 장식 */}
        <span aria-hidden className="absolute -top-1 right-6 h-8 w-5 rounded-b-sm bg-meadow-400 [clip-path:polygon(0_0,100%_0,100%_100%,50%_75%,0_100%)]" />
        {tokens.map((t, i) => {
          if (!t.isWord || !hidden.has(t.wordIndex)) return <span key={i}>{t.text}</span>;
          if (peek === t.wordIndex) return <span key={i} className="rounded-lg bg-honey-100 px-0.5">{t.text}</span>;
          return (
            <button
              key={i}
              type="button"
              onClick={() => setPeek(t.wordIndex)}
              aria-label="가려진 낱말 잠깐 보기"
              className="mx-0.5 inline-block rounded-xl border-2 border-dashed border-honey-300 bg-honey-50 align-baseline leading-normal text-transparent"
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
          <BigButton variant="meadow" onClick={() => setStage(stage + 1)}>다음 단계</BigButton>
        )}
      </div>
      {stage > 0 && !last && (
        <button type="button" className="w-full py-2 font-display text-lg text-honey-700" onClick={() => setShuffle(shuffle + 1)}>빈칸 다시 섞기</button>
      )}
      {last && (
        <a href={`/verses/${verseId}/test`} className={buttonClass("primary")}>
          다 외웠어요! 테스트하러 가기
        </a>
      )}

      <BibleSourceNote label={data.sourceLabel} />
    </div>
  );
}
