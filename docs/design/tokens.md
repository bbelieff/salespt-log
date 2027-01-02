> **📄 이 문서는 무엇인가요?**
> - **한 줄 요약**: 세일즈PT 영업일지의 디자인 토큰 시스템 (색상, 타이포, 간격, 모든 시각적 일관성)
> - **누가 읽나요**: 개발자, UI/UX 디자이너
> - **어떤 기능·작업과 연결?**: 모든 UI 컴포넌트, Tailwind CSS 클래스, 브랜딩
> - **읽고 나면 알 수 있는 것**:
>   - 채널별 고정 색상 규칙과 Tailwind 매핑
>   - 타이포그래피와 간격 체계
>   - 재무 시각화 색상 규칙
> - **관련 문서**: [components.md](./components.md), [preview.html](./preview.html), [wireframes.md](../domains/wireframes.md)

# 디자인 토큰 (Design Tokens)

## 색상 시스템

### Brand Colors
브랜드 메인 컬러와 그라디언트:

| 용도 | Tailwind Class | Hex | 사용처 |
|------|---------------|-----|--------|
| **Brand Red** ⭐ | `bg-brand-red` / `text-brand-red` / `border-brand-red` | **#d71617** | 세일즈PT 로고($ 심볼)·D-DAY 강조·대시보드 버튼 글자/테두리 |
| Brand Red Hover | `red-50` | #fef2f2 | 대시보드 버튼 hover 배경 |
| Primary | `blue-700` (hover `blue-800`) | #1d4ed8 | 흰 글자 메인 버튼 — 2026-11-10 디자인 B: 흰 작은 글자 대비(AA) 위해 한 단계 진하게 |
| Primary (선·링크) | `blue-500`·`blue-600` | #3b82f6 | 링크, 활성 탭, 테두리·포커스 |
| 회색 기준 | `slate-*` | — | 2026-11-10 디자인 B: 앱 전체 회색 `gray-*` → `slate-*` 로 통일(새 코드도 slate) |
| Primary Dark | `blue-700` | #1d4ed8 | 버튼 hover, 강조 텍스트 |
| Primary Light | `blue-50` | #eff6ff | 카드 selected 상태 |
| Gradient | `from-blue-500 to-purple-600` | - | 대시보드 카드 |

> **partner 토큰** (2026-12-13, mcp-connector): `bg-partner-claude`(#d97757)·`bg-partner-openai`(#000000) — 연결된 AI 앱 타일 배경에만. 로고 파일은 `public/brands/`(Simple Icons, CC0 그림·상표는 각 회사).

> **brand-red 토큰** (Q2 A 결정 2026-05-08, 코드 정합 완료): `tailwind.config.ts` 의
> `theme.extend.colors.brand.red = '#d71617'` 로 등록.
> 사용처에선 `bg-brand-red` / `text-brand-red` / `border-brand-red` 클래스 사용.
> **arbitrary `[#d71617]` 사용 금지** (CLAUDE.md 정책 일치).

### Semantic Colors
의미별 색상:

| 의미 | Tailwind Class | Hex | 사용처 |
|------|---------------|-----|--------|
| Success | `green-600` | #16a34a | 성공 토스트, 완료 상태 |
| Warning | `amber-500` | #f59e0b | 경고 메시지, 주의 필요 |
| Danger | `red-500` | #ef4444 | 에러, 삭제 버튼 |
| Info | `blue-400` | #60a5fa | 정보 메시지 |

### 채널별 색상 (고정 4종)
**중요**: 이 4가지 색상은 변경 금지. 사용자가 학습한 색상 매핑입니다.

| 채널명 | Tailwind Base | 배지 배경 | 배지 텍스트 | 사용 예시 |
|--------|---------------|----------|-----------|-----------|
| 매입DB | `blue` | `blue-100` | `blue-700` | 매입DB 관련 모든 UI |
| 직접생산 | `green` | `green-100` | `green-700` | 직접생산 채널 UI |
| 현수막 | `amber` | `amber-100` | `amber-700` | 현수막 채널 UI |
| 콜·지·기·소 | `purple` | `purple-100` | `purple-700` | 콜센터, 지인, 기존고객, 소개 |

### 실무투두 색상 (Scope 2 — 캘린더 04 미팅 + 05 투두 머지)

**중요**: 실무(투두) 색은 채널 4색(blue/green/amber/purple) 어디와도 **안 겹치는 진회색 단색**. 영업(미팅)=채널색, 실무(투두)=진회색+카테고리 아이콘으로 구분.

| 용도 | Hex | 사용처 |
|------|-----|--------|
| **실무 진회색** ⭐ | **#334155** (slate-700) | 캘린더 투두 pill 배경 · 일자상세 좌측바 · "실무" 배지 (흰 글자). inline style (채널 hex와 동일 방식). |
| **일반이벤트 teal** ⭐ | **#0d9488** (teal-600) | 캘린더 **일반이벤트**(type=일반, 기존고객/개인 일정 — 비집계) pill 배경 · 일자상세 좌측바 · 레전드. 채널 4색·실무 진회색과 구분되는 신규 hue (consultation-log §4-2). inline style. |

**type 아이콘 5종** (lucide 모티브 인라인 SVG, `TodoTypeIcon`): 미팅=사람들(users) · 전화=수화기(phone) · 메시지=말풍선 · 기타=점3(•••) · **일반=캘린더**. 배경색(진회색/teal) + 흰 아이콘.

**채널 좌측바 hex** (일자상세 영업 카드 좌측바 — 채널 4색 진한값, tokens 채널색과 1:1):

| 채널 | Hex |
|------|-----|
| 매입DB | #1d4ed8 |
| 직접생산 | #15803d |
| 현수막 | #b45309 |
| 콜·지·기·소 | #7c3aed |

### 탭 단계 색상 (Bottom Nav STEP — ADR-0027)
**중요**: 하단 탭 선택 시 탭별 고유색. 모두 표준 Tailwind 팔레트(arbitrary 아님). 비활성=slate.

| 탭 | STEP | Tailwind fill | 라벨 text | Hex |
|----|------|---------------|-----------|-----|
| DB생산 | 1 | `bg-blue-700` | `text-blue-700` | #1d4ed8 |
| 컨택관리 | 2 | `bg-emerald-600` | `text-emerald-600` | #059669 |
| 캘린더(FAB) | — | `bg-amber-500` | `text-amber-500` | #f59e0b |
| 일정·계약 | 3 | `bg-violet-600` | `text-violet-600` | #7c3aed |
| 실무/수납 | 4 | `bg-rose-600` | `text-rose-600` | #e11d48 |

캘린더 PC 한 달 보드의 화면 테마색은 **하늘**(2026-11-12 belie 「하늘색이 좋은 것 같다」, 주간 보드의 보라와 구분): 채움 `bg-sky-700`(#0369a1, 흰 글자 — 오늘·이번 주·저장 버튼), 옅은 바탕 `bg-sky-500/[0.05~0.10]`, 글자 `text-sky-700/800`, 선택 테두리 `rgb(2 132 199 / 0.62)`. 제목 칸·배경 빛 = `board/month-board.css` `.wb-sky`. 미팅 상태색·채널색은 그대로다(위 표의 「캘린더(FAB)」 호박색은 ADR-0036 이전 하단 탭 값 — 지금 메뉴는 왼쪽 사이드탭).

- 비활성: 아이콘 칩 `bg-slate-200`(글리프 `text-slate-600`), STEP 배지 `bg-slate-100 text-slate-500`, 라벨 `text-slate-600`.
- 활성: 칩·STEP 배지 = 탭 fill 채움(흰 글자)+`shadow`, 라벨 = 탭 text + `font-bold`.

### 재무 시각화 색상 규칙

#### 수익/손실 시각화
| 항목 | 양수 (이익) | 음수 (손실) | 사용처 |
|------|------------|------------|--------|
| 총매출 (+) | `text-slate-900` | - | 매출은 항상 양수 |
| 총비용 (−) | - | `text-red-600 bg-red-50` | 비용은 항상 음수 표시 |
| 영업이익 (=) | `text-blue-700` (`#1d4ed8`) | `text-violet-600` (`#7c3aed`) | 계산 결과에 따라 — 음수도 비용 빨강과 혼동되지 않게 보라(FinanceSummaryBoxes `PROFIT_OK`/`PROFIT_NEG`, 2026-10-12 문서 정정: 예전 표기 red-600 은 구현과 달랐다) |
| 남은 돈 (채널 표) | `text-blue-700` | `text-violet-600` | 영업이익 상세 「채널별 남은 돈」(`ChannelProfitBreakdown`, 2026-10-12 #7) — 영업이익과 같은 두 색. 문장이 고른 채널 줄 강조는 `bg-blue-50` |

#### 미팅 상태별 색상 (5상태) ⭐

> **단일 SSOT**: 이 색상 매핑은 `components.md` §4 미팅 상태 배지 / §7 Meeting Card와 1:1 일치해야 함.
> 변경 시 두 파일 동시 갱신 필수.

| 상태 | 색상 | 좌측바 | 카드 배경 | 배지 클래스 | 이모지 | 적용 대상 |
|------|------|------|-----------|-----------|------|----------|
| 예약 | amber | `#fbbf24` | `#fffbeb` | `bg-amber-100 text-amber-700` | 🟡 | 액션 미선택 (기본값) |
| 계약 | green | `#16a34a` | `#dcfce7` | `bg-green-100 text-green-800` | 💵 | 미팅 후 계약 체결 (가장 좋은 결과) |
| 완료 | orange | `#fb923c` | `#fff7ed` | `bg-orange-100 text-orange-700` | 🟠 | 미팅했으나 계약 X |
| 변경 | purple | `#a855f7` | `#faf5ff` | `bg-purple-100 text-purple-700` | 📅 | 일정 변경됨 (이 카드 무효) |
| 취소 | red | `#ef4444` | `#fef2f2` | `bg-red-100 text-red-700` | 🔴 | 취소·노쇼 |

**시각 강도 규칙** (의도적):
- `계약`: 가장 강함 (그림자 추가) — 가장 좋은 결과
- `예약` / `완료`: 보통
- `변경`: 약함 (`opacity: 0.85`) — 무효화된 카드
- `취소`: 가장 약함 (`opacity: 0.72` + 텍스트 취소선)

**중요**: `완료`는 **초록색이 아닌 주황색**(orange). 의미상 "미팅했으나 계약 못 함" = 좋지 않은 결과라서 강조 X. 초록은 `계약` 전용.

### 중립 색상
| 용도 | Tailwind Class | Hex | 사용처 |
|------|---------------|-----|--------|
| 텍스트 기본 | `slate-900` | #111827 | 본문 텍스트 |
| 텍스트 보조 | `slate-500` | #6b7280 | 설명 텍스트, 라벨 |
| 텍스트 비활성 | `slate-400` | #9ca3af | 비활성 요소 |
| 배경 기본 | `slate-50` | #f8fafc | body 배경 |
| 배경 카드 | `white` | #ffffff | 카드, 모달 배경 |
| 경계선 | `slate-100` | #f3f4f6 | border, divider |
| 경계선 진함 | `slate-200` | #e5e7eb | (구) input border — 카드 외곽 등 |
| 텍스트 라벨(필드) | `slate-800` | #1f2937 | 입력 필드 라벨 — 흰 배경 대비 14.7:1 (AA). company-info-contrast 2026-06-11 |
| 예시(placeholder) | `slate-300` | #d1d5db | 입력 예시 전용 — 의도적 저대비("예시만 옅게" 위계). 입력값(slate-900)과 명도 즉시 구분 |
| 입력 테두리 | `slate-300` | #d1d5db | input border (slate-200 에서 한 단계 승급 — 흐릿함 해소) |

## 타이포그래피

### 폰트 패밀리
```css
font-family: 'Noto Sans KR', system-ui, -apple-system, sans-serif;
```

### PC 밀도 스케일 (2026-06-11, fix/pc-density-100zoom)

PC(`pc` 1024px+)에서 **html 루트 font-size 16px → 13.5px (≈84%)** — 사용자가 브라우저 줌
80%로 줄여 보던 정보량을 줌 100%에서 그대로 보이게 하는 전역 밀도 스케일.

- rem 기반 Tailwind 유틸(글자·간격·카드)이 일괄 비례 축소. **모바일(<1024px) 무변경.**
- 구현 = `app/globals.css` 의 `@media (min-width: 1024px) { html { font-size: 13.5px } }` 한 곳.
  개별 페이지에서 PC 밀도를 따로 만지지 않는다(전역 스케일이 SSOT).
- px 고정값(`.badge` 11px, `text-px-11` 토큰(옛 `text-[11px]`), 인라인 px)은 축소되지 않음 — 작은 보조
  텍스트가 상대적으로 약간 커 보이는 정도로 가독에 유리, 의도된 예외.
- 아래 폰트 크기 표의 px 값은 **루트 16px(모바일) 기준**. PC 에서는 ×0.84.

### 좁은 화면 비례 축소 (2026-11-07, fix/narrow-screen-fold-cover)

설계 최소 폭은 **360px(`xs`)**. 그보다 좁은 화면(갤럭시 폴드 커버 화면 280~344px, 시스템 글자 크게로 폭이
줄어든 폰)에서는 **360px 화면을 비율대로 줄여** 보여 준다 — 칸마다 따로 줄이지 않는다.

- 구현 = `app/globals.css` 의 `@media (max-width: 359.98px)` 한 곳: 루트 `font-size: calc(100vw / 22.5)`(360px 에서
  16px) + `--app-px: calc(100vw / 360)`. **360px 이상·PC 무변경.**
- rem 유틸(글자·간격·카드)은 루트로, 픽셀 글자(`text-px-N` 토큰·globals.css 픽셀 글자)는
  `calc(N × var(--app-px, 1px) × var(--font-scale, 1))` 로 함께 줄어든다.
- 새 픽셀 글자는 `--app-px` 를 곱한다(`tests/structural/narrow-screen-scale.test.ts`). 인라인/임의 px 너비·여백은
  줄지 않으니 좁은 줄은 `flex-wrap`·`min-w-0`·`max-w-full` 로 아랫줄로 내려가게 만든다.
- 폰·태블릿(<1024px) 본문 `.app-shell-main` 은 `overflow-x: clip` — 카드 빛 번짐 등 장식이 가로 스크롤을 만들지 않게.
- 확인 폭: 280 · 300 · 344 · 360px(합성 화면 `tests/browser/dashboard-followups-server.mjs` 의 /contact · /schedule ·
  /payment · /dashboard · /db-sheet · /calendar · /db).

### 폰트 크기
**글자 크기 단계(2026-09-29 belie)** — 모든 글자 토큰은 `calc(크기 × var(--font-scale, 1))` 이다
(`tailwind.config.ts` fontSize). 박스에 `--font-scale` 을 걸면 그 안의 글자만 커지고 여백·너비는 그대로다.
단계 = 1 · 1.1 · 1.2 · 1.3(`lib/util/font-scale.ts`). 적용 범위: 업체정보 컴포넌트(모든 탭).
고정 픽셀 글자는 임의값 대신 토큰 `text-px-9·10·11·12·13·14·15·22` 를 쓴다 — `text-[11px]` 는 배율이 안 곱해져
`tests/structural/font-scale.test.ts` 가 막는다.

| 이름 | Tailwind Class | Size | Line Height | 사용처 |
|------|---------------|------|-------------|--------|
| step | `text-px-9` | 9px | tight | **하단 탭 STEP 배지 전용**(ADR-0027). 일반 12px·배지 11px 하한의 의도적 예외 — 보조 단계 표식이라 칩 위 좁은 공간에만. 다른 곳 사용 금지. |
| xs | `text-xs` | 12px | 16px | 배지, 캡션 |
| sm | `text-sm` | 14px | 20px | 라벨, 보조 텍스트 |
| base | `text-base` | 16px | 24px | 기본 본문 |
| lg | `text-lg` | 18px | 28px | 카드 제목 |
| xl | `text-xl` | 20px | 28px | 섹션 제목 |
| 2xl | `text-2xl` | 24px | 32px | 페이지 제목 |
| 3xl | `text-3xl` | 30px | 36px | 헬로 카드 메인 텍스트 |

### 폰트 굵기
| 용도 | Tailwind Class | Weight | 사용처 |
|------|---------------|--------|--------|
| 기본 | `font-normal` | 400 | 본문 텍스트 |
| 중간 | `font-medium` | 500 | 라벨, 버튼 |
| 반굵게 | `font-semibold` | 600 | 카드 제목, 탭 |
| 굵게 | `font-bold` | 700 | 헤더, 강조 텍스트 |

## 간격 시스템

### Spacing Scale (Tailwind 기본 4px grid)
| 이름 | Tailwind | Size | 사용처 |
|------|----------|------|--------|
| 1 | `1` | 4px | 작은 여백 |
| 2 | `2` | 8px | 텍스트 간 여백 |
| 3 | `3` | 12px | 카드 내부 패딩 |
| 4 | `4` | 16px | 컨테이너 패딩 |
| 5 | `5` | 20px | 섹션 간 여백 |
| 6 | `6` | 24px | 큰 여백 |

### 컨테이너
- **메인 컨테이너**: `px-4` (좌우 16px 패딩)
- **카드 패딩**: `p-3` (12px) 또는 `p-4` (16px)
- **버튼 패딩**: `px-4 py-2` (가로 16px, 세로 8px)
- **학생 데스크탑 거터** (desktop-fluid-20260925): 학생 `.desktop-shell` ≥1024px에서
  균일 `pc:px-6` (≈20px, PC 13.5px 루트 기준) — 헤더·배너·본문이 같은 거터로 정렬.
  `wide:px-8` 확장은 fluid 경로에서 쓰지 않는다. 모바일(<1024)·admin/trainer/auth는 기존 그대로.

## 화면 마감 v2 — 밝은 그라데이션·입체감·상자 줄이기 ⭐ (2026-11-10 belie 승인)

대시보드 시안 v2 승인(「좋다 스텝1,3에도 반영」). 정의 = `app/surfaces.css`. 적용 = 대시보드(맨 위 띠 = 진행 배너 + 매출·비용·영업이익, 모바일도 맨 위) · STEP 1 DB생산(전체 종합은 기존 결정대로 화면 아래) · STEP 3 일정·계약(주간 요약 띠, 하루 = 제목 줄, 미팅 = 줄). 「상자 다이어트」 규칙 위에 얹는다.

| 클래스 | 쓰는 곳 | 모양 |
|---|---|---|
| `.surface-hero` | 화면 맨 위 요약 **한 칸만** | 흰 바탕 + 왼쪽 위 아주 옅은 빨강(#fff1f1)·오른쪽 위 아주 옅은 하늘(#e8f0ff) 번짐, 둥근 1rem, 옅은 그림자 |
| `.surface-panel` | 화면의 큰 구역 하나(2026-11-11 추가) | 흰 판, 1px 테두리 #e6e9ee, 둥근 1rem, 옅은 그림자, 판 사이 16px. 판 안에는 상자를 다시 만들지 않는다 |
| `.section-head` | 구역 제목(상자 대신) | 14px 진한 굵은 제목(모든 판 제목 통일) + 아래 구분선 #edf0f4, 가운데 정렬·왼쪽부터(오른쪽 붙일 것은 `ml-auto`) |
| `.stat-split` | 요약 숫자 칸 나누기 | 칸 사이 세로 선, 칸마다 상자 없음 |
| `.stat-split-pc` | 폰은 쌓고 PC(1024~)만 나누기 | PC 에서만 칸 사이 세로 선 |
| `.list-row` | 목록 줄 | 아래 구분선 #f1f5f9, 마지막 줄은 선 없음 |
| `.bar-brand` | 진행 막대 채움 | 빨강 가로 그라데이션 |
| `.btn-depth-blue` / `.btn-depth-red` | 흰 글자 주 버튼 | 위가 한 단계 밝은 세로 그라데이션(파랑 #356af0→#1d4ed8, 빨강 #e02a2b→#b81011) + 제 색 그림자, 누르면 그림자 줄고 1px 내려감, 비활성은 회색(slate-200 바탕·slate-500 글자) |

- 하지 않는 것: 버튼 위쪽 광택, 진한 두 색 그라데이션, 굵은 테두리, 빛 반사, 유리 재질(Solid Glass 기각 2026-10-24).
- 2026-11-11 보정(belie 「더 정신없어졌다, 섹션 구분은 있어야」): 큰 구역마다 `.surface-panel` 흰 판 하나로 나눈다(대시보드 각 구역·차트, STEP 1 채널 고르기·목록·합계, STEP 3 하루). 판 안의 색 상자(영업생산성 그라데이션 등)는 선 하나로 바꾸고, 판 제목은 14px 하나로 맞춘다.
- 둥근 상자는 화면 틀·구역 판·팝업/서랍·떠 있는 버튼까지. 칩은 둥근 모양 유지. 표·입력칸·목록 행은 평면.

## 상자 다이어트 — 테두리·카드 규칙 ⭐ (2026-10-26 belie 승인)

화면이 「상자 안에 상자」로 답답하고 공간을 낭비하던 문제(수강생 목록 1인 상자 4~5단, 상자 6개 넘는 화면 파일 19개)를 막는 규칙. 새 화면·수정 화면 모두 적용, 기획 원본은 아티팩트 「박스 다이어트 기획」.

1. **상자는 2단까지.** 페이지 영역(또는 서랍·모달) → 카드까지만. 카드 안에서 또 상자를 만들지 않는다.
2. **목록은 줄로.** 같은 종류가 반복되면(수강생·DB·계약·미팅) 카드 묶음 대신 줄 + 아래 구분선(`border-b border-slate-100 last:border-b-0`). 카드는 하나씩 열고 닫는 독립된 것에만.
3. **묶음은 제목과 여백으로.** 구역은 상자 대신 작은 굵은 제목 + 위 여백 16~24px, 필요하면 제목 아래 선 하나(`border-b`). 예: 수강생 목록 팀 묶음 = 제목 줄 + 아래 선.
4. **입력칸은 내용 너비.** 고르기·짧은 입력은 글자 길이만큼. 꽉 채우기는 열을 맞춰야 하는 입력 양식에서만. 자주 안 바꾸는 값은 글자 버튼(「팀 변경」)을 눌렀을 때만 입력칸을 연다.
5. **테두리 아니면 그림자, 하나만.** 그림자(`shadow-*`)는 떠 있는 것(모달·팝오버·오른쪽 아래 버튼)에만.
6. **여백은 두 가지 리듬.** 4px 단위, 묶음 안 4~8px · 묶음 사이 16~24px. 같은 간격 반복으로 묶음을 지우지 않는다.
7. **상태는 칩·색 글자로.** 칩이 이미 상태를 말하면 그걸 감싸는 상자를 빼고, 꼭 봐야 하는 알림 하나만 왼쪽 색 띠로 강조한다.

좁은 화면 주의: 이 레포의 `sm` 은 390px(폰)이다. 「폰에서는 숨김」은 `hidden 2xl:inline`(768px+)으로 쓴다.

## Border Radius

| 크기 | Tailwind Class | Size | 사용처 |
|------|---------------|------|--------|
| 기본 | `rounded-lg` | 8px | 카드, 입력 필드 |
| 크게 | `rounded-xl` | 12px | 모달, 바텀시트 |
| 매우 크게 | `rounded-2xl` | 16px | 헬로 카드, 메인 컨테이너 |
| 원형 | `rounded-full` | 50% | 아바타, 원형 버튼 |

## 그림자 (Shadow)

### 기본 그림자
| 크기 | Tailwind Class | CSS | 사용처 |
|------|---------------|-----|--------|
| 작게 | `shadow-sm` | `0 1px 2px rgba(0,0,0,0.05)` | 바깥 카드(테두리 없을 때만 — 상자 다이어트 규칙 5) |
| 크게 | `shadow-lg` | `0 10px 15px rgba(0,0,0,0.1)` | 모달, 드롭다운 |

### 컬러 그림자 (강조용)
```css
shadow-lg shadow-blue-500/25   /* 파란색 25% 투명도 */
shadow-lg shadow-green-500/25  /* 초록색 25% 투명도 */
```

## Z-Index & Sticky 적층 ⭐

화면의 sticky/fixed 적층은 `tailwind.config.ts > theme.extend.spacing`을 사용한다. 반응형 높이 정본은 `app/globals.css`의 `--app-header-height`이며 `@screen 2xl`은 저장소 설정의 768px을 따른다.

| 토큰 | <768px (루트 16px) | 768~1023px (루트 16px) | PC 1024px+ (루트 13.5px) | 사용 |
|---|---|---|---|---|
| `app-header` | 6rem / 96px | 3.5rem / 56px | 3.5rem / 47.25px | `h-app-header`, `top-app-header` |
| `app-content` | 9rem / 144px | 6.5rem / 104px | 6.5rem / 87.75px | `calc(var(--app-header-height) + 3rem)`, `top-app-content` |
| `app-calendar-panel` | PC 전용 | PC 전용 | 11.25rem / 151.875px | PC 헤더6.5 + 월 이동4.25 + 여백0.5rem. `pc:top-app-calendar-panel` |

| 레이어 | 컴포넌트 | z-index | top | 높이 |
|---|---|---|---|---|
| 1 | `TopHeader` 브랜드 바 | `z-50` | `top-0` | `h-app-header`: <768px 두 행 6rem, >=768px 한 행 3.5rem |
| 2 | 페이지 배너(TopHeader 내부) | `z-40` | `top-app-header` | `h-12` 3rem |
| 3 | 대시보드 날짜·진행 / 컨택 주차 / 일정 WeekHeader + SummaryBar / 캘린더 월 이동 / 수납 검색·상세 / 트레이너 기수 | 기존 소비자 z-index 유지 | `top-app-content` | 내용에 따라 가변 |
| 3a | 실무/수납 D R5 승인 대기: <=767 전용 알림 portal / >=768 기존 상세 상태 줄 | portal `z-40` / 기존 줄 `z-20` | portal `calc(var(--app-header-height) + 2px)`·right12 / 기존 줄 `top-app-content` | portal 최소44px·알림30px·undo44px, 본문 예약0 / 기존 줄24px·행동36px |
| 3b | 실무/수납 상세 섹션 제목 `.payment-sticky-title` | `z-10` | D R5 <=767 `top-app-content` / 768~1279 inline `calc(var(--app-header-height) + 4.5rem)`, 상태 행동 `+ 5.25rem` / 1280 이상 PC 열 안 `0` | 내용 |
| 4 | 모달/Toast/Sheet 등 floating | `z-50` 이상(별도) | — | — |
| 최상단 | `IdentityGuard` 「다른 분의 화면으로 바뀌었어요」 차단막 (`<dialog>.showModal()` — 기본 대화상자보다도 위) | `z-[20000]` — 저장 창·로딩·팝오버·DB 시트 공급처 목록(10000)보다 위. 더 높은 층을 만들면 `identity-guard-layer` 시험이 실패한다 | `inset-0` | 전체 |
| 3c | 우하단 「오늘 챙길 일」 빠른 보기 버튼 / 창 (`followups-launcher.css`) | 버튼 `45`(헤더·탭바·모달 아래) / 열린 창 `55`(고정 요약줄 위, 로딩 팝업 아래) | 모바일 bottom `var(--app-tabbar-height) + 12px` · PC bottom 20px · 오른쪽 모바일 16px / PC 24px(안전영역 더함) | 버튼 56px · 창 최대 360px |
| 0 | 본문 `main`, 대시보드 매출·비용·영업이익 | 없음 | — | 일반 흐름 |
| -1 | `BottomNav`(모바일) | `z-50`(fixed bottom) | bottom-0 | `h-[60px]` |

**규칙**:

- 모바일 첫 행은 로고·대시보드·역할 전환, 정보 행은 이름·별도 대리접속 표식·D-day다. 2xl(768px)부터 한 행이다.
- 헤더 높이와 배너 top은 `app-header`, 모든 페이지 sticky는 헤더+배너 합인 `app-content`를 공유한다. 각 소비자에 고정 104px이나 별도 breakpoint를 복제하지 않는다.
- 360/390px 실제 스크롤에서 수납 검색 sticky 상단은 배너 하단 144px과 일치해야 한다. PC 실제 px는 전역 루트 13.5px로 환산한다. PC 캘린더 상세의 `app-calendar-panel`은 11.25rem을 유지한다.
- 일정 WeekHeader + SummaryBar처럼 함께 고정할 영역은 한 부모에 묶는다. 대시보드도 페이지 래퍼만 sticky이며 `DashboardProgressBanner` 자체에는 중복 지정하지 않는다.
- D-day는 공용 헤더 정보 영역에 보존한다. 매출·비용·영업이익은 일반 본문에서 함께 스크롤하며 고정 영역에 포함하지 않는다.
- 모달은 별도 z-stack(`z-50` 이상)을 사용한다.
- 실무/수납 상세 섹션 제목은 터치 기기에서 상세 안 입력칸에 포커스가 있으면(키보드) 고정을 푼다 — 위에 붙는 줄이 키보드 위 입력칸을 가리지 않게. 업체 이름 줄은 남는다.

### Overlay 토큰 (전역 로딩 팝업 — loading-overlay) ⭐
`LoadingOverlay` 의 글래스·글로우·z 는 arbitrary 직박 대신 아래 값으로 고정
(구현 = `app/globals.css` `.lo-*`). 브랜드색은 `#d71617`(brand-red) 재사용.

**2026-12-17 — 브랜드별 강조색(ADR-0044).** 링·궤도점·아래 광선·카드 글로우는 `.lo-card` 의 `--lo-accent`(RGB 세 숫자) 하나로 칠한다. 기본 `215 22 23`(brand-red), 상시형 조직 사람(`data-brand="gyeongyeong"`, 링 안 로고 = 경영일지)은 `29 78 216`(blue-700, 경영일지 브랜드 파랑). 세피 화면은 그대로 빨강.

**2026-07-15 — 카드 = 다크 → 라이트 프로스트 글래스로 전환.** 링 안 마크가 `S` 글자 →
**세일즈PT 로고 원본**(`/salespt-logo.png`, 무가공)으로 바뀌었고, 로고의 "세일즈"·영문 글자가
검정이라 다크 카드에서 묻혔다. **에셋을 고치지 않고 배경을 바꾸는 것이 정본**(belie 지시).

| 용도 | 값 | 비고 |
|---|---|---|
| z-index | `z-[400]` | 모달(z-50대)보다 위 — 로딩은 최상단 |
| dim 배경 | `rgba(10,10,14,0.55)` + `blur(2px)` | 전체 덮기(safe-area 무시). **어둡게 유지** — 라이트 카드 대비 확보 |
| 글래스 카드 | `rgba(255,255,255,0.82)` + `blur(12px)` | **반투명 라이트**(구: `rgba(22,22,28,0.72)` 다크) |
| 카드 테두리·글로우 | `0 0 0 1px rgba(0,0,0,0.06)` + `0 8px 40px rgba(215,22,23,0.18)` | 흰 카드용 다크 헤어라인 + **톤다운** 빨강 글로우(구 0.28) |
| 문구 색 | `text-slate-800` | 다크 잉크 (구: `text-white/90` — 흰 카드에선 안 보임) |
| 링 지름 | `h-24 w-24` = **6rem** (모바일 96px · **PC 81px** — 아래 PC 밀도 스케일 적용) | 로고(3:1 워드마크) 수납 위해 5rem → 6rem 확대 |
| 궤도점 회전 | **`.lo-orbit`(= 링과 같은 박스 `inset-0`) 자체를 회전** — origin 기본값(중심) | ⚠️점(`::before`)에 **px 고정 `transform-origin` 금지** — rem 링과 어긋나 PC 에서 점이 링 밖으로 튄다(2026-07-15 수리) |
| 링 안 로고 | `/salespt-logo.png` · `width:100%` + `padding: 0 0.75rem` · `object-contain` | **원본 무가공**. 실효 크기 ≈ 72×24px(모바일) — 헤더 로고(`h-6`=24px)와 같은 급. 장식(`alt=""`) — 문구는 오버레이 `aria-label` 이 읽음. 여백을 더 줄이면 호흡(scale) 때 링에 닿는다 |
| 링/점/라인 | `#d71617` (conic·점·sweep) | brand-red. 흰 배경에서 대비 상승 — 값 그대로 유지 |

- 모션: `prefers-reduced-motion: reduce` 면 키프레임 비활성 + 정적 링/문구(globals.css 폴백).
  `.lo-core` 호흡(`lo-breathe`)은 로고에 그대로 적용된다.

## Breakpoints (반응형)

| 이름 | Min Width | 설명 | 우선순위 |
|------|-----------|------|----------|
| base | 375px | 모바일 기본 | Primary |
| sm | 640px | 큰 모바일 | Secondary |
| md | 768px | 태블릿 | Secondary |
| lg | 1024px+ | 데스크탑 | Secondary |

**설계 원칙**: 모바일 우선 (Mobile First) - 375px 기준으로 설계 후 확장

## 상호작용 (Interaction)

### 터치 타겟
- **누르는 영역**: 최소 44px (접근성 기준). 보이는 모양을 키워서 채우지 않고 아래 `hit-44`·`hit-44-y` 로 깐다. 글 입력·선택 칸(`input`·`select`)은 가상 요소를 달 수 없어 보이는 높이가 곧 누르는 높이다.
- **보이는 높이 — 폰·태블릿(1024px 미만), 2026-12-06 belie 「줄어든 토글 높이로 기준을 바꾸고 다 줄여줘」**: 폰은 루트 글자가 16px 이라 같은 rem 클래스도 PC(13.5px)보다 19% 크게 보인다. 그래서 폰은 아래 px 높이를 쓰고, PC 는 `pc:` 로 기존 클래스를 그대로 둔다.
  - **전환·세그먼트·분류 칩: 28px(`h-7`) + `hit-44-y`**. 기준 = 대시보드 「오늘 챙길 일」 칩·보기 전환(#1506·#1508). 바탕 상자가 있으면 상자 안쪽 여백만큼 커진다(`p-0.5` → 32px, `p-1` → 36px).
  - **입력 줄: 32px(`h-8`)** — 글 입력·날짜(`DateInputCustom compact`)·시간·선택 칸과, 그 줄에 같이 놓이는 추가·저장·취소·자세히 버튼, 줄 단위 점선 추가 버튼(「진행 추가」 등).
  - **달력 팝업**: 날짜 칸 32px(칸 사이 2px 라 누름 영역은 넓히지 않음), 이전/다음·오늘·지우기·닫기 28px + 세로 44px 누름 영역(`app/globals.css`).
  - **44px 유지**: 창·아래 시트 맨 아래 폭 전체 주 실행 버튼(저장 등 한 개), 화면 위 도구·메뉴 버튼, 아이콘만 있는 버튼(`w-11 h-11`).
  - 적용(2026-12-06): 실무/수납 진행건(진행 카드 입력·할 일 줄 「+ 결과」「+ 다음」·할 일 추가 줄·Todo/History 전환·「자세히」 창 날짜·시·분·진행 추가·계약해지·삭제), 업체/진행기관 전환, 영업기록 없이 업체추가, 달력 팝업. 다른 화면은 아직 옛 높이 — 손볼 때 이 기준으로 맞춘다.
  - 적용(2027-01-02): 실무/수납 모바일의 「진행 기록 | 업체 정보」·「기본 | 채운 항목 | 전체」·「할 일별 | 시간순」·글자 크기 조절 — 상자 34px(단추 28px, 글자 크기 단추는 32px), 누르는 세로 범위 44px.
  - 적용(2026-12-28): 대시보드 「오늘 챙길 일」을 펼친 창(`.tz-inline`) — 결과 단추·사유 단추·저장·「탭에서 보기」까지 32px 하나로(belie 「작은 것 기준으로 전부」). PC 도 같은 32px.
  - 적용(2027-01-02, belie 「목업 크기 32px로 맞춰서」): 미팅 창(`.wb-body`, `meeting-pop.css`)은 대시보드뿐 아니라 일정·계약과 캘린더에서도 폰·PC 모두 32px. 메모는 32px 에서 쓰기 시작하면 56px, 폰에서 누르는 자리는 `::after` 로 44px(글을 적는 칸은 32px).
- **보이지 않는 누름 영역 `hit-44`** (2026-11-10 결정 2-A, `app/globals.css` `@layer utilities`): 보이는 크기는 그대로 두고 `::after` 를 가운데 맞춰 최소 44×44px 로 깐다. 작은 −/＋·글자 버튼·✕ 처럼 모양을 키울 수 없는 곳에 쓴다.
  - 이웃 버튼과 누름 영역이 겹치지 않도록 작은 버튼 사이 간격은 **8px(`gap-2`) 이상**. 컨택 −/＋(30px) 는 사이 숫자칸 32px + 간격 8px 라 겹치지 않는다.
  - 서로 붙은 세그먼트(일정 시간 `:00 :15 :30 :45`)는 가로로 넓히면 이웃을 덮으므로 **세로만 넓히는 `hit-44-y`**. 부모 `overflow-hidden` 이 있으면 잘리니 빼고 첫·끝 버튼에 `rounded-l-md`/`rounded-r-md`.
  - 적용(2026-11-10): 컨택 −/＋, DB 카드 「삭제」·×, 일정 변경·취소 사유 버튼, 시간 분 세그먼트, 수강생 카드 「담당」·「팀 변경」, 글자 크기 −/+.
  - 줄바꿈되는 사유 버튼 줄(위아래 간격 8px)은 세로로 일부 겹친다 — 겹친 곳은 뒤 버튼이 받는다(보이는 위치와 같은 순서).

### 애니메이션
```css
transition: all 0.15s ease;  /* 기본 전환 */
transition: transform 0.2s;  /* hover/tap 효과 */
```

### 상태 변화
- **hover**: `hover:opacity-80`
- **active**: `active:scale-95`
- **focus**: `focus:outline-2 focus:outline-blue-500`

## 사용 예시

### 채널 배지 구현
```html
<!-- 매입DB 배지 -->
<span class="px-2 py-1 text-xs font-medium bg-blue-100 text-blue-700 rounded">매입DB</span>

<!-- 직접생산 배지 -->
<span class="px-2 py-1 text-xs font-medium bg-green-100 text-green-700 rounded">직접생산</span>
```

### 재무 카드 구현
```html
<!-- 영업이익 양수 -->
<div class="bg-blue-50 text-blue-700 p-3 rounded-lg">
  <span class="text-sm">영업이익</span>
  <span class="text-xl font-bold">+125만원</span>
</div>

<!-- 영업이익 음수 -->
<div class="bg-red-50 text-red-600 p-3 rounded-lg">
  <span class="text-sm">영업이익</span>
  <span class="text-xl font-bold">-35만원</span>
</div>
```

---

💡 **중요 원칙**
1. **임의 값 금지**: `text-[15px]` 같은 arbitrary value 사용 금지
2. **채널 색상 고정**: 4개 채널 색상은 절대 변경하지 말 것
3. **재무 색상 일관성**: 양수/음수에 따른 색상 규칙 준수
4. **토큰 우선**: 새로운 색상이 필요하면 토큰 먼저 정의
5. **상태 색상 SSOT**: 미팅 상태 5색은 `components.md`와 1:1 일치 (변경 시 양쪽 동시 갱신)

---

## 변경 이력

| 날짜 | 변경 내용 | 출처 |
|---|---|---|
| 2026-11-10 | 디자인 B: 앱 전체 `gray-*` → `slate-*`, 흰 글자 파란 버튼 `bg-blue-500/600` → `bg-blue-700`(hover 800) | 사용자 승인 「A+B」 |
| 2026-04-27 | 미팅 상태 색상: 3종(예약 파랑/완료 초록/취소 빨강) → **5종**(예약 amber/계약 green/완료 **orange**/변경 purple/취소 red) | 클로드코드 검증 #5 |
| 2026-04-27 | "완료=초록"의 의미 오류 정정: **완료=주황** (계약X 의미). 초록은 계약 전용 | 동일 |
| 2026-04-27 | 시각 강도 규칙 추가 (계약 강조, 변경/취소 흐림) | 동일 |
---

## 반응형 브레이크포인트 (2026-06-02 데스크탑 개선)

`tailwind.config.ts > theme.screens` — 모바일 우선(xs~2xl) + 데스크탑(pc/wide):

| 이름 | px | 기기/용도 |
|---|---|---|
| `xs` | 360 | Galaxy S 기본(최소 폭) |
| `sm` | 390 | iPhone 12~17e |
| `md` | 402 | iPhone 17/16 Pro |
| `lg` | 430 | iPhone Pro Max/Plus |
| `xl` | 480 | Galaxy Ultra |
| `2xl` | 768 | 태블릿 |
| **`pc`** ⭐ | **1024** | **데스크탑(노트북)** |
| **`wide`** ⭐ | **1280** | **와이드 데스크탑** |

**규칙**: 데스크탑 전용 스타일은 반드시 `pc:`/`wide:` 프리픽스. `lg`/`xl`/`2xl` 은 폰/태블릿이므로 데스크탑 의미로 쓰지 말 것. 페이지 폭은 `PageContainer`(components.md §10)로 통일.

### CSS 색·글자 변수 (2026-11-10 refactor/dbsheet-design-a)
손으로 쓴 CSS 파일(DB관리시트 9개 · 오늘 챙길 일 · 사서함 · 오류 신고 · 알림 · 교육일지)은 `#색` 대신 `app/globals.css` 「앱 공용 색·글자 변수」의
`--ui-*` 변수를 쓴다. 값은 Tailwind 기본 팔레트와 같다(새 색 없음). `tests/structural/css-color-vars.test.ts` 가 #색·px 글자를 막는다.

| 변수 | 값 | 용도 |
|---|---|---|
| `--ui-text` | #0f172a (slate-900) | 진한 글자·제목 |
| `--ui-text-body` | #334155 (slate-700) | 일반 글자 |
| `--ui-text-muted` | #475569 (slate-600) | 보조 글자 |
| `--ui-text-subtle` | #64748b (slate-500) | 옅은 보조 글자 — **흰 바탕 글자의 하한**(4.8:1) |
| `--ui-icon-faint` | #94a3b8 (slate-400) | 글자 금지(2.6:1). 비활성·끌기 중·장식선만 |
| `--ui-border` / `--ui-border-strong` | #e2e8f0 / #cbd5e1 | 선 / 진한 선·입력 칸 |
| `--ui-surface` / `-subtle` / `-muted` | #fff / #f8fafc / #f1f5f9 | 바탕 / 옅은 바탕 / 회색 바탕 |
| `--ui-scrim` | rgba(15,23,42,.45) (slate-900 45%) | 스포트라이트 음영 — 지금 볼 곳 밖을 어둡게(DB 추가 확인 화면) |
| `--ui-white` · `--ui-black` | #fff · #000 | 진한 바탕 위 흰 글자 · 그림자 |
| `--ui-accent` | #2563eb (blue-600) | 강조 · **흰 글자 파란 버튼 바탕** |
| `--ui-accent-strong` | #1d4ed8 (blue-700) | 강조 글자 · 버튼 누름 |
| `--ui-accent-bright` | #3b82f6 (blue-500) | 초점 테두리·선만 — 흰 글자 바탕 금지(3.7:1) |
| `--ui-accent-soft` | #eff6ff (blue-50) | 선택 바탕 |
| `--ui-brand-red` / `-dark` | #d71617 / #b91213 | 브랜드 빨강 |
| `--ui-ch-purchase·direct·banner·call` | #1d4ed8·#15803d·#b45309·#7c3aed | 채널 4색 진한값(위 §채널별 색상과 같음) |
| `--ui-<색>-<단계>` | Tailwind 같은 값 | 그 밖의 상태색(예 `--ui-amber-800`). 중간 단계 25·40·60·75·150·250·750 은 기존 화면이 쓰던 색 |

- 투명도가 있는 색은 `color-mix(in srgb, var(--ui-text) 15%, transparent)` 로 쓴다(옛 `#0f172a26` 과 같은 색).
- **글자 크기**: px 글자는 `calc(N * var(--app-px, 1px) * var(--font-scale, 1))`(globals.css 와 같은 방식) — 「글자 크게」와 좁은 화면 축소가 먹는다.
  12px 보다 작으면 `calc(max(N, var(--ui-fs-floor, 0)) * …)` — `--ui-fs-floor` 는 폰·태블릿(<1024px) 12, PC 0. 즉 **폰 글자 하한 12px, PC 는 원래 px**.
  단계는 10·11·12·13·14·15·16·18·20·22·24px(9·10.5·11.5·17·19·21·26px 은 가까운 단계로 맞췄다). rem 글자는 `calc(Nrem * var(--font-scale, 1))`.
- 대비 정리(2026-11-10): 흰 바탕 보조 글자 slate-400 → slate-500, 흰 글자 파란 버튼 blue-500 → blue-600(누름 blue-700), 오늘 활동 초록 버튼 emerald-600 → emerald-700.
- DB관리시트 표 열 너비 손잡이는 터치 화면(`@media (hover: none)`)에서 늘 보이는 가는 세로줄.

### 노션 색 9종 (2026-11-22 feat/training-log-notion-visuals)
트레이닝일지 본문이 노션의 글자색·배경색을 그대로 보여 주려고 더한 변수. 배경색은 노션 밝은 화면 값, 글자색은 흰 바탕 대비 4.5:1 을 넘도록 노션 값보다 조금 짙다. 일지 본문(`training-log.css`) 밖에서는 쓰지 않는다.

| 색 | 글자 `--ui-notion-*-text` | 배경 `--ui-notion-*-bg` |
|---|---|---|
| gray | #6b6a66 | #f1f1ef |
| brown | #8a5a44 | #f4eeee |
| orange | #b35a05 | #fbecdd |
| yellow | #8f6410 | #fbf3db |
| green | #37704f | #edf3ec |
| blue | #2a6f97 | #e7f3f8 |
| purple | #7d54a0 | #f4f0f7 |
| pink | #a93f78 | #f9eef3 |
| red | #c13a35 | #fdebec |

## 데스크탑 글래스 (scoped, 2026-09-25)

승인 목업값 그대로 — 새 토큰 발명 없음. 전부 `globals.css` 「Desktop glass shell」
(`>=1024px` + `.desktop-shell` 안쪽 전용, 폰 무변경).

| 용도 | 값 | 비고 |
|---|---|---|
| 사이드바 면 | `rgb(255 255 255 / 55%)` + `blur(24px) saturate(150%)` | 미지원 폴백 `rgb(255 255 255 / 88%)` |
| 헤더 면 | `rgb(255 255 255 / 72%)` + `blur(24px) saturate(150%)` | 글자는 불투명 유지 |
| 헤어라인 | `rgb(15 23 42 / 9%)` | inset 하이라이트 `rgb(255 255 255 / 55%)` 동반 |
| 배경 | `#eef2f6` + blue/lilac/mint radial 각 10% | quiet 유지, reduced-transparency 시 `#f1f5f9` 평면 |
| 사이드바 폭 | `224px` 고정 | `w-60` 은 13.5px 루트에서 ~202px 로 줄어 명시 |


### DB관리시트 압축 도구 (2026-10-13)
독립 UI B: 모바일(<=1023) 제목줄 설정·추가·붙여넣기3각44px 원형/아이콘18stroke1.75, A의 기존 scoped Liquid Glass 값을 소비한다. 아래 검색·유입일·상태는 실제 접점34px/한 줄, 목록48px 두 줄·업체13/식별12. PC는 기존26px app-header-pill·글자11과 필터 상태를 보존한다.
- 날짜/상태 필터 제목은 slate500 #64748b, 미선택 항목 글씨는 slate600 #475569로 통일한다. 선택 배경은 날짜 teal700 #0f766e·상태 보라 #7c3aed, 선택 글씨는 흰색이며 공용 PeriodPicker 기본색은 유지한다. 날짜/상태 그룹은 중립 slate200/65·선 slate200/80, 모바일 불필요 inset0·PC inner 음영 유지. 고정 업체 열 경계는 slate fade8%→0/6px이며 drag 삽입 after와 별도 before/pointer-events:none.
- 보기 옵션40: centered/viewport 여백12/radius16/내용 높이·최대100dvh-24, body만 overflow auto. close/reset 버튼44, 정렬/표와 보기 항목2열. 유입일·상태 anchored110, 보기 옵션100, 기존 중첩 portal120. 선택/초점/disabled 규칙 유지. C에서 정상 유입 두 상태만 아이콘 표시하며 투영 오류는 기존 sheet-error의 명시 alert/write0로 구분한다(새 토큰·레이아웃 변경 없음).

### 대시보드 후속 업무 압축 규격 (2026-10-13)
- 기존 slate 카드(테두리 slate-200, radius16, padding12), 7일 넘게 밀림(옛 「장기누락」) rose-700·밀림(옛 「경과」) amber-800·오늘 blue-700 색을 재사용한다.
- **할 일 구역(2026-11-24)**: 비율 막대·칩 점 = rose-600 / amber-500 / blue-500(`--ui-accent-bright`) / 오늘 처리 emerald-600 / 날짜 확인 `--ui-border-strong`. 건수 26px/800, 줄 13px, 보조 11px(폰 12px 하한). 줄 격자 `minmax(3.5rem,max-content) minmax(0,1fr) auto`.
- **움직임(2026-11-24)**: 이어지는 전환 240ms(빠지는 줄 120ms)·칩 표시 220ms, 모두 `cubic-bezier(0.2, 0.8, 0.2, 1)`(fx-* 와 같은 감속 곡선), 튕김 없음. `prefers-reduced-motion: reduce` 면 전환을 시작하지 않고 표시는 즉시 옮긴다. View Transitions 미지원 브라우저는 즉시 전환. 이름·길이는 `html.tz-vt` 아래에만 걸어 다른 화면에 영향이 없다.
- STEP 요약: PC 숫자 버튼 높이28, 모바일44; 행간 padding5. 상세 popover 폭440 이하·화면여백12·최대높이520, 작은 화면은 100dvh-24. 숫자 앵커와 간격8.
- 상세 본문: 업체명15/700, 행동13/600, 설명11. 관련정보2열, 항목gap8×12, 정보영역padding10. 상세CTA PC36/모바일44. 그림자 #0f172a26은 떠 있는 목록에만 적용한다.
- 주간목표: PT과제 한줄 padding6×8·글씨11, 목표간 화살표 slate-400. 원 지름은 기존 모바일48/PC64를 그대로 사용한다.

### 수납 Liquid Glass 모바일 도구 (2026-10-17)
- 승인 A payment 헤더는 `CompanyInfoHeader`의 실제 칸 폭 기반 한 줄이다. 저장 상태가 있으면64px를 먼저 배정한 가용 폭560 이상 텍스트 도구·font, 350 이상 아이콘3+더보기, 미만 문서 아이콘+더보기로 이동한다. header44/주도구44×44/gap4/padding0×4, 모바일 닫힘 title36/padding8×12/outer38 예외를 보존한다. 더보기 안 TXT/팝업의 명시 문구·font±44와 닫기44를 유지하며 기능을 숨기거나 접점을 줄이지 않는다.
- D R7 PC status는 기존 제목줄/기본너비 옆 slot에만 배치해 별도 본문 높이를 예약하지 않는다. `[data-payment-pc-status] button` 최소높이44px(PC rem 축소와 무관), overlay/absolute0·실패본문사유/원래 undo조건 유지. PC1280에서 제목줄7.25px 증가를 포함한 순 본문절감40px 실측이며 다른 폭의 절감값으로 일반화하지 않는다. 모바일R5 토큰/portal과 R6 제목 규격은 불변이다.
- 공통 disclosure 토큰은 기존 Lucide down16/stroke1.75/round caps/currentColor, 닫힘0/열림180도, 전환150ms·reduced-motion0이다. 부모가 native button/summary의 aria와 키보드를 소유한다. native summary opt-in `.disclosure-summary`만 marker를 제거한다. 공통 아이콘 규격은 nav/select/sort와 구분한다.
- 공통 `components/ui/liquid-glass-tools.css`의 명시 group scope만 사용한다. ink#334155, 투명 중간층/얇은 흰 반사·이중 rim, blur18/saturate180, 하단 slate20%/radial10%/base10%·shadow28%/6%. pseudo는 pointer-events:none. backdrop 미지원/투명도 줄이기/대비 강화는 불투명 대체, forced-colors는 시스템색·blur/반사/전환0, reduced-motion 전환0.
- payment 4도구: 높이·최소폭44px/radius13/아이콘19/stroke1.7, gap0·하단12. 앞3 고정44, 검색 접힘/editor 모두 나머지 폭 flex·기존 검색 label 표시. 다른 도구 확장 시 검색과 나머지 폭 분배/최소44/한 줄. 320 row304에서44/44/44/172,375 row359에서44/44/44/227. 검색 활성 blue6px점/ring·focus2px 유지.
- payment compact 본문은 optional opt-in·<=767px: page gutter8/inline6/body·group6, 도구 아이콘18stroke1.75, native선택2각34/gap6/radius9/글자12·입력13px×기존fontscale를 보존한다. header font±는44px이며 좁으면 더보기 안으로 이동한다. non-payment 도구 배치는 불변이다.
- 기존 세 제목의 모바일 닫힘36/38 예외는 유지하고 일반 터치 최소44 기준은 바꾸지 않는다. 현재 CI는 별도 도구 행 대신 실제 폭 기반 더보기를 사용한다. menu top48/minwidth220/padding12/gap8/radius12/slate300 border·white surface, header와 메뉴 도구 hit44px, focus slate500 2px이다. 아이콘 단독 label 숨김은 primary toolbar에만 적용하며 메뉴 안 기능명은 항상 보인다. 저장 알림/undo/본문 입력 규칙은 불변이다.
- D R5 승인 대기 저장 알림은 같은 `.payment-mobile-tools` optical scope의 공통 glass 변수/폴백을 재사용한다. payment 전용 portal은 right12/top=header+2·최소높이44·gap6·최대폭viewport−140, 오른쪽 live 슬롯88px/왼쪽 독립 undo44로 알림 전중후 x/y를 고정한다(본문 예약0). pill은 padding5×8/radius999/글자12·600·line18/높이30, 체크16·stroke1.7/fx-pop .24s·진입fx-fade .16s/성공#047857·emerald12% glow9px·공통 rim glint, 사라짐160ms다. 텍스트는 저장중/실제 ACK 저장완료 한 줄만, reduced-motion은 animation/transition0·forced-colors는 시스템색/반사0. <=767 기존 일반 rail·margin·추가 sticky offset은 제거하고 >=768 기존 표현은 유지한다.

### 공급처 성과 통합 셀 (2026-10-19)
- 수치12px/700/slate900, 비율11px/600/slate700, 보조10px/slate600. 지표 막대4px·상단간격3px·바탕slate300, 상담/미팅/계약은 기존 채널 blue/green/amber/purple의500/600/700, 혼합은slate500/600/700. 표 첫 열26%, 나머지4열 균등. 제목 옆 안내12px/18px/slate600·간격10px, 모바일11px로 다음 줄. 모바일 지표4열·간격4px, 셀 안 숫자와 비율(10px)은 세로 배치하고 순위 배지는 별도 줄로 두어 320px에서 잘림을 방지한다.

### 클릭 피드백 v5.1 (2026-12-17)

app/approved-motion.css의 장식 전용 색은 선택 파랑 #3157ec, 확인 청록 #03b7bc, 첫 경험 보라 #8852f6이다. NavSymbol의 --mark-ink / --mark-light는 단계별 색 한 쌍이다. 제목·금액·오류 본문은 기존 색과 위치를 유지한다. 눌림은 180~350ms, 이동·완료는 210~550ms이고 입력을 차단하지 않는다. 휴대폰은 767px 이하, PC는 1024px 이상이며 실무 작업판은 1280px 이상에서만 켠다.
