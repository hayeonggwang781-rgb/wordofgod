// 비교 전에 띄어쓰기·문장부호를 빼고 글자만 남긴다.

const KEEP = /[\p{Script=Hangul}a-z0-9]/u;

/** 정답 본문: 남긴 글자마다 원래 위치를 기억한다(틀린 곳을 원문 위에 색칠하기 위해). */
export function normalizeWithMap(text: string): { chars: string[]; origIndex: number[] } {
  const chars: string[] = [];
  const origIndex: number[] = [];
  const src = text.normalize("NFC");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i].toLowerCase();
    if (isComparable(ch)) {
      chars.push(ch);
      origIndex.push(i);
    }
  }
  return { chars, origIndex };
}

function isComparable(ch: string): boolean {
  // 한글 '음절'만 비교한다(낱자모 ㄱ, ㅏ 등은 버림)
  const c = ch.charCodeAt(0);
  if (c >= 0x3130 && c <= 0x318f) return false; // 호환 자모
  if (c >= 0x1100 && c <= 0x11ff) return false; // 조합용 자모
  return KEEP.test(ch);
}

/** 음성 인식 결과: 숫자는 한자어 읽기로 바꾼 뒤 글자만 남긴다. */
export function normalizeTranscript(text: string): string[] {
  const withWords = text.normalize("NFC").replace(/\d+/g, (d) => sinoKorean(d));
  return normalizeWithMap(withWords).chars;
}

const DIGITS = ["", "일", "이", "삼", "사", "오", "육", "칠", "팔", "구"];
const UNITS = ["", "십", "백", "천"];

/** 1~9999 를 한자어 읽기로 ("16" → "십육", "100" → "백"). 범위 밖은 그대로 둔다. */
export function sinoKorean(numStr: string): string {
  const n = Number(numStr);
  if (!Number.isInteger(n) || n <= 0 || n > 9999 || /^0/.test(numStr)) return numStr === "0" ? "영" : numStr;
  const digits = String(n).split("").map(Number);
  let out = "";
  digits.forEach((d, i) => {
    const unit = UNITS[digits.length - 1 - i];
    if (d === 0) return;
    out += (d === 1 && unit ? "" : DIGITS[d]) + unit;
  });
  return out;
}
