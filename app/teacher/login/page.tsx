import { redirect } from "next/navigation";
import { getTeacher } from "@/lib/auth/teacher";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "선생님 로그인 · 말씀 암송" };

export default async function TeacherLoginPage() {
  if (await getTeacher()) redirect("/teacher");
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-6">
      <p className="mb-1 text-center text-sm text-stone-500">원내중앙교회 주일학교 말씀 암송</p>
      <h1 className="mb-6 text-center text-2xl font-bold">선생님 로그인</h1>
      <div className="rounded-2xl bg-white p-6 shadow-sm">
        <LoginForm />
      </div>
      <p className="mt-4 text-center text-xs text-stone-500">선생님 계정은 관리자가 초대해서 만듭니다.</p>
    </main>
  );
}
