"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { kidFetch } from "@/lib/kid/client";
import { Cues } from "@/lib/recording/sounds";
import { VoiceRecorder, isRecordingSupported, stopStream } from "@/lib/recording/recorder";
import { EyeWatcher, createEyePolicy, type EyeState } from "@/lib/camera/eye-watcher";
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

// 이 화면은 본문을 절대 받아 오지 않는다(테스트 중 정답이 브라우저로 내려가지 않게).

type Info = {
  verse: { id: string; title: string; talent: number; passed: boolean };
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
};

type Phase =
  | { t: "loading" }
  | { t: "intro" }
  | { t: "preparing"; msg: string }
  | { t: "calibrating" }
  | { t: "recording"; attemptId: string; endsAt: number; camera: boolean }
  | { t: "grading" }
  | { t: "result"; r: SubmitRes }
  | { t: "eyes-opened"; reason: "open" | "no-face" }
  | { t: "error"; message: string };

const EYE_OPEN_FAIL_MS = 1500;
const NO_FACE_FAIL_MS = 5000;
const CALIBRATE_CLOSED_MS = 800;
const CALIBRATE_TIMEOUT_MS = 25000;
/** 시작 소리(0.25초)가 끝나고 울림이 가라앉을 때까지 기다리는 시간 */
const START_CUE_MS = 450;
/** 가면을 쓴 모습 영상의 최대 크기. 넘으면 영상만 빼고 보낸다(녹음·채점은 그대로) */
const MAX_MASK_VIDEO_BYTES = 3 * 1024 * 1024;

export function TestRunner({ verseId }: { verseId: string }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [phase, setPhase] = useState<Phase>({ t: "loading" });
  const [remaining, setRemaining] = useState(0);
  const [level, setLevel] = useState(0);
  const [eyeState, setEyeState] = useState<EyeState | null>(null);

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
  const watcherRef = useRef<EyeWatcher | null>(null);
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
    watcherRef.current?.stop();
    watcherRef.current = null;
    recorderRef.current?.cancel();
    recorderRef.current = null;
    maskVideoRef.current?.cancel();
    maskVideoRef.current = null;
    stopStream(micRef.current);
    micRef.current = null;
    stopStream(camRef.current);
    camRef.current = null;
    setEyeState(null);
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

  const abortForEyes = useCallback(
    (reason: "open" | "no-face") => {
      if (finishingRef.current) return;
      finishingRef.current = true;
      cuesRef.current?.warn();
      cleanup();
      setPhase({ t: "eyes-opened", reason });
    },
    [cleanup],
  );

  const finish = useCallback(
    async (attemptId: string) => {
      if (finishingRef.current) return;
      finishingRef.current = true;
      if (timerRef.current) clearTimeout(timerRef.current);
      watcherRef.current?.stop();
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
      if (r.ok) setPhase({ t: "result", r: r.data });
      else setPhase({ t: "error", message: r.message });
    },
    [cleanup],
  );

  /** 눈을 감을 때까지 기다린다(카메라 확인 모드) */
  const calibrate = useCallback(async (): Promise<boolean> => {
    const watcher = watcherRef.current!;
    return new Promise<boolean>((resolve) => {
      let closedSince = 0;
      const timeout = setTimeout(() => {
        watcher.stop();
        resolve(false);
      }, CALIBRATE_TIMEOUT_MS);
      watcher.start((s) => {
        setEyeState(s);
        const now = Date.now();
        if (s === "closed") {
          closedSince ||= now;
          if (now - closedSince >= CALIBRATE_CLOSED_MS) {
            clearTimeout(timeout);
            watcher.stop();
            resolve(true);
          }
        } else closedSince = 0;
      });
    });
  }, []);

  async function start() {
    if (!info) return;
    finishingRef.current = false;
    cuesRef.current ??= new Cues();
    const camera = info.cameraCheck;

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
        cleanup();
        setPhase({ t: "error", message: "카메라를 쓸 수 있게 '허용'을 눌러 주세요. 카메라는 눈을 감았는지만 확인하고, 영상은 저장하지 않아요." });
        return;
      }
      setPhase({ t: "calibrating" });
      // video 요소가 그려진 뒤 연결
      await new Promise((r) => requestAnimationFrame(r));
      const video = videoRef.current!;
      video.srcObject = camRef.current;
      await video.play().catch(() => undefined);
      try {
        watcherRef.current = await EyeWatcher.create(video);
      } catch {
        cleanup();
        setPhase({ t: "error", message: "눈 감기 확인을 준비하지 못했어요. 선생님께 알려 주세요." });
        return;
      }
      const ok = await calibrate();
      if (!ok) {
        cleanup();
        setPhase({ t: "error", message: "눈을 감은 모습이 잘 보이지 않았어요. 얼굴이 화면 가운데 오게 하고 밝은 곳에서 다시 해 볼까요?" });
        return;
      }
      cuesRef.current.ready();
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
      silenceMs: 4000,
      onSilenceAfterSpeech: camera ? () => void finish(attemptId) : undefined,
    });
    recorderRef.current = recorder;
    // 시작 소리('띵')가 다 끝난 뒤에 녹음을 시작한다.
    // 소리와 첫 낱말이 겹치면 휴대폰의 울림 제거 기능이 첫 낱말까지 지워 버려, 말씀 첫머리가 인식되지 않는다.
    cuesRef.current.start();
    await new Promise((r) => setTimeout(r, START_CUE_MS));
    if (recorderRef.current !== recorder) return; // 기다리는 사이에 화면을 떠났다
    recorder.start();
    // 가면을 쓴 모습 녹화(설정이 켜져 있을 때만). 실패해도 테스트는 그대로 진행한다.
    if (camera && info.cameraVideo && isMaskVideoSupported()) {
      try {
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
    setPhase({ t: "recording", attemptId, endsAt: Date.now() + timeLimitSec * 1000, camera });
    timerRef.current = setTimeout(() => void finish(attemptId), timeLimitSec * 1000);

    if (camera && watcherRef.current) {
      const policy = createEyePolicy({ openMs: EYE_OPEN_FAIL_MS, noFaceMs: NO_FACE_FAIL_MS, onFail: abortForEyes });
      watcherRef.current.start((s) => {
        setEyeState(s);
        policy(s);
      });
    }
  }

  function retry() {
    cleanup();
    setPhase({ t: "intro" });
  }

  // ------------------------------------------------------------------ 화면
  if (phase.t === "loading") return <Loading />;
  if (!info) return <ErrorBox message={phase.t === "error" ? phase.message : "잠시 뒤에 다시 해 주세요."} />;

  return (
    <div className="space-y-5">
      <header>
        <p className="font-display text-base text-honey-700">{info.verse.title}</p>
        <h1 className="font-display text-3xl">테스트하기</h1>
      </header>

      {phase.t === "intro" && (
        <div className="space-y-4">
          {!info.consentOk ? (
            <ErrorBox message="부모님 동의가 필요해요. 선생님께 말씀드려 주세요." />
          ) : (
            <>
              <div className="flex justify-center">
                <Lamb mood="listen" size={104} />
              </div>
              <ul className="space-y-2.5 rounded-[1.75rem] bg-white p-5 text-base leading-relaxed shadow-sm [&>li]:pl-1">
                <li>✔ 시작을 누르면 바로 녹음이 시작돼요.</li>
                <li>✔ 성경을 보지 말고 외워서 또박또박 말해요.</li>
                <li>✔ 시간 안에 끝까지 말해요.</li>
                {info.cameraCheck ? (
                  <>
                    <li>✔ 눈을 감고 외워요. 눈을 감으면 &lsquo;띵&rsquo; 소리와 함께 녹음이 시작돼요.</li>
                    <li>✔ 다 외웠으면 눈을 감은 채로 조용히 기다리면 &lsquo;띵-동&rsquo; 하고 끝나요.</li>
                    {info.cameraVideo ? (
                      <li className="text-sm text-stone-500">통과하면 가면을 쓴 모습(눈만 보여요)을 선생님이 확인할 수 있게 2주 동안 보관해요. 얼굴 전체는 저장하지도 보내지도 않아요.</li>
                    ) : (
                      <li className="text-sm text-stone-500">카메라는 눈을 감았는지만 이 휴대폰 안에서 확인해요. 영상은 저장하지도 보내지도 않아요.</li>
                    )}
                  </>
                ) : (
                  <li>✔ 다 외웠으면 &lsquo;다 외웠어요&rsquo; 버튼을 눌러요.</li>
                )}
              </ul>
              {info.cameraCheck && <MaskPicker value={mask} onChange={chooseMask} />}
              <RecordingNotice />
              <BigButton onClick={start}><MicIcon /> 시작</BigButton>
            </>
          )}
          <a href={`/verses/${verseId}/practice`} className="block py-2 text-center font-display text-lg text-honey-700">연습 더 하기</a>
        </div>
      )}

      {phase.t === "preparing" && <Loading text={phase.msg} />}

      {phase.t === "calibrating" && (
        <div className="space-y-3 text-center">
          <div className="flex justify-center"><Lamb mood="sleep" size={110} /></div>
          <p className="font-display text-3xl">눈을 감아 보세요</p>
          <p className="text-stone-600">가면의 눈 구멍에 눈을 맞추고 감아요. &lsquo;띵&rsquo; 소리가 나면 녹음이 시작돼요.</p>
          <EyeBadge state={eyeState} />
        </div>
      )}

      {/* 카메라 화면 + 캐릭터 가면: 준비·녹음 중에만 (저장하지 않음). 얼굴은 가면이 가리고 눈 구멍으로 눈만 보인다. */}
      <div
        ref={camBoxRef}
        className={`relative mx-auto aspect-square w-64 max-w-full overflow-hidden rounded-[1.75rem] bg-stone-200 shadow-sm ${
          phase.t === "calibrating" || (phase.t === "recording" && phase.camera) ? "block" : "hidden"
        }`}
      >
        <video ref={videoRef} playsInline muted className="absolute inset-0 h-full w-full -scale-x-100 object-cover" />
        <MaskOverlay id={mask} />
      </div>

      {phase.t === "recording" && (
        <div className="space-y-5">
          <div className="flex flex-col items-center text-center">
            <p className="mb-4 font-display text-lg text-rose-500">● 녹음 중</p>
            <div className="relative grid h-32 w-32 place-items-center">
              <span aria-hidden className="anim-ring absolute inset-0 rounded-full bg-rose-200" />
              <span className="relative grid h-28 w-28 place-items-center rounded-full bg-white shadow-sm">
                <span className="font-display text-5xl tabular-nums text-bark">{remaining}</span>
              </span>
            </div>
            <p className="mt-2 font-display text-lg text-stone-500">초 남았어요</p>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-white" aria-hidden>
            <div className="h-full rounded-full bg-meadow-400 transition-[width] duration-100" style={{ width: `${Math.round(level * 100)}%` }} />
          </div>
          {phase.camera ? (
            <div className="space-y-2 text-center">
              <p className="font-display text-2xl">눈을 감고 외워요</p>
              <p className="text-stone-600">다 외웠으면 조용히 기다리면 끝나요.</p>
              <EyeBadge state={eyeState} />
            </div>
          ) : (
            <p className="text-center font-display text-2xl">외운 말씀을 말해 주세요</p>
          )}
          <RecordingNotice />
          {!phase.camera && <BigButton onClick={() => void finish(phase.attemptId)}>다 외웠어요</BigButton>}
        </div>
      )}

      {phase.t === "grading" && <Loading text="잘 외웠는지 확인하고 있어요…" />}

      {phase.t === "eyes-opened" && (
        <div className="space-y-3 text-center">
          <div className="flex justify-center"><Lamb mood="oops" size={110} /></div>
          <p className="font-display text-3xl">{phase.reason === "open" ? "눈을 떴어요!" : "얼굴이 잘 안 보였어요"}</p>
          <p className="text-stone-600">
            {phase.reason === "open" ? "눈을 감고 다시 도전해 볼까요?" : "얼굴이 화면에 나오게 하고 다시 도전해 볼까요?"}
          </p>
          <BigButton onClick={retry}>다시 도전</BigButton>
        </div>
      )}

      {phase.t === "error" && (
        <div className="space-y-4">
          <ErrorBox message={phase.message} />
          <BigButton variant="secondary" onClick={retry}>처음으로</BigButton>
        </div>
      )}

      {phase.t === "result" && <Result r={phase.r} verseId={verseId} onRetry={retry} />}

      <BibleSourceNote />
    </div>
  );
}

function EyeBadge({ state }: { state: EyeState | null }) {
  if (!state) return null;
  const map = {
    closed: { text: "눈 감음 ✓", cls: "bg-green-100 text-green-800" },
    open: { text: "눈을 떴어요", cls: "bg-rose-100 text-rose-700" },
    "no-face": { text: "얼굴이 안 보여요", cls: "bg-stone-200 text-stone-700" },
  }[state];
  return <span className={`inline-block rounded-full px-4 py-1.5 font-display text-lg ${map.cls}`}>{map.text}</span>;
}

function Result({ r, verseId, onRetry }: { r: SubmitRes; verseId: string; onRetry: () => void }) {
  const [reference, setReference] = useState<string | null>(r.reference);
  const hasMistakes = r.segments.some((s) => s.status !== "ok");

  if (!r.passed) {
    return (
      <div className="space-y-4">
        <div className="anim-pop rounded-[1.75rem] bg-white p-5 text-center shadow-sm">
          <div className="flex justify-center"><Lamb mood="hello" size={96} /></div>
          <p className="mt-1 font-display text-2xl">아쉬워요! 조금만 더 해 봐요</p>
          <ScoreBar score={r.scorePercent} threshold={r.thresholdPercent} />
        </div>
        <DiffView segments={r.segments} />
        <BigButton onClick={onRetry}>다시 도전</BigButton>
        <a href={`/verses/${verseId}/practice`} className={buttonClass("meadow")}>
          연습하러 가기
        </a>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="anim-pop rounded-[1.75rem] border-2 border-honey-200 bg-honey-50 p-6 text-center shadow-sm">
        <div className="flex justify-center"><Lamb mood="happy" size={120} /></div>
        <p className="font-display text-4xl text-honey-700">통과!</p>
        <p className="mt-1 text-stone-600">맞힌 정도 {r.scorePercent}% · 정말 잘 외웠어요</p>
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
        {r.kind === "review" && r.talents.length === 0 && <p className="mt-3">다시 외웠어요! 정말 잘했어요.</p>}
      </div>

      {/* 맞히기 결과(정답·보너스)를 보여 줘야 하므로 장·절이 공개된 뒤에도 남겨 둔다 */}
      {r.referenceGuessPending && r.passId && (
        <ReferenceGuess passId={r.passId} onDone={(g) => setReference(g.reference)} />
      )}

      {hasMistakes && (
        <details className="rounded-3xl bg-white p-4">
          <summary className="cursor-pointer font-display text-lg">조금 다르게 말한 곳 보기</summary>
          <div className="mt-3"><DiffView segments={r.segments} /></div>
        </details>
      )}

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
        <span className="text-meadow-800">통과하려면 {threshold}%</span>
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
