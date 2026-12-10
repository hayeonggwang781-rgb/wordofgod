-- =============================================================
-- 가면을 쓴 모습(카메라 확인 영상) 보관
--  * 아이 휴대폰에서 카메라 화면 위에 캐릭터 가면을 '합친' 영상만 올라온다(얼굴 원본은 올라오지 않음).
--  * 통과한 도전의 영상만, 녹음과 같은 비공개 버킷에 '<녹음 경로에서 확장자를 뺀 이름>.video' 로 둔다.
--  * 녹음이 지워질 때(2주 뒤 자동 삭제·통과 취소·선생님 삭제·아이 삭제) 영상도 함께 지운다.
--  * 기본값은 꺼짐. 선생님이 설정에서 켤 때만 저장한다.
-- =============================================================
alter table public.app_settings
  add column camera_video_enabled boolean not null default false;
grant update (camera_video_enabled) on public.app_settings to authenticated;

alter table public.passes
  add column has_video boolean not null default false;

-- 버킷: 영상 형식 허용, 파일 크기 한도 5MB → 10MB
update storage.buckets
   set file_size_limit = 10485760,
       allowed_mime_types = array['audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/x-m4a', 'audio/aac',
                                  'video/webm', 'video/mp4']
 where id = 'recordings';
