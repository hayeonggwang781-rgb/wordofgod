"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireTeacherAction } from "@/lib/auth/teacher";
import { friendlyDbError } from "@/lib/db-errors";
import { isBibleBook } from "@/lib/bible-books";
import { weekStartOfDate } from "@/lib/week";
import type { ActionResult } from "@/lib/types";

const optionalInt = z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number().int().positive().nullable());

const verseSchema = z
  .object({
    // 본문은 고치지 않는다. 줄바꿈 문자(CRLF)만 통일하고, 비어 있는지만 확인한다.
    body: z
      .string()
      .transform((s) => s.replace(/\r\n?/g, "\n"))
      .refine((s) => s.trim().length > 0, "본문을 입력해 주세요.")
      .refine((s) => s.length <= 2000, "본문이 너무 깁니다(2000자까지)."),
    book: z.string().refine(isBibleBook, "성경 책 이름을 목록에서 골라 주세요."),
    chapter: z.coerce.number().int().min(1, "장을 확인해 주세요.").max(150),
    verse_start: z.coerce.number().int().min(1, "절을 확인해 주세요.").max(200),
    verse_end: optionalInt,
    translation: z.string().trim().min(1, "번역본 이름을 적어 주세요.").max(40),
    source_label: z.string().trim().min(1, "출처 표시를 적어 주세요.").max(80),
    required_reads: z.coerce.number().int().min(1, "읽는 횟수는 1~20번 사이로 적어 주세요.").max(20, "읽는 횟수는 1~20번 사이로 적어 주세요."),
    talent: z.coerce.number().int().min(0, "달란트는 0 이상이어야 합니다.").max(1000),
    threshold_percent: z.preprocess(
      (v) => (v === "" || v == null ? null : Number(v)),
      z.number().min(50, "통과 기준은 50~100% 사이로 적어 주세요.").max(100, "통과 기준은 50~100% 사이로 적어 주세요.").nullable(),
    ),
    publish_date: z.string().min(1, "공개 주간을 골라 주세요."),
  })
  .refine((v) => v.verse_end == null || v.verse_end > v.verse_start, {
    message: "끝 절은 시작 절보다 커야 합니다.",
    path: ["verse_end"],
  });

function toRow(formData: FormData) {
  const parsed = verseSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message } as const;
  const v = parsed.data;
  let week: string;
  try {
    week = weekStartOfDate(v.publish_date);
  } catch {
    return { error: "공개 주간 날짜를 확인해 주세요." } as const;
  }
  return {
    row: {
      body: v.body,
      book: v.book,
      chapter: v.chapter,
      verse_start: v.verse_start,
      verse_end: v.verse_end,
      translation: v.translation,
      source_label: v.source_label,
      talent: v.talent,
      required_reads: v.required_reads,
      pass_threshold: v.threshold_percent == null ? null : Math.round(v.threshold_percent * 10) / 1000,
      publish_week_start: week,
    },
  } as const;
}

export async function createVerse(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { supabase, userId } = await requireTeacherAction();
  const result = toRow(formData);
  if ("error" in result) return { ok: false, message: result.error! };

  const { error } = await supabase.from("verses").insert({ ...result.row, created_by: userId });
  if (error) return { ok: false, message: friendlyDbError(error) };
  revalidatePath("/teacher", "layout");
  redirect("/teacher/verses?saved=1");
}

export async function updateVerse(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { supabase } = await requireTeacherAction();
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { ok: false, message: "잘못된 요청입니다." };
  const result = toRow(formData);
  if ("error" in result) return { ok: false, message: result.error! };

  const { error } = await supabase.from("verses").update(result.row).eq("id", id.data);
  if (error) return { ok: false, message: friendlyDbError(error) };
  revalidatePath("/teacher", "layout");
  return { ok: true, message: "저장했습니다." };
}

/**
 * 말씀 삭제: 이미 통과한 아이가 있으면 지우지 않는다.
 * (지우면 그 말씀의 통과 기록과 달란트가 함께 사라지기 때문)
 */
export async function deleteVerse(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { supabase } = await requireTeacherAction();
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { ok: false, message: "잘못된 요청입니다." };

  const { count, error: countError } = await supabase
    .from("passes")
    .select("id", { count: "exact", head: true })
    .eq("verse_id", id.data);
  if (countError) return { ok: false, message: friendlyDbError(countError) };
  if ((count ?? 0) > 0) {
    return { ok: false, message: "이미 읽은 아이가 있어 지울 수 없습니다. 읽은 기록과 달란트를 지키기 위해서입니다." };
  }

  const { error } = await supabase.from("verses").delete().eq("id", id.data);
  if (error) return { ok: false, message: friendlyDbError(error) };
  revalidatePath("/teacher", "layout");
  redirect("/teacher/verses?deleted=1");
}
