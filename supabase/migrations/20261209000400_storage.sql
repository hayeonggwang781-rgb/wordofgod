-- =============================================================
-- 녹음 보관용 비공개 버킷
--  * public = false : 공개 주소 없음
--  * storage.objects 에 이 버킷용 정책을 만들지 않는다
--    → anon / authenticated 는 읽기·쓰기·목록 모두 불가
--    → 서버(service role)만 업로드·삭제·서명 주소 발급
--  * 파일 삭제는 반드시 Storage API로 한다(SQL로 행을 지우면 파일이 남음)
-- =============================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'recordings',
  'recordings',
  false,
  5242880, -- 5MB
  array['audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/x-m4a', 'audio/aac']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
