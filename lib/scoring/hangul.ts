// 한글 음절을 자모(초성·중성·종성)로 나눠 '소리가 얼마나 비슷한지' 비용을 계산한다.
// 음성 인식이 옛 표현을 비슷한 소리로 잘못 적었을 때 크게 깎이지 않게 하려는 목적.

const SYLLABLE_BASE = 0xac00;
const SYLLABLE_LAST = 0xd7a3;

export type Jamo = { cho: number; jung: number; jong: number };

export function isHangulSyllable(ch: string): boolean {
  const c = ch.charCodeAt(0);
  return ch.length === 1 && c >= SYLLABLE_BASE && c <= SYLLABLE_LAST;
}

export function decompose(ch: string): Jamo | null {
  if (!isHangulSyllable(ch)) return null;
  const code = ch.charCodeAt(0) - SYLLABLE_BASE;
  return { cho: Math.floor(code / 588), jung: Math.floor((code % 588) / 28), jong: code % 28 };
}

// 초성: 예사소리·된소리·거센소리 묶음 (ㄱㄲㅋ / ㄷㄸㅌ / ㅂㅃㅍ / ㅈㅉㅊ / ㅅㅆ)
const CHO_GROUPS: number[][] = [[0, 1, 15], [3, 4, 16], [7, 8, 17], [12, 13, 14], [9, 10]];
// 중성: 흔히 같게 들리는 모음 (ㅐㅔ / ㅒㅖ / ㅙㅚㅞ / ㅢㅣ)
const JUNG_GROUPS: number[][] = [[1, 5], [3, 7], [10, 11, 15], [19, 20]];
// 종성 대표음 (받침이 실제로 나는 소리 7가지 + 없음)
const JONG_SOUND: number[] = [
  0, // 없음
  1, 1, 1, // ㄱ ㄲ ㄳ → ㄱ
  4, 4, 4, // ㄴ ㄵ ㄶ → ㄴ
  7, // ㄷ
  8, // ㄹ
  1, // ㄺ → ㄱ
  16, // ㄻ → ㅁ
  8, 8, 8, // ㄼ ㄽ ㄾ → ㄹ
  17, // ㄿ → ㅂ
  8, // ㅀ → ㄹ
  16, // ㅁ
  17, 17, // ㅂ ㅄ → ㅂ
  7, 7, // ㅅ ㅆ → ㄷ
  21, // ㅇ
  7, 7, // ㅈ ㅊ → ㄷ
  1, // ㅋ → ㄱ
  7, // ㅌ → ㄷ
  17, // ㅍ → ㅂ
  7, // ㅎ → ㄷ
];

function sameGroup(groups: number[][], a: number, b: number): boolean {
  return groups.some((g) => g.includes(a) && g.includes(b));
}

export const COST = {
  CHO_DIFF: 0.4,
  CHO_SIMILAR: 0.2,
  JUNG_DIFF: 0.4,
  JUNG_SIMILAR: 0.1,
  JONG_DIFF: 0.2,
  JONG_SAME_SOUND: 0.05,
} as const;

/** 두 글자를 바꿔 적었을 때의 비용 (0 = 같음, 1 = 전혀 다름) */
export function substitutionCost(a: string, b: string): number {
  if (a === b) return 0;
  const ja = decompose(a);
  const jb = decompose(b);
  if (!ja || !jb) return 1;

  let cost = 0;
  if (ja.cho !== jb.cho) cost += sameGroup(CHO_GROUPS, ja.cho, jb.cho) ? COST.CHO_SIMILAR : COST.CHO_DIFF;
  if (ja.jung !== jb.jung) cost += sameGroup(JUNG_GROUPS, ja.jung, jb.jung) ? COST.JUNG_SIMILAR : COST.JUNG_DIFF;
  if (ja.jong !== jb.jong) cost += JONG_SOUND[ja.jong] === JONG_SOUND[jb.jong] ? COST.JONG_SAME_SOUND : COST.JONG_DIFF;
  return Math.min(1, cost);
}
