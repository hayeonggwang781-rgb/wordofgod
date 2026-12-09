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

  async function play() {
    setLoading(true);
    setMsg(null);
    const res = await getPlaybackUrl(passId);
    setLoading(false);
    if (!res.ok) {
      setMsg(res.message);
      return;
    }
    setSrc(res.url);
    // 다음 렌더 뒤 재생
    requestAnimationFrame(() => audioRef.current?.play().catch(() => {}));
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
          onEnded={() => setSrc(null)}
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
