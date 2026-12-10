import { requireTeacherPage } from "@/lib/auth/teacher";
import { TeacherNav } from "@/components/teacher/TeacherNav";
import { signOut } from "../login/actions";

export default async function TeacherLayout({ children }: LayoutProps<"/teacher">) {
  const teacher = await requireTeacherPage();
  return (
    <div className="min-h-screen bg-stone-50">
      <header className="sticky top-0 z-10 border-b border-stone-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-2">
          <TeacherNav />
          <form action={signOut} className="ml-auto flex items-center gap-2 text-sm text-stone-600">
            <span className="hidden text-stone-500 sm:inline">원내중앙교회</span>
            <span>{teacher.displayName} 선생님</span>
            <button type="submit" className="rounded-lg px-2 py-1 hover:bg-stone-100">로그아웃</button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
    </div>
  );
}
