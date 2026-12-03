# 2026-12-04 02:30 fix/db-sort-step-ascending

- 목표: DB 목록 기본 정렬 STEP 낮은 순 → 최신 유입일, 업무도구 묶음 색 보라·빨강·주황 + 펼침 띠.
- 담당 파일: app/(app)/db-sheet/_components/{sort-rows.ts,Grid.tsx}, components/desktop/DesktopNav.tsx, components/work-tools/{WorkToolIcon.tsx,work-tools.css}, tests/components/{db-sheet-memo-typing,desktop-glass-shell}.test.ts, docs/design/components.md.
- 선행: 없음(master d6b1f8ee 기준).
- 검증: db-sheet 시험 636개·사이드탭 시험·tsc, 라이브 셸 실화면.
- 위험/복구: 표시·정렬만, 데이터 변경 없음. 문제 시 revert.
