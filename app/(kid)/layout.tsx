// 아이 화면 전용 글꼴(주아, 제목·버튼용). 글자 범위별로 나뉘어 있어 화면에 쓰인 글자 묶음만 내려받는다.
import "@fontsource/jua/index.css";

export default function KidLayout({ children }: { children: React.ReactNode }) {
  return <div className="kid-bg min-h-screen">{children}</div>;
}
