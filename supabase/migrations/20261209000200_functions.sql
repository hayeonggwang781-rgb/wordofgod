-- =============================================================
-- 서버 전용 함수
-- 아이 API는 서버(service role)에서만 이 함수들을 부른다.
-- anon / authenticated 에게는 실행 권한을 주지 않는다(맨 아래 grant 참고).
-- =============================================================

-- 한국 시간 기준 그 주의 주일 날짜
create or replace function public.kst_week_start(ts timestamptz)
returns date
language sql
stable
set search_path = ''
as $$
  select ((ts at time zone 'Asia/Seoul')::date
          - extract(dow from (ts at time zone 'Asia/Seoul'))::int)::date;
$$;

-- 선생님 여부 (RLS 정책에서 사용)
create or replace function public.is_teacher()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.teachers t where t.user_id = (select auth.uid())
  );
$$;

-- -------------------------------------------------------------
-- 요청 횟수 제한: 창(window) 안에서 key 의 횟수를 1 올리고, 허용되면 true
-- -------------------------------------------------------------
create or replace function public.hit_rate_limit(p_key text, p_window_seconds int, p_max int)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_window timestamptz;
  v_count  int;
begin
  if p_window_seconds <= 0 or p_max <= 0 then
    raise exception 'invalid rate limit arguments';
  end if;
  v_window := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);

  insert into public.rate_limits as r (key, window_start, count)
  values (p_key, v_window, 1)
  on conflict (key, window_start) do update set count = r.count + 1
  returning r.count into v_count;

  return v_count <= p_max;
end;
$$;

-- -------------------------------------------------------------
-- 채점 결과 기록 (트랜잭션 하나로 처리)
--  * 마감 지난 도전, 이미 채점된 도전은 거부
--  * 통과면 passes 1행 + 해당 달란트 장부 기록
--  * 같은 말씀 기본 달란트는 유니크 인덱스로 한 번만
-- 반환: {"passed":bool, "pass_id":uuid|null, "kind":text|null,
--        "talents":[{"reason":text,"amount":int}], "reference_label":text|null,
--        "reference_guess_pending":bool}
-- -------------------------------------------------------------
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

  if v_kind = 'first' then
    if v_verse.talent > 0 then
      insert into public.talent_ledger (child_id, amount, reason, pass_id, verse_id, week_start)
      values (v_attempt.child_id, v_verse.talent, 'verse', v_pass_id, v_verse.id, v_week);
      v_talents := v_talents || jsonb_build_array(jsonb_build_object('reason', 'verse', 'amount', v_verse.talent));
    end if;
  else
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
    'reference_guess_pending', v_guess_pending,
    -- 맞히기 단계가 남아 있으면 장·절을 아직 알려 주지 않는다
    'reference_label', case when v_guess_pending then null else v_verse.reference_label end
  );
end;
$$;

-- -------------------------------------------------------------
-- 장·절 맞히기 (통과 1건당 1번만)
-- 반환: {"correct":bool, "reference_label":text, "talents":[...]}
-- -------------------------------------------------------------
create or replace function public.guess_reference(
  p_pass_id  uuid,
  p_child_id uuid,
  p_book     text,
  p_chapter  int,
  p_verse    int
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pass     public.passes%rowtype;
  v_verse    public.verses%rowtype;
  v_settings public.app_settings%rowtype;
  v_correct  boolean;
  v_talents  jsonb := '[]'::jsonb;
  v_inserted int;
begin
  select * into v_pass from public.passes where id = p_pass_id for update;
  if not found or v_pass.child_id <> p_child_id then
    raise exception 'pass_not_found';
  end if;
  if v_pass.revoked_at is not null then
    raise exception 'pass_revoked';
  end if;
  if v_pass.reference_guessed_at is not null then
    raise exception 'already_guessed';
  end if;

  select * into v_verse from public.verses where id = v_pass.verse_id;
  select * into v_settings from public.app_settings where id = 1;

  v_correct := btrim(coalesce(p_book, '')) = v_verse.book
           and p_chapter = v_verse.chapter
           and p_verse between v_verse.verse_start and coalesce(v_verse.verse_end, v_verse.verse_start);

  update public.passes
     set reference_guessed_at = now(), reference_guess_correct = v_correct
   where id = p_pass_id;

  if v_correct and v_settings.reference_bonus_enabled and v_settings.reference_bonus_amount > 0 then
    insert into public.talent_ledger (child_id, amount, reason, pass_id, verse_id, week_start)
    values (v_pass.child_id, v_settings.reference_bonus_amount, 'reference_bonus', v_pass.id, v_verse.id,
            public.kst_week_start(now()))
    on conflict (child_id, verse_id) where reason = 'reference_bonus' and revoked_at is null
    do nothing;
    get diagnostics v_inserted = row_count;
    if v_inserted > 0 then
      v_talents := jsonb_build_array(
        jsonb_build_object('reason', 'reference_bonus', 'amount', v_settings.reference_bonus_amount));
    end if;
  end if;

  return jsonb_build_object('correct', v_correct, 'reference_label', v_verse.reference_label, 'talents', v_talents);
end;
$$;

-- -------------------------------------------------------------
-- 통과 취소: 통과 표시 + 그 통과로 받은 달란트(기본·복습·장절 보너스) 취소
-- 녹음 파일 삭제는 서버가 Storage API로 먼저 처리한 뒤 이 함수를 부른다.
-- -------------------------------------------------------------
create or replace function public.revoke_pass(p_pass_id uuid, p_teacher_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_reason is null or length(btrim(p_reason)) = 0 then
    raise exception 'reason_required';
  end if;
  if not exists (select 1 from public.teachers where user_id = p_teacher_id) then
    raise exception 'not_teacher';
  end if;

  update public.passes
     set revoked_at = now(), revoked_by = p_teacher_id, revoke_reason = btrim(p_reason),
         recording_path = null,
         recording_deleted_at = coalesce(recording_deleted_at, now())
   where id = p_pass_id and revoked_at is null;
  if not found then
    raise exception 'pass_not_found_or_already_revoked';
  end if;

  update public.talent_ledger set revoked_at = now()
   where pass_id = p_pass_id and revoked_at is null;
end;
$$;

-- -------------------------------------------------------------
-- 아이별 달란트 합계 (RLS가 그대로 적용되도록 security_invoker)
-- -------------------------------------------------------------
create view public.child_talent_totals
with (security_invoker = true)
as
select c.id as child_id,
       c.name,
       c.class_id,
       coalesce(sum(l.amount) filter (where l.revoked_at is null), 0)::int as total
  from public.children c
  left join public.talent_ledger l on l.child_id = c.id
 group by c.id, c.name, c.class_id;

-- -------------------------------------------------------------
-- 실행 권한: 서버 전용 함수는 service_role 만
-- -------------------------------------------------------------
revoke all on function public.hit_rate_limit(text, int, int) from public, anon, authenticated;
revoke all on function public.record_grade(uuid, numeric, boolean, text, timestamptz) from public, anon, authenticated;
revoke all on function public.guess_reference(uuid, uuid, text, int, int) from public, anon, authenticated;
revoke all on function public.revoke_pass(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.hit_rate_limit(text, int, int) to service_role;
grant execute on function public.record_grade(uuid, numeric, boolean, text, timestamptz) to service_role;
grant execute on function public.guess_reference(uuid, uuid, text, int, int) to service_role;
grant execute on function public.revoke_pass(uuid, uuid, text) to service_role;

-- is_teacher 는 RLS 정책 평가에 필요하므로 authenticated 에게만 허용
revoke all on function public.is_teacher() from public, anon;
grant execute on function public.is_teacher() to authenticated, service_role;
