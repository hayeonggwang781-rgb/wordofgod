// 녹음 버튼 바로 위에 항상 보여 주는 안내 문구 (문구를 바꾸지 말 것)
export const RECORDING_NOTICE =
  "친구의 암송은 선생님만 들을 수 있어요. 잘 외웠는지 확인하는 데만 쓰고, 친구가 허락하지 않으면 다른 곳에는 절대 쓰지 않아요. 걱정하지 말고 하나님 말씀을 마음껏 외워 보세요!";

export function RecordingNotice() {
  return (
    <p className="rounded-2xl bg-sky-50 p-4 text-[15px] leading-relaxed text-sky-900" data-testid="recording-notice">
      {RECORDING_NOTICE}
    </p>
  );
}
