"use client";

import { useActionState } from "react";
import { createClass, deleteClass, updateClass } from "./actions";
import { FormMessage, SubmitButton, inputClass } from "@/components/teacher/ui";
import type { ClassRow } from "@/lib/types";

export function NewClassForm() {
  const [state, action] = useActionState(createClass, null);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <input name="name" placeholder="새 반 이름 (예: 사랑반)" required maxLength={30} className={`${inputClass} max-w-xs`} />
      <input name="sort_order" type="number" defaultValue={0} aria-label="순서" className={`${inputClass} w-24`} />
      <SubmitButton>반 추가</SubmitButton>
      <div className="w-full"><FormMessage state={state} /></div>
    </form>
  );
}

export function ClassRowForm({ row, childCount }: { row: ClassRow; childCount: number }) {
  const [state, action] = useActionState(updateClass, null);
  const [delState, delAction] = useActionState(deleteClass, null);
  return (
    <li className="rounded-xl border border-stone-200 bg-white p-3">
      <div className="flex flex-wrap items-center gap-2">
        <form action={action} className="flex flex-1 flex-wrap items-center gap-2">
          <input type="hidden" name="id" value={row.id} />
          <input name="name" defaultValue={row.name} required maxLength={30} className={`${inputClass} max-w-xs`} />
          <input name="sort_order" type="number" defaultValue={row.sort_order} aria-label="순서" className={`${inputClass} w-24`} />
          <span className="text-sm text-stone-500">아이 {childCount}명</span>
          <SubmitButton variant="secondary">저장</SubmitButton>
        </form>
        <form
          action={delAction}
          onSubmit={(e) => {
            if (!confirm(`'${row.name}'을(를) 지울까요?`)) e.preventDefault();
          }}
        >
          <input type="hidden" name="id" value={row.id} />
          <SubmitButton variant="danger" pendingText="지우는 중…">삭제</SubmitButton>
        </form>
      </div>
      <FormMessage state={state} />
      <FormMessage state={delState} />
    </li>
  );
}
