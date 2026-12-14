## 2026-12-14 · 통화 정리 확인(미팅 잡은 업체) 저장 · DB 추가 유입일 달력 잘림
- 브랜치 `fix/db-add-datepicker-call-summary-save`. 12기 수강생 제보(캡처 2장). [plan](../plans/completed/call-confirm-booked-datepop.md)
- 변경: `lib/service/call-confirm.ts`(미팅 연결 시 업체정보 → 미팅 PATCH, DB 줄 업체정보·일정 유지, 새 미팅 없음) · `CallConfirmScreen.tsx`(잡힌 미팅 표시, 미팅예약 허용) · `components/ui/DateInputCustom.tsx`(달력 너비 inline 288px) · `adaptive-import.css`(`:not(.date-pop)`).
- 사용자 화면 변화: 미팅을 잡은 업체도 통화 정리를 저장할 수 있고, DB 추가 유입일 달력이 잘리지 않는다.
- 검증: call-confirm 10 · date-input-picker 통과, 합성 화면(datepop 1468px·confirm-booked PC/모바일), check.sh. 위험·복구: 되돌리면 예전처럼 미팅 연결 업체 저장이 막힐 뿐 데이터 변화 없음.
