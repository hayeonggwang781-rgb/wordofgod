// 녹음 버튼 바로 위에 항상 보여 주는 안내 문구
// (2026-12-12 읽기 방식으로 바뀌면서 "암송/외우다"를 "읽기"로 고침. 그 밖의 약속 내용은 그대로)
export const RECORDING_NOTICE =
  "친구가 읽은 소리는 선생님만 들을 수 있어요. 잘 읽었는지 확인하는 데만 쓰고, 친구가 허락하지 않으면 다른 곳에는 절대 쓰지 않아요. 걱정하지 말고 하나님 말씀을 마음껏 읽어 보세요!";

export function RecordingNotice() {
  return (
    <p
      className="flex gap-3 rounded-3xl border-2 border-sky2-100 bg-sky2-50 p-4 text-[15px] leading-relaxed text-sky2-800"
      data-testid="recording-notice"
    >
      <span aria-hidden className="text-xl leading-none">🔒</span>
      <span>{RECORDING_NOTICE}</span>
    </p>
  );
}
