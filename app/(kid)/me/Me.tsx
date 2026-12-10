"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { kidFetch } from "@/lib/kid/client";
import { ErrorBox, Loading } from "@/components/kid/ui";
import { Coin } from "@/components/kid/Coin";
import { Lamb } from "@/components/kid/Lamb";
import { formatKstDate } from "@/lib/week";

type Data = {
  child: { name: string; className: string };
  total: number;
  verses: { verseId: string; reference: string | null; firstPassedAt: string; talents: number; guessPassId: string | null }[];
};

export function Me() {
  const router = useRouter();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    kidFetch<Data>("/api/kid/me").then((r) => (r.ok ? setData(r.data) : setError(r.message)));
  }, []);

  async function logout() {
    await fetch("/api/kid/logout", { method: "POST" });
    router.replace("/");
    router.refresh();
  }

  if (error) return <ErrorBox message={error} />;
  if (!data) return <Loading />;

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-[2rem] border-2 border-honey-200 bg-honey-50 p-6 shadow-sm">
        <Lamb mood="happy" size={92} className="absolute -bottom-2 right-2" />
        <p className="font-display text-xl text-honey-700">{data.child.name} 친구의 달란트</p>
        <p className="mt-2 flex items-center gap-2 font-display text-6xl text-honey-900">
          <Coin size={48} />
          {data.total}
        </p>
        <p className="mt-2 text-sm text-stone-600">외운 말씀 {data.verses.length}개</p>
      </section>

      <section>
        <h2 className="mb-3 font-display text-xl">내가 외운 말씀</h2>
        {data.verses.length ? (
          <ul className="space-y-2">
            {data.verses.map((v) => (
              <li key={v.verseId} className="flex items-center gap-3 rounded-3xl bg-white p-4 shadow-sm">
                <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-full border-2 border-dashed border-meadow-400 bg-meadow-50 font-display text-lg text-meadow-600">✓</span>
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{v.reference ?? "장·절을 맞혀 보세요!"}</p>
                  <p className="text-sm text-stone-500">{formatKstDate(v.firstPassedAt)}</p>
                </div>
                {v.guessPassId ? (
                  <Link href={`/verses/${v.verseId}/guess?pass=${v.guessPassId}`} className="rounded-xl bg-honey-100 px-3 py-2 font-display text-base text-honey-900">
                    맞히기
                  </Link>
                ) : (
                  <span className="flex items-center gap-1 font-display text-lg text-honey-900"><Coin size={20} />+{v.talents}</span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-3xl bg-white p-5 text-center text-stone-500">아직 외운 말씀이 없어요. 첫 말씀에 도전해 볼까요?</p>
        )}
      </section>

      <button type="button" onClick={logout} className="w-full rounded-2xl border-2 border-stone-200 bg-white py-3 font-display text-lg text-stone-600">
        내가 아니에요 (나가기)
      </button>
    </div>
  );
}
