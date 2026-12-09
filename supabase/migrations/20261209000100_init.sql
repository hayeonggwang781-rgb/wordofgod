-- =============================================================
-- 주일학교 말씀 암송: 기본 테이블
-- 원칙
--  * 수집하는 개인정보: 아이 이름, 반, 통과한 암송의 녹음(14일 보관)뿐
--  * 정답 본문(verses.body)은 선생님이 입력한 그대로 저장하고 가공하지 않는다
--  * 달란트는 장부(talent_ledger)로 기록하고, 취소는 revoked_at 으로 표시한다
-- =============================================================

-- ---------- 선생님 허용 목록 ----------
-- Supabase Auth 사용자 중 이 표에 있는 사람만 선생님으로 인정한다.
create table public.teachers (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (length(btrim(display_name)) > 0),
  created_at   timestamptz not null default now()
);

-- ---------- 반 ----------
create table public.classes (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique check (length(btrim(name)) between 1 and 30),
  sort_order int  not null default 0,
  created_at timestamptz not null default now()
);

-- ---------- 아이 ----------
create table public.children (
  id                uuid primary key default gen_random_uuid(),
  name              text not null check (length(btrim(name)) between 1 and 20),
  class_id          uuid not null references public.classes (id) on delete restrict,
  parental_consent  boolean not null default false,
  consent_marked_at timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  -- 같은 반 안에서는 이름이 겹치지 않아야 반 선택으로 구분할 수 있다
  constraint children_name_class_unique unique (name, class_id),
  constraint children_consent_marked check (parental_consent = false or consent_marked_at is not null)
);
create index children_name_idx on public.children (name);

-- ---------- 말씀 ----------
create table public.verses (
  id                 uuid primary key default gen_random_uuid(),
  body               text not null check (length(btrim(body)) > 0),
  book               text not null check (length(btrim(book)) > 0),
  chapter            int  not null check (chapter > 0),
  verse_start        int  not null check (verse_start > 0),
  verse_end          int  check (verse_end is null or verse_end > verse_start),
  -- 예: "요한복음 3장 16절", "시편 23장 1-2절"
  reference_label    text generated always as (
    book || ' ' || chapter::text || '장 ' || verse_start::text
      || case when verse_end is null then '' else '-' || verse_end::text end
      || '절'
  ) stored,
  translation        text not null default '개역한글' check (length(btrim(translation)) > 0),
  source_label       text not null default '성경전서 개역한글판, 대한성서공회',
  talent             int  not null check (talent >= 0),
  -- null 이면 app_settings.default_threshold 를 쓴다
  pass_threshold     numeric(4,3) check (pass_threshold is null or pass_threshold between 0.500 and 1.000),
  -- 공개 주간의 시작일(주일). 주일 0시 ~ 토요일 밤(한국 시간)이 한 주
  publish_week_start date not null check (extract(dow from publish_week_start) = 0),
  created_by         uuid references public.teachers (user_id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index verses_week_idx on public.verses (publish_week_start);

-- ---------- 설정 (한 줄짜리) ----------
create table public.app_settings (
  id                         int primary key default 1 check (id = 1),
  default_threshold          numeric(4,3) not null default 0.850 check (default_threshold between 0.500 and 1.000),
  camera_check_enabled       boolean not null default false,
  review_bonus_enabled       boolean not null default false,
  review_bonus_amount        int not null default 1 check (review_bonus_amount >= 0),
  reference_bonus_enabled    boolean not null default false,
  reference_bonus_amount     int not null default 1 check (reference_bonus_amount >= 0),
  presentation_bonus_enabled boolean not null default false,
  presentation_bonus_amount  int not null default 1 check (presentation_bonus_amount >= 0),
  time_limit_base_sec        int not null default 10 check (time_limit_base_sec between 0 and 300),
  time_limit_per_char_sec    numeric(4,2) not null default 0.60 check (time_limit_per_char_sec between 0.10 and 5.00),
  -- 재도전 횟수 제한은 없지만, 남용과 비용 폭주를 막는 아이당 하루 상한
  daily_attempt_cap          int not null default 100 check (daily_attempt_cap between 1 and 1000),
  updated_at                 timestamptz not null default now()
);
insert into public.app_settings (id) values (1);

-- ---------- 도전 (테스트 1회 = 1행) ----------
-- 떨어진 도전은 점수만 남기고 녹음과 인식 글자는 남기지 않는다.
create table public.attempts (
  id           uuid primary key default gen_random_uuid(),
  child_id     uuid not null references public.children (id) on delete cascade,
  verse_id     uuid not null references public.verses (id) on delete cascade,
  started_at   timestamptz not null default now(),
  deadline_at  timestamptz not null,
  submitted_at timestamptz,
  score        numeric(5,4) check (score is null or score between 0 and 1),
  passed       boolean,
  status       text not null default 'started'
               check (status in ('started', 'graded', 'expired', 'error')),
  constraint attempts_deadline_after_start check (deadline_at > started_at)
);
create index attempts_child_verse_idx on public.attempts (child_id, verse_id, started_at);
create index attempts_status_deadline_idx on public.attempts (status, deadline_at);

-- ---------- 통과 ----------
create table public.passes (
  id                       uuid primary key default gen_random_uuid(),
  child_id                 uuid not null references public.children (id) on delete cascade,
  verse_id                 uuid not null references public.verses (id) on delete cascade,
  attempt_id               uuid not null unique references public.attempts (id) on delete cascade,
  kind                     text not null check (kind in ('first', 'review')),
  score                    numeric(5,4) not null check (score between 0 and 1),
  attempt_count            int not null check (attempt_count >= 1),
  passed_at                timestamptz not null default now(),
  -- 녹음: Storage 'recordings' 버킷 안의 경로. 삭제되면 null
  recording_path           text,
  recording_expires_at     timestamptz not null,
  recording_deleted_at     timestamptz,
  -- 장·절 맞히기 (보너스가 켜져 있을 때만 사용)
  reference_guessed_at     timestamptz,
  reference_guess_correct  boolean,
  -- 통과 취소 (대리 암송 확인 시)
  revoked_at               timestamptz,
  revoked_by               uuid references public.teachers (user_id) on delete set null,
  revoke_reason            text,
  constraint passes_revoke_consistent check (revoked_at is null or revoke_reason is not null)
);
-- 같은 말씀으로 '첫 통과'(= 기본 달란트)는 아이마다 하나만
create unique index passes_one_first_per_child_verse
  on public.passes (child_id, verse_id)
  where kind = 'first' and revoked_at is null;
create index passes_passed_at_idx on public.passes (passed_at desc);
create index passes_recording_expiry_idx on public.passes (recording_expires_at)
  where recording_path is not null;

-- ---------- 달란트 장부 ----------
create table public.talent_ledger (
  id         uuid primary key default gen_random_uuid(),
  child_id   uuid not null references public.children (id) on delete cascade,
  amount     int not null check (amount >= 0),
  reason     text not null check (reason in ('verse', 'review', 'reference_bonus', 'presentation_bonus')),
  pass_id    uuid references public.passes (id) on delete cascade,
  verse_id   uuid not null references public.verses (id) on delete cascade,
  -- 복습 달란트의 '주 1회' 판정용 (한국 시간 기준 주일)
  week_start date not null,
  created_by uuid references public.teachers (user_id) on delete set null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index talent_ledger_child_idx on public.talent_ledger (child_id);
-- 기본 달란트: 아이·말씀당 1번
create unique index talent_once_verse on public.talent_ledger (child_id, verse_id)
  where reason = 'verse' and revoked_at is null;
-- 복습 달란트: 아이·말씀·주당 1번
create unique index talent_once_review_per_week on public.talent_ledger (child_id, verse_id, week_start)
  where reason = 'review' and revoked_at is null;
-- 장·절 맞히기 보너스: 아이·말씀당 1번
create unique index talent_once_reference on public.talent_ledger (child_id, verse_id)
  where reason = 'reference_bonus' and revoked_at is null;
-- 주일 발표 보너스: 아이·말씀당 1번
create unique index talent_once_presentation on public.talent_ledger (child_id, verse_id)
  where reason = 'presentation_bonus' and revoked_at is null;

-- ---------- 요청 횟수 제한 ----------
create table public.rate_limits (
  key          text not null,
  window_start timestamptz not null,
  count        int not null default 0,
  primary key (key, window_start)
);

-- ---------- 예약 작업 기록 (매일 DB 활동도 겸함) ----------
create table public.cron_runs (
  id                 bigint generated always as identity primary key,
  job                text not null,
  ran_at             timestamptz not null default now(),
  recordings_deleted int not null default 0,
  attempts_expired   int not null default 0,
  note               text
);

-- ---------- updated_at 자동 갱신 ----------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger children_touch before update on public.children
  for each row execute function public.touch_updated_at();
create trigger verses_touch before update on public.verses
  for each row execute function public.touch_updated_at();
create trigger app_settings_touch before update on public.app_settings
  for each row execute function public.touch_updated_at();

-- 부모님 동의 체크 시각 자동 기록
create or replace function public.mark_consent_time()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.parental_consent and (tg_op = 'INSERT' or not old.parental_consent) then
    new.consent_marked_at := now();
  elsif not new.parental_consent then
    new.consent_marked_at := null;
  end if;
  return new;
end;
$$;

create trigger children_consent_time before insert or update of parental_consent on public.children
  for each row execute function public.mark_consent_time();
