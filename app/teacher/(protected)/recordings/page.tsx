import { requireTeacherPage } from "@/lib/auth/teacher";
import { daysLeft, daysLeftLabel } from "@/lib/recordings/retention";
import { one, percent } from "@/lib/teacher/queries";
import { formatKstDateTime } from "@/lib/week";
import { MaskVideoButton, PlayButton, RecordingTools } from "./PlayButton";
import { RevokeButton } from "../passes/RevokeButton";

export const metadata = { title: "녹음 듣기 · 말씀 암송" };

// 요구사항 문구 그대로. 녹음 목록 위에 항상 보인다.
const RETENTION_NOTICE =
  "녹음은 통과한 날부터 2주 뒤 자동으로 삭제됩니다. 확인이 필요한 녹음은 그 전에 들어 주세요. 통과 기록과 달란트는 그대로 남습니다.";

type Row = {
  id: string;
  kind: "first" | "review";
  score: number;
  passed_at: string;
  recording_expires_at: string;
  has_video: boolean;
  children: { name: string; classes: { name: string } | null } | null;
  verses: { reference_label: string } | null;
};

export default async function RecordingsPage() {
  const { supabase } = await requireTeacherPage();
  const { data } = await supabase
    .from("passes")
    .select("id, kind, score, passed_at, recording_expires_at, has_video, children(name, classes(name)), verses(reference_label)")
    .not("recording_path", "is", null)
    .is("revoked_at", null)
    .order("passed_at", { ascending: false })
    .limit(500);
  const rows = ((data ?? []) as unknown as Row[]).map((r) => {
    const child = one(r.children);
    return { ...r, child, className: one(child?.classes ?? null)?.name ?? "", verse: one(r.verses) };
  });

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">녹음 듣기</h1>
      <p data-testid="retention-notice" className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm leading-relaxed text-amber-900">
        {RETENTION_NOTICE}
      </p>
      <p className="text-sm leading-relaxed text-stone-600">
        내려받은 파일은 자동으로 삭제되지 않습니다. 아이 목소리가 담긴 파일이니 꼭 필요한 때만 받고, 쓰고 난 뒤에는 직접 지워 주세요.
      </p>
      <ul className="space-y-2">
        {rows.map((r) => {
          const left = daysLeft(r.recording_expires_at);
          return (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm">
              <div>
                <p className="font-medium">
                  {r.child?.name} <span className="text-sm font-normal text-stone-500">{r.className}</span>
                </p>
                <p className="text-sm text-stone-600">
                  {r.verse?.reference_label}
                  {r.kind === "review" && <span className="ml-1 rounded bg-sky-100 px-1.5 text-xs text-sky-800">복습</span>}
                  <span className="ml-2">{percent(r.score)}</span>
                </p>
                <p className="text-xs text-stone-500">
                  {formatKstDateTime(r.passed_at)} 통과 ·{" "}
                  <span className={left <= 2 ? "font-semibold text-red-700" : ""}>{daysLeftLabel(left)}</span>
                </p>
              </div>
              {/* 듣고 바로 판단할 수 있게: 재생 옆에 통과 취소, 그 아래에 영상·내려받기·삭제 */}
              <div className="flex flex-col items-end gap-2">
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <PlayButton passId={r.id} />
                  <RevokeButton passId={r.id} label={`${r.child?.name ?? ""} · ${r.verse?.reference_label ?? ""}`} />
                </div>
                <div className="flex flex-wrap items-start justify-end gap-2">
                  {r.has_video && <MaskVideoButton passId={r.id} />}
                  <RecordingTools passId={r.id} label={`${r.child?.name ?? ""} · ${r.verse?.reference_label ?? ""}`} />
                </div>
              </div>
            </li>
          );
        })}
        {!rows.length && <li className="rounded-2xl bg-white p-6 text-center text-stone-500 shadow-sm">보관 중인 녹음이 없습니다.</li>}
      </ul>
    </div>
  );
}
