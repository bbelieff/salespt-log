# 2026-12-12 13:00 — DB 추가 붙여넣기: 항목·값 한 줄 공급처 글

- 목표: 「지역 / 이름 / 전화번호 …」 공급처 글을 어떤 모양으로 복사해 붙여도 칸마다 들어가게. [plan](../plans/completed/db-import-inline-label.md).
- 담당 파일: `lib/analytics/db-import/adaptive-import.ts` · `tests/components/db-import-inline-label.test.ts`.
- 원인: 지난주 변경(#1507·#1511)은 이 경로를 바꾸지 않음. 탭(두 칸 표 복사)·한 줄 띄어쓰기 모양은 원래 못 읽던 경로.
- 검증: 시험 7개 + db-import·tests/lib 697개 통과, 합성 화면에서 줄 번갈아·탭 모양 모두 1건 인식. check.sh·CI·배포 결과는 PR 본문.
- 위험·복구: 서버·데이터 쓰기 없음. 문제 시 squash revert 1번.
