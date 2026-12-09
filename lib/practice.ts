// 연습 단계별 빈칸 만들기 (브라우저에서 사용, 본문은 바꾸지 않고 '가리기'만 한다)

export const PRACTICE_STAGES = [
  { ratio: 0, title: "1단계", hint: "소리 내어 천천히 읽어 보세요." },
  { ratio: 0.25, title: "2단계", hint: "빈칸에 들어갈 말을 생각하며 읽어요." },
  { ratio: 0.5, title: "3단계", hint: "절반이 가려졌어요. 할 수 있어요!" },
  { ratio: 0.75, title: "4단계", hint: "거의 다 가려졌어요." },
  { ratio: 1, title: "5단계", hint: "모두 가렸어요! 외워서 말해 보세요." },
] as const;

export type Token = { text: string; isWord: boolean; wordIndex: number };

/** 띄어쓰기를 살린 채 낱말로 나눈다 */
export function tokenize(body: string): Token[] {
  let w = 0;
  return body
    .split(/(\s+)/)
    .filter((t) => t.length > 0)
    .map((text) => (/^\s+$/.test(text) ? { text, isWord: false, wordIndex: -1 } : { text, isWord: true, wordIndex: w++ }));
}

/** 가릴 낱말 번호 집합. ratio 1이면 전부. rng 를 바꿔 끼울 수 있다(테스트용). */
export function chooseHidden(wordCount: number, ratio: number, rng: () => number = Math.random): Set<number> {
  if (ratio >= 1) return new Set(Array.from({ length: wordCount }, (_, i) => i));
  const count = Math.round(wordCount * ratio);
  const idx = Array.from({ length: wordCount }, (_, i) => i);
  for (let i = idx.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return new Set(idx.slice(0, count));
}
