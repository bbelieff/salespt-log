# 2026-12-04 — 대시보드 「오늘 챙길 일」에서 컨택 결과 바로 입력

- 목표: 첫 연락·다시 연락 줄을 대시보드를 떠나지 않고 끝낸다(belie 「다음 컨택 결과 입력도」). DB관리 탭 DB정보 창과 같은 입력·같은 저장.
- 담당 파일: app/(app)/dashboard/{page.tsx,_lib/useFollowUpLeadContact.tsx} · components/dashboard/{FollowUpRow.tsx,dashboard-task-zone.css} · tests/components/followup-lead-contact.test.ts · tests/browser/dashboard-followups-server.mjs(합성 서버 schedule·stage·meeting) · components.md · plan followup-lead-contact-inline(앞선 미팅 결과 plan 은 completed 로 이동).
- 변경: 연락 줄 「결과 입력」 → 대표·전화 걸기 · 컨택결과 6칸 · 다음 연락일(익일·1주일·1개월, 부재·재통화는 다음날 미리 채움) · 미팅예약 칸(날짜·시간·장소·예약비고) · 상담메모 · 다음 연락일만 정하기 · 장기관리·진행종료. 저장 = POST /api/db-sheet contact(오늘) → 다른 날짜면 schedule / 미팅예약은 save → meeting / stage. 미팅 결과 칸 맨 아래 링크 글자를 STEP 이름으로(「DB관리 탭에서 보기」).
- 제외: 부재 시각 기록·통화 녹음 정리·업체정보 편집(탭으로 이동).
- 검증·SHA·run: PR 본문에 기록.
- 다음: 진행기관·다음 할 일 → 직접 할 일. 30일 넘은 일 일괄 정리는 belie 결정 대기.
- 되돌리기: squash revert 1번(서버·데이터 구조 변경 없음).
