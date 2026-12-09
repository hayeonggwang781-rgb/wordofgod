"use client";

import { useFormStatus } from "react-dom";
import type { ActionResult } from "@/lib/types";

export function SubmitButton({
  children,
  pendingText = "저장 중…",
  variant = "primary",
  className = "",
}: {
  children: React.ReactNode;
  pendingText?: string;
  variant?: "primary" | "danger" | "secondary";
  className?: string;
}) {
  const { pending } = useFormStatus();
  const styles = {
    primary: "bg-amber-600 text-white hover:bg-amber-700",
    danger: "bg-white text-red-700 border border-red-300 hover:bg-red-50",
    secondary: "bg-white text-stone-700 border border-stone-300 hover:bg-stone-50",
  }[variant];
  return (
    <button
      type="submit"
      disabled={pending}
      className={`rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50 ${styles} ${className}`}
    >
      {pending ? pendingText : children}
    </button>
  );
}

export function FormMessage({ state }: { state: ActionResult }) {
  if (!state?.message) return null;
  return (
    <p role="status" className={`mt-2 text-sm ${state.ok ? "text-green-700" : "text-red-700"}`}>
      {state.message}
    </p>
  );
}

export const inputClass =
  "w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200";
export const labelClass = "mb-1 block text-sm font-medium text-stone-700";
