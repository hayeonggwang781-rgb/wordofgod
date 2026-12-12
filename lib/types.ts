// DB 행 타입 (supabase/migrations 와 맞춘다). 실제 프로젝트 연결 후 생성 타입으로 바꿀 수 있다.
export type ClassRow = { id: string; name: string; sort_order: number; created_at: string };

export type ChildRow = {
  id: string;
  name: string;
  class_id: string;
  parental_consent: boolean;
  consent_marked_at: string | null;
  created_at: string;
  updated_at: string;
};

export type VerseRow = {
  id: string;
  body: string;
  book: string;
  chapter: number;
  verse_start: number;
  verse_end: number | null;
  reference_label: string;
  translation: string;
  source_label: string;
  talent: number;
  pass_threshold: number | null;
  /** 아이가 주일 전까지 소리 내어 읽어야 하는 횟수 */
  required_reads: number;
  publish_week_start: string;
  created_at: string;
  updated_at: string;
};

export type AppSettingsRow = {
  id: 1;
  default_threshold: number;
  camera_check_enabled: boolean;
  /** 가면을 쓴 모습 영상을 저장할지 (카메라 확인이 켜져 있을 때만 의미 있음) */
  camera_video_enabled: boolean;
  review_bonus_enabled: boolean;
  review_bonus_amount: number;
  reference_bonus_enabled: boolean;
  reference_bonus_amount: number;
  presentation_bonus_enabled: boolean;
  presentation_bonus_amount: number;
  time_limit_base_sec: number;
  time_limit_per_char_sec: number;
  daily_attempt_cap: number;
  updated_at: string;
};

export type ActionResult = { ok: boolean; message: string } | null;
