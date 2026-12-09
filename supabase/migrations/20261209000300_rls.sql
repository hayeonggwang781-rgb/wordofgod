-- =============================================================
-- RLS: 모든 테이블에 켠다
--  * anon(로그인 안 한 브라우저): 정책 없음 = 전부 거부. 아이 화면은 서버 API만 쓴다.
--  * authenticated: is_teacher() 일 때만 허용
--  * service_role: RLS를 우회하므로 서버 코드(server-only)에서만 사용
-- =============================================================

alter table public.teachers      enable row level security;
alter table public.classes       enable row level security;
alter table public.children      enable row level security;
alter table public.verses        enable row level security;
alter table public.app_settings  enable row level security;
alter table public.attempts      enable row level security;
alter table public.passes        enable row level security;
alter table public.talent_ledger enable row level security;
alter table public.rate_limits   enable row level security;
alter table public.cron_runs     enable row level security;

-- 이중 안전장치: anon 에게서 테이블 권한 자체를 거둔다
revoke all on public.teachers, public.classes, public.children, public.verses, public.app_settings,
              public.attempts, public.passes, public.talent_ledger, public.rate_limits, public.cron_runs,
              public.child_talent_totals
  from anon;
-- 요청 제한·예약 작업 기록은 선생님도 직접 쓰지 않는다
revoke all on public.rate_limits from authenticated;

-- ---------- teachers: 본인 행만 읽기 (추가는 대시보드 SQL로만) ----------
create policy teachers_select_self on public.teachers
  for select to authenticated
  using (user_id = (select auth.uid()));

-- ---------- classes / children / verses: 선생님 전체 관리 ----------
create policy classes_teacher_all on public.classes
  for all to authenticated
  using ((select public.is_teacher()))
  with check ((select public.is_teacher()));

create policy children_teacher_all on public.children
  for all to authenticated
  using ((select public.is_teacher()))
  with check ((select public.is_teacher()));

create policy verses_teacher_all on public.verses
  for all to authenticated
  using ((select public.is_teacher()))
  with check ((select public.is_teacher()));

-- ---------- app_settings: 읽기·수정만 (행 추가·삭제 불가) ----------
create policy settings_teacher_select on public.app_settings
  for select to authenticated
  using ((select public.is_teacher()));
create policy settings_teacher_update on public.app_settings
  for update to authenticated
  using ((select public.is_teacher()))
  with check ((select public.is_teacher()));

-- ---------- attempts / passes: 읽기만 (기록·취소는 서버 함수로) ----------
create policy attempts_teacher_select on public.attempts
  for select to authenticated
  using ((select public.is_teacher()));

create policy passes_teacher_select on public.passes
  for select to authenticated
  using ((select public.is_teacher()));

-- ---------- talent_ledger: 읽기 + 주일 발표 보너스 지급만 ----------
create policy ledger_teacher_select on public.talent_ledger
  for select to authenticated
  using ((select public.is_teacher()));

create policy ledger_teacher_insert_presentation on public.talent_ledger
  for insert to authenticated
  with check (
    (select public.is_teacher())
    and reason = 'presentation_bonus'
    and pass_id is null
    and created_by = (select auth.uid())
    and revoked_at is null
  );

-- 발표 보너스 잘못 준 것 되돌리기(취소 표시만)
create policy ledger_teacher_revoke_presentation on public.talent_ledger
  for update to authenticated
  using ((select public.is_teacher()) and reason = 'presentation_bonus')
  with check ((select public.is_teacher()) and reason = 'presentation_bonus');

-- ---------- cron_runs: 선생님 읽기만 ----------
create policy cron_runs_teacher_select on public.cron_runs
  for select to authenticated
  using ((select public.is_teacher()));

-- 열 단위 제한: 선생님 화면에서 talent_ledger 는 revoked_at 만 고칠 수 있다
revoke update on public.talent_ledger from authenticated;
grant update (revoked_at) on public.talent_ledger to authenticated;
-- app_settings 의 id 는 못 고치게
revoke update on public.app_settings from authenticated;
grant update (default_threshold, camera_check_enabled, review_bonus_enabled, review_bonus_amount,
              reference_bonus_enabled, reference_bonus_amount, presentation_bonus_enabled,
              presentation_bonus_amount, time_limit_base_sec, time_limit_per_char_sec, daily_attempt_cap)
  on public.app_settings to authenticated;
-- attempts / passes 는 선생님도 직접 쓰지 못하게 (서버 함수로만)
revoke insert, update, delete on public.attempts, public.passes from authenticated;
revoke insert, update, delete on public.cron_runs from authenticated;
revoke insert, update, delete on public.teachers from authenticated;
