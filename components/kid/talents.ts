export const TALENT_LABEL: Record<string, string> = {
  verse: "말씀 달란트",
  review: "복습 달란트",
  reference_bonus: "장·절 맞히기 보너스",
  presentation_bonus: "주일 발표 보너스",
};
export type TalentGain = { reason: string; amount: number };
