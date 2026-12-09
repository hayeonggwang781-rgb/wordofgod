import { substitutionCost } from "./hangul";

export type AlignOp =
  | { type: "match"; a: number; t: number }
  | { type: "sub"; a: number; t: number; cost: number }
  | { type: "del"; a: number } // 정답 글자를 빠뜨림
  | { type: "ins"; t: number; afterA: number }; // 정답에 없는 글자를 더 말함 (afterA: 그 앞의 정답 글자 위치, -1 이면 맨 앞)

export const DELETE_COST = 1;
export const INSERT_COST = 1;

/**
 * 정답 전체를 인식 결과의 '일부'에 맞춘다(반전역 정렬).
 * 인식 결과 앞뒤의 군더더기(장·절 말하기, "아멘" 등)는 비용을 매기지 않는다.
 */
export function alignAnswer(answer: string[], transcript: string[]): { cost: number; ops: AlignOp[] } {
  const n = answer.length;
  const m = transcript.length;
  const W = m + 1;
  const D = new Float64Array((n + 1) * W);
  // 0: 대각(일치/바꿈), 1: 위(빠뜨림), 2: 왼쪽(더 말함)
  const B = new Uint8Array((n + 1) * W);

  for (let j = 0; j <= m; j++) D[j] = 0; // 앞 군더더기는 공짜
  for (let i = 1; i <= n; i++) {
    D[i * W] = i * DELETE_COST;
    B[i * W] = 1;
  }

  for (let i = 1; i <= n; i++) {
    const ai = answer[i - 1];
    for (let j = 1; j <= m; j++) {
      const diag = D[(i - 1) * W + (j - 1)] + substitutionCost(ai, transcript[j - 1]);
      const up = D[(i - 1) * W + j] + DELETE_COST;
      const left = D[i * W + (j - 1)] + INSERT_COST;
      let best = diag;
      let dir = 0;
      if (up < best - 1e-12) { best = up; dir = 1; }
      if (left < best - 1e-12) { best = left; dir = 2; }
      D[i * W + j] = best;
      B[i * W + j] = dir;
    }
  }

  // 뒤 군더더기도 공짜: 마지막 줄에서 가장 작은 곳에서 끝낸다
  let endJ = 0;
  for (let j = 1; j <= m; j++) if (D[n * W + j] < D[n * W + endJ] - 1e-12) endJ = j;
  const cost = D[n * W + endJ];

  const ops: AlignOp[] = [];
  let i = n;
  let j = endJ;
  while (i > 0) {
    const dir = j === 0 ? 1 : B[i * W + j];
    if (dir === 0) {
      const c = substitutionCost(answer[i - 1], transcript[j - 1]);
      ops.push(c === 0 ? { type: "match", a: i - 1, t: j - 1 } : { type: "sub", a: i - 1, t: j - 1, cost: c });
      i--; j--;
    } else if (dir === 1) {
      ops.push({ type: "del", a: i - 1 });
      i--;
    } else {
      ops.push({ type: "ins", t: j - 1, afterA: i - 1 });
      j--;
    }
  }
  ops.reverse();
  return { cost, ops };
}
