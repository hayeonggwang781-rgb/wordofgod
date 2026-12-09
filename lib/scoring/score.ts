import { alignAnswer } from "./align";
import { normalizeTranscript, normalizeWithMap } from "./normalize";
import { applyVariants } from "./variants";

/** 바꿔 적은 글자의 비용이 이보다 작으면 화면에서는 '맞음'으로 보여 준다(예: ㅐ/ㅔ 차이). */
export const NEAR_MATCH_DISPLAY = 0.25;
/**
 * 짧은 말씀 보호: 오류 비용 합이 이 값 이하이면 일치율과 상관없이 통과 (글자 하나 정도).
 * 단, 선생님이 통과 기준을 100%로 정한 말씀에는 적용하지 않는다(완벽하게 외우기).
 */
export const SMALL_ERROR_TOLERANCE = 1.0;

export type SegmentStatus = "ok" | "wrong" | "missing" | "extra";
export type Segment = { text: string; status: SegmentStatus };

export type GradeResult = {
  score: number; // 0~1 (소수 넷째 자리)
  passed: boolean;
  cost: number;
  answerLength: number;
  transcriptLength: number;
  segments: Segment[]; // 원문(띄어쓰기·문장부호 포함) 위에 표시할 조각
};

export function gradeRecitation(input: { answer: string; transcript: string; threshold: number }): GradeResult {
  const { answer, threshold } = input;
  const ans = normalizeWithMap(answer);
  const answerJoined = ans.chars.join("");
  const transcriptChars = [...applyVariants(answerJoined, normalizeTranscript(input.transcript).join(""))];

  // 지나치게 긴 인식 결과는 자른다(계산량 보호)
  const maxT = ans.chars.length * 3 + 60;
  const t = transcriptChars.slice(0, maxT);

  const n = ans.chars.length;
  if (n === 0) throw new Error("정답 본문에 비교할 글자가 없습니다.");

  const { cost, ops } = alignAnswer(ans.chars, t);
  const rawScore = Math.max(0, 1 - cost / n);
  const score = Math.round(rawScore * 10000) / 10000;
  const smallErrorOk = threshold < 1 && cost <= SMALL_ERROR_TOLERANCE + 1e-9;
  const passed = t.length > 0 && (rawScore + 1e-9 >= threshold || smallErrorOk);

  return {
    score,
    passed,
    cost: Math.round(cost * 1000) / 1000,
    answerLength: n,
    transcriptLength: t.length,
    segments: buildSegments(answer, ans.origIndex, ops, t),
  };
}

/** 정렬 결과를 원문 글자 위에 얹는다. 띄어쓰기·문장부호는 'ok'로 그대로 둔다. */
function buildSegments(
  answer: string,
  origIndex: number[],
  ops: ReturnType<typeof alignAnswer>["ops"],
  t: string[],
): Segment[] {
  const src = answer.normalize("NFC");
  const status: SegmentStatus[] = new Array(src.length).fill("ok");
  const extrasAfter = new Map<number, string>(); // 원문 위치(-1 = 맨 앞) → 더 말한 글자

  for (const op of ops) {
    if (op.type === "sub" && op.cost >= NEAR_MATCH_DISPLAY) status[origIndex[op.a]] = "wrong";
    else if (op.type === "del") status[origIndex[op.a]] = "missing";
    else if (op.type === "ins") {
      const pos = op.afterA >= 0 ? origIndex[op.afterA] : -1;
      extrasAfter.set(pos, (extrasAfter.get(pos) ?? "") + t[op.t]);
    }
  }

  const segments: Segment[] = [];
  const push = (text: string, s: SegmentStatus) => {
    const last = segments[segments.length - 1];
    if (last && last.status === s) last.text += text;
    else segments.push({ text, status: s });
  };
  if (extrasAfter.has(-1)) push(extrasAfter.get(-1)!, "extra");
  for (let i = 0; i < src.length; i++) {
    push(src[i], status[i]);
    if (extrasAfter.has(i)) push(extrasAfter.get(i)!, "extra");
  }
  return segments;
}

/** 띄어쓰기·문장부호를 뺀 글자 수 (제한 시간 계산 등) */
export function letterCount(text: string): number {
  return normalizeWithMap(text).chars.length;
}
