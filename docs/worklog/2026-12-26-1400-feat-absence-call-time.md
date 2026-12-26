## 2026-12-26 · 부재로 저장하면 전화를 건 시각도 함께 남기기

- 브랜치 `feat/absence-call-time`(기준 `f82f5265`). 요청: 부재만 저장하면 시각이 남지 않아 「지금까지 13시에 걸었어요. …」 안내와 다음 연락일 당일 다시 걸기 알림이 대부분의 사용자에게 나오지 않던 것을 고친다.
- 결정: 결과와 시각을 `contact` 명령 하나로 저장한다(선택 값 `hour`). 두 명령으로 나누면 앞만 저장될 수 있고, `absence` 명령은 지난 다음 연락일을 다시 잡아 사용자가 고른 날짜를 덮을 수 있다. 화면은 목업 2차로 belie 승인(2026-12-26 13:33 「지금 시각으로 시작」).
- 변경: 대시보드 연락 줄에 「건 시각」 한 줄(지금 시각으로 채움, 바꾸기·「기록 안 함」) · DB 목록 표는 지금 시각으로 바로 남기고 10초 알림에서 바꾸기·빼기 · DB정보는 부재 기록에 바로 한 줄 · `absence` 명령에 `replace`(시각 바꾸기를 한 번에, 다음 연락일은 그대로) · 8시 전·22시부터는 결과만 저장.
- 담당 파일: `lib/{types,service,repo/db}/db-sheet.ts` · `lib/util/week.ts` · `app/(app)/db-sheet/{page.tsx,_components/{CallHour,AbsenceLog}.tsx,_components/{db-sheet-store,use-db-sheet}.ts}` · `app/(app)/dashboard/_lib/useFollowUpLeadContact.tsx` · `components/ui/AppToast.tsx` · `components/dashboard/dashboard-task-zone.css` · 시험 · 문서.
- 검증: 바뀐 파일을 부르는 시험 122파일 1,496개 · 구조 시험 155개 · 타입 · lint · production build(`SKIP_BUILD_CHECKS=1`) 통과, 커밋 훅 `check.sh` 통과. 합성 화면은 휴대폰 320·390 · PC 1024~2560 · 200% 확대, 긴 이름·빈 이름·끊긴 인터넷·느린 인터넷·키보드·10초 닫힘. 실제 `/api/db-sheet` + 시험용 PGlite 로 화면에서 저장까지 15항목(결과·시각·다음날 함께 저장, 시각 바꾸기·빼기, 다른 화면이 먼저 바꾼 경우, 7시 59분·22시, STEP 2 숫자 그대로). 디자인 점검: impeccable(Operate) · web-design-guidelines · break-ui. 운영 화면은 배포 뒤 확인(NOT_RUN).
- 미완료: 병합·배포(belie 확인 뒤). 운영의 옛 부재 기록은 채우지 않는다. 표 구조·이관 없음 — 되돌리기는 revert 1번.
- [plan](../plans/completed/absence-call-time.md)
