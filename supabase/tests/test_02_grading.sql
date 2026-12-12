-- 채점 기록 / 달란트 / 장절 맞히기 / 통과 취소 검증 (service role 관점: 슈퍼유저로 실행)
\set QUIET on
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000a1');
insert into public.teachers (user_id, display_name) values ('00000000-0000-0000-0000-0000000000a1', '선생님');
insert into public.classes (id, name) values ('10000000-0000-0000-0000-000000000001', '사랑반');
insert into public.children (id, name, class_id, parental_consent)
  values ('20000000-0000-0000-0000-000000000001', '김하늘', '10000000-0000-0000-0000-000000000001', true);
-- 이번 주 말씀(V1)과 지난 주 말씀(V2). 본문은 권한 검증용 자리표시 글자(성경 본문 아님)
insert into public.verses (id, body, book, chapter, verse_start, talent, publish_week_start) values
  ('30000000-0000-0000-0000-000000000001', '자리표시 본문 하나', '요한복음', 3, 16, 3, public.kst_week_start(now())),
  ('30000000-0000-0000-0000-000000000002', '자리표시 본문 둘', '시편', 23, 1, 2, public.kst_week_start(now()) - 7);
-- 아래 시나리오는 '한 번 읽으면 달란트' 기준으로 쓰여 있으므로 읽기 횟수를 1로 둔다(여러 번 읽기는 맨 아래에서 따로 검증)
update public.verses set required_reads = 1;

create or replace function pg_temp.new_attempt(p_verse uuid, p_deadline interval default interval '2 minutes') returns uuid
language sql as $$
  insert into public.attempts (child_id, verse_id, deadline_at)
  values ('20000000-0000-0000-0000-000000000001', p_verse, now() + p_deadline) returning id
$$;
create or replace function pg_temp.total() returns int language sql as $$
  select total from public.child_talent_totals where child_id = '20000000-0000-0000-0000-000000000001'
$$;
create or replace function pg_temp.assert(cond boolean, label text) returns void language plpgsql as $$
begin
  if cond is distinct from true then raise exception 'FAIL: %', label; end if;
  raise notice 'ok: %', label;
end $$;

-- 주 계산 (한국 시간)
select pg_temp.assert(public.kst_week_start('2026-12-09 06:00+00') = '2026-12-06', 'week start (Wed KST)');
select pg_temp.assert(public.kst_week_start('2026-12-12 16:00+00') = '2026-12-13', 'week start (Sun 01:00 KST)');
select pg_temp.assert(public.kst_week_start('2026-12-12 14:59+00') = '2026-12-06', 'week start (Sat 23:59 KST)');

do $$
declare a uuid; r jsonb; p uuid; pid_first uuid;
begin
  -- 1) 떨어짐
  a := pg_temp.new_attempt('30000000-0000-0000-0000-000000000001');
  r := public.record_grade(a, 0.5, false, null, now());
  perform pg_temp.assert((r->>'passed')::boolean = false, 'fail recorded');
  perform pg_temp.assert(not exists (select 1 from public.passes), 'no pass row on fail');
  perform pg_temp.assert((select status from public.attempts where id = a) = 'graded', 'attempt graded');

  -- 2) 통과 → 첫 통과, 기본 달란트 3, 도전 2회, 장절은 공개
  a := pg_temp.new_attempt('30000000-0000-0000-0000-000000000001');
  r := public.record_grade(a, 0.93, true, 'child/a.webm', now());
  pid_first := (r->>'pass_id')::uuid;
  perform pg_temp.assert(r->>'kind' = 'first', 'first pass');
  perform pg_temp.assert(r->>'reference_label' = '요한복음 3장 16절', 'reference revealed on pass');
  perform pg_temp.assert(pg_temp.total() = 3, 'base talent 3');
  perform pg_temp.assert((select attempt_count from public.passes where id = pid_first) = 2, 'attempt count 2');
  perform pg_temp.assert((select recording_expires_at - passed_at from public.passes where id = pid_first) = interval '14 days', 'expires +14d');

  -- 3) 같은 이번 주 말씀 다시 통과 → review, 달란트 없음
  a := pg_temp.new_attempt('30000000-0000-0000-0000-000000000001');
  r := public.record_grade(a, 1, true, 'child/b.webm', now());
  perform pg_temp.assert(r->>'kind' = 'review' and jsonb_array_length(r->'talents') = 0, 'repeat this-week pass gives nothing');
  perform pg_temp.assert(pg_temp.total() = 3, 'no double base talent');

  -- 4) 이미 닫힌 도전 재제출 거부
  begin
    perform public.record_grade(a, 1, true, 'child/c.webm', now());
    raise exception 'FAIL: closed attempt accepted';
  exception when others then
    if sqlerrm like 'FAIL%' then raise; end if;
    raise notice 'ok: closed attempt rejected (%)', sqlerrm;
  end;

  -- 5) 마감 지난 제출 → expired, 통과 없음
  insert into public.attempts (child_id, verse_id, started_at, deadline_at)
  values ('20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001',
          now() - interval '10 minutes', now() - interval '5 minutes')
  returning id into a;
  r := public.record_grade(a, 1, true, 'child/e.webm', now());
  perform pg_temp.assert((r->>'expired')::boolean, 'late submission expired');
  perform pg_temp.assert((select status from public.attempts where id = a) = 'expired', 'attempt marked expired');

  -- 6) 지난 주 말씀: 첫 통과(기본 2) → 복습 보너스 켜고 다시 통과(+1) → 같은 주 또 통과(추가 없음)
  a := pg_temp.new_attempt('30000000-0000-0000-0000-000000000002');
  r := public.record_grade(a, 0.9, true, 'child/f.webm', now());
  perform pg_temp.assert(r->>'kind' = 'first', 'late first pass of past verse gets base');
  update public.app_settings set review_bonus_enabled = true, review_bonus_amount = 1;
  a := pg_temp.new_attempt('30000000-0000-0000-0000-000000000002');
  r := public.record_grade(a, 0.9, true, 'child/g.webm', now());
  perform pg_temp.assert(r->'talents' = '[{"reason":"review","amount":1}]'::jsonb, 'review bonus granted');
  a := pg_temp.new_attempt('30000000-0000-0000-0000-000000000002');
  r := public.record_grade(a, 0.9, true, 'child/h.webm', now());
  perform pg_temp.assert(jsonb_array_length(r->'talents') = 0, 'review bonus once per week');
  perform pg_temp.assert(pg_temp.total() = 3 + 2 + 1, 'total 6');

  -- 7) 통과 취소 → 연결된 달란트 취소, 이후 다시 통과하면 첫 통과로 기본 달란트
  perform public.revoke_pass(pid_first, '00000000-0000-0000-0000-0000000000a1', '대리 암송 확인');
  perform pg_temp.assert(pg_temp.total() = 3, 'revoked talent removed (6-3)');
  perform pg_temp.assert((select recording_path is null from public.passes where id = pid_first), 'revoked recording path cleared');
  begin
    perform public.revoke_pass(pid_first, '00000000-0000-0000-0000-0000000000a1', '또');
    raise exception 'FAIL: double revoke accepted';
  exception when others then
    if sqlerrm like 'FAIL%' then raise; end if;
    raise notice 'ok: double revoke rejected';
  end;
  -- 3)에서 생긴 review 통과가 남아 있어도, 취소 후 새 통과는 다시 'first'
  a := pg_temp.new_attempt('30000000-0000-0000-0000-000000000001');
  r := public.record_grade(a, 0.95, true, 'child/i.webm', now());
  perform pg_temp.assert(r->>'kind' = 'first' and pg_temp.total() = 6, 'pass after revoke is first again');

  -- 8) 장·절 맞히기
  update public.app_settings set reference_bonus_enabled = true, reference_bonus_amount = 2;
  a := pg_temp.new_attempt('30000000-0000-0000-0000-000000000002');
  r := public.record_grade(a, 0.9, true, 'child/j.webm', now());
  perform pg_temp.assert((r->>'reference_guess_pending')::boolean and r->>'reference_label' is null, 'reference hidden until guess');
  p := (r->>'pass_id')::uuid;
  r := public.guess_reference(p, '20000000-0000-0000-0000-000000000001', '시편', 23, 2);
  perform pg_temp.assert((r->>'correct')::boolean = false and r->>'reference_label' = '시편 23장 1절', 'wrong guess reveals, no bonus');
  begin
    perform public.guess_reference(p, '20000000-0000-0000-0000-000000000001', '시편', 23, 1);
    raise exception 'FAIL: second guess accepted';
  exception when others then
    if sqlerrm like 'FAIL%' then raise; end if;
    raise notice 'ok: one guess per pass';
  end;
  a := pg_temp.new_attempt('30000000-0000-0000-0000-000000000002');
  r := public.record_grade(a, 0.9, true, 'child/k.webm', now());
  p := (r->>'pass_id')::uuid;
  -- 다른 아이 id로는 맞히기 불가
  begin
    perform public.guess_reference(p, gen_random_uuid(), '시편', 23, 1);
    raise exception 'FAIL: other child guessed';
  exception when others then
    if sqlerrm like 'FAIL%' then raise; end if;
    raise notice 'ok: other child cannot guess';
  end;
  r := public.guess_reference(p, '20000000-0000-0000-0000-000000000001', ' 시편 ', 23, 1);
  perform pg_temp.assert((r->>'correct')::boolean and r->'talents' = '[{"reason":"reference_bonus","amount":2}]'::jsonb, 'correct guess bonus');
  a := pg_temp.new_attempt('30000000-0000-0000-0000-000000000002');
  r := public.record_grade(a, 0.9, true, 'child/l.webm', now());
  perform pg_temp.assert((r->>'reference_guess_pending')::boolean = false and r->>'reference_label' is not null, 'no guess step after bonus received');
end $$;

-- 9) 제약 조건
do $$ begin
  begin
    insert into public.verses (body, book, chapter, verse_start, talent, publish_week_start)
    values ('x', '요한복음', 1, 1, 1, '2026-12-09');
    raise exception 'FAIL: non-Sunday week accepted';
  exception when check_violation then raise notice 'ok: publish week must be Sunday'; end;
  begin
    insert into public.children (name, class_id) values ('김하늘', '10000000-0000-0000-0000-000000000001');
    raise exception 'FAIL: duplicate name in same class accepted';
  exception when unique_violation then raise notice 'ok: same name same class rejected'; end;
  perform pg_temp.assert((select consent_marked_at is not null from public.children limit 1), 'consent time auto-set');
end $$;

-- 10) 요청 제한
do $$ declare i int; ok boolean; begin
  for i in 1..3 loop ok := public.hit_rate_limit('login:1.2.3.4', 60, 3); end loop;
  perform pg_temp.assert(ok, 'third request allowed');
  perform pg_temp.assert(not public.hit_rate_limit('login:1.2.3.4', 60, 3), 'fourth request blocked');
end $$;

-- 10-2) 여러 번 읽기: 정한 횟수(3번)를 채워야 말씀 달란트를 받는다
do $$
declare a uuid; r jsonb; before int;
begin
  insert into public.verses (id, body, book, chapter, verse_start, talent, required_reads, publish_week_start) values
    ('30000000-0000-0000-0000-000000000003', '자리표시 본문 셋', '잠언', 3, 5, 5, 3, public.kst_week_start(now()));
  before := pg_temp.total();
  a := pg_temp.new_attempt('30000000-0000-0000-0000-000000000003');
  r := public.record_grade(a, 0.9, true, 'child/r1.webm', now());
  perform pg_temp.assert((r->>'read_count')::int = 1 and (r->>'required_reads')::int = 3 and jsonb_array_length(r->'talents') = 0, 'read 1 of 3: no talent yet');
  a := pg_temp.new_attempt('30000000-0000-0000-0000-000000000003');
  r := public.record_grade(a, 0.9, true, 'child/r2.webm', now());
  perform pg_temp.assert((r->>'read_count')::int = 2 and jsonb_array_length(r->'talents') = 0, 'read 2 of 3: no talent yet');
  a := pg_temp.new_attempt('30000000-0000-0000-0000-000000000003');
  r := public.record_grade(a, 0.9, true, 'child/r3.webm', now());
  perform pg_temp.assert((r->>'read_count')::int = 3 and r->'talents' = '[{"reason":"verse","amount":5}]'::jsonb, 'read 3 of 3: talent granted');
  a := pg_temp.new_attempt('30000000-0000-0000-0000-000000000003');
  r := public.record_grade(a, 0.9, true, 'child/r4.webm', now());
  perform pg_temp.assert((r->>'read_count')::int = 4 and jsonb_array_length(r->'talents') = 0, 'read 4: no double talent');
  perform pg_temp.assert(pg_temp.total() = before + 5, 'talent once for the verse');
end $$;

-- 11) 아이 삭제 → 기록 모두 삭제
delete from public.children where id = '20000000-0000-0000-0000-000000000001';
select pg_temp.assert((select count(*) from public.passes) = 0 and (select count(*) from public.talent_ledger) = 0
                      and (select count(*) from public.attempts) = 0, 'child delete cascades');
