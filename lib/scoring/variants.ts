// 옛 표현(개역한글) 중 음성 인식이 다르게 적기 쉬운 표기 짝.
// 정답 본문은 절대 바꾸지 않는다. 인식 결과 쪽 표기만, 정답에 그 표현이 있을 때에 한해 정답 표기로 맞춘다.
// [정답 표기, 인식기가 적을 수 있는 표기] — 띄어쓰기·문장부호를 뺀 형태로 적는다.
// 자모 비교로도 비용이 꽤 큰(받침 넘어감·모음 차이) 경우만 둔다. 아래는 초기 예시이며,
// 실제 녹음 비교 시험 결과를 보고 늘리거나 줄인다. 다른 번역본의 낱말로 바꿔 주는 짝은 넣지 않는다.
export const ARCHAIC_VARIANTS: ReadonlyArray<readonly [string, string]> = [
  ["가로되", "가로대"],
  ["이르시되", "이르시대"],
  ["하시니라", "하신이라"],
];

export function applyVariants(answer: string, transcript: string): string {
  let out = transcript;
  for (const [canonical, alt] of ARCHAIC_VARIANTS) {
    if (answer.includes(canonical) && out.includes(alt)) out = out.split(alt).join(canonical);
  }
  return out;
}

/** 음성 인식 서비스에 줄 '힌트 낱말' (정답 본문은 주지 않는다) */
export const STT_HINT_WORDS = ["가라사대", "가로되", "이르시되", "하시니라", "하나님", "여호와", "예수께서", "아멘"];
