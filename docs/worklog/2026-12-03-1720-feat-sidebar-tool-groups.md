# 2026-12-03 17:20 feat/sidebar-tool-groups

- 목표: 사이드탭 업무도구를 안내 페이지와 같은 쓰는 때 순서·묶음 이름으로.
- 담당 파일: components/desktop/DesktopNav.tsx, lib/config/work-tools.ts(주석), tests/components/{desktop-glass-shell,desktop-nav,work-tools-directory}.test.ts, docs/design/components.md.
- 선행: 없음(master 8bb43d1e 기준, #1490 과 파일 겹침 없음).
- 검증: 관련 시험 4파일 53개 통과, 라이브 셸 PC 1440 펼침·축소 화면.
- 위험/복구: 사이드탭 줄 순서·묶음 이름만. 문제 시 이 PR revert.
