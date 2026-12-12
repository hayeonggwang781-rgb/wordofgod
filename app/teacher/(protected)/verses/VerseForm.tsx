"use client";

import { useActionState, useState } from "react";
import { createVerse, deleteVerse, updateVerse } from "./actions";
import { FormMessage, SubmitButton, inputClass, labelClass } from "@/components/teacher/ui";
import { NEW_TESTAMENT, OLD_TESTAMENT } from "@/lib/bible-books";
import { formatWeekRange, weekStartOfDate } from "@/lib/week";
import type { VerseRow } from "@/lib/types";

type Props = {
  verse?: VerseRow;
  defaultWeek: string;
  defaultThresholdPercent: number;
  passCount?: number;
};

export function VerseForm({ verse, defaultWeek, defaultThresholdPercent, passCount = 0 }: Props) {
  const [state, action] = useActionState(verse ? updateVerse : createVerse, null);
  const [delState, delAction] = useActionState(deleteVerse, null);
  const [date, setDate] = useState(verse?.publish_week_start ?? defaultWeek);
  const [body, setBody] = useState(verse?.body ?? "");

  let weekLabel = "";
  try {
    weekLabel = date ? formatWeekRange(weekStartOfDate(date)) : "";
  } catch {
    weekLabel = "";
  }
  const letterCount = body.replace(/[^\p{Script=Hangul}\p{L}\p{N}]/gu, "").length;

  return (
    <div className="space-y-4">
      <form action={action} className="space-y-4 rounded-2xl bg-white p-4 shadow-sm">
        {verse && <input type="hidden" name="id" value={verse.id} />}

        <div>
          <label htmlFor="body" className={labelClass}>본문 (성경에 있는 그대로, 한 글자도 고치지 않고)</label>
          <textarea
            id="body"
            name="body"
            required
            rows={5}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className={`${inputClass} leading-relaxed`}
          />
          <p className="mt-1 text-xs text-stone-500">글자 수(띄어쓰기·문장부호 제외): {letterCount}자</p>
          {verse && passCount > 0 && (
            <p className="mt-1 text-xs text-amber-700">
              이미 {passCount}번 읽은 기록이 있는 말씀입니다. 오타를 고칠 때만 본문을 바꿔 주세요.
            </p>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-4">
          <div className="sm:col-span-2">
            <label className={labelClass} htmlFor="book">책</label>
            <select id="book" name="book" required defaultValue={verse?.book ?? ""} className={inputClass}>
              <option value="" disabled>책 고르기</option>
              <optgroup label="구약">{OLD_TESTAMENT.map((b) => <option key={b}>{b}</option>)}</optgroup>
              <optgroup label="신약">{NEW_TESTAMENT.map((b) => <option key={b}>{b}</option>)}</optgroup>
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="chapter">장</label>
            <input id="chapter" name="chapter" type="number" min={1} required defaultValue={verse?.chapter} className={inputClass} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={labelClass} htmlFor="verse_start">절</label>
              <input id="verse_start" name="verse_start" type="number" min={1} required defaultValue={verse?.verse_start} className={inputClass} />
            </div>
            <div>
              <label className={labelClass} htmlFor="verse_end">끝 절</label>
              <input id="verse_end" name="verse_end" type="number" min={1} placeholder="한 절이면 비움" defaultValue={verse?.verse_end ?? ""} className={inputClass} />
            </div>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={labelClass} htmlFor="translation">번역본 이름</label>
            <input id="translation" name="translation" required defaultValue={verse?.translation ?? "개역한글"} className={inputClass} />
          </div>
          <div>
            <label className={labelClass} htmlFor="source_label">출처 표시 (말씀 화면 아래)</label>
            <input id="source_label" name="source_label" required defaultValue={verse?.source_label ?? "성경전서 개역한글판, 대한성서공회"} className={inputClass} />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-4">
          <div>
            <label className={labelClass} htmlFor="required_reads">읽어야 하는 횟수</label>
            <input id="required_reads" name="required_reads" type="number" min={1} max={20} required defaultValue={verse?.required_reads ?? 3} className={inputClass} />
            <p className="mt-1 text-xs text-stone-500">주일 전까지 소리 내어 읽을 횟수 (보통 3~5번)</p>
          </div>
          <div>
            <label className={labelClass} htmlFor="talent">다 읽으면 받는 달란트</label>
            <input id="talent" name="talent" type="number" min={0} required defaultValue={verse?.talent ?? 1} className={inputClass} />
          </div>
          <div>
            <label className={labelClass} htmlFor="threshold_percent">읽기 인정 기준 (%)</label>
            <input
              id="threshold_percent"
              name="threshold_percent"
              type="number"
              min={50}
              max={100}
              step={0.1}
              placeholder={`비우면 전체 기준 ${defaultThresholdPercent}%`}
              defaultValue={verse?.pass_threshold != null ? Math.round(verse.pass_threshold * 1000) / 10 : ""}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="publish_date">공개 주간</label>
            <input id="publish_date" name="publish_date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
            <p className="mt-1 text-xs text-stone-500">{weekLabel && `${weekLabel} (고른 날짜가 속한 주)`}</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <SubmitButton>{verse ? "저장" : "말씀 등록"}</SubmitButton>
          <FormMessage state={state} />
        </div>
      </form>

      {verse && (
        <form
          action={delAction}
          className="rounded-2xl bg-white p-4 shadow-sm"
          onSubmit={(e) => {
            if (!confirm("이 말씀을 지울까요?")) e.preventDefault();
          }}
        >
          <input type="hidden" name="id" value={verse.id} />
          <SubmitButton variant="danger" pendingText="지우는 중…">말씀 삭제</SubmitButton>
          <p className="mt-2 text-xs text-stone-500">읽은 기록이 있는 말씀은 지울 수 없습니다.</p>
          <FormMessage state={delState} />
        </form>
      )}
    </div>
  );
}
