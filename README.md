# 🧊 냉장고 레시피 (refrigerator_recipe)

냉장고 사진을 올리면 AI가 재료를 찾아주고, 그 재료로 만들 수 있는 레시피를 추천해 주는 웹 앱입니다.
로그인하면 알레르기·식단 선호를 프로필에 저장해 추천에 자동으로 반영하고, 마음에 드는 레시피를 보관할 수 있습니다.

🔗 **배포 주소: https://refrigerator-recipe-five.vercel.app** (Vercel)

## 주요 기능

**1단계 · 재료 인식**
- 냉장고 사진 업로드(드래그 앤 드롭 지원). 브라우저에서 1280px JPEG로 줄인 뒤 전송합니다.
- 비전 모델이 재료와 확신도(높음·보통·낮음)를 돌려줍니다.
- 인식 결과를 칩 형태로 고치고, 지우고, 추가한 뒤 확정합니다.

**2단계 · 레시피 추천**
- 확정한 재료로 레시피 4개를 추천합니다. 옵션: 인원수, 최대 조리 시간, 난이도, 제외 재료·알레르기, 식단 선호.
- 재료는 서버가 직접 다시 분류합니다(보유 / 추가 필요 / 기본 양념). 모델의 분류는 그대로 믿지 않습니다.
- 제외 재료가 이름·제목·설명·분량·조리 단계 어디에든 나오면 그 레시피를 버립니다. 동의어도 함께 검사합니다(예: 달걀 ↔ 계란 ↔ egg).
- "다시 추천"을 누르면 이전에 나온 제목은 빼고 새로 추천합니다.

**3단계 · 프로필과 레시피 저장**
- 이메일·비밀번호로 가입, 로그인, 로그아웃, 계정 삭제를 할 수 있습니다.
- 프로필(닉네임, 알레르기, 식단 선호, 기본 인원수)은 추천 옵션의 기본값으로 들어갑니다.
- 레시피는 저장·저장 취소가 가능합니다. 로그인하지 않은 상태에서 저장을 누르면 로그인 창이 뜨고, 로그인하면 바로 저장됩니다.
- "내 레시피"에서 최신순 목록, 제목 검색, 메모, 삭제를 할 수 있습니다.
- 냉장고 사진은 저장하지 않습니다. 재료 텍스트만 저장합니다.

## 기술 스택

| 구분 | 사용 |
|---|---|
| 프레임워크 | Next.js 16 (App Router, Cache Components, Turbopack), React 19, TypeScript |
| AI | [OpenRouter](https://openrouter.ai) — 이미지 인식 `nvidia/nemotron-3.5-super-vl:free`, 레시피 생성 `nvidia/nemotron-3-ultra-550b-a55b:free` |
| 인증·DB | [Supabase](https://supabase.com) Auth + Postgres (Row Level Security), `@supabase/ssr` |
| 스타일 | 순수 CSS (라이트·다크 모드, 모바일 대응) |

## 시작하기

### 1. 준비물
- Node.js 20 이상 (개발 환경은 Node 24)
- OpenRouter API 키
- Supabase 프로젝트

### 2. 설치

```bash
git clone https://github.com/doksakim7/refrigerator_recipe.git
```

```bash
cd refrigerator_recipe && npm install
```

### 3. 환경변수

```bash
cp .env.example .env
```

`.env`에 다음 값을 채웁니다. `.env`는 `.gitignore`에 들어 있어서 커밋되지 않습니다.

| 변수 | 설명 |
|---|---|
| `OPENROUTER_API_KEY` | OpenRouter API 키 (서버 전용) |
| `OPENROUTER_BASE_URL` | 기본값 `https://openrouter.ai/api/v1` |
| `SUPABASE_URL` | Supabase 프로젝트 URL |
| `SUPABASE_PUBLISHABLE_KEY` | Supabase publishable 키 (`sb_publishable_...`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase secret 키 (`sb_secret_...`, 계정 삭제에만 사용, 서버 전용) |
| `APP_ORIGIN` | 앱 주소. 가입 확인 메일 링크에 쓰이며, 배포 환경에서는 반드시 설정해야 합니다 |
| `TRUST_PROXY` | 신뢰할 수 있는 리버스 프록시 뒤에서 운영할 때만 `true` (요청 제한에 IP를 사용) |

### 4. Supabase 설정
1. [`supabase/migrations/`](supabase/migrations) 의 SQL을 프로젝트에 적용합니다. SQL Editor에서 실행하거나 Supabase CLI를 사용하면 됩니다. 이 SQL은 `profiles`, `saved_recipes` 테이블과 RLS 정책, 가입 트리거를 만듭니다.
2. **Authentication → URL Configuration → Redirect URLs**에 `{APP_ORIGIN}/auth/callback`을 추가합니다. (예: `http://127.0.0.1:3000/auth/callback`)

### 5. 실행

```bash
npm run dev
```

http://127.0.0.1:3000 에서 열립니다. 개발 서버는 기본적으로 이 컴퓨터(127.0.0.1)에서만 접속할 수 있습니다. 같은 네트워크의 다른 기기에서 접속하려면 `npm run dev:lan`을 사용하세요.

| 스크립트 | 설명 |
|---|---|
| `npm run dev` | 개발 서버 (127.0.0.1) |
| `npm run dev:lan` | 개발 서버 (모든 네트워크 인터페이스) |
| `npm run build` | 프로덕션 빌드 |
| `npm run start` | 프로덕션 서버 (127.0.0.1) |

## 배포 (Vercel)

이 저장소를 Vercel에 연결하면 `npm run build`로 빌드됩니다. 배포할 때는 아래 설정을 추가로 확인하세요.

1. **Environment Variables** (Vercel 프로젝트 → Settings → Environment Variables)
   - `OPENROUTER_API_KEY`, `OPENROUTER_BASE_URL`
   - `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
   - `APP_ORIGIN=https://refrigerator-recipe-five.vercel.app` — 배포 환경에서는 필수입니다. 없으면 가입 확인 메일 복귀(`/auth/callback`)가 실패합니다.
   - `TRUST_PROXY=true` — Vercel이 넣어 주는 `X-Forwarded-For`로 접속자를 구분해 요청 제한을 겁니다.
   - 환경변수를 추가하거나 바꾼 뒤에는 **Redeploy**해야 적용됩니다.
2. **Supabase Redirect URLs**에 `https://refrigerator-recipe-five.vercel.app/auth/callback`을 추가하고, **Site URL**도 배포 주소로 맞춥니다.
3. secret 키(`SUPABASE_SERVICE_ROLE_KEY`)와 OpenRouter 키는 `NEXT_PUBLIC_` 접두사 없이 넣습니다. 접두사가 붙으면 브라우저 번들에 포함됩니다.

**서버리스 환경의 한계:** 요청 제한은 메모리 기반이라 Vercel 함수 인스턴스마다 따로 셉니다. 따라서 엄격한 제한은 아닙니다. 필요하면 Redis 같은 공유 저장소로 옮겨야 합니다.

## 프로젝트 구조

```text
app/
  api/recognize/          사진 → 재료 인식
  api/recipes/            재료 → 레시피 추천
  api/recipes/saved/      저장 레시피 목록·저장, [id] 메모 수정·삭제
  api/auth/               signup · login · logout · me
  api/profile/            프로필 조회·수정
  api/account/            계정 삭제
  auth/callback/          가입 확인 메일 복귀 (PKCE)
  login/ profile/ my-recipes/   화면
components/               화면 컴포넌트 (FridgeApp, RecipePanel, AuthForm …)
lib/
  openrouter.ts           OpenRouter 호출·재시도·취소
  recognize.ts            재료 인식 프롬프트
  recipeGenerator.ts      레시피 프롬프트
  recipes.ts              요청 검증, 모델 응답 검증, 재료·제외 판정
  ingredients.ts          재료 이름 정규화·동의어
  supabase/               서버용 Supabase 클라이언트
  rateLimit.ts, api.ts    요청 제한, CSRF·응답 도우미
proxy.ts                  로그인이 필요한 화면 보호 (Next 16의 middleware)
supabase/migrations/      DB 스키마·RLS
PRD_Step1~3.md            단계별 요구사항과 구현 기록
```

## 보안 설계

- **키 보호:** OpenRouter 키와 Supabase 키는 서버에서만 사용합니다. 브라우저에서 Supabase를 직접 호출하지 않습니다.
- **세션:** 세션은 HttpOnly 쿠키로만 주고받습니다. 서버는 `getClaims()`로 토큰 서명을 확인합니다.
- **데이터 접근:** DB 단계에서 RLS가 적용되어, 로그인한 본인의 행만 읽고 쓸 수 있습니다.
- **요청 위조 방지:** 상태를 바꾸는 요청은 Origin 헤더를 검사하고, 쿠키는 SameSite=Lax로 설정합니다. 로그인 후 이동할 경로는 내부 경로만 허용해 오픈 리다이렉트를 막습니다.
- **업로드 검증:** 파일의 실제 바이트(매직 넘버)로 이미지 형식을 확인하고, 본문을 읽기 전에 크기부터 확인합니다.
- **요청 제한:** AI 호출, 로그인(이메일 단위), 데이터 API에 각각 요청 제한을 둡니다.
- **프롬프트 주입 방어:** 사용자 입력은 `<data>` JSON 안에 데이터로만 넣습니다. 식단 선호는 정해진 목록에서만 고를 수 있습니다.
- **로그아웃·탈퇴:** 로그아웃과 계정 삭제 뒤에는 페이지를 전체 새로고침해서 이전 사용자의 화면 상태를 지웁니다. 계정을 삭제하면 프로필과 저장 레시피도 함께 지워집니다.

## 알려진 한계

- 무료 모델이라 응답 시간 편차가 큽니다. 레시피 생성은 보통 25~50초, 최대 90초 걸립니다.
- 요청 제한은 메모리 기반이라 서버를 재시작하면 초기화되고, 서버(또는 Vercel 함수 인스턴스)가 여러 개이면 각각 따로 셉니다.
- "다시 추천"은 같은 제목만 걸러냅니다. 이름만 다른 비슷한 요리는 다시 나올 수 있습니다.
- 한 글자짜리 제외어는 넉넉하게 걸러서, 관련 없는 재료까지 빠질 수 있습니다. (예: "배"를 제외하면 "배추"도 빠짐) 자세한 판정 규칙은 [PRD_Step2.md](PRD_Step2.md)에 있습니다.

## 문서

- [PRD_Step1.md](PRD_Step1.md) — 사진 업로드·재료 인식
- [PRD_Step2.md](PRD_Step2.md) — 레시피 추천 (생성 시간 실측, 재료 판정 규칙)
- [PRD_Step3.md](PRD_Step3.md) — 인증·프로필·저장 (구현 결정, 검증 기록)
