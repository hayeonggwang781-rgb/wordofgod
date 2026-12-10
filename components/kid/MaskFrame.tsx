"use client";

import { useId, type ReactNode } from "react";

/**
 * 카메라 눈 감기 확인용 '캐릭터 가면'.
 * 카메라 화면 위에 가면을 덮고 눈 자리만 뚫어, 아이 얼굴은 가리고 눈만 보이게 한다.
 * 가면은 화면에 고정되어 있고(얼굴을 따라다니지 않음), 아이가 눈을 구멍에 맞춘다.
 * 눈 감기 판정은 가면과 상관없이 카메라 영상으로 하므로, 눈이 구멍에서 조금 벗어나도 판정에는 영향이 없다.
 */

export const MASKS = [
  { id: "lamb", label: "어린 양" },
  { id: "lion", label: "사자" },
  { id: "dove", label: "비둘기" },
  { id: "fish", label: "물고기" },
  { id: "donkey", label: "당나귀" },
] as const;

export type MaskId = (typeof MASKS)[number]["id"];
export const DEFAULT_MASK: MaskId = "lamb";
const STORAGE_KEY = "amsong.mask";

export function isMaskId(v: unknown): v is MaskId {
  return MASKS.some((m) => m.id === v);
}

/** 고른 가면은 이 휴대폰에만 기억한다(서버로 보내지 않음). 저장이 막혀 있으면 그냥 넘어간다. */
export function loadMask(): MaskId {
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    return isMaskId(v) ? v : DEFAULT_MASK;
  } catch {
    return DEFAULT_MASK;
  }
}
export function saveMask(id: MaskId) {
  try {
    window.localStorage.setItem(STORAGE_KEY, id);
  } catch {
    /* 저장할 수 없는 브라우저에서는 이번에만 쓴다 */
  }
}

// 눈 구멍 위치(가로 200 × 세로 200 기준). 넉넉하게 뚫어 얼굴 크기가 달라도 눈이 들어오게 한다.
const EYES = [
  { cx: 64, cy: 90 },
  { cx: 136, cy: 90 },
] as const;
const EYE_RX = 29;
const EYE_RY = 21;

const ART: Record<MaskId, { bg: string; rim: string; draw: ReactNode }> = {
  lamb: {
    bg: "#FFF3D6",
    rim: "#C9A27A",
    draw: (
      <>
        {/* 복슬복슬한 털 */}
        {[[100, 34, 34], [58, 46, 30], [142, 46, 30], [30, 84, 28], [170, 84, 28], [32, 128, 28], [168, 128, 28], [60, 164, 30], [140, 164, 30], [100, 174, 32]].map(([x, y, r], i) => (
          <circle key={i} cx={x} cy={y} r={r} fill="#FFFFFF" stroke="#EADBC4" strokeWidth="2" />
        ))}
        <ellipse cx="18" cy="100" rx="16" ry="10" fill="#F3C9C0" transform="rotate(-20 18 100)" />
        <ellipse cx="182" cy="100" rx="16" ry="10" fill="#F3C9C0" transform="rotate(20 182 100)" />
        <ellipse cx="100" cy="108" rx="70" ry="66" fill="#F6E3CE" />
        <ellipse cx="100" cy="136" rx="9" ry="6" fill="#C98F86" />
        <path d="M86 150 Q100 162 114 150" fill="none" stroke="#8A5A44" strokeWidth="4" strokeLinecap="round" />
        <circle cx="52" cy="132" r="9" fill="#F7B9B0" opacity="0.7" />
        <circle cx="148" cy="132" r="9" fill="#F7B9B0" opacity="0.7" />
      </>
    ),
  },
  lion: {
    bg: "#FFE9BF",
    rim: "#A8642A",
    draw: (
      <>
        {/* 갈기 */}
        {Array.from({ length: 14 }, (_, i) => {
          const a = (i / 14) * Math.PI * 2;
          return <circle key={i} cx={100 + Math.cos(a) * 78} cy={104 + Math.sin(a) * 78} r="26" fill="#E08A2E" />;
        })}
        <circle cx="100" cy="104" r="80" fill="#EFA03C" />
        <circle cx="44" cy="40" r="17" fill="#F7C65A" />
        <circle cx="156" cy="40" r="17" fill="#F7C65A" />
        <ellipse cx="100" cy="108" rx="66" ry="64" fill="#F9CF6B" />
        <ellipse cx="100" cy="146" rx="30" ry="22" fill="#FFF1CF" />
        <path d="M90 132 L110 132 L100 144 Z" fill="#7A4A2A" />
        <path d="M100 144 V152 M100 152 Q90 162 82 154 M100 152 Q110 162 118 154" fill="none" stroke="#7A4A2A" strokeWidth="4" strokeLinecap="round" />
      </>
    ),
  },
  dove: {
    bg: "#DDF0FB",
    rim: "#7FA9C4",
    draw: (
      <>
        <circle cx="100" cy="104" r="88" fill="#C6E4F6" />
        {/* 머리 깃 */}
        <path d="M100 18 Q88 4 96 0 Q104 12 100 18 Z M112 20 Q118 4 128 6 Q122 18 112 20 Z M88 20 Q78 6 70 10 Q80 20 88 20 Z" fill="#FFFFFF" stroke="#D5E3EC" strokeWidth="2" />
        <ellipse cx="100" cy="108" rx="72" ry="70" fill="#FFFFFF" stroke="#D5E3EC" strokeWidth="2" />
        {/* 부리 */}
        <path d="M86 128 L114 128 L100 154 Z" fill="#F2A33A" />
        <path d="M86 128 L114 128" stroke="#C97F1F" strokeWidth="3" strokeLinecap="round" />
        <circle cx="50" cy="134" r="9" fill="#FFD3CC" opacity="0.8" />
        <circle cx="150" cy="134" r="9" fill="#FFD3CC" opacity="0.8" />
        {/* 감람나무 잎 */}
        <path d="M100 154 Q120 170 140 164" fill="none" stroke="#5E9B57" strokeWidth="4" strokeLinecap="round" />
        <ellipse cx="124" cy="170" rx="9" ry="5" fill="#7FBF73" transform="rotate(25 124 170)" />
        <ellipse cx="140" cy="158" rx="9" ry="5" fill="#7FBF73" transform="rotate(-30 140 158)" />
      </>
    ),
  },
  fish: {
    bg: "#CDEBF5",
    rim: "#2F7FA8",
    draw: (
      <>
        {/* 지느러미 */}
        <path d="M100 6 Q130 18 138 44 L62 44 Q70 18 100 6 Z" fill="#3D9CC9" />
        <path d="M6 70 Q-6 104 6 138 L34 118 L34 90 Z" fill="#3D9CC9" />
        <path d="M194 70 Q206 104 194 138 L166 118 L166 90 Z" fill="#3D9CC9" />
        <ellipse cx="100" cy="108" rx="78" ry="72" fill="#58B5DE" />
        <ellipse cx="100" cy="140" rx="60" ry="38" fill="#BFE6F6" />
        {/* 비늘 */}
        <path d="M40 60 q10 10 20 0 M70 52 q10 10 20 0 M110 52 q10 10 20 0 M140 60 q10 10 20 0" fill="none" stroke="#2F7FA8" strokeWidth="3" strokeLinecap="round" opacity="0.6" />
        <ellipse cx="100" cy="148" rx="11" ry="9" fill="#2F6F92" />
        <ellipse cx="100" cy="148" rx="6" ry="5" fill="#F7A9A0" />
        <circle cx="168" cy="34" r="6" fill="none" stroke="#FFFFFF" strokeWidth="3" />
        <circle cx="182" cy="18" r="4" fill="none" stroke="#FFFFFF" strokeWidth="3" />
      </>
    ),
  },
  donkey: {
    bg: "#EFE7DA",
    rim: "#6F665C",
    draw: (
      <>
        {/* 긴 귀 */}
        <ellipse cx="50" cy="26" rx="16" ry="40" fill="#A79E93" transform="rotate(-14 50 26)" />
        <ellipse cx="150" cy="26" rx="16" ry="40" fill="#A79E93" transform="rotate(14 150 26)" />
        <ellipse cx="50" cy="28" rx="8" ry="28" fill="#E9C9C0" transform="rotate(-14 50 28)" />
        <ellipse cx="150" cy="28" rx="8" ry="28" fill="#E9C9C0" transform="rotate(14 150 28)" />
        <ellipse cx="100" cy="106" rx="72" ry="70" fill="#B9B0A5" />
        {/* 갈기 */}
        <path d="M84 36 Q100 20 116 36 Q108 46 100 44 Q92 46 84 36 Z" fill="#6F665C" />
        {/* 주둥이 */}
        <ellipse cx="100" cy="150" rx="44" ry="32" fill="#F3ECE2" />
        <ellipse cx="86" cy="146" rx="5" ry="7" fill="#6F665C" />
        <ellipse cx="114" cy="146" rx="5" ry="7" fill="#6F665C" />
        <path d="M86 166 Q100 174 114 166" fill="none" stroke="#6F665C" strokeWidth="4" strokeLinecap="round" />
      </>
    ),
  },
};

/** 카메라 화면 위에 덮는 가면. 부모는 `relative` 인 정사각형이어야 한다. */
export function MaskOverlay({ id }: { id: MaskId }) {
  const maskId = useId();
  const art = ART[id];
  return (
    <svg viewBox="0 0 200 200" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
      <defs>
        <mask id={maskId}>
          <rect width="200" height="200" fill="#fff" />
          {EYES.map((e) => (
            <ellipse key={e.cx} cx={e.cx} cy={e.cy} rx={EYE_RX} ry={EYE_RY} fill="#000" />
          ))}
        </mask>
      </defs>
      <g mask={`url(#${maskId})`}>
        <rect width="200" height="200" fill={art.bg} />
        {art.draw}
      </g>
      {EYES.map((e) => (
        <ellipse key={e.cx} cx={e.cx} cy={e.cy} rx={EYE_RX} ry={EYE_RY} fill="none" stroke={art.rim} strokeWidth="4" />
      ))}
    </svg>
  );
}

/** 가면 고르기 (테스트 시작 전) */
export function MaskPicker({ value, onChange }: { value: MaskId; onChange: (id: MaskId) => void }) {
  return (
    <div className="rounded-[1.75rem] bg-white p-4 shadow-sm">
      <p className="mb-3 text-center font-display text-xl">가면을 골라요</p>
      <div className="grid grid-cols-5 gap-2" role="radiogroup" aria-label="가면 고르기">
        {MASKS.map((m) => {
          const on = m.id === value;
          return (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(m.id)}
              className={`flex flex-col items-center gap-1 rounded-2xl p-1.5 ${on ? "bg-honey-100 ring-2 ring-honey-600" : "bg-stone-50"}`}
            >
              <span className="relative block aspect-square w-full overflow-hidden rounded-xl bg-stone-700">
                <MaskOverlay id={m.id} />
              </span>
              <span className="font-display text-sm leading-tight">{m.label}</span>
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-center text-sm text-stone-500">가면의 눈 구멍에 내 눈을 맞추면 돼요. 얼굴은 가면이 가려 줘요.</p>
    </div>
  );
}
