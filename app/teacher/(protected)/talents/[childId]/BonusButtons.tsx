"use client";

import { useActionState } from "react";
import { cancelPresentationBonus, grantPresentationBonus } from "../actions";
import { FormMessage, SubmitButton } from "@/components/teacher/ui";

export function GrantBonus({ childId, verseId, amount }: { childId: string; verseId: string; amount: number }) {
  const [state, action] = useActionState(grantPresentationBonus, null);
  return (
    <form action={action}>
      <input type="hidden" name="child_id" value={childId} />
      <input type="hidden" name="verse_id" value={verseId} />
      <SubmitButton variant="secondary" pendingText="주는 중…">발표 보너스 +{amount}</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function CancelBonus({ id }: { id: string }) {
  const [state, action] = useActionState(cancelPresentationBonus, null);
  return (
    <form action={action} onSubmit={(e) => { if (!confirm("이 발표 보너스를 취소할까요?")) e.preventDefault(); }}>
      <input type="hidden" name="id" value={id} />
      <SubmitButton variant="danger" pendingText="취소 중…" className="!px-2 !py-1 !text-xs">취소</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
