/**
 * 아이 화면의 길잡이 캐릭터: 어린 양 (시편 23편의 목자와 양에서 따옴)
 * 표정만 바꿔 쓴다. 장식이므로 화면 읽기 프로그램에서는 숨긴다.
 */
export type LambMood = "hello" | "happy" | "think" | "sleep" | "listen" | "oops";

const WOOL = "#FFFFFF";
const WOOL_LINE = "#EADFCB";
const FACE = "#F6DFC3";
const INK = "#4A3A2A";
const BLUSH = "#F7A8A8";

function Eyes({ mood }: { mood: LambMood }) {
  switch (mood) {
    case "happy":
      return (
        <g stroke={INK} strokeWidth="3" strokeLinecap="round" fill="none">
          <path d="M45 63 q5 -6 10 0" />
          <path d="M65 63 q5 -6 10 0" />
        </g>
      );
    case "sleep":
      return (
        <g stroke={INK} strokeWidth="3" strokeLinecap="round" fill="none">
          <path d="M45 62 q5 5 10 0" />
          <path d="M65 62 q5 5 10 0" />
        </g>
      );
    case "think":
      return (
        <g fill={INK}>
          <circle cx="51" cy="59" r="3.6" />
          <circle cx="71" cy="59" r="3.6" />
          <circle cx="52.3" cy="57.6" r="1.2" fill="#fff" />
          <circle cx="72.3" cy="57.6" r="1.2" fill="#fff" />
        </g>
      );
    case "oops":
      return (
        <g fill={INK}>
          <circle cx="50" cy="62" r="4.2" />
          <circle cx="70" cy="62" r="4.2" />
          <circle cx="51.4" cy="60.6" r="1.4" fill="#fff" />
          <circle cx="71.4" cy="60.6" r="1.4" fill="#fff" />
        </g>
      );
    default:
      return (
        <g fill={INK}>
          <circle cx="50" cy="62" r="3.6" />
          <circle cx="70" cy="62" r="3.6" />
          <circle cx="51.3" cy="60.7" r="1.2" fill="#fff" />
          <circle cx="71.3" cy="60.7" r="1.2" fill="#fff" />
        </g>
      );
  }
}

function Mouth({ mood }: { mood: LambMood }) {
  if (mood === "happy") return <path d="M53 73 q7 8 14 0 z" fill="#C8605E" stroke={INK} strokeWidth="2" strokeLinejoin="round" />;
  if (mood === "oops") return <ellipse cx="60" cy="75" rx="3.2" ry="3.6" fill="#C8605E" stroke={INK} strokeWidth="1.8" />;
  if (mood === "think") return <path d="M56 74.5 h8" stroke={INK} strokeWidth="2.4" strokeLinecap="round" fill="none" />;
  return <path d="M54 72.5 q3 3.5 6 0 q3 3.5 6 0" stroke={INK} strokeWidth="2.4" strokeLinecap="round" fill="none" />;
}

export function Lamb({ mood = "hello", size = 120, className = "" }: { mood?: LambMood; size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} aria-hidden="true" className={className}>
      {/* 몸 */}
      <g fill={WOOL} stroke={WOOL_LINE} strokeWidth="2">
        <circle cx="38" cy="98" r="14" />
        <circle cx="60" cy="102" r="15" />
        <circle cx="82" cy="98" r="14" />
      </g>
      <g fill={INK}>
        <rect x="44" y="106" width="7" height="11" rx="3.5" />
        <rect x="69" y="106" width="7" height="11" rx="3.5" />
      </g>
      {/* 귀 */}
      <g>
        <ellipse cx="27" cy="58" rx="13" ry="7" transform="rotate(-25 27 58)" fill={FACE} />
        <ellipse cx="27" cy="58" rx="8" ry="3.6" transform="rotate(-25 27 58)" fill="#F2B9B0" />
        <ellipse cx="93" cy="58" rx="13" ry="7" transform="rotate(25 93 58)" fill={FACE} />
        <ellipse cx="93" cy="58" rx="8" ry="3.6" transform="rotate(25 93 58)" fill="#F2B9B0" />
      </g>
      {/* 머리 털 */}
      <g fill={WOOL} stroke={WOOL_LINE} strokeWidth="2">
        <circle cx="42" cy="44" r="13" />
        <circle cx="60" cy="36" r="15" />
        <circle cx="78" cy="44" r="13" />
      </g>
      {/* 얼굴 */}
      <ellipse cx="60" cy="66" rx="25" ry="23" fill={FACE} />
      <g fill={WOOL}>
        <circle cx="49" cy="46" r="9" />
        <circle cx="60" cy="43" r="10" />
        <circle cx="71" cy="46" r="9" />
      </g>
      <Eyes mood={mood} />
      <g fill={BLUSH} opacity="0.7">
        <ellipse cx="42" cy="71" rx="5" ry="3.2" />
        <ellipse cx="78" cy="71" rx="5" ry="3.2" />
      </g>
      <Mouth mood={mood} />
      {mood === "listen" && (
        <g stroke="#7CB7E0" strokeWidth="2.6" strokeLinecap="round" fill="none">
          <path d="M102 50 q6 8 0 16" />
          <path d="M108 45 q9 13 0 26" />
        </g>
      )}
      {mood === "happy" && (
        <g fill="#FFC94A">
          <path d="M14 30 l2.5 6 6 2.5 -6 2.5 -2.5 6 -2.5 -6 -6 -2.5 6 -2.5z" />
          <path d="M104 22 l2 4.5 4.5 2 -4.5 2 -2 4.5 -2 -4.5 -4.5 -2 4.5 -2z" />
        </g>
      )}
      {mood === "think" && (
        <g fill="#C9B79C">
          <circle cx="98" cy="30" r="3" />
          <circle cx="105" cy="20" r="4.2" />
        </g>
      )}
      {mood === "sleep" && (
        <text x="92" y="30" fontSize="16" fill="#9DB7D0" fontFamily="sans-serif" fontWeight="700">z</text>
      )}
    </svg>
  );
}
