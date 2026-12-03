# 업무도구 안내 페이지

- 목적: 사이드바 「업무도구」 제목 줄을 누르면 도구 8개를 아이콘·한 줄 설명으로 보여 주고, 누르면 바로 그 도구로 간다(belie 2026-12-03).
- 승인: 화면 기획 아티팩트 「업무도구 안내 화면 기획」 — 묶음 3개 · 접힌 사이드바 공구 아이콘 · 설명 문구 모두 승인. 아이콘은 「기본을 토대로 좀 더 디테일하게 컬러링한 3D」.

## 변경
- `lib/config/work-tools.ts`: 도구 목록 정본(묶음·이름·설명·가는 곳), 드라이브 주소 규칙 `feedbackDriveUrl`.
- `app/(app)/work-tools/page.tsx` + `components/work-tools/WorkToolsDirectory.tsx`·`work-tools.css`·`WorkToolIcon.tsx`.
- `DesktopNav`: 업무도구 제목 줄 = `/work-tools` 링크, 접힌 상태 공구 아이콘. 기존 도구 행은 그대로.
- 라이브 셸 목업 `tests/browser/work-tools-live`.

## 수용 조건
- 묶음 3개 · 카드 8개, 카드 전체가 링크(앱 안 = 같은 탭, 바깥 = 새 탭 ↗, 드라이브 연결 전 = 연결 화면).
- PC 3열 카드, 폰 한 줄 목록, 가로 넘침 없음, 설명이 잘리지 않음.
- 시험: tests/components/work-tools-directory.test.ts, desktop-glass-shell 순서 갱신.
