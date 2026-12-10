"use client";

import { useRef, useState } from "react";
import { deleteRecording, getDownloadUrl, getMaskVideoUrl, getPlaybackUrl } from "./actions";

/**
 * 녹음 재생. 내려받기·삭제는 아래 RecordingTools 의 전용 버튼으로만 한다.
 * (재생기 기본 메뉴의 다운로드는 controlsList 로 숨기고 우클릭 메뉴도 막아, 실수로 받는 일이 없게 한다.)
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

/** 내려받기·삭제 버튼. label 은 확인 창에 보여 줄 "이름 · 장절". */
export function RecordingTools({ passId, label }: { passId: string; label: string }) {
  const [busy, setBusy] = useState<"download" | "delete" | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function download() {
    setBusy("download");
    setMsg(null);
    const res = await getDownloadUrl(passId);
    setBusy(null);
    if (!res.ok) {
      setMsg({ ok: false, text: res.message });
      return;
    }
    // 서명 주소가 '첨부 파일'로 내려 주므로 화면이 바뀌지 않고 저장만 된다
    const a = document.createElement("a");
    a.href = res.url;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async function remove() {
    if (!confirm(`${label}\n이 녹음을 지울까요? 지우면 되돌릴 수 없습니다.\n통과 기록과 달란트는 그대로 남습니다.`)) return;
    setBusy("delete");
    setMsg(null);
    const res = await deleteRecording(passId);
    setBusy(null);
    setMsg({ ok: res.ok, text: res.message });
  }

  const base = "rounded-lg border px-3 py-1.5 text-xs font-semibold disabled:opacity-50";
  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-2">
        <button type="button" onClick={download} disabled={busy !== null} className={`${base} border-stone-300 bg-white text-stone-700 hover:bg-stone-50`}>
          {busy === "download" ? "준비 중…" : "내려받기"}
        </button>
        <button type="button" onClick={remove} disabled={busy !== null} className={`${base} border-red-300 bg-white text-red-700 hover:bg-red-50`}>
          {busy === "delete" ? "지우는 중…" : "삭제"}
        </button>
      </div>
      {msg && <span role="status" className={`text-xs ${msg.ok ? "text-green-700" : "text-red-700"}`}>{msg.text}</span>}
    </div>
  );
}

/** 가면을 쓴 모습 영상 보기 (소리 없음. 눈을 감고 외웠는지 확인하는 용도) */
export function MaskVideoButton({ passId }: { passId: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function open() {
    setLoading(true);
    setMsg(null);
    const res = await getMaskVideoUrl(passId);
    setLoading(false);
    if (!res.ok) setMsg(res.message);
    else setSrc(res.url);
  }

  return (
    <div className="flex flex-col items-end gap-1">
      {src ? (
        <video
          src={src}
          controls
          autoPlay
          muted
          playsInline
          controlsList="nodownload noplaybackrate nofullscreen"
          disablePictureInPicture
          onContextMenu={(e) => e.preventDefault()}
          onError={() => { setSrc(null); setMsg("다시 눌러 주세요."); }}
          className="h-40 w-40 rounded-2xl bg-stone-200"
        />
      ) : (
        <button
          type="button"
          onClick={open}
          disabled={loading}
          className="rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-50"
        >
          {loading ? "불러오는 중…" : "가면 영상 보기"}
        </button>
      )}
      {msg && <span className="text-xs text-red-700">{msg}</span>}
    </div>
  );
}
