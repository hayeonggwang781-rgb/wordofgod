-- =============================================================
-- 컨셉 변경(2026-12-12): 외워서 말하기 → 말씀을 보고 소리 내어 읽기
--  * 선생님이 말씀마다 "몇 번 읽기"(required_reads)를 정한다
--  * 음성 인식으로 확인된 읽기 1번 = passes 1행 (녹음은 지금처럼 14일 보관)
--  * 정한 횟수를 채우면 말씀 달란트를 한 번 준다
-- =============================================================

alter table public.verses
  add column if not exists required_reads int not null default 3
  check (required_reads between 1 and 20);

create or replace function public.record_grade(
  p_attempt_id     uuid,
  p_score          numeric,
  p_passed         boolean,
  p_recording_path text,
  p_received_at    timestamptz  -- 서버가 녹음을 받은 시각(음성 인식 지연과 무관하게 마감 판정)
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempt   public.attempts%rowtype;
  v_verse     public.verses%rowtype;
  v_settings  public.app_settings%rowtype;
  v_now       timestamptz := now();
  v_week      date := public.kst_week_start(now());
  v_kind      text;
  v_pass_id   uuid;
  v_count     int;
  v_last_pass timestamptz;
  v_talents   jsonb := '[]'::jsonb;
  v_inserted  int;
  v_reads     int;
  v_guess_pending boolean := false;
begin
  if p_score is null or p_score < 0 or p_score > 1 then
    raise exception 'invalid score';
  end if;

  select * into v_attempt from public.attempts where id = p_attempt_id for update;
  if not found then
    raise exception 'attempt_not_found';
  end if;
  if v_attempt.status <> 'started' then
    raise exception 'attempt_already_closed';
  end if;
  if p_received_at is null or p_received_at > v_now then
    raise exception 'invalid_received_at';
  end if;
  if p_received_at > v_attempt.deadline_at then
    update public.attempts set status = 'expired' where id = p_attempt_id;
    return jsonb_build_object('passed', false, 'expired', true);
  end if;

  update public.attempts
     set status = 'graded', submitted_at = p_received_at, score = p_score, passed = p_passed
   where id = p_attempt_id;

  if not p_passed then
    return jsonb_build_object('passed', false, 'expired', false);
  end if;

  if p_recording_path is null or length(p_recording_path) = 0 then
    raise exception 'recording_path_required_for_pass';
  end if;

  select * into v_verse from public.verses where id = v_attempt.verse_id;
  select * into v_settings from public.app_settings where id = 1;

  -- 같은 아이·말씀에 대한 동시 채점을 줄 세운다
  perform pg_advisory_xact_lock(hashtextextended(v_attempt.child_id::text || v_attempt.verse_id::text, 0));

  if exists (
    select 1 from public.passes
     where child_id = v_attempt.child_id and verse_id = v_attempt.verse_id
       and kind = 'first' and revoked_at is null
  ) then
    v_kind := 'review';
  else
    v_kind := 'first';
  end if;

  -- 도전 횟수: 직전 (취소되지 않은) 통과 이후의 채점된 도전 수
  select max(passed_at) into v_last_pass
    from public.passes
   where child_id = v_attempt.child_id and verse_id = v_attempt.verse_id and revoked_at is null;

  select count(*) into v_count
    from public.attempts
   where child_id = v_attempt.child_id and verse_id = v_attempt.verse_id
     and status = 'graded'
     and (v_last_pass is null or started_at > v_last_pass);

  insert into public.passes (child_id, verse_id, attempt_id, kind, score, attempt_count,
                             passed_at, recording_path, recording_expires_at)
  values (v_attempt.child_id, v_attempt.verse_id, p_attempt_id, v_kind, p_score, greatest(v_count, 1),
          v_now, p_recording_path, v_now + interval '14 days')
  returning id into v_pass_id;

  -- 읽은 횟수(취소되지 않은 통과 수). 선생님이 정한 횟수를 채우면 말씀 달란트를 한 번 준다.
  select count(*) into v_reads
    from public.passes
   where child_id = v_attempt.child_id and verse_id = v_attempt.verse_id and revoked_at is null;

  if v_reads >= v_verse.required_reads and v_verse.talent > 0 then
    insert into public.talent_ledger (child_id, amount, reason, pass_id, verse_id, week_start)
    values (v_attempt.child_id, v_verse.talent, 'verse', v_pass_id, v_verse.id, v_week)
    on conflict (child_id, verse_id) where reason = 'verse' and revoked_at is null
    do nothing;
    get diagnostics v_inserted = row_count;
    if v_inserted > 0 then
      v_talents := v_talents || jsonb_build_array(jsonb_build_object('reason', 'verse', 'amount', v_verse.talent));
    end if;
  end if;

  if v_kind = 'review' then
    -- 복습 달란트: 지난 주(공개 주간이 끝난) 말씀을 다시 통과했을 때, 말씀마다 주 1회
    if v_settings.review_bonus_enabled
       and v_settings.review_bonus_amount > 0
       and v_verse.publish_week_start < v_week then
      insert into public.talent_ledger (child_id, amount, reason, pass_id, verse_id, week_start)
      values (v_attempt.child_id, v_settings.review_bonus_amount, 'review', v_pass_id, v_verse.id, v_week)
      on conflict (child_id, verse_id, week_start) where reason = 'review' and revoked_at is null
      do nothing;
      get diagnostics v_inserted = row_count;
      if v_inserted > 0 then
        v_talents := v_talents || jsonb_build_array(
          jsonb_build_object('reason', 'review', 'amount', v_settings.review_bonus_amount));
      end if;
    end if;
  end if;

  -- 장·절 맞히기: 보너스가 켜져 있고 아직 이 말씀으로 보너스를 받지 않았다면, 장·절 공개 전에 맞히기 단계
  if v_settings.reference_bonus_enabled and not exists (
    select 1 from public.talent_ledger
     where child_id = v_attempt.child_id and verse_id = v_verse.id
       and reason = 'reference_bonus' and revoked_at is null
  ) then
    v_guess_pending := true;
  end if;

  return jsonb_build_object(
    'passed', true,
    'expired', false,
    'pass_id', v_pass_id,
    'kind', v_kind,
    'talents', v_talents,
    'read_count', v_reads,
    'required_reads', v_verse.required_reads,
    'reference_guess_pending', v_guess_pending,
    -- 맞히기 단계가 남아 있으면 장·절을 아직 알려 주지 않는다
    'reference_label', case when v_guess_pending then null else v_verse.reference_label end
  );
end;
$$;
