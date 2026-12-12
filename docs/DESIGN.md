# 주일학교 말씀 암송 웹페이지 — 전체 설계안 (v0.1, 확인 대기)

> 작성일: 2026-12-09 · 상태: **확인 완료(질문 1~18 기본값 채택), 구현 중**
>
> 구현하면서 바뀐 점
> - 선생님 화면의 쓰기 작업은 `/api/teacher/*` 대신 **Server Actions**로 구현(서버에서 실행, 매번 선생님 확인). 아이 화면은 설계대로 `/api/kid/*`.
> - Supabase 키는 모두 서버 전용(`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`). 선생님 로그인도 서버에서 처리하므로 브라우저에 Supabase 키가 내려가지 않음.
> - 통과한 아이가 있는 말씀은 삭제할 수 없게 함(통과 기록·달란트 보호).
> - Next.js 16 규칙에 따라 `middleware.ts` 대신 `proxy.ts`.
> - 주일 발표 보너스는 그 말씀을 통과한 아이에게만 줄 수 있게 함. 잘못 준 경우 취소 표시(기록은 남김).
> - 매일 정리 작업에 안전망 추가: 어느 통과에도 연결되지 않은 녹음 파일(업로드 직후 오류 등)을 하루 뒤 삭제. 오래된 요청 제한 기록도 정리.
> - 선생님 첫 화면에 '녹음 자동 삭제 작업 마지막 실행' 시각 표시(이틀 넘게 멈추면 경고).
> - 음성 인식 비교 시험 스크립트 `npm run stt:bakeoff` 추가 (README 3장).
> - 선생님 화면은 **관리자 계정 1개**를 함께 쓰는 방식으로 운영(대시보드에서 직접 만들기, 비밀번호 설정 화면 없음). DB 구조는 그대로라 나중에 선생님별 계정을 추가해도 코드 변경이 없음.
> 표시 규칙: ✅ 공식 문서로 확인함 · 🔶 검색 결과(2차 자료)로만 확인함 · ❓ 확인하지 못함

---

## 0. 한눈에 보기

```
[아이 휴대폰] ──(서버 API만)──> [Next.js on Vercel] ──(service role, 서버 안에서만)──> [Supabase Postgres / Storage]
                                      │
                                      └──> [음성 인식 어댑터] ──> (선정할 STT 서비스)
[선생님 PC/휴대폰] ──(Supabase Auth 로그인)──> [Next.js 선생님 화면/API] ──(RLS 적용)──> [Supabase]
[Vercel 예약 작업, 하루 1회] ──> /api/cron/daily : 14일 지난 녹음 삭제 + DB 활동 유지
```

- 아이 브라우저는 Supabase에 직접 접속하지 않습니다. Supabase 주소·키가 아이 화면 코드에 아예 들어가지 않게 합니다.
- 정답 본문·장절·채점은 서버에서만 다룹니다.

---

## 1. 화면 목록

### 1-1. 아이 화면 (휴대폰 우선, 로그인 없음 · 이름만)

| 경로 | 화면 | 핵심 동작 |
|---|---|---|
| `/` | 들어오기 | 이름 입력 → 등록된 이름이면 입장. 같은 이름이 2명 이상이면 "어느 반이에요?" 반 선택 단계. 미등록 이름이면 "선생님께 이름을 등록해 달라고 말해 주세요" |
| `/verses` | 말씀 고르기 | 이번 주 말씀 목록 + "이 말씀을 외우면 ○달란트". **장·절은 표시하지 않음**(통과한 말씀만 장·절 공개). 지난 말씀(복습) 구역 별도 |
| `/verses/[id]/practice` | 연습하기 | 단계 1(전체 보임) → 단계 5(전부 가림). 빈칸 비율 0/25/50/75/100%(기본값, 확인 필요). 빈칸을 누르면 잠깐 보기. 화면 아래 출처 표시 |
| `/verses/[id]/test` | 테스트하기 | ① 안내 문구(항상 녹음 버튼 바로 위) ② 시작 → 본문 없음, 바로 녹음 + 제한 시간 ③ (카메라 확인 켜짐 시) 눈 감기 확인 ④ 제출 → 채점 중 화면 |
| (같은 화면 안) | 결과 보기 | 통과: 축하 + 장·절 공개 + 받은 달란트. (장·절 맞히기 보너스 켜짐 시: 공개 전에 맞히기 단계) / 떨어짐: 틀린 부분 색 표시(빠진 글자·틀린 글자·더 말한 글자) + "다시 도전" 버튼 |
| `/me` | 내 달란트 | 달란트 합계, 외운 말씀 목록(장·절, 통과 날짜), "내가 아니에요(나가기)" 버튼(형제가 휴대폰을 같이 쓰는 경우) |

공통: 모든 말씀 노출 화면 아래 "성경전서 개역한글판, 대한성서공회" 표시. 문구는 초등학생 말투("~해요", 짧은 문장, 어려운 한자어 피함).

**녹음 버튼 바로 위 고정 문구(글자 그대로 사용)**
> 친구의 암송은 선생님만 들을 수 있어요. 잘 외웠는지 확인하는 데만 쓰고, 친구가 허락하지 않으면 다른 곳에는 절대 쓰지 않아요. 걱정하지 말고 하나님 말씀을 마음껏 외워 보세요!

### 1-2. 선생님 화면 (`/teacher/*`, Supabase Auth 로그인 필수)

| 경로 | 화면 | 핵심 동작 |
|---|---|---|
| `/teacher/login` | 로그인 | 이메일+비밀번호. 공개 회원가입은 끔. 관리자 계정 1개를 선생님들이 함께 사용 |
| `/teacher` | 첫 화면 | 이번 주 통과 현황 요약, 삭제 임박 녹음 수 |
| `/teacher/classes` | 반 관리 | 반 이름 등록·수정·삭제·순서 |
| `/teacher/children` | 아이 등록 | 이름, 반, "부모님 동의 받음"(체크 + 체크한 날짜 자동 기록) 등록·수정·삭제 |
| `/teacher/verses` | 말씀 관리 | 본문(그대로 저장), 장·절(책/장/시작절/끝절), 번역본 이름(기본 "개역한글"), 달란트 수, 통과 기준(비우면 전체 기준), 공개 주간 |
| `/teacher/passes` | 통과 목록 | 아이 이름, 말씀, 통과 날짜, 일치율, 도전 횟수, 종류(첫 통과/복습). **통과 취소** 버튼(사유 입력) |
| `/teacher/recordings` | 녹음 듣기 | 상단 고정 안내문 + 녹음마다 재생 버튼 + "삭제까지 ○일" + 내려받기·삭제 버튼(2026-12-10 추가). 공유 버튼 없음 |
| `/teacher/talents` | 달란트 | 아이별 합계, 내역, 주일 발표 보너스 지급, CSV 내보내기(엑셀 한글 깨짐 방지 BOM 포함) |
| `/teacher/settings` | 설정 | 전체 통과 기준(기본 85%), 카메라 확인 켜기/끄기, 복습·장절 맞히기·주일 발표 보너스 켜기/끄기와 수치, 제한 시간 계산값 |

녹음 목록 상단 고정 안내문(글자 그대로):
> 녹음은 통과한 날부터 2주 뒤 자동으로 삭제됩니다. 확인이 필요한 녹음은 그 전에 들어 주세요. 통과 기록과 달란트는 그대로 남습니다.

---

## 2. DB 스키마 (Supabase Postgres, 모든 테이블 RLS 켬)

```sql
-- 선생님 허용 목록 (Auth 사용자 중 이 표에 있는 사람만 선생님)
teachers (
  user_id uuid primary key references auth.users on delete cascade,
  display_name text not null,
  created_at timestamptz not null default now()
)

classes (
  id uuid pk default gen_random_uuid(),
  name text not null unique,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
)

children (
  id uuid pk,
  name text not null,
  class_id uuid not null references classes on delete restrict,
  parental_consent boolean not null default false,
  consent_marked_at timestamptz,          -- 체크한 시각(자동)
  created_at timestamptz not null default now(),
  unique (name, class_id)                  -- 같은 반에 같은 이름 금지 → 반 선택으로 구분 가능
)

verses (
  id uuid pk,
  body text not null,                      -- 선생님이 입력한 본문 그대로 (가공 금지)
  book text not null,                      -- 예: 요한복음
  chapter int not null,
  verse_start int not null,
  verse_end int,                           -- 여러 절일 때
  reference_label text generated always as (...) stored,  -- "요한복음 3장 16절"
  translation text not null default '개역한글',
  talent int not null check (talent >= 0),
  pass_threshold numeric(4,3) check (pass_threshold between 0.5 and 1.0), -- null이면 전체 기준
  publish_week_start date not null,        -- 공개 주간 시작(주일)
  created_by uuid references teachers,
  created_at, updated_at timestamptz
)

app_settings (                             -- 한 줄짜리 설정표 (id = 1 고정)
  id int pk check (id = 1),
  default_threshold numeric(4,3) not null default 0.850,
  camera_check_enabled boolean not null default false,
  review_bonus_enabled boolean not null default false,
  review_bonus_amount int not null default 1,
  reference_bonus_enabled boolean not null default false,
  reference_bonus_amount int not null default 1,
  presentation_bonus_enabled boolean not null default false,
  presentation_bonus_amount int not null default 1,
  time_limit_base_sec int not null default 10,
  time_limit_per_char_sec numeric(4,2) not null default 0.60,
  updated_at timestamptz
)

attempts (                                 -- 테스트 1회 = 1행. 떨어진 도전은 점수만 남고 녹음·인식글자는 남기지 않음
  id uuid pk,
  child_id uuid not null references children on delete cascade,
  verse_id uuid not null references verses on delete cascade,
  kind text not null check (kind in ('first','review')),
  started_at timestamptz not null default now(),
  deadline_at timestamptz not null,        -- 서버가 정한 제출 마감(제한 시간 + 여유)
  submitted_at timestamptz,
  score numeric(5,4),
  passed boolean,
  status text not null check (status in ('started','graded','expired','error'))
)

passes (
  id uuid pk,
  child_id uuid not null references children on delete cascade,
  verse_id uuid not null references verses on delete cascade,
  attempt_id uuid not null unique references attempts,
  kind text not null check (kind in ('first','review')),
  score numeric(5,4) not null,
  attempt_count int not null,              -- 통과까지 도전 횟수
  passed_at timestamptz not null default now(),
  recording_path text,                     -- Storage 경로. 삭제되면 null
  recording_expires_at timestamptz generated always as (passed_at + interval '14 days') stored,
  recording_deleted_at timestamptz,
  revoked_at timestamptz, revoked_by uuid references teachers, revoke_reason text
)
-- 같은 말씀으로 기본 달란트 중복 방지: 취소되지 않은 '첫 통과'는 아이·말씀당 1개
create unique index one_first_pass on passes (child_id, verse_id)
  where kind = 'first' and revoked_at is null;

talent_ledger (                            -- 달란트는 '장부'로 기록. 합계 = 취소 안 된 행의 합
  id uuid pk,
  child_id uuid not null references children on delete cascade,
  amount int not null,
  reason text not null check (reason in ('verse','review','reference_bonus','presentation_bonus')),
  pass_id uuid references passes,          -- 통과 취소 시 연결된 행 함께 취소
  verse_id uuid references verses,
  created_by uuid references teachers,     -- 선생님이 준 경우(발표 보너스)
  created_at timestamptz not null default now(),
  revoked_at timestamptz
)
-- 보너스 중복 방지용 부분 유니크 인덱스 (예: 장절 맞히기 보너스는 아이·말씀당 1회)

rate_limits (                              -- 이름 대입·과도한 요청 방지용 간단 카운터
  key text, window_start timestamptz, count int, primary key (key, window_start)
)
```

**RLS 정책 원칙**
- 모든 public 테이블 `enable row level security`.
- `anon` 역할: 정책 없음 = 전부 거부. (아이는 서버 API만 사용, 서버는 service role 키로 접근)
- `authenticated` 역할: `is_teacher()`(security definer, search_path 고정)가 참일 때만 각 테이블 읽기/쓰기 허용.
- `teachers` 테이블 자체는 선생님 본인 행만 읽기, 쓰기는 대시보드에서만.
- 채점 결과 저장(통과 + 달란트)은 Postgres 함수 하나에서 트랜잭션으로 처리 → 동시에 두 번 제출해도 기본 달란트가 한 번만 들어감(유니크 인덱스가 최종 방어선).

**Storage**
- 버킷 `recordings`: 비공개. storage.objects에 anon/authenticated 정책 없음.
- 재생: 선생님 확인 → 서버가 service role로 **60초 유효 서명 주소** 발급 → `<audio>` 재생. 만료일이 지난 녹음은 예약 작업 전이라도 주소 발급 거부.
- 삭제는 반드시 Storage API로(SQL로 storage.objects 행을 지우면 파일이 남는다고 공식 문서가 경고 ✅).

---

## 3. API 목록

### 3-1. 아이 API (서명된 httpOnly 쿠키 세션, 서버에서 service role 사용)

| 메서드 · 경로 | 설명 | 응답에 **넣지 않는 것** |
|---|---|---|
| `POST /api/kid/login` `{name, classId?}` | 이름 확인. 동명이인이면 `{status:'choose_class', classes}` | — |
| `POST /api/kid/logout` | 쿠키 삭제 | — |
| `GET /api/kid/verses` | 말씀 목록: id, 표시 이름, 달란트, 통과 여부, 이번 주/지난 말씀 구분. 통과한 말씀만 장·절 포함 | 미통과 말씀의 장·절, 본문 |
| `GET /api/kid/verses/:id/practice` | 연습용 본문 + 번역본 이름 | 장·절 |
| `POST /api/kid/verses/:id/attempts` | 테스트 시작. 부모 동의 없으면 거부. `{attemptId, timeLimitSec, cameraCheck}` | 본문, 장·절 |
| `POST /api/kid/attempts/:id/submit` (multipart 녹음) | 마감 확인 → STT → 채점 → 통과면 Storage 저장·달란트, 떨어지면 녹음 폐기. `{passed, score, diff[], talents[], reference?}` | 떨어졌을 때 장·절 |
| `POST /api/kid/attempts/:id/reference-guess` `{book, chapter, verse}` | (보너스 켜짐 시) 장·절 맞히기 → 보너스 + 장·절 공개 | — |
| `GET /api/kid/me` | 이름, 반, 달란트 합계, 외운 말씀(장·절 포함) | — |

- 테스트 화면은 본문을 가진 연습 화면과 메모리를 공유하지 않도록 **새로 불러오기(전체 페이지 이동)** 로 들어가고, 아이 API는 모두 `Cache-Control: no-store`.
- `diff[]`는 시험이 끝난 뒤에만 내려가므로 "테스트 중 본문 비노출" 조건과 충돌하지 않음.

### 3-2. 선생님 API (Supabase Auth 세션 + `is_teacher()` 확인)

| 메서드 · 경로 | 설명 |
|---|---|
| `GET/POST /api/teacher/classes`, `PATCH/DELETE /api/teacher/classes/:id` | 반 관리 |
| `GET/POST /api/teacher/children`, `PATCH/DELETE /api/teacher/children/:id` | 아이 등록·수정·삭제 |
| `GET/POST /api/teacher/verses`, `PATCH/DELETE /api/teacher/verses/:id` | 말씀 관리 |
| `GET /api/teacher/passes?week=&classId=` | 통과 목록 |
| `POST /api/teacher/passes/:id/revoke` `{reason}` | 통과 취소 → 연결된 달란트 취소 |
| `GET /api/teacher/recordings` | 녹음 목록 + 남은 일수 |
| `POST /api/teacher/recordings/:passId/play-url` | 60초 서명 주소 발급 |
| `GET /api/teacher/talents`, `GET /api/teacher/talents/export` | 아이별 합계, CSV |
| `POST /api/teacher/talents/presentation-bonus` | 주일 발표 보너스 지급 |
| `GET/PATCH /api/teacher/settings` | 설정 |

### 3-3. 예약 작업
| `GET /api/cron/daily` (헤더 `Authorization: Bearer CRON_SECRET`) | ① `recording_expires_at <= now()`인 녹음을 Storage API로 삭제 → `recording_path=null` ② 마감 지난 'started' 도전을 'expired'로 정리 ③ 결과 로그 1행 기록(= 매일 DB 활동 발생) |

---

## 4. 자동 채점 설계 (`lib/scoring`, 테스트 코드 필수)

1. **정규화**: 유니코드 NFC → 공백·문장부호·기호 제거 → 한글/숫자만 남김.
2. **정렬(얼라인먼트)**: 정답 전체 ↔ 인식 글자. 인식 글자의 **앞뒤 군더더기는 감점하지 않음**(예: 앞에 "요한복음 삼장 십육절", 끝에 "아멘"을 말해도 됨). 정답 범위 안에서의 빠짐·틀림·덧붙임만 계산.
3. **비용(가중 편집 거리)**: 음절을 자모(초성·중성·종성)로 쪼개 비교. 완전히 다른 글자 = 1.0, 발음이 비슷한 글자(예: 대↔데, 종성만 다름) = 0.3~0.5. → 옛 표현을 음성 인식이 비슷한 소리로 잘못 적어도 크게 깎이지 않음.
4. **옛 표현 변형표**: 음성 인식이 자주 틀리는 짝만 보수적으로 등록(예: "가라사대"를 "가라사데"로 적는 경우). 정답 본문은 절대 바꾸지 않고 비교할 때만 동등하게 취급.
5. **일치율** = 1 − (가중 오류 합 ÷ 정답 글자 수). 통과 = 일치율 ≥ (말씀별 기준 ?? 전체 기준).
6. **짧은 말씀 보호(제안, 확인 필요)**: 정답이 짧으면 조사 하나만 틀려도 85% 아래로 떨어짐(예: 6글자에서 1글자 = 83%). → "가중 오류 합 ≤ 1.0이면 통과" 규칙을 함께 둘지 확인 필요.
7. **숫자**: 인식 결과가 "3"처럼 숫자로 나오면 한글 읽기 후보(삼/셋/세)와 비교. (조사 범위 확인 후 구현)
8. **STT에 정답 본문을 힌트로 주지 않음**: 정답을 힌트로 주면 아이가 틀려도 인식기가 정답처럼 적어 줄 위험이 있음. 옛 표현 단어 목록만 힌트로 제공(서비스가 지원할 때).
9. 결과 `diff[]`: `ok / missing(빠짐) / wrong(틀림) / extra(더 말함)` 구간 → 결과 화면 색 표시.

테스트(Vitest): 완전 일치 100%, 띄어쓰기·문장부호 무시, 조사 1개 차이 통과, 한 구절 통째로 빠짐 불통과, 앞뒤 군더더기 무시, 옛 표현 오인식 허용, 짧은 말씀, 빈 인식 결과, 여러 절 연결 등.

---

## 5. 음성 인식 어댑터 (`lib/stt`)

```ts
interface SttProvider {
  name: string;
  transcribe(input: { audio: Buffer; mimeType: string; language: 'ko'; hints?: string[] }):
    Promise<{ text: string; durationSec?: number }>;
}
// providers: rtzr.ts / openai.ts / google.ts / clova.ts / mock.ts(개발·테스트용)
// 환경 변수 STT_PROVIDER 로 선택
```
- 녹음 형식: iPhone 사파리는 보통 `audio/mp4`, 안드로이드 크롬은 `audio/webm(opus)`. **선정할 서비스가 두 형식을 모두 받아야** 서버에서 변환(ffmpeg)하지 않아도 됨 → 선정 기준에 포함.
- 녹음 비트레이트를 낮게(약 32kbps) 잡아 파일을 작게 유지.

---

## 6. 카메라 눈 감기 확인 (`lib/camera`, 설정으로 켜고 끔)
- 브라우저 안에서만 동작하는 얼굴 랜드마크 모델(MediaPipe Face Landmarker의 눈 깜빡임 점수 사용 예정). 모델·실행 파일은 우리 사이트에 직접 올려 외부로 아무것도 보내지 않음. 영상 저장·전송 없음.
- 너그러운 판정(기본값 제안): 눈 뜸 점수가 1.5초 이상 **연속**될 때만 "눈 떴어요" → 녹음 중단 후 다시 도전. 얼굴이 5초 이상 안 보이면 다시 도전. 순간 깜빡임·안경 반사는 무시.
- 눈을 감으면 화면을 못 보므로 시작·끝·다시 도전을 **소리(효과음)** 로 알림.
- 시작 전 "눈 감기 연습" 단계로 각도·조명 확인.

---

## 7. 폴더 구조

```
/ (저장소 루트)
├─ app/
│  ├─ layout.tsx                 # metadata.robots = noindex,nofollow
│  ├─ robots.ts                  # Disallow: /
│  ├─ (kid)/page.tsx             # 들어오기
│  ├─ (kid)/verses/page.tsx
│  ├─ (kid)/verses/[id]/practice/page.tsx
│  ├─ (kid)/verses/[id]/test/page.tsx
│  ├─ (kid)/me/page.tsx
│  ├─ teacher/login/page.tsx
│  ├─ teacher/(protected)/layout.tsx   # 로그인 + is_teacher 확인
│  ├─ teacher/(protected)/{page,classes,children,verses,passes,recordings,talents,settings}/...
│  └─ api/{kid,teacher,cron}/.../route.ts
├─ components/{kid,teacher,common}/   # BibleSourceNote, RecordingNotice, BlankText, DiffView ...
├─ lib/
│  ├─ scoring/{normalize,hangul,align,score,variants}.ts + __tests__/
│  ├─ stt/{index,types}.ts + providers/
│  ├─ supabase/{admin.ts(server-only, service role), server.ts(선생님 세션), middleware.ts}
│  ├─ kid-session.ts             # 서명 쿠키 (jose)
│  ├─ talents.ts, time-limit.ts, practice-blanks.ts, rate-limit.ts
│  └─ camera/eye-check.ts        # 클라이언트 전용
├─ public/mediapipe/             # wasm + 모델 파일 (직접 호스팅)
├─ supabase/
│  ├─ migrations/0001_init.sql, 0002_rls.sql, 0003_functions.sql, 0004_storage.sql
│  └─ seed.sql                   # 개역한글 예시 구절(전도사님 검수 후)
├─ middleware.ts                 # 선생님 세션 갱신, X-Robots-Tag: noindex
├─ vercel.json                   # 예약 작업
├─ .env.example                  # 키 이름만, 값 없음
└─ .gitignore                    # .env* 제외
```

환경 변수(값은 저장소에 올리지 않음): `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`(모두 서버 전용), `KID_SESSION_SECRET`, `CRON_SECRET`, `STT_PROVIDER`, 서비스별 STT 키. 목록과 설명은 README 2-2.

---

## 8. 운영 환경 확인 결과

### 8-1. Supabase 무료 요금제
- ✅ 일시정지 조건(공식 문서 "Project Pausing"): 무료 프로젝트는 **지난 7일 동안 사용자 DB 활동이 충분하지 않으면** 일시정지 대상. "보통 지난 한 주 동안 매일 몇 번의 DB 요청이면 일시정지를 막기에 충분하다(Typically ...)"고 되어 있으나 보장 표현은 아님.
- ✅ 일시정지 약 1주 전 경고 메일, 정지 후 확인 메일이 프로젝트 소유자에게 감.
- ✅ 정지 후 **90일 안에** 대시보드에서 복구 가능(데이터·설정 유지).
- 🔶 무료 한도(가격 페이지 검색 결과): DB 500MB, 파일 저장 1GB, 전송량 5GB, 활성 프로젝트 2개, 월간 활성 사용자 50,000. (가격 페이지 원문은 이 환경 네트워크 제한으로 직접 열지 못함 → 배포 전 다시 확인)
- 예상 사용량: 녹음 1개 ≈ 40초 × 32kbps ≈ 160KB. 14일 보관이라 동시에 남는 녹음은 수십 개(수 MB) 수준 → 한도 대비 매우 작음(추정).
- **대비책**: ① Vercel 예약 작업이 매일 DB 조회·기록(삭제 작업과 겸함) ② 보조 수단으로 GitHub Actions 예약 실행이 하루 1회 상태 확인 주소 호출(선택) ③ 소유자 메일 경고 확인 ④ 정지되더라도 90일 내 복구 절차를 운영 문서에 기록.

### 8-2. Vercel (참고 위험)
- 🔶 Vercel 이용 조건상 Hobby(무료)는 "개인적·비상업적 용도"로 제한됨. 교회 주일학교 무료 운영은 비상업적일 가능성이 높지만, Vercel이 이를 어떻게 판단하는지는 확인하지 못함 ❓ → 문제 시 Pro 전환 또는 다른 호스팅으로 옮길 수 있게 Vercel 전용 기능 의존을 최소화.
- 🔶 예약 작업은 Hobby에서도 하루 1회 실행은 가능한 것으로 문서 예시상 보임. 실행 시각 정밀도는 ❓ → 삭제 기준을 "만료 시각이 지났는지"로 잡아 늦게 돌아도 다음 실행에서 처리, 재생 주소 발급은 만료 즉시 거부.
- ❓ 함수 요청 본문 크기 제한(제 기억으로는 약 4.5MB, 이번에 확인하지 못함) → 녹음 최대 길이와 비트레이트로 1MB 이하 유지.

---

## 9. 위험 요소와 대응

| 위험 | 대응 |
|---|---|
| 이름만 알면 다른 아이로 들어갈 수 있음(설계상 받아들인 위험) | 등록된 이름만 입장, 요청 횟수 제한, 선생님 녹음 확인 + 통과 취소, 형제 공용폰용 "내가 아니에요" 버튼 |
| 연습 화면을 다른 기기/종이에 띄워 놓고 읽기 | 카메라 눈 감기 확인(선택), 선생님 녹음 확인 |
| 음성 인식 서비스가 아이 목소리를 처리함(외부 업체에 음성이 전달됨) | 학습 미사용·보관 최소 업체 선택, 부모 동의서에 "음성 인식 업체에 전달되어 글자로 바뀐 뒤 채점" 명시 권장. 만 14세 미만 아동의 개인정보는 법정대리인 동의가 필요하고, 해외 업체 사용 시 국외 이전 고지·동의 문제가 생길 수 있음 → **법률 전문가 확인 권장(저는 법률 자문을 드릴 수 없음)** |
| 생성형 AI 기반 인식기가 성경 구절을 '알고 있어서' 아이가 틀린 부분을 정답처럼 고쳐 적을 가능성(추정) | 선정 전 비교 시험에 "일부러 틀린 녹음"을 넣어 실제로 감지되는지 확인 |
| 녹음 '내려받기 금지'는 기술적으로 완전히 막을 수 없음(재생 가능한 소리는 녹음·저장 가능) | 버튼 없음 + 60초 서명 주소 + 선생님 로그인 필수 + 14일 자동 삭제로 위험 최소화 |
| 짧은 말씀에서 85% 기준이 지나치게 엄격 | 짧은 말씀 보호 규칙(질문 8) |
| 인식 오류로 잘 외운 아이가 떨어짐 | 자모 단위 너그러운 비교 + 변형표 + 선생님이 말씀별 기준 조정 |

---

## 10. 운영 시작 뒤 바뀐 것 (2026-12-10)

실제 서비스에 올리면서 바뀐 결정을 적는다. 위 본문과 다르면 이 절이 최신이다.

| 항목 | 지금 상태 |
|---|---|
| 음성 인식 | RTZR(리턴제로) 사용. 무료 600분(다시 채워지지 않음), 다 쓰면 자동 중단. OpenAI 와의 비교 시험은 아직 하지 않음 |
| 채점 표시 | 점수가 같은 맞춤이 여럿이면 끊긴 곳이 가장 적고 앞에서부터 맞는 것을 고른다(점수는 그대로) |
| 녹음 시작 | 시작 소리가 끝난 뒤(0.45초) 녹음 시작. 소리와 첫 낱말이 겹치면 첫머리가 인식되지 않던 문제 때문 |
| 녹음 듣기 | 재생 옆에 통과 취소, 그 아래 내려받기·삭제. 내려받은 파일은 자동 삭제가 닿지 않는다 |
| 카메라 확인 | 고정된 캐릭터 가면 5종(어린 양·사자·비둘기·물고기·당나귀)을 카메라 화면 위에 덮고 눈 자리만 뚫는다. 고른 가면은 그 휴대폰에만 기억 |
| 가면 영상 | 설정을 켜면 통과한 암송의 '가면이 덮인 영상'을 `<녹음 줄기>.video` 로 저장(2주 뒤 녹음과 함께 삭제). 얼굴 원본은 올리지 않는다 |
| 부모님 동의 | 체크 칸은 기록용. 체크가 없어도 테스트할 수 있다(교회 결정). 만 14세 미만 아동 정보의 법정대리인 동의는 운영자가 따로 판단 |
| 교회 이름 | 아이 첫 화면·선생님 로그인·머리줄·탭 제목에 "원내중앙교회" 표시 |

## 10-2. 컨셉 변경: 외워서 말하기 → 보고 소리 내어 읽기 (2026-12-12)

아이들이 외워 오는 것을 부담스러워할 수 있어, 주일 전까지 말씀을 여러 번 소리 내어 읽어 오는 방식으로 바꿨다.

- 선생님이 말씀마다 **읽어야 하는 횟수**(`verses.required_reads`, 기본 3, 1~20)를 정한다.
- 아이 화면은 말씀 본문(과 장·절)을 띄워 주고, 아이가 읽으면 녹음 → 음성 인식 → 말씀과 비교한다. 기준(기본 85%)을 넘으면 **한 번 읽음**으로 센다.
- 읽은 것으로 확인된 녹음은 전과 같이 14일 보관하고 선생님이 듣는다(읽기 1번 = `passes` 1행). 기준에 못 미친 녹음은 저장하지 않는다.
- 말씀 달란트는 정한 횟수를 **다 채웠을 때 한 번** 준다(`record_grade` 수정).
- 눈 감기 확인은 읽기에서는 하지 않는다. 카메라는 '가면을 쓴 모습 영상 저장'이 켜져 있을 때만 쓰고, 카메라를 허용하지 않아도 읽기는 할 수 있다.
- 장·절은 읽기 화면에 함께 보여 준다. 장·절 맞히기 보너스가 켜져 있을 때만 맞히기 전까지 숨긴다.
- 외우기 연습(빈칸) 화면은 지우지 않고, 말씀 카드 아래 작은 링크(하고 싶은 친구만)로 남겼다.
- 선생님 '읽기' 화면 위쪽에 **읽기 현황**(아이 × 이 주 말씀, 읽은 횟수/정한 횟수)을 추가했다.
- 녹음 안내 문구의 "암송/외우다"를 "읽기"로 고쳤다(약속 내용은 그대로).

## 11. 추후 작업 (아직 만들지 않음)

| 기능 | 내용 | 만들 때 정할 점 |
|---|---|---|
| 랭킹 | 달란트나 외운 말씀 수로 순위 표시 | 다른 아이 이름이 아이 화면에 보인다. 반 안에서만 볼지, 상위 몇 명만 볼지. 늦는 아이를 위해 '지난주의 나'와 비교하거나 반 전체 목표를 함께 두는 방법 |
| 누가 먼저 외웠나 | 말씀마다 가장 먼저 통과한 아이 표시 | 통과 시각(`passes.passed_at`)은 이미 기록되고 있다 |
| 스피드 퀴즈 | 빈칸 채우기, 장·절 맞히기 같은 퀴즈 | 달란트를 줄지, 준다면 하루·주간 상한 |
| 학습 파트너 | 두 아이를 짝으로 묶고, 둘 다 연습·암송을 이어 가면 달란트를 더 줌. 짝에게 "같이 하자"고 권하게 하는 것이 목적 | 연습 횟수를 서버에 남기는지부터 확인(남기지 않으면 기록 추가). 짝은 선생님이 정하는 쪽이 짝 없는 아이가 생기지 않는다. 보너스 조건을 분명히(예: 둘 다 이번 주 말씀 통과). 파트너의 진행 상황이 상대에게 보인다 |

공통: 보너스가 늘면 달란트 시장의 물가가 달라지므로, 기능마다 켜고 끄는 스위치와 지급량 설정을 지금의 보너스처럼 둔다.
