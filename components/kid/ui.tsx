import Link from "next/link";

export function KidShell({ children, back }: { children: React.ReactNode; back?: { href: string; label: string } }) {
  return (
    <main className="mx-auto min-h-screen max-w-md px-5 pb-16 pt-5">
      {back && (
        <Link href={back.href} className="mb-3 inline-block text-base font-medium text-amber-800">
          ← {back.label}
        </Link>
      )}
      {children}
    </main>
  );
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
  variant?: "primary" | "secondary" | "danger";
  type?: "button" | "submit";
}) {
  const styles = {
    primary: "bg-amber-500 text-white active:bg-amber-600",
    secondary: "bg-white text-stone-800 border-2 border-stone-200 active:bg-stone-50",
    danger: "bg-rose-500 text-white active:bg-rose-600",
  }[variant];
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`w-full rounded-2xl px-5 py-4 text-lg font-bold shadow-sm disabled:opacity-50 ${styles}`}
    >
      {children}
    </button>
  );
}

export function Loading({ text = "잠깐만요…" }: { text?: string }) {
  return <p className="py-16 text-center text-lg text-stone-500">{text}</p>;
}

export function ErrorBox({ message }: { message: string }) {
  return <p className="rounded-2xl bg-rose-50 p-4 text-center text-base text-rose-700">{message}</p>;
}
