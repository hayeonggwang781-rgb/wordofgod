"use client";

import { useActionState, useState } from "react";
import { createChild, deleteChild, updateChild } from "./actions";
import { FormMessage, SubmitButton, inputClass, labelClass } from "@/components/teacher/ui";
import type { ChildRow, ClassRow } from "@/lib/types";

function ClassSelect({ classes, defaultValue }: { classes: ClassRow[]; defaultValue?: string }) {
  return (
    <select name="class_id" required defaultValue={defaultValue ?? ""} className={inputClass}>
      <option value="" disabled>반 고르기</option>
      {classes.map((c) => (
        <option key={c.id} value={c.id}>{c.name}</option>
      ))}
    </select>
  );
}

export function NewChildForm({ classes }: { classes: ClassRow[] }) {
  const [state, action] = useActionState(createChild, null);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end">
      <div>
        <label className={labelClass} htmlFor="new-name">이름</label>
        <input id="new-name" name="name" required maxLength={20} className={inputClass} />
      </div>
      <div>
        <label className={labelClass}>반</label>
        <ClassSelect classes={classes} />
      </div>
      <label className="flex items-center gap-2 py-2 text-sm">
        <input type="checkbox" name="parental_consent" className="h-5 w-5" />
        부모님 동의 받음
      </label>
      <SubmitButton>등록</SubmitButton>
      <div className="sm:col-span-4"><FormMessage state={state} /></div>
    </form>
  );
}

export function ChildRowForm({ child, classes, consentDate }: { child: ChildRow; classes: ClassRow[]; consentDate: string | null }) {
  const [editing, setEditing] = useState(false);
  const [state, action] = useActionState(updateChild, null);
  const [delState, delAction] = useActionState(deleteChild, null);

  if (!editing) {
    return (
      <li className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-white p-3">
        <div>
          <span className="font-semibold">{child.name}</span>
          {child.parental_consent ? (
            <span className="ml-2 rounded bg-green-100 px-2 py-0.5 text-xs text-green-800">동의 {consentDate}</span>
          ) : (
            <span className="ml-2 rounded bg-red-100 px-2 py-0.5 text-xs text-red-800">동의 없음 · 테스트 불가</span>
          )}
        </div>
        <button type="button" onClick={() => setEditing(true)} className="rounded-lg border border-stone-300 px-3 py-1 text-sm hover:bg-stone-50">
          고치기
        </button>
        <div className="w-full"><FormMessage state={state} /></div>
      </li>
    );
  }

  return (
    <li className="rounded-xl border border-amber-300 bg-white p-3">
      <form action={action} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end">
        <input type="hidden" name="id" value={child.id} />
        <div>
          <label className={labelClass}>이름</label>
          <input name="name" defaultValue={child.name} required maxLength={20} className={inputClass} />
        </div>
        <div>
          <label className={labelClass}>반</label>
          <ClassSelect classes={classes} defaultValue={child.class_id} />
        </div>
        <label className="flex items-center gap-2 py-2 text-sm">
          <input type="checkbox" name="parental_consent" defaultChecked={child.parental_consent} className="h-5 w-5" />
          부모님 동의 받음
        </label>
        <div className="flex gap-2">
          <SubmitButton>저장</SubmitButton>
          <button type="button" onClick={() => setEditing(false)} className="rounded-lg border border-stone-300 px-3 py-2 text-sm">닫기</button>
        </div>
      </form>
      <FormMessage state={state} />
      <form
        action={delAction}
        className="mt-3 border-t border-stone-100 pt-3"
        onSubmit={(e) => {
          if (!confirm(`${child.name} 어린이를 지울까요?\n통과 기록, 달란트, 남아 있는 녹음이 모두 함께 지워지고 되돌릴 수 없습니다.`)) e.preventDefault();
        }}
      >
        <input type="hidden" name="id" value={child.id} />
        <SubmitButton variant="danger" pendingText="지우는 중…">아이 삭제 (기록 모두 삭제)</SubmitButton>
      </form>
      <FormMessage state={delState} />
    </li>
  );
}
