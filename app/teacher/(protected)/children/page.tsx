import Link from "next/link";
import { requireTeacherPage } from "@/lib/auth/teacher";
import { formatKstDate } from "@/lib/week";
import type { ChildRow, ClassRow } from "@/lib/types";
import { ChildRowForm, NewChildForm } from "./ChildForms";

export const metadata = { title: "아이 등록 · 말씀 암송" };

export default async function ChildrenPage() {
  const { supabase } = await requireTeacherPage();
  const [{ data: classData }, { data: childData }] = await Promise.all([
    supabase.from("classes").select("*").order("sort_order").order("name"),
    supabase.from("children").select("*").order("name"),
  ]);
  const classes = (classData ?? []) as ClassRow[];
  const children = (childData ?? []) as ChildRow[];

  if (!classes.length) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-bold">아이 등록</h1>
        <p className="rounded-xl bg-white p-4 text-sm">
          먼저 <Link href="/teacher/classes" className="font-semibold text-amber-700 underline">반을 추가</Link>해 주세요.
        </p>
      </div>
    );
  }

  const noConsent = children.filter((c) => !c.parental_consent).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-xl font-bold">아이 등록</h1>
        <p className="text-sm text-stone-600">
          전체 {children.length}명{noConsent > 0 && <span className="text-red-700"> · 동의 없음 {noConsent}명</span>}
        </p>
      </div>
      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <NewChildForm classes={classes} />
        <p className="mt-3 text-xs text-stone-500">
          수집하는 정보는 이름과 반뿐입니다. &quot;부모님 동의 받음&quot;은 기록용이며, 체크하지 않은 아이도 테스트할 수 있습니다.
        </p>
      </section>
      {classes.map((cls) => {
        const list = children.filter((c) => c.class_id === cls.id);
        return (
          <section key={cls.id}>
            <h2 className="mb-2 font-semibold">{cls.name} <span className="text-sm font-normal text-stone-500">{list.length}명</span></h2>
            <ul className="space-y-2">
              {list.map((child) => (
                <ChildRowForm
                  key={child.id}
                  child={child}
                  classes={classes}
                  consentDate={child.consent_marked_at ? formatKstDate(child.consent_marked_at) : null}
                />
              ))}
              {!list.length && <li className="text-sm text-stone-400">등록된 아이가 없습니다.</li>}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
