"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { kidFetch } from "@/lib/kid/client";
import { ErrorBox, Loading } from "@/components/kid/ui";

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
    <li className="rounded-3xl bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-amber-700">{v.title}</p>
          <p className="mt-1 text-lg font-bold">{v.passed && v.reference ? v.reference : `"${v.preview}"`}</p>
          {!v.isThisWeek && <p className="text-xs text-stone-500">{v.weekLabel}</p>}
        </div>
        {v.passed ? (
          <span className="shrink-0 rounded-full bg-green-100 px-3 py-1 text-sm font-bold text-green-700">외웠어요 ✓</span>
        ) : (
          <span className="shrink-0 rounded-full bg-amber-100 px-3 py-1 text-sm font-bold text-amber-800">{v.talent}달란트</span>
        )}
      </div>
      {!v.passed && <p className="mt-2 text-sm text-stone-600">이 말씀을 외우면 {v.talent}달란트를 받아요!</p>}
      <div className="mt-3 grid grid-cols-2 gap-2">
        {/* 연습 → 테스트는 전체 페이지 이동으로(연습 화면의 본문이 메모리에 남지 않게) */}
        <a href={`/verses/${v.id}/practice`} className="rounded-2xl bg-amber-100 py-3 text-center font-bold text-amber-900 active:bg-amber-200">
          연습하기
        </a>
        <a href={`/verses/${v.id}/test`} className="rounded-2xl bg-amber-500 py-3 text-center font-bold text-white active:bg-amber-600">
          {v.passed ? "다시 도전" : "테스트하기"}
        </a>
      </div>
      {v.guessPassId && (
        <Link href={`/verses/${v.id}/guess?pass=${v.guessPassId}`} className="mt-2 block rounded-2xl border-2 border-dashed border-amber-400 py-2 text-center font-bold text-amber-800">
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
      <header className="flex items-center justify-between">
        <div>
          <p className="text-sm text-stone-500">{data.child.className}</p>
          <h1 className="text-2xl font-extrabold">{data.child.name} 친구, 안녕!</h1>
        </div>
        <Link href="/me" className="rounded-2xl bg-white px-4 py-2 font-bold text-amber-800 shadow-sm">내 달란트</Link>
      </header>

      <section>
        <h2 className="mb-3 text-lg font-bold">이번 주 말씀</h2>
        {data.thisWeek.length ? (
          <ul className="space-y-3">{data.thisWeek.map((v) => <VerseCard key={v.id} v={v} />)}</ul>
        ) : (
          <p className="rounded-2xl bg-white p-4 text-stone-500">이번 주 말씀이 아직 없어요.</p>
        )}
      </section>

      {data.past.length > 0 && (
        <section>
          <h2 className="mb-1 text-lg font-bold">지난 말씀</h2>
          <p className="mb-3 text-sm text-stone-500">지난 말씀도 외울 수 있어요. 다시 외워 보면 복습이 돼요.</p>
          <ul className="space-y-3">{data.past.map((v) => <VerseCard key={v.id} v={v} />)}</ul>
        </section>
      )}
    </div>
  );
}
