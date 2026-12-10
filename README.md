# 주일학교 말씀 암송

초등부 아이들이 휴대폰으로 성경 말씀을 연습하고, 녹음으로 암송 테스트를 보면 서버가 자동으로 채점해 달란트를 주는 웹앱입니다.
선생님은 관리만 하고 채점은 하지 않습니다. 전체 설계는 [docs/DESIGN.md](docs/DESIGN.md)에 있습니다.

- 아이: 이름만 입력해 들어옴 → 말씀 고르기 → 단계별 연습 → 녹음 테스트 → 통과하면 장·절 공개와 달란트
- 선생님: 아이·반·말씀 관리, 통과 목록과 통과 취소, 녹음 듣기(2주 뒤 자동 삭제), 달란트 합계·CSV, 설정
- 성경 본문: **성경전서 개역한글판(대한성서공회)** 만 사용. 앱 코드에 본문을 넣지 않고 선생님이 직접 입력합니다.

---

## 1. 구성

| 부분 | 사용 기술 |
|---|---|
| 화면·서버 | Next.js 16 (App Router, TypeScript), Tailwind CSS |
| DB·녹음 보관·선생님 로그인 | Supabase (Postgres + RLS, 비공개 Storage 버킷, Auth) |
| 배포·예약 작업 | Vercel (하루 1번 `/api/cron/daily`) |
| 음성 인식 | 어댑터 구조: `mock`(개발용) · `rtzr` · `openai` — 비교 시험 뒤 하나로 정함 |
| 눈 감기 확인 | MediaPipe Face Landmarker (아이 기기 안에서만 판정, 영상 저장·전송 없음) |

```
app/(kid)/…, app/page.tsx      아이 화면 (브라우저는 /api/kid/* 만 부름. Supabase에 직접 접속하지 않음)
app/api/kid/…                  아이용 서버 API (정답 본문·채점은 여기서만)
app/teacher/…                  선생님 화면 (Server Actions, Supabase Auth + RLS)
app/api/cron/daily             매일 녹음 자동 삭제·정리
lib/scoring/                   채점기 (글자 비교, 조사 하나 차이 허용, 개역한글 옛 표현 처리)
lib/stt/                       음성 인식 어댑터
supabase/migrations/           DB 구조·함수·RLS·Storage (순서대로 적용)
supabase/tests/                DB 테스트 (로컬 Postgres)
```

---

## 2. 처음 설치하기 (운영)

### 2-1. Supabase 프로젝트 만들기

1. **새 조직(Organization)을 Free 플랜으로 만들고** 그 안에 프로젝트를 만듭니다.
   - 이미 유료(Pro) 조직이 있다면 그 안에 만들면 프로젝트 요금이 붙을 수 있으니, 이 앱 전용 무료 조직을 따로 만드는 것을 권합니다.
   - 지역은 서울(Northeast Asia (Seoul))을 권합니다.
2. **SQL Editor**에서 `supabase/migrations/` 파일을 **이름 순서대로** 하나씩 실행합니다.
   1. `20261209000100_init.sql` (표)
   2. `20261209000200_functions.sql` (채점 기록·달란트·통과 취소 함수)
   3. `20261209000300_rls.sql` (모든 표에 RLS)
   4. `20261209000400_storage.sql` (비공개 녹음 버킷 `recordings`)
   - Supabase CLI를 쓰면 `supabase link` 후 `supabase db push`로 한 번에 적용할 수 있습니다.
3. **공개 가입 끄기**: Authentication 설정에서 "새 사용자 가입 허용(Allow new users to sign up)"을 끕니다.
   - 화면 이름은 Supabase 대시보드 개편에 따라 다를 수 있습니다(이 문서 작성 시 직접 확인하지 못함).
   - 혹시 가입이 열려 있어도, `teachers` 표에 등록되지 않은 계정은 선생님 화면과 데이터에 접근할 수 없습니다(이중 안전장치).
4. **관리자 계정 1개 만들기** (선생님 화면은 이 계정 하나로 씁니다)
   1. Authentication → Users → "Add user"에서 이메일·비밀번호로 사용자를 만듭니다(이메일 확인 자동 처리 선택).
   2. SQL Editor에서 아래 한 줄을 실행해 관리자로 등록합니다(이메일만 바꾸기).
      ```sql
      insert into public.teachers (user_id, display_name)
      select id, '관리자' from auth.users where email = '관리자이메일@example.com';
      ```
   - 다른 선생님도 같은 계정으로 로그인해 함께 쓸 수 있습니다(동시 로그인 가능).
   - 비밀번호는 길고 추측하기 어렵게 정하고, 계정을 아는 선생님이 바뀌면 바꿔 주세요(Authentication → Users에서 변경).
   - 공유 계정이므로 '누가' 통과를 취소했는지는 구분되지 않습니다. 취소 이유 칸에 이름을 함께 적는 것을 권합니다.
   - 나중에 선생님별 계정이 필요해지면 같은 방법으로 사람을 추가하기만 하면 됩니다(코드 변경 없음).
   - 이 앱에는 초대 메일로 비밀번호를 정하는 화면이 없으므로, 초대(Invite) 대신 "직접 만들기"를 쓰세요.
5. **Project Settings → API Keys**에서 프로젝트 주소, Publishable key, Secret key를 확인해 둡니다(아래 환경 변수에 넣음).

### 2-2. 환경 변수

비밀 키는 **환경 변수로만** 다룹니다. 저장소에 올리지 않습니다(`.env*`는 `.gitignore`에 들어 있음).

| 이름 | 설명 |
|---|---|
| `SUPABASE_URL` | Supabase 프로젝트 주소 |
| `SUPABASE_PUBLISHABLE_KEY` | 선생님 로그인용 (서버에서만 사용) |
| `SUPABASE_SECRET_KEY` | 서버 전용 관리 키. **절대 브라우저·저장소에 노출 금지** |
| `KID_SESSION_SECRET` | 아이 입장 쿠키 서명용. 32자 이상 임의 문자열 (`openssl rand -base64 48`) |
| `CRON_SECRET` | 예약 작업 호출 확인용 임의 문자열 (`openssl rand -hex 32`) |
| `STT_PROVIDER` | `rtzr` 또는 `openai` (운영에서 `mock`은 동작하지 않음) |
| `RTZR_CLIENT_ID`, `RTZR_CLIENT_SECRET` | RTZR(리턴제로) 사용 시 |
| `RTZR_USE_KEYWORDS` | RTZR 키워드 힌트 사용 여부(`1`이면 켜짐, 빈칸이면 꺼짐) |
| `OPENAI_API_KEY`, `OPENAI_STT_MODEL` | OpenAI 사용 시. 모델명은 OpenAI 공식 문서에서 현재 권장 모델을 확인해 넣으세요 |

### 2-3. Vercel 배포

1. 이 저장소를 GitHub에 올리고 Vercel에서 Import 합니다.
2. Project Settings → Environment Variables에 위 값을 넣습니다(Production).
3. 배포하면 `vercel.json`의 예약 작업이 등록되어 **매일 00:10(한국 시간, UTC 15:10)** 에 `/api/cron/daily`가 실행됩니다.
   - Vercel은 `CRON_SECRET`이 설정되어 있으면 `Authorization: Bearer <CRON_SECRET>` 머리글을 붙여 호출합니다(공식 문서 확인).
   - 선생님 첫 화면 아래에 "녹음 자동 삭제 작업 마지막 실행" 시각이 표시됩니다. 이틀 넘게 실행되지 않으면 빨간 글씨로 알려 줍니다.
4. ⚠️ Vercel Hobby(무료) 플랜은 **개인·비상업적 사용**으로 제한됩니다(2차 자료로 확인). 교회 주일학교 용도가 해당되는지 Vercel 약관을 직접 확인하세요.

### 2-4. Supabase 무료 플랜 일시정지 막기

Supabase 무료 프로젝트는 일정 기간(공식 문서 기준 7일) DB 활동이 적으면 일시정지됩니다.

- 매일 실행되는 `/api/cron/daily`가 DB를 읽고 실행 기록(`cron_runs`)을 남기므로 이것이 곧 활동이 됩니다.
- 예비 장치: `.github/workflows/keepalive.yml`이 사흘마다 같은 작업을 한 번 더 부릅니다. 저장소 Settings → Secrets and variables → Actions에 `APP_URL`(예: `https://xxx.vercel.app`)과 `CRON_SECRET`을 넣으면 동작합니다.
- 일시정지되더라도 데이터는 지워지지 않고 대시보드에서 다시 켤 수 있습니다(공식 문서 기준 90일 안).

---

## 3. 음성 인식 서비스 고르기 (비교 시험)

운영 전에 RTZR와 OpenAI를 같은 녹음으로 비교해 하나를 고릅니다.

1. 선생님·어른 목소리로 녹음을 10~20개 만듭니다. 정확히 외운 것, 조사 하나 틀린 것, 한 줄 빼먹은 것, 다른 말씀을 말한 것 등을 섞습니다.
   (아이 목소리로 하려면 부모님 동의를 받고, 녹음이 외부 음성 인식 서비스로 전송됨을 알려야 합니다.)
2. `scripts/bakeoff-samples/`에 녹음과 `answers.json`을 둡니다(형식은 `scripts/stt-bakeoff.ts` 맨 위 설명 참고). 이 폴더는 저장소에 올라가지 않습니다.
3. 실행:
   ```bash
   OPENAI_API_KEY=… RTZR_CLIENT_ID=… RTZR_CLIENT_SECRET=… npm run stt:bakeoff
   ```
4. **'잘못 통과' 수**가 가장 중요합니다. 그다음 '잘못 불통과', 응답 시간, 비용 순으로 봅니다.
5. 고른 서비스를 `STT_PROVIDER`에 넣고 배포합니다.

> 두 어댑터(`lib/stt/providers/rtzr.ts`, `openai.ts`)는 실제 키로 아직 시험하지 못했습니다. 비교 시험이 첫 실제 확인입니다.

---

## 4. 처음 쓰는 순서 (선생님)

1. `/teacher/login`에서 관리자 계정으로 로그인
2. **반** 만들기 → **아이** 등록(이름·반). 부모님 동의를 받은 아이는 "부모님 동의 받음"을 체크해 기록해 둡니다. 이 체크는 기록용이며, 체크하지 않은 아이도 테스트할 수 있습니다(2026-12-10 교회 결정으로 잠금 해제. 만 14세 미만 아동 정보는 법정대리인 동의가 필요하다는 점은 운영자가 따로 판단).
3. **말씀** 등록: 개역한글 본문을 **한 글자도 바꾸지 말고** 그대로 붙여 넣고, 책·장·절, 달란트, 게시 주(주일 날짜)를 정합니다.
4. 아이들에게 사이트 주소를 알려 줍니다. 아이는 첫 화면에서 이름만 입력합니다.
5. **설정**에서 통과 기준(기본 85%), 카메라 눈 감기 확인, 보너스 달란트를 정합니다.

---

## 5. 개발

```bash
npm install
cp .env.example .env.local   # 값 채우기. STT_PROVIDER=mock 이면 STT_MOCK_TRANSCRIPT 를 인식 결과로 씀
npm run dev                  # http://localhost:3000
```

테스트

```bash
npm test          # 채점기·연습 빈칸·눈 감기 판정·녹음 보관일·매일 정리 작업 (vitest)
npm run test:db   # DB 구조·RLS·채점 기록·달란트·통과 취소 (로컬 Postgres 16 필요)
npm run lint
npx tsc --noEmit
```

---

## 6. 개인정보 보호 요약

- 모으는 정보: 아이 이름, 반, **통과한** 암송 녹음뿐입니다.
- 불통과 녹음은 채점 직후 버려지고 저장되지 않습니다.
- 통과한 녹음은 비공개 버킷에 두고, 통과한 날부터 **2주 뒤 자동 삭제**합니다(통과 기록·달란트는 남음).
- 녹음은 로그인한 선생님에게만 60초짜리 서명 주소로 재생합니다. 공유 기능은 만들지 않았습니다.
- 선생님은 녹음 듣기 화면에서 녹음을 **내려받거나 바로 삭제**할 수 있습니다. 삭제하면 녹음 파일만 지워지고 통과 기록·달란트는 남습니다.
  내려받은 파일은 2주 자동 삭제가 닿지 않으므로 받은 사람이 직접 지워야 합니다. 부모님 동의서에 이 점을 함께 적으세요.
- 아이 화면은 서버 API만 거치며, 모든 표에 RLS가 켜져 있습니다.
- 카메라 눈 감기 확인은 아이 기기 안에서만 판정합니다. 아이 화면에는 캐릭터 가면이 덮여 눈만 보입니다.
- 설정에서 "가면을 쓴 모습을 영상으로 저장"을 켠 경우에만, 통과한 암송의 **가면이 덮인 영상(눈만 보임)** 을 녹음과 함께 2주 보관합니다(기본값 꺼짐). 얼굴 원본은 저장·전송하지 않습니다. 켜기 전에 부모님 동의서에 이 내용을 넣으세요.
- 검색 엔진 노출 차단(`robots.txt`, `noindex` 머리글).
- 아이 개인정보·음성 처리에 대해 교회 차원의 동의서 문구와 법적 검토(개인정보 보호법상 만 14세 미만 아동 정보는 법정대리인 동의 필요)를 운영 전에 확인하세요.

---

## 7. 꼭 확인할 것 (운영 전)

- [ ] 테스트용 말씀 본문(`lib/scoring/__tests__/fixtures.ts`)이 개역한글 원문과 한 글자도 다르지 않은지 교정
- [ ] 음성 인식 비교 시험 후 서비스 확정, 실제 아이 휴대폰(아이폰 Safari·안드로이드 Chrome)에서 녹음·채점 확인
- [ ] 카메라 눈 감기 확인을 실제 아이들 기기·조명에서 시험 (너무 엄격하면 설정에서 끄기)
- [ ] Supabase 실제 프로젝트에서 전체 흐름(입장→연습→테스트→통과→녹음 듣기→2주 뒤 삭제) 확인
- [ ] 부모님 동의서 준비
