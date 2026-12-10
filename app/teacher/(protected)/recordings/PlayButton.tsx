"use client";

import { useRef, useState } from "react";
import { getPlaybackUrl } from "./actions";

/**
 * 재생만 한다. 내려받기·공유 버튼은 만들지 않는다.
 * (브라우저 기본 메뉴의 다운로드는 controlsList 로 숨기고, 우클릭 메뉴도 막는다.
 *  다만 기술적으로 녹음 자체를 완전히 복사 불가능하게 만들 수는 없다.)
 */
export function PlayButton({ passId }: { passId: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  // 길이 정보를 알아내는 동안에는 '끝남' 신호를 무시한다
  const measuringRef = useRef(false);

  /**
   * 휴대폰·크롬이 녹음한 파일에는 '전체 길이'가 적혀 있지 않은 경우가 많다.
   * 그러면 재생 막대가 실제보다 훨씬 앞서 나가므로, 재생 전에 맨 끝으로 한 번 옮겨 길이를 알아낸 뒤 처음부터 재생한다.
   */
  function onLoadedMetadata(e: React.SyntheticEvent<HTMLAudioElement>) {
    const a = e.currentTarget;
    const begin = () => {
      measuringRef.current = false;
      a.currentTime = 0;
      void a.play().catch(() => {});
    };
    if (Number.isFinite(a.duration) && a.duration > 0) {
      begin();
      return;
    }
    measuringRef.current = true;
    const giveUp = setTimeout(() => { a.removeEventListener("durationchange", onChange); begin(); }, 3000);
    function onChange() {
      if (!Number.isFinite(a.duration) || a.duration <= 0) return;
      clearTimeout(giveUp);
      a.removeEventListener("durationchange", onChange);
      begin();
    }
    a.addEventListener("durationchange", onChange);
    a.currentTime = 1e101;
  }

  async function play() {
    setLoading(true);
    setMsg(null);
    const res = await getPlaybackUrl(passId);
    setLoading(false);
    if (!res.ok) {
      setMsg(res.message);
      return;
    }
    setSrc(res.url); // 길이를 알아낸 뒤 onLoadedMetadata 에서 재생한다
  }

  return (
    <div className="flex flex-col items-end gap-1">
      {src ? (
        <audio
          ref={audioRef}
          src={src}
          controls
          controlsList="nodownload noplaybackrate"
          onContextMenu={(e) => e.preventDefault()}
          preload="auto"
          onLoadedMetadata={onLoadedMetadata}
          onEnded={() => { if (!measuringRef.current) setSrc(null); }}
          // 서명 주소가 만료되면 다시 받도록 닫는다
          onError={() => { setSrc(null); setMsg("다시 재생 버튼을 눌러 주세요."); }}
          className="h-10 w-64 max-w-full"
        />
      ) : (
        <button
          type="button"
          onClick={play}
          disabled={loading}
          className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
        >
          {loading ? "불러오는 중…" : "▶ 재생"}
        </button>
      )}
      {msg && <span className="text-xs text-red-700">{msg}</span>}
    </div>
  );
}
