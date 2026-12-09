import { getTeacher } from "@/lib/auth/teacher";
import { loadTalentBreakdown } from "@/lib/teacher/queries";
import { currentWeekStart } from "@/lib/week";

export const dynamic = "force-dynamic";

/** 엑셀에서 수식으로 해석되지 않게(CSV 주입 방지) 하고, 쉼표·따옴표를 감싼다 */
function cell(v: string | number): string {
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET() {
  const teacher = await getTeacher();
  if (!teacher) return new Response("선생님 로그인이 필요합니다.", { status: 401 });

  const rows = await loadTalentBreakdown(teacher.supabase);
  const header = ["반", "이름", "말씀 통과", "복습", "장·절 맞히기", "주일 발표", "합계"];
  const lines = [header, ...rows.map((r) => [r.class_name, r.name, r.verse, r.review, r.reference_bonus, r.presentation_bonus, r.total])]
    .map((line) => line.map(cell).join(","));
  // 엑셀이 한글을 깨뜨리지 않도록 UTF-8 BOM
  const body = "﻿" + lines.join("\r\n") + "\r\n";
  const filename = encodeURIComponent(`달란트_${currentWeekStart()}.csv`);
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="talents.csv"; filename*=UTF-8''${filename}`,
      "Cache-Control": "no-store",
    },
  });
}
