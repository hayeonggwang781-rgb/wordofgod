import type { Segment } from "@/lib/scoring";

const STYLE: Record<Segment["status"], string> = {
  ok: "",
  wrong: "rounded bg-rose-100 text-rose-700 font-bold underline decoration-wavy decoration-rose-400",
  missing: "rounded bg-orange-100 text-orange-700 font-bold",
  extra: "rounded bg-stone-200 text-stone-500 text-[0.85em] align-middle",
};

export function DiffView({ segments }: { segments: Segment[] }) {
  const has = (s: Segment["status"]) => segments.some((x) => x.status === s);
  return (
    <div>
      <p className="whitespace-pre-wrap rounded-[1.75rem] bg-white p-5 text-xl leading-loose shadow-sm">
        {segments.map((s, i) =>
          s.status === "ok" ? <span key={i}>{s.text}</span> : (
            <span key={i} className={STYLE[s.status]} data-status={s.status}>
              {s.status === "extra" ? `(${s.text})` : s.text}
            </span>
          ),
        )}
      </p>
      <ul className="mt-2 flex flex-wrap gap-3 text-sm text-stone-600">
        {has("wrong") && <li><span className={`px-1 ${STYLE.wrong}`}>빨간 글자</span> 다르게 말했어요</li>}
        {has("missing") && <li><span className={`px-1 ${STYLE.missing}`}>주황 글자</span> 빠뜨렸어요</li>}
        {has("extra") && <li><span className={`px-1 ${STYLE.extra}`}>(회색)</span> 더 말했어요</li>}
      </ul>
    </div>
  );
}
