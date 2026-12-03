# 2026-12-03 01:30 feat/work-tools-directory

- 목표: 사이드바 「업무도구」 제목 → `/work-tools` 안내(입체 아이콘 + 한 줄 설명, 카드 = 바로가기).
- 담당 파일: lib/config/work-tools.ts, app/(app)/work-tools/page.tsx, components/work-tools/*, components/desktop/DesktopNav.tsx, tests/components/work-tools-directory.test.ts · desktop-glass-shell.test.ts, tests/structural/css-color-vars.test.ts, tests/browser/work-tools-live/*, docs/design/components.md.
- 선행: 없음(master 기준).
- 검증: 관련 시험 통과, 라이브 셸 목업 실화면 PC 1440(카드·사이드바 펼침/접힘)·폰 375(목록·메뉴 서랍).
- 위험/복구: 새 페이지 + 사이드바 제목 줄 링크만. 문제 시 이 PR revert.
