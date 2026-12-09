"use client";

import { useActionState } from "react";
import { signIn } from "./actions";
import { FormMessage, SubmitButton, inputClass, labelClass } from "@/components/teacher/ui";

export function LoginForm() {
  const [state, action] = useActionState(signIn, null);
  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="email" className={labelClass}>이메일</label>
        <input id="email" name="email" type="email" autoComplete="username" required className={inputClass} />
      </div>
      <div>
        <label htmlFor="password" className={labelClass}>비밀번호</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required className={inputClass} />
      </div>
      <SubmitButton pendingText="확인 중…" className="w-full">로그인</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
