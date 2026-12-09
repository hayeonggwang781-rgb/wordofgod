"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { kidFetch } from "@/lib/kid/client";
import { Cues } from "@/lib/recording/sounds";
import { VoiceRecorder, isRecordingSupported, stopStream } from "@/lib/recording/recorder";
import { EyeWatcher, createEyePolicy, type EyeState } from "@/lib/camera/eye-watcher";
import type { Segment } from "@/lib/scoring";
import { BigButton, ErrorBox, Loading } from "@/components/kid/ui";
import { RecordingNotice } from "@/components/kid/RecordingNotice";
import { DiffView } from "@/components/kid/DiffView";
import { ReferenceGuess } from "@/components/kid/ReferenceGuess";
import { TALENT_LABEL, type TalentGain } from "@/components/kid/talents";
import { BibleSourceNote } from "@/components/common/BibleSourceNote";

// 이 화면은 본문을 절대 받아 오지 않는다(테스트 중 정답이 브라우저로 내려가지 않게).

type Info = {
  verse: { id: string; title: string; talent: number; passed: boolean };
  consentOk: boolean;
  cameraCheck: boolean;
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

export function TestRunner({ verseId }: { verseId: string }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [phase, setPhase] = useState<Phase>({ t: "loading" });
  const [remaining, setRemaining] = useState(0);
  const [level, setLevel] = useState(0);
  const [eyeState, setEyeState] = useState<EyeState | null>(null);

  const micRef = useRef<MediaStream | null>(null);
  const camRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const recorderRef = useRef<VoiceRecorder | null>(null);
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
      cuesRef.current?.end();
      cleanup();
      setPhase({ t: "grading" });

      const form = new FormData();
      const ext = mimeType.includes("mp4") ? "m4a" : mimeType.includes("ogg") ? "ogg" : "webm";
      form.append("audio", new File([blob], `recording.${ext}`, { type: mimeType }));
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
    recorder.start();
    cuesRef.current.start();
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
        <p className="text-sm font-semibold text-amber-700">{info.verse.title}</p>
        <h1 className="text-2xl font-extrabold">테스트하기</h1>
      </header>

      {phase.t === "intro" && (
        <div className="space-y-4">
          {!info.consentOk ? (
            <ErrorBox message="부모님 동의가 필요해요. 선생님께 말씀드려 주세요." />
          ) : (
            <>
              <ul className="space-y-2 rounded-3xl bg-white p-5 text-base leading-relaxed shadow-sm">
                <li>✔ 시작을 누르면 바로 녹음이 시작돼요.</li>
                <li>✔ 성경을 보지 말고 외워서 또박또박 말해요.</li>
                <li>✔ 시간 안에 끝까지 말해요.</li>
                {info.cameraCheck ? (
                  <>
                    <li>✔ 눈을 감고 외워요. 눈을 감으면 &lsquo;띵&rsquo; 소리와 함께 녹음이 시작돼요.</li>
                    <li>✔ 다 외웠으면 눈을 감은 채로 조용히 기다리면 &lsquo;띵-동&rsquo; 하고 끝나요.</li>
                    <li className="text-sm text-stone-500">카메라는 눈을 감았는지만 이 휴대폰 안에서 확인해요. 영상은 저장하지도 보내지도 않아요.</li>
                  </>
                ) : (
                  <li>✔ 다 외웠으면 &lsquo;다 외웠어요&rsquo; 버튼을 눌러요.</li>
                )}
              </ul>
              <RecordingNotice />
              <BigButton onClick={start}>🎤 시작</BigButton>
            </>
          )}
          <a href={`/verses/${verseId}/practice`} className="block py-2 text-center font-medium text-amber-800">연습 더 하기</a>
        </div>
      )}

      {phase.t === "preparing" && <Loading text={phase.msg} />}

      {phase.t === "calibrating" && (
        <div className="space-y-4 text-center">
          <p className="text-2xl font-extrabold">눈을 감아 보세요</p>
          <p className="text-stone-600">눈을 감으면 &lsquo;띵&rsquo; 소리가 나고 녹음이 시작돼요.</p>
          <EyeBadge state={eyeState} />
        </div>
      )}

      {/* 카메라 미리보기: 준비·녹음 중에만 작게 (저장하지 않음) */}
      <video
        ref={videoRef}
        playsInline
        muted
        className={`mx-auto h-28 w-36 -scale-x-100 rounded-2xl bg-stone-200 object-cover ${
          phase.t === "calibrating" || (phase.t === "recording" && phase.camera) ? "block" : "hidden"
        }`}
      />

      {phase.t === "recording" && (
        <div className="space-y-5">
          <div className="text-center">
            <p className="text-lg font-bold text-rose-600">● 녹음 중</p>
            <p className="text-6xl font-extrabold tabular-nums">{remaining}</p>
            <p className="text-stone-500">초 남았어요</p>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-stone-200" aria-hidden>
            <div className="h-full bg-green-500 transition-[width] duration-100" style={{ width: `${Math.round(level * 100)}%` }} />
          </div>
          {phase.camera ? (
            <div className="space-y-2 text-center">
              <p className="text-xl font-bold">눈을 감고 외워요</p>
              <p className="text-stone-600">다 외웠으면 조용히 기다리면 끝나요.</p>
              <EyeBadge state={eyeState} />
            </div>
          ) : (
            <p className="text-center text-xl font-bold">외운 말씀을 말해 주세요</p>
          )}
          <RecordingNotice />
          {!phase.camera && <BigButton onClick={() => void finish(phase.attemptId)}>다 외웠어요</BigButton>}
        </div>
      )}

      {phase.t === "grading" && <Loading text="잘 외웠는지 확인하고 있어요…" />}

      {phase.t === "eyes-opened" && (
        <div className="space-y-4 text-center">
          <p className="text-2xl font-extrabold">{phase.reason === "open" ? "눈을 떴어요!" : "얼굴이 잘 안 보였어요"}</p>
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
  return <span className={`inline-block rounded-full px-4 py-1 font-bold ${map.cls}`}>{map.text}</span>;
}

function Result({ r, verseId, onRetry }: { r: SubmitRes; verseId: string; onRetry: () => void }) {
  const [reference, setReference] = useState<string | null>(r.reference);
  const hasMistakes = r.segments.some((s) => s.status !== "ok");

  if (!r.passed) {
    return (
      <div className="space-y-4">
        <div className="rounded-3xl bg-white p-5 text-center shadow-sm">
          <p className="text-2xl font-extrabold">아쉬워요! 조금만 더 해 봐요</p>
          <p className="mt-2 text-stone-600">
            맞힌 정도 <b className="text-xl text-stone-800">{r.scorePercent}%</b> · 통과하려면 {r.thresholdPercent}%
          </p>
        </div>
        <DiffView segments={r.segments} />
        <BigButton onClick={onRetry}>다시 도전</BigButton>
        <a href={`/verses/${verseId}/practice`} className="block rounded-2xl border-2 border-stone-200 bg-white py-4 text-center text-lg font-bold">
          연습하러 가기
        </a>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-3xl bg-amber-500 p-6 text-center text-white shadow">
        <p className="text-3xl font-extrabold">🎉 통과!</p>
        <p className="mt-1 text-lg">맞힌 정도 {r.scorePercent}%</p>
        {reference && <p className="mt-3 text-2xl font-extrabold">{reference}</p>}
        {r.talents.map((t) => (
          <p key={t.reason} className="mt-1 text-lg font-bold">{TALENT_LABEL[t.reason] ?? t.reason} +{t.amount}</p>
        ))}
        {r.kind === "review" && r.talents.length === 0 && <p className="mt-2">다시 외웠어요! 정말 잘했어요.</p>}
      </div>

      {/* 맞히기 결과(정답·보너스)를 보여 줘야 하므로 장·절이 공개된 뒤에도 남겨 둔다 */}
      {r.referenceGuessPending && r.passId && (
        <ReferenceGuess passId={r.passId} onDone={(g) => setReference(g.reference)} />
      )}

      {hasMistakes && (
        <details className="rounded-2xl bg-white p-3">
          <summary className="cursor-pointer font-medium">조금 다르게 말한 곳 보기</summary>
          <div className="mt-3"><DiffView segments={r.segments} /></div>
        </details>
      )}

      <a href="/verses" className="block rounded-2xl bg-white py-4 text-center text-lg font-bold shadow-sm">다른 말씀 보기</a>
      <a href="/me" className="block py-2 text-center font-medium text-amber-800">내 달란트 보기</a>
    </div>
  );
}
