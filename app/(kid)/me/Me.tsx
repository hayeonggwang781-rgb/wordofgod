"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { kidFetch } from "@/lib/kid/client";
import { ErrorBox, Loading } from "@/components/kid/ui";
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
      <section className="rounded-3xl bg-amber-500 p-6 text-center text-white shadow">
        <p className="text-lg">{data.child.name} 친구의 달란트</p>
        <p className="mt-1 text-5xl font-extrabold">{data.total}</p>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-bold">내가 외운 말씀 ({data.verses.length})</h2>
        {data.verses.length ? (
          <ul className="space-y-2">
            {data.verses.map((v) => (
              <li key={v.verseId} className="flex items-center justify-between rounded-2xl bg-white p-4 shadow-sm">
                <div>
                  <p className="font-bold">{v.reference ?? "장·절을 맞혀 보세요!"}</p>
                  <p className="text-sm text-stone-500">{formatKstDate(v.firstPassedAt)}</p>
                </div>
                {v.guessPassId ? (
                  <Link href={`/verses/${v.verseId}/guess?pass=${v.guessPassId}`} className="rounded-xl bg-amber-100 px-3 py-2 text-sm font-bold text-amber-800">
                    맞히기
                  </Link>
                ) : (
                  <span className="font-bold text-amber-700">+{v.talents}</span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-2xl bg-white p-4 text-stone-500">아직 외운 말씀이 없어요. 첫 말씀에 도전해 볼까요?</p>
        )}
      </section>

      <button type="button" onClick={logout} className="w-full rounded-2xl border-2 border-stone-200 bg-white py-3 font-bold text-stone-600">
        내가 아니에요 (나가기)
      </button>
    </div>
  );
}
