"use client";

import { useActionState } from "react";
import { saveSettings } from "./actions";
import { FormMessage, SubmitButton, inputClass, labelClass } from "@/components/teacher/ui";
import type { AppSettingsRow } from "@/lib/types";

function Toggle({ name, label, defaultChecked, help }: { name: string; label: string; defaultChecked: boolean; help?: string }) {
  return (
    <label className="flex items-start gap-3">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="mt-1 h-5 w-5" />
      <span>
        <span className="font-medium">{label}</span>
        {help && <span className="block text-xs text-stone-500">{help}</span>}
      </span>
    </label>
  );
}

export function SettingsForm({ s }: { s: AppSettingsRow }) {
  const [state, action] = useActionState(saveSettings, null);
  return (
    <form action={action} className="space-y-6">
      <section className="space-y-4 rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="font-semibold">읽기 확인</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={labelClass} htmlFor="t">읽기 인정 기준 (%)</label>
            <input id="t" name="default_threshold_percent" type="number" step={0.1} min={50} max={100} defaultValue={Math.round(s.default_threshold * 1000) / 10} className={inputClass} />
            <p className="mt-1 text-xs text-stone-500">아이가 읽은 소리를 음성 인식으로 말씀과 비교해, 이 기준을 넘으면 한 번 읽은 것으로 셉니다. 말씀마다 따로 정한 기준이 있으면 그것이 먼저입니다.</p>
          </div>
          <div>
            <label className={labelClass} htmlFor="cap">아이당 하루 도전 상한</label>
            <input id="cap" name="daily_attempt_cap" type="number" min={1} max={1000} defaultValue={s.daily_attempt_cap} className={inputClass} />
            <p className="mt-1 text-xs text-stone-500">재도전 횟수 제한은 없지만, 장난·비용 폭주를 막는 안전장치입니다.</p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={labelClass} htmlFor="base">제한 시간: 기본 (초)</label>
            <input id="base" name="time_limit_base_sec" type="number" min={0} max={300} defaultValue={s.time_limit_base_sec} className={inputClass} />
          </div>
          <div>
            <label className={labelClass} htmlFor="per">제한 시간: 글자당 (초)</label>
            <input id="per" name="time_limit_per_char_sec" type="number" step={0.05} min={0.1} max={5} defaultValue={s.time_limit_per_char_sec} className={inputClass} />
          </div>
        </div>
        <p className="text-xs text-stone-500">예: 60글자 말씀 → {Math.max(15, Math.ceil(s.time_limit_base_sec + s.time_limit_per_char_sec * 60))}초 (최소 15초, 최대 300초)</p>
      </section>

      <section className="space-y-4 rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="font-semibold">카메라 (가면을 쓴 모습 영상)</h2>
        <Toggle
          name="camera_check_enabled"
          label="읽는 동안 카메라 사용"
          defaultChecked={s.camera_check_enabled}
          help="읽기 방식에서는 눈 감기 확인을 하지 않습니다. 아래 영상 저장을 쓰려면 켜 두세요. 아이 화면에는 캐릭터 가면이 덮여 눈만 보입니다. 카메라를 허용하지 않은 아이도 읽기는 할 수 있습니다(영상만 남지 않습니다)."
        />
        <Toggle
          name="camera_video_enabled"
          label="가면을 쓴 모습을 영상으로 저장 (선생님 확인용)"
          defaultChecked={s.camera_video_enabled}
          help="위 설정이 켜져 있을 때만 동작합니다. 읽은 것으로 확인된 녹음에 한해, 캐릭터 가면이 덮인 영상(눈만 보임)을 녹음과 함께 2주 동안 보관합니다. 얼굴 원본은 저장·전송하지 않습니다. 켜기 전에 부모님께 알리고 동의를 받으세요."
        />
      </section>

      <section className="space-y-4 rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="font-semibold">보너스 달란트</h2>
        {([
          ["review", "복습 달란트", "지난 주 말씀을 다시 읽으면 (말씀마다 일주일에 1번)", s.review_bonus_enabled, s.review_bonus_amount],
          ["reference", "장·절 맞히기 보너스", "읽기 확인 직후 책·장·절을 맞히면 (말씀마다 1번)", s.reference_bonus_enabled, s.reference_bonus_amount],
          ["presentation", "주일 발표 보너스", "선생님이 '달란트' 화면에서 직접 줍니다 (말씀마다 1번)", s.presentation_bonus_enabled, s.presentation_bonus_amount],
        ] as const).map(([key, label, help, on, amount]) => (
          <div key={key} className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-3 last:border-0">
            <Toggle name={`${key}_bonus_enabled`} label={label} defaultChecked={on} help={help} />
            <label className="flex items-center gap-2 text-sm">
              <input name={`${key}_bonus_amount`} type="number" min={0} max={1000} defaultValue={amount} className={`${inputClass} w-24`} />
              달란트
            </label>
          </div>
        ))}
      </section>

      <div className="flex items-center gap-3">
        <SubmitButton>설정 저장</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
