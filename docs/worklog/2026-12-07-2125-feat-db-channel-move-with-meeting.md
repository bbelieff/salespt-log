# 2026-12-07 21:25 — 미팅이 잡힌 DB 의 유형 바꾸기 서버 명령

- 목표: 3STEP 목업 「chmove」를 운영에 — 미팅이 잡힌 DB 도 유형(채널)을 바꾸고 미팅·일별 숫자를 함께 옮긴다. [plan](../plans/completed/db-channel-move-with-meeting.md) · [ADR-0040](../decisions/0040-three-step-sales-flow.md).
- 담당 파일: `lib/repo/db/db-sheet.ts`(`changeDbSheetChannel`) · `lib/repo/db/db-sheet-recording.ts`(`lineage` export) · `lib/service/db-sheet.ts`(`channel` 명령·미러) · `app/(app)/db-sheet/_components/{DbDetail.tsx,db-sheet-store.ts,use-db-sheet.ts}` · `app/(app)/db-sheet/page.tsx` · `app/(app)/db-sheet/absence-link.css` · 목업 하네스 mock · 시험 3개 · 문서.
- 자율결정: ① 미팅 계보는 지운 행을 빼고 옮김. ② 여러 줄 바꾸기는 미팅이 잡힌 줄을 DB정보로 안내(한 번 더 묻는 단계가 없어서). ③ 저장 중 다른 칸을 고친 줄도 미팅이 잡힌 DB 의 유형은 서버 값을 따른다(다음 저장이 옛 유형을 보내 거절되던 틈).
- 검증: PGlite(유입·컨택·생산·미팅예약 이동, 계보·다른 업체 미팅, 옛 리비전, 같은 유형), 서비스(명령 검사·미러 잡), 화면(확인 줄·실패·취소·잠금). check.sh·build·CI·배포 결과는 PR 본문.
- 위험·복구: 서버 쓰기는 명령을 누른 DB 한 줄과 그 미팅·일별 칸만. 마이그레이션 없음. 문제 시 squash revert 1번(화면이 다시 잠긴다).
