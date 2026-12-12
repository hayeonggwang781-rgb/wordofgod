"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { kidFetch } from "@/lib/kid/client";
import { Cues } from "@/lib/recording/sounds";
import { VoiceRecorder, isRecordingSupported, stopStream } from "@/lib/recording/recorder";
import { MaskVideoRecorder, isMaskVideoSupported } from "@/lib/camera/mask-video";
import type { Segment } from "@/lib/scoring";
import { BigButton, ErrorBox, Loading, buttonClass } from "@/components/kid/ui";
import { Lamb } from "@/components/kid/Lamb";
import { Coin } from "@/components/kid/Coin";
import { RecordingNotice } from "@/components/kid/RecordingNotice";
import { DiffView } from "@/components/kid/DiffView";
import { ReferenceGuess } from "@/components/kid/ReferenceGuess";
import { DEFAULT_MASK, MaskOverlay, MaskPicker, loadMask, saveMask, type MaskId } from "@/components/kid/MaskFrame";
import { TALENT_LABEL, type TalentGain } from "@/components/kid/talents";
import { BibleSourceNote } from "@/components/common/BibleSourceNote";

// 읽기 화면: 말씀을 화면에 띄워 주고, 아이가 소리 내어 읽으면 음성 인식으로 확인해 횟수를 센다.

type Info = {
  verse: { id: string; title: string; talent: number; passed: boolean; readCount: number; requiredReads: number; reference: string | null };
  /** 보고 읽을 말씀 본문 */
  body: string;
  consentOk: boolean;
  cameraCheck: boolean;
  /** 가면을 쓴 모습을 영상으로 저장하는 설정이 켜져 있는지 */
  cameraVideo: boolean;
};
type StartRes = { attemptId: string; timeLimitSec: number; cameraCheck: boolean };
type SubmitRes = {
  passed: boolean;
  scorePercent: number;
  thresholdPercent: number;
  segments: Segment[];
  passId: string | null;
  kind: "first" | "review" | null;
  talents: TalentGain[];
  reference: string | null;
  referenceGuessPending: boolean;
  readCount: number | null;
  requiredReads: number | null;
};

type Phase =
  | { t: "loading" }
  | { t: "intro" }
  | { t: "preparing"; msg: string }
  | { t: "recording"; attemptId: string; endsAt: number; camera: boolean }
  | { t: "grading" }
  | { t: "result"; r: SubmitRes }
  | { t: "error"; message: string };

/** 시작 소리(0.25초)가 끝나고 울림이 가라앉을 때까지 기다리는 시간 */
const START_CUE_MS = 450;
/** 가면을 쓴 모습 영상의 최대 크기. 넘으면 영상만 빼고 보낸다(녹음·채점은 그대로) */
const MAX_MASK_VIDEO_BYTES = 3 * 1024 * 1024;

export function TestRunner({ verseId }: { verseId: string }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [phase, setPhase] = useState<Phase>({ t: "loading" });
  const [remaining, setRemaining] = useState(0);
  const [level, setLevel] = useState(0);
  // 이번에 읽은 것까지 반영한 횟수 (다시 읽기 화면으로 돌아갔을 때 보여 준다)
  const [reads, setReads] = useState<number | null>(null);

  // 카메라 확인 때 쓰는 캐릭터 가면 (이 휴대폰에만 기억)
  // (가면은 말씀 정보를 받아 온 뒤에야 화면에 나오므로, 처음 그릴 때 값이 달라도 화면이 어긋나지 않는다)
  const [mask, setMask] = useState<MaskId>(() => (typeof window === "undefined" ? DEFAULT_MASK : loadMask()));
  const chooseMask = (id: MaskId) => { setMask(id); saveMask(id); };

  const micRef = useRef<MediaStream | null>(null);
  const camRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const recorderRef = useRef<VoiceRecorder | null>(null);
  const maskVideoRef = useRef<MaskVideoRecorder | null>(null);
  const camBoxRef = useRef<HTMLDivElement | null>(null);
  const cuesRef = useRef<Cues | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finishingRef = useRef(false);

  useEffect(() => {
    kidFetch<Info>(`/api/kid/verses/${verseId}`).then((r) => {
      if (r.ok) {
        setInfo(r.data);
        setPhase({ t: "intro" });
      } else setPhase({ t: "error", message: r.message });
    });
  }, [verseId]);

  const cleanup = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    recorderRef.current?.cancel();
    recorderRef.current = null;
    maskVideoRef.current?.cancel();
    maskVideoRef.current = null;
    stopStream(micRef.current);
    micRef.current = null;
    stopStream(camRef.current);
    camRef.current = null;
  }, []);

  useEffect(() => () => {
    cleanup();
    cuesRef.current?.close();
  }, [cleanup]);

  // 남은 시간 표시
  useEffect(() => {
    if (phase.t !== "recording") return;
    const tick = () => setRemaining(Math.max(0, Math.ceil((phase.endsAt - Date.now()) / 1000)));
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [phase]);

  const finish = useCallback(
    async (attemptId: string) => {
      if (finishingRef.current) return;
      finishingRef.current = true;
      if (timerRef.current) clearTimeout(timerRef.current);
      const rec = recorderRef.current;
      recorderRef.current = null;
      if (!rec) return;
      const { blob, mimeType } = await rec.stop();
      const maskRec = maskVideoRef.current;
      maskVideoRef.current = null;
      const maskVideo = maskRec ? await maskRec.stop().catch(() => null) : null;
      cuesRef.current?.end();
      cleanup();
      setPhase({ t: "grading" });

      const form = new FormData();
      const ext = mimeType.includes("mp4") ? "m4a" : mimeType.includes("ogg") ? "ogg" : "webm";
      form.append("audio", new File([blob], `recording.${ext}`, { type: mimeType }));
      if (maskVideo && maskVideo.blob.size <= MAX_MASK_VIDEO_BYTES) {
        form.append("video", new File([maskVideo.blob], maskVideo.mimeType.includes("mp4") ? "mask.mp4" : "mask.webm", { type: maskVideo.mimeType }));
      }
      const r = await kidFetch<SubmitRes>(`/api/kid/attempts/${attemptId}/submit`, { method: "POST", body: form });
      if (r.ok) {
        if (r.data.readCount != null) setReads(r.data.readCount);
        setPhase({ t: "result", r: r.data });
      }
      else setPhase({ t: "error", message: r.message });
    },
    [cleanup],
  );

  async function start() {
    if (!info) return;
    finishingRef.current = false;
    cuesRef.current ??= new Cues();
    // 카메라는 가면을 쓴 모습 영상을 남길 때만 쓴다(읽기에서는 눈 감기 확인을 하지 않는다)
    const camera = info.cameraVideo && isMaskVideoSupported();

    if (!isRecordingSupported()) {
      setPhase({ t: "error", message: "이 브라우저에서는 녹음을 할 수 없어요. 크롬이나 사파리로 열어 주세요." });
      return;
    }

    setPhase({ t: "preparing", msg: "마이크를 준비하고 있어요…" });
    try {
      micRef.current = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch {
      cleanup();
      setPhase({ t: "error", message: "마이크를 쓸 수 있게 '허용'을 눌러 주세요. 그래도 안 되면 선생님께 알려 주세요." });
      return;
    }

    if (camera) {
      setPhase({ t: "preparing", msg: "카메라를 준비하고 있어요…" });
      try {
        camRef.current = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 320 }, height: { ideal: 240 } },
          audio: false,
        });
      } catch {
        // 카메라를 쓸 수 없어도 읽기는 그대로 한다(영상만 남기지 않는다)
        camRef.current = null;
      }
    }

    // 도전 시작(서버가 제한 시간을 정함)
    const res = await kidFetch<StartRes>(`/api/kid/verses/${verseId}/attempts`, { method: "POST" });
    if (!res.ok) {
      cleanup();
      setPhase({ t: "error", message: res.message });
      return;
    }
    const { attemptId, timeLimitSec } = res.data;

    const recorder = new VoiceRecorder(micRef.current!, {
      onLevel: setLevel,
    });
    recorderRef.current = recorder;
    // 시작 소리('띵')가 다 끝난 뒤에 녹음을 시작한다.
    // 소리와 첫 낱말이 겹치면 휴대폰의 울림 제거 기능이 첫 낱말까지 지워 버려, 말씀 첫머리가 인식되지 않는다.
    cuesRef.current.start();
    await new Promise((r) => setTimeout(r, START_CUE_MS));
    if (recorderRef.current !== recorder) return; // 기다리는 사이에 화면을 떠났다
    recorder.start();
    const camOn = camera && !!camRef.current;
    setPhase({ t: "recording", attemptId, endsAt: Date.now() + timeLimitSec * 1000, camera: camOn });
    timerRef.current = setTimeout(() => void finish(attemptId), timeLimitSec * 1000);
    // 가면을 쓴 모습 녹화(설정이 켜져 있을 때만). 실패해도 읽기는 그대로 진행한다.
    if (camOn) {
      try {
        // video 요소가 그려진 뒤 연결
        await new Promise((r) => requestAnimationFrame(r));
        if (videoRef.current) {
          videoRef.current.srcObject = camRef.current;
          await videoRef.current.play().catch(() => undefined);
        }
        const svg = camBoxRef.current?.querySelector("svg");
        if (svg && videoRef.current) {
          const mv = await MaskVideoRecorder.create(videoRef.current, svg as SVGSVGElement);
          if (recorderRef.current === recorder) {
            maskVideoRef.current = mv;
            mv.start();
          } else mv.cancel();
        }
      } catch {
        maskVideoRef.current = null;
      }
    }
  }

  function retry() {
    cleanup();
    setPhase({ t: "intro" });
  }

  // ------------------------------------------------------------------ 화면
  if (phase.t === "loading") return <Loading />;
  if (!info) return <ErrorBox message={phase.t === "error" ? phase.message : "잠시 뒤에 다시 해 주세요."} />;

  const readCount = reads ?? info.verse.readCount;
  const required = info.verse.requiredReads;

  return (
    <div className="space-y-5">
      <header>
        <p className="font-display text-base text-honey-700">{info.verse.title}</p>
        <h1 className="font-display text-3xl">말씀 읽기</h1>
      </header>

      {phase.t === "intro" && (
        <div className="space-y-4">
          <ReadProgress count={readCount} required={required} />
          <VerseText body={info.body} reference={info.verse.reference} />
          <ul className="space-y-2.5 rounded-[1.75rem] bg-white p-5 text-base leading-relaxed shadow-sm [&>li]:pl-1">
            <li>✔ 시작을 누르고 &lsquo;띵&rsquo; 소리가 나면 말씀을 보면서 또박또박 읽어요.</li>
            <li>✔ 끝까지 읽고 &lsquo;다 읽었어요&rsquo; 버튼을 눌러요.</li>
            <li>✔ 주일 전까지 {required}번 읽어요.</li>
            {info.cameraVideo && (
              <li className="text-sm text-stone-500">읽는 동안 가면을 쓴 모습(눈만 보여요)을 선생님이 확인할 수 있게 2주 동안 보관해요. 얼굴 전체는 저장하지도 보내지도 않아요.</li>
            )}
          </ul>
          {info.cameraVideo && <MaskPicker value={mask} onChange={chooseMask} />}
          <RecordingNotice />
          <BigButton onClick={start}><MicIcon /> {readCount > 0 ? "한 번 더 읽기" : "시작"}</BigButton>
        </div>
      )}

      {phase.t === "preparing" && <Loading text={phase.msg} />}

      {phase.t === "recording" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="font-display text-lg text-rose-500">● 녹음 중</p>
            <p className="font-display text-lg text-stone-500"><span className="tabular-nums text-bark">{remaining}</span>초 남았어요</p>
          </div>
          <VerseText body={info.body} reference={info.verse.reference} big />
          <div className="h-3 overflow-hidden rounded-full bg-white" aria-hidden>
            <div className="h-full rounded-full bg-meadow-400 transition-[width] duration-100" style={{ width: `${Math.round(level * 100)}%` }} />
          </div>
          <BigButton onClick={() => void finish(phase.attemptId)}>다 읽었어요</BigButton>
        </div>
      )}

      {/* 카메라 화면 + 캐릭터 가면: 읽는 동안에만. 얼굴은 가면이 가리고 눈 구멍으로 눈만 보인다. */}
      <div
        ref={camBoxRef}
        className={`relative mx-auto aspect-square w-36 max-w-full overflow-hidden rounded-[1.5rem] bg-stone-200 shadow-sm ${
          phase.t === "recording" && phase.camera ? "block" : "hidden"
        }`}
      >
        <video ref={videoRef} playsInline muted className="absolute inset-0 h-full w-full -scale-x-100 object-cover" />
        <MaskOverlay id={mask} />
      </div>

      {phase.t === "grading" && <Loading text="잘 읽었는지 확인하고 있어요…" />}

      {phase.t === "error" && (
        <div className="space-y-4">
          <ErrorBox message={phase.message} />
          <BigButton variant="secondary" onClick={retry}>처음으로</BigButton>
        </div>
      )}

      {phase.t === "result" && <Result r={phase.r} required={required} onRetry={retry} />}

      <BibleSourceNote />
    </div>
  );
}

/** 보고 읽을 말씀. 본문은 선생님이 입력한 그대로 보여 준다(줄바꿈 포함). */
function VerseText({ body, reference, big = false }: { body: string; reference: string | null; big?: boolean }) {
  return (
    <div className="rounded-[1.75rem] border-2 border-honey-200 bg-honey-50 p-5 shadow-sm">
      <p className={`whitespace-pre-line break-keep font-bold leading-relaxed text-bark ${big ? "text-[1.7rem]" : "text-2xl"}`}>{body}</p>
      {reference && <p className="mt-3 text-right font-display text-lg text-honey-700">{reference}</p>}
    </div>
  );
}

/** 읽은 횟수: 동그라미 하나가 한 번 */
function ReadProgress({ count, required }: { count: number; required: number }) {
  const done = count >= required;
  return (
    <div className="rounded-[1.75rem] bg-white p-4 text-center shadow-sm">
      <div className="flex flex-wrap justify-center gap-2" aria-hidden>
        {Array.from({ length: required }, (_, i) => (
          <span key={i} className={`grid h-9 w-9 place-items-center rounded-full font-display text-lg ${i < count ? "bg-meadow-600 text-white" : "bg-stone-100 text-stone-400"}`}>
            {i < count ? "✓" : i + 1}
          </span>
        ))}
      </div>
      <p className="mt-2 font-display text-xl">
        {done ? `${required}번 다 읽었어요! 더 읽어도 좋아요.` : `${required}번 중에 ${count}번 읽었어요`}
      </p>
    </div>
  );
}

function Result({ r, required, onRetry }: { r: SubmitRes; required: number; onRetry: () => void }) {
  const [reference, setReference] = useState<string | null>(r.reference);
  const hasMistakes = r.segments.some((s) => s.status !== "ok");

  if (!r.passed) {
    return (
      <div className="space-y-4">
        <div className="anim-pop rounded-[1.75rem] bg-white p-5 text-center shadow-sm">
          <div className="flex justify-center"><Lamb mood="hello" size={96} /></div>
          <p className="mt-1 font-display text-2xl">조금 더 또박또박 읽어 볼까요?</p>
          <p className="mt-1 text-stone-600">이번에는 횟수에 넣지 못했어요. 한 번 더 읽어 봐요!</p>
          <ScoreBar score={r.scorePercent} threshold={r.thresholdPercent} />
        </div>
        <DiffView segments={r.segments} />
        <BigButton onClick={onRetry}>다시 읽기</BigButton>
      </div>
    );
  }

  const need = r.requiredReads ?? required;
  const count = r.readCount ?? 1;
  const done = count >= need;

  return (
    <div className="space-y-4">
      <div className="anim-pop rounded-[1.75rem] border-2 border-honey-200 bg-honey-50 p-6 text-center shadow-sm">
        <div className="flex justify-center"><Lamb mood="happy" size={120} /></div>
        <p className="font-display text-4xl text-honey-700">{done ? "다 읽었어요!" : `${count}번 읽었어요!`}</p>
        <p className="mt-1 text-stone-600">
          {done ? `${need}번을 모두 채웠어요. 정말 잘했어요!` : `${need}번 중에 ${count}번 · ${need - count}번 더 읽으면 돼요`}
        </p>
        {reference && (
          <p className="mx-auto mt-4 w-fit rounded-2xl bg-white px-5 py-2 font-display text-2xl text-bark shadow-sm">{reference}</p>
        )}
        {r.talents.length > 0 && (
          <ul className="mt-4 space-y-1.5">
            {r.talents.map((t) => (
              <li key={t.reason} className="flex items-center justify-center gap-2 font-display text-xl text-honey-900">
                <Coin size={26} />
                {TALENT_LABEL[t.reason] ?? t.reason} +{t.amount}
              </li>
            ))}
          </ul>
        )}
      </div>
      <ReadProgress count={count} required={need} />

      {/* 맞히기 결과(정답·보너스)를 보여 줘야 하므로 장·절이 공개된 뒤에도 남겨 둔다 */}
      {r.referenceGuessPending && r.passId && (
        <ReferenceGuess passId={r.passId} onDone={(g) => setReference(g.reference)} />
      )}

      {hasMistakes && (
        <details className="rounded-3xl bg-white p-4">
          <summary className="cursor-pointer font-display text-lg">조금 다르게 읽은 곳 보기</summary>
          <div className="mt-3"><DiffView segments={r.segments} /></div>
        </details>
      )}

      <BigButton onClick={onRetry}>한 번 더 읽기</BigButton>
      <a href="/verses" className={buttonClass("secondary")}>다른 말씀 보기</a>
      <a href="/me" className="block py-2 text-center font-display text-lg text-honey-700">내 달란트 보기</a>
    </div>
  );
}

/** 맞힌 정도 막대: 통과 기준 위치에 깃발 */
function ScoreBar({ score, threshold }: { score: number; threshold: number }) {
  return (
    <div className="mt-4 text-left">
      <div className="relative h-4 rounded-full bg-stone-100">
        <div className="h-full rounded-full bg-honey-300" style={{ width: `${Math.min(100, Math.max(3, score))}%` }} />
        <div className="absolute -top-1.5 h-7 w-1 rounded bg-meadow-600" style={{ left: `calc(${threshold}% - 2px)` }} aria-hidden />
      </div>
      <div className="mt-2 flex justify-between text-sm text-stone-600">
        <span>맞힌 정도 <b className="font-display text-lg text-bark">{score}%</b></span>
        <span className="text-meadow-800">{threshold}%가 넘으면 한 번!</span>
      </div>
    </div>
  );
}

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
      <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" stroke="none" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
    </svg>
  );
}
