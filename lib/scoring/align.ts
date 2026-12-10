import { substitutionCost } from "./hangul";

export type AlignOp =
  | { type: "match"; a: number; t: number }
  | { type: "sub"; a: number; t: number; cost: number }
  | { type: "del"; a: number } // 정답 글자를 빠뜨림
  | { type: "ins"; t: number; afterA: number }; // 정답에 없는 글자를 더 말함 (afterA: 그 앞의 정답 글자 위치, -1 이면 맨 앞)

export const DELETE_COST = 1;
export const INSERT_COST = 1;

const INF = Number.POSITIVE_INFINITY;
const TIE = 1e-9;
// 상태: 0 = 대각(일치/바꿈), 1 = 위(빠뜨림), 2 = 왼쪽(더 말함)
const M = 0;
const X = 1;
const Y = 2;

/**
 * 정답 전체를 인식 결과의 '일부'에 맞춘다(반전역 정렬).
 * 인식 결과 앞뒤의 군더더기(장·절 말하기, "아멘" 등)는 비용을 매기지 않는다.
 *
 * 비용(점수)이 같은 맞춤이 여러 개일 때는
 *  1) 끊긴 곳(빠뜨림·더 말함 덩어리)이 가장 적은 것,
 *  2) 그래도 같으면 말씀을 읽는 순서대로 앞에서부터 맞는 것
 * 을 고른다. 그래서 앞 구절만 외우고 멈추면 '앞 구절은 맞음, 뒤는 빠뜨림'으로 표시된다.
 * 이 규칙은 표시(어느 글자를 맞았다고 보여 줄지)만 정하며 점수는 바꾸지 않는다.
 */
export function alignAnswer(answer: string[], transcript: string[]): { cost: number; ops: AlignOp[] } {
  const n = answer.length;
  const m = transcript.length;
  const W = m + 1;
  const size = (n + 1) * W;
  // 상태별 최소 비용과, 그 비용에서의 최소 '끊긴 곳' 수
  const C = [new Float64Array(size).fill(INF), new Float64Array(size).fill(INF), new Float64Array(size).fill(INF)];
  const G = [new Int32Array(size), new Int32Array(size), new Int32Array(size)];
  // 어느 상태에서 왔는지 (0·1·2), 3 = 시작점
  const P = [new Uint8Array(size).fill(3), new Uint8Array(size).fill(3), new Uint8Array(size).fill(3)];

  const better = (c1: number, g1: number, c2: number, g2: number) => c1 < c2 - TIE || (Math.abs(c1 - c2) <= TIE && g1 < g2);

  for (let j = 0; j <= m; j++) C[M][j] = 0; // 앞 군더더기는 공짜
  for (let i = 1; i <= n; i++) {
    C[X][i * W] = i * DELETE_COST;
    G[X][i * W] = 1;
    P[X][i * W] = i === 1 ? M : X;
  }

  // 같은 값이면 앞에 적힌 후보를 고른다. 역추적이 뒤에서부터라, '빠뜨림'을 먼저 두면 맞는 글자가 앞쪽으로 모인다.
  const pick = (idx: number, state: number, cands: [number, number, number][]) => {
    let bc = INF;
    let bg = 0;
    let bp = 3;
    for (const [from, c, g] of cands) {
      if (c === INF) continue;
      if (bp === 3 || better(c, g, bc, bg)) { bc = c; bg = g; bp = from; }
    }
    C[state][idx] = bc;
    G[state][idx] = bg;
    P[state][idx] = bp;
  };

  for (let i = 1; i <= n; i++) {
    const ai = answer[i - 1];
    for (let j = 1; j <= m; j++) {
      const idx = i * W + j;
      const d = (i - 1) * W + (j - 1);
      const u = (i - 1) * W + j;
      const l = i * W + (j - 1);
      const sub = substitutionCost(ai, transcript[j - 1]);
      pick(idx, M, [[X, C[X][d] + sub, G[X][d]], [M, C[M][d] + sub, G[M][d]], [Y, C[Y][d] + sub, G[Y][d]]]);
      pick(idx, X, [[X, C[X][u] + DELETE_COST, G[X][u]], [M, C[M][u] + DELETE_COST, G[M][u] + 1], [Y, C[Y][u] + DELETE_COST, G[Y][u] + 1]]);
      pick(idx, Y, [[Y, C[Y][l] + INSERT_COST, G[Y][l]], [M, C[M][l] + INSERT_COST, G[M][l] + 1], [X, C[X][l] + INSERT_COST, G[X][l] + 1]]);
    }
  }

  // 뒤 군더더기도 공짜: 마지막 줄에서 가장 좋은 곳에서 끝낸다 (같으면 '빠뜨림'으로 끝나는 쪽, 그리고 앞쪽)
  let endJ = 0;
  let endS = n === 0 ? M : X;
  let ec = C[endS][n * W];
  let eg = G[endS][n * W];
  for (let j = 0; j <= m; j++) {
    for (const s of [X, M, Y]) {
      const c = C[s][n * W + j];
      if (c === INF) continue;
      if (better(c, G[s][n * W + j], ec, eg)) { ec = c; eg = G[s][n * W + j]; endJ = j; endS = s; }
    }
  }
  const cost = ec;

  const ops: AlignOp[] = [];
  let i = n;
  let j = endJ;
  let s = endS;
  while (i > 0) {
    const idx = i * W + j;
    const from = P[s][idx];
    if (s === M) {
      const c = substitutionCost(answer[i - 1], transcript[j - 1]);
      ops.push(c === 0 ? { type: "match", a: i - 1, t: j - 1 } : { type: "sub", a: i - 1, t: j - 1, cost: c });
      i--; j--;
    } else if (s === X) {
      ops.push({ type: "del", a: i - 1 });
      i--;
    } else {
      ops.push({ type: "ins", t: j - 1, afterA: i - 1 });
      j--;
    }
    s = from === 3 ? M : from;
  }
  ops.reverse();
  return { cost, ops };
}
