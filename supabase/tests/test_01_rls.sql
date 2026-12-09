-- RLS / 권한 검증
\set QUIET on
-- 준비 (postgres 슈퍼유저)
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 't@example.com'),
  ('00000000-0000-0000-0000-0000000000b2', 'u@example.com');
insert into public.teachers (user_id, display_name) values ('00000000-0000-0000-0000-0000000000a1', '테스트선생님');
insert into public.classes (id, name) values ('10000000-0000-0000-0000-000000000001', '사랑반');
insert into public.children (id, name, class_id, parental_consent)
  values ('20000000-0000-0000-0000-000000000001', '김하늘', '10000000-0000-0000-0000-000000000001', true);

create or replace function pg_temp.expect_error(p_sql text, p_label text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    raise notice 'ok (blocked): % -> %', p_label, sqlerrm;
    return;
  end;
  raise exception 'FAIL: expected error for %', p_label;
end $$;
grant execute on function pg_temp.expect_error(text, text) to anon, authenticated;

-- ---------- anon: 모두 거부 ----------
begin;
set local role anon;
select pg_temp.expect_error('select * from public.children', 'anon select children');
select pg_temp.expect_error('select * from public.verses', 'anon select verses');
select pg_temp.expect_error('select * from public.passes', 'anon select passes');
select pg_temp.expect_error('select * from public.child_talent_totals', 'anon select totals');
select pg_temp.expect_error('insert into public.classes(name) values (''x'')', 'anon insert class');
select pg_temp.expect_error($q$select public.record_grade(gen_random_uuid(), 1, true, 'x', now())$q$, 'anon record_grade');
select pg_temp.expect_error($q$select public.hit_rate_limit('k', 60, 5)$q$, 'anon hit_rate_limit');
commit;

-- ---------- 선생님이 아닌 로그인 사용자 ----------
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b2', true);
do $$ begin
  if (select count(*) from public.children) <> 0 then raise exception 'FAIL: non-teacher sees children'; end if;
  if (select count(*) from public.app_settings) <> 0 then raise exception 'FAIL: non-teacher sees settings'; end if;
  if (select count(*) from public.child_talent_totals) <> 0 then raise exception 'FAIL: non-teacher sees totals'; end if;
  if (select count(*) from public.teachers) <> 0 then raise exception 'FAIL: non-teacher sees teachers'; end if;
  raise notice 'ok: non-teacher sees nothing';
end $$;
select pg_temp.expect_error('insert into public.classes(name) values (''해킹반'')', 'non-teacher insert class');
select pg_temp.expect_error($q$select public.revoke_pass(gen_random_uuid(), auth.uid(), 'x')$q$, 'non-teacher revoke_pass');
commit;

-- ---------- 선생님 ----------
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
do $$ begin
  if (select count(*) from public.children) <> 1 then raise exception 'FAIL: teacher cannot see children'; end if;
  if (select count(*) from public.teachers) <> 1 then raise exception 'FAIL: teacher cannot see self'; end if;
  insert into public.classes (name) values ('믿음반');
  insert into public.verses (body, book, chapter, verse_start, talent, publish_week_start)
    values ('테스트 본문', '요한복음', 3, 16, 3, '2026-12-06');
  update public.app_settings set default_threshold = 0.800 where id = 1;
  if (select default_threshold from public.app_settings) <> 0.800 then raise exception 'FAIL: settings update'; end if;
  insert into public.talent_ledger (child_id, amount, reason, verse_id, week_start, created_by)
    select '20000000-0000-0000-0000-000000000001', 2, 'presentation_bonus', id, '2026-12-06', auth.uid()
      from public.verses limit 1;
  raise notice 'ok: teacher CRUD + presentation bonus';
end $$;
select pg_temp.expect_error($q$insert into public.talent_ledger (child_id, amount, reason, verse_id, week_start, created_by)
  select '20000000-0000-0000-0000-000000000001', 99, 'verse', id, '2026-12-06', auth.uid() from public.verses limit 1$q$,
  'teacher inserts verse talent directly');
select pg_temp.expect_error($q$update public.talent_ledger set amount = 100$q$, 'teacher changes talent amount');
select pg_temp.expect_error($q$insert into public.attempts (child_id, verse_id, deadline_at)
  select '20000000-0000-0000-0000-000000000001', id, now() + interval '1 minute' from public.verses limit 1$q$,
  'teacher inserts attempt');
select pg_temp.expect_error($q$update public.passes set score = 1$q$, 'teacher updates passes');
select pg_temp.expect_error($q$insert into public.teachers values (auth.uid(), 'x')$q$, 'teacher inserts teacher');
select pg_temp.expect_error($q$update public.app_settings set id = 2$q$, 'teacher changes settings id');
select pg_temp.expect_error($q$select * from public.rate_limits$q$, 'teacher reads rate_limits');
select pg_temp.expect_error($q$select public.record_grade(gen_random_uuid(), 1, true, 'x', now())$q$, 'teacher record_grade');
rollback;

-- ---------- RLS 켜짐 확인 ----------
do $$
declare r record;
begin
  for r in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity loop
    raise exception 'FAIL: RLS disabled on %', r.relname;
  end loop;
  raise notice 'ok: RLS enabled on every public table';
end $$;

-- 정리
delete from public.children; delete from public.classes; delete from public.teachers; delete from auth.users;
