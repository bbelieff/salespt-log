## 2026-12-28 · 「오늘 챙길 일」 펼친 창의 칸·단추 크기를 32px 하나로

- 브랜치 `fix/followup-field-size`(기준 `4fabebec`). 요청: belie 「필드 크기 작은것기준으로 전부 맞춰줘」.
- 변경: `.tz-inline` 안 한 줄짜리 칸·단추 32px 통일(폰 44·46, PC 36·38 → 32), 글자 폰 14·PC 13px, 메모 56px, 폰 단추 누름 영역 44px. 연락 결과 6칸 3열, 「일정·업체명 고치기」 시간 줄바꿈.
- 담당 파일: `components/dashboard/dashboard-task-zone.css` · `app/(app)/schedule/_components/BasicEditDetails.tsx`(클래스 이름 둘) · 시험 · 문서.
- 검증: 합성 자료 화면에서 폰 320·360·390, 820, PC 1440 의 칸 높이를 재고 전후 그림을 봄. 디자인 점검 기준은 impeccable(Operate). 운영 화면은 NOT_RUN.
- 미완료: 병합·배포(belie 확인 뒤).
- [plan](../plans/completed/followup-field-size.md)
