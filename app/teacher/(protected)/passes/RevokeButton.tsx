"use client";

import { useActionState, useState } from "react";
import { revokePass } from "./actions";
import { FormMessage, SubmitButton, inputClass } from "@/components/teacher/ui";

export function RevokeButton({ passId, label }: { passId: string; label: string }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(revokePass, null);
  if (state?.ok) return <FormMessage state={state} />;
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="rounded-lg border border-red-300 px-2 py-1 text-xs text-red-700 hover:bg-red-50">
        읽기 취소
      </button>
    );
  }
  return (
    <form
      action={action}
      className="mt-2 flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        if (!confirm(`${label}\n이 읽기를 취소할까요? 읽은 횟수에서 빠지고 녹음도 지워집니다. 이 읽기로 받은 달란트도 함께 빠집니다.`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={passId} />
      <input name="reason" required maxLength={200} placeholder="취소 이유와 이름 (예: 다른 사람이 읽음 - 김OO)" className={`${inputClass} max-w-xs text-sm`} />
      <SubmitButton variant="danger" pendingText="취소 중…">취소하기</SubmitButton>
      <button type="button" onClick={() => setOpen(false)} className="text-sm text-stone-500">닫기</button>
      <div className="w-full"><FormMessage state={state} /></div>
    </form>
  );
}
