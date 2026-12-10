import Link from "next/link";
import { Lamb } from "./Lamb";

export function KidShell({ children, back }: { children: React.ReactNode; back?: { href: string; label: string } }) {
  return (
    <main className="mx-auto min-h-screen max-w-md px-5 pb-16 pt-5">
      {back && (
        <Link
          href={back.href}
          className="mb-4 inline-flex items-center gap-1 rounded-full bg-white/80 px-4 py-2 font-display text-base text-honey-700 shadow-sm"
        >
          <span aria-hidden>←</span> {back.label}
        </Link>
      )}
      {children}
    </main>
  );
}

export type ButtonVariant = "primary" | "secondary" | "meadow" | "danger";

/** 버튼 모양 (a 태그에도 같이 쓰려고 분리). 아래쪽 테두리로 살짝 도톰한 느낌 */
export function buttonClass(variant: ButtonVariant = "primary", size: "lg" | "md" = "lg"): string {
  const base =
    "inline-flex w-full items-center justify-center gap-2 rounded-2xl border-b-4 text-center font-display transition-transform active:translate-y-0.5 active:border-b-2 disabled:opacity-50 disabled:active:translate-y-0";
  const sizes = { lg: "px-5 py-4 text-xl", md: "px-4 py-3 text-lg" }[size];
  const styles = {
    primary: "bg-honey-400 text-honey-900 border-honey-600",
    secondary: "bg-white text-bark border-2 border-b-4 border-stone-200",
    meadow: "bg-meadow-100 text-meadow-800 border-meadow-200",
    danger: "bg-rose-400 text-white border-rose-600",
  }[variant];
  return `${base} ${sizes} ${styles}`;
}

export function BigButton({
  children,
  onClick,
  disabled,
  variant = "primary",
  type = "button",
}: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  variant?: ButtonVariant;
  type?: "button" | "submit";
}) {
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={buttonClass(variant)}>
      {children}
    </button>
  );
}

export function Loading({ text = "잠깐만요…" }: { text?: string }) {
  return (
    <div className="flex flex-col items-center gap-3 py-14 text-center" role="status">
      <Lamb mood="think" size={110} className="anim-bob" />
      <p className="font-display text-xl text-honey-700">{text}</p>
    </div>
  );
}

export function ErrorBox({ message }: { message: string }) {
  return (
    <div className="flex items-center gap-3 rounded-3xl bg-rose-50 p-4 text-rose-800" role="alert">
      <Lamb mood="oops" size={64} className="shrink-0" />
      <p className="text-base font-medium leading-relaxed">{message}</p>
    </div>
  );
}
