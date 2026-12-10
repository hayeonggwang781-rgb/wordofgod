"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { kidFetch } from "@/lib/kid/client";
import { ErrorBox, Loading, buttonClass } from "@/components/kid/ui";
import { Coin } from "@/components/kid/Coin";
import { Lamb } from "@/components/kid/Lamb";

type Item = {
  id: string;
  title: string;
  preview: string;
  talent: number;
  weekLabel: string;
  isThisWeek: boolean;
  passed: boolean;
  reference: string | null;
  guessPassId: string | null;
};
type Data = { child: { name: string; className: string }; thisWeek: Item[]; past: Item[] };

function VerseCard({ v }: { v: Item }) {
  return (
    <li className={`rounded-[1.75rem] border-2 bg-white p-5 shadow-sm ${v.passed ? "border-meadow-200" : "border-white"}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-display text-base text-honey-700">{v.title}</p>
          <p className="mt-1 text-xl font-bold leading-snug">{v.passed && v.reference ? v.reference : `"${v.preview}"`}</p>
          {!v.isThisWeek && <p className="mt-0.5 text-xs text-stone-500">{v.weekLabel}</p>}
        </div>
        {v.passed ? (
          <span className="flex shrink-0 items-center gap-1 rounded-full bg-meadow-100 px-3 py-1.5 font-display text-base text-meadow-800">
            <span aria-hidden className="grid h-5 w-5 place-items-center rounded-full bg-meadow-600 text-xs text-white">✓</span>
            외웠어요
          </span>
        ) : (
          <span className="flex shrink-0 items-center gap-1 rounded-full bg-honey-100 px-3 py-1.5 font-display text-base text-honey-900">
            <Coin size={20} />
            {v.talent}
          </span>
        )}
      </div>
      {!v.passed && <p className="mt-2 text-sm text-stone-600">이 말씀을 외우면 {v.talent}달란트를 받아요!</p>}
      <div className="mt-4 grid grid-cols-2 gap-2">
        {/* 연습 → 테스트는 전체 페이지 이동으로(연습 화면의 본문이 메모리에 남지 않게) */}
        <a href={`/verses/${v.id}/practice`} className={buttonClass("meadow", "md")}>
          연습하기
        </a>
        <a href={`/verses/${v.id}/test`} className={buttonClass("primary", "md")}>
          {v.passed ? "다시 도전" : "테스트하기"}
        </a>
      </div>
      {v.guessPassId && (
        <Link href={`/verses/${v.id}/guess?pass=${v.guessPassId}`} className="mt-2 block rounded-2xl border-2 border-dashed border-honey-300 py-2.5 text-center font-display text-lg text-honey-700">
          장·절 맞히기 도전!
        </Link>
      )}
    </li>
  );
}

export function VerseList() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    kidFetch<Data>("/api/kid/verses").then((r) => (r.ok ? setData(r.data) : setError(r.message)));
  }, []);

  if (error) return <ErrorBox message={error} />;
  if (!data) return <Loading />;

  return (
    <div className="space-y-6">
      <header className="flex items-center gap-3">
        <Lamb mood="hello" size={64} className="shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-sm text-stone-500">{data.child.className}</p>
          <h1 className="font-display text-[1.7rem] leading-tight">{data.child.name} 친구, 안녕!</h1>
        </div>
        <Link href="/me" className="flex shrink-0 flex-col items-center rounded-2xl bg-white px-3 py-2 font-display text-sm text-honey-700 shadow-sm">
          <Coin size={26} />
          내 달란트
        </Link>
      </header>

      <section>
        <h2 className="mb-3 font-display text-xl">이번 주 말씀</h2>
        {data.thisWeek.length ? (
          <ul className="space-y-3">{data.thisWeek.map((v) => <VerseCard key={v.id} v={v} />)}</ul>
        ) : (
          <p className="rounded-3xl bg-white p-5 text-center text-stone-500">이번 주 말씀이 아직 없어요.</p>
        )}
      </section>

      {data.past.length > 0 && (
        <section>
          <h2 className="mb-1 font-display text-xl">지난 말씀</h2>
          <p className="mb-3 text-sm text-stone-500">지난 말씀도 외울 수 있어요. 다시 외워 보면 복습이 돼요.</p>
          <ul className="space-y-3">{data.past.map((v) => <VerseCard key={v.id} v={v} />)}</ul>
        </section>
      )}
    </div>
  );
}
