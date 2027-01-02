## 2027-01-02 · 서류 조회: 해가 바뀐 뒤에도 연도가 밀리지 않게

- 브랜치 `fix/tax-invoice-file-year`(기준 `9d72c737`). 요청: belie 「고쳐 주세요」(전자세금계산서 엑셀 파일 이름의 연도).
- 변경: 파일 이름의 연도를 조회한 해 기준으로. 같은 원인으로 「업체정보에 반영」의 매출이 한 해 밀리던 것도 함께 고침(업체의 기준 연도에서 같은 해인 칸으로).
- 담당 파일: `lib/service/simple-auth.ts` · `lib/service/simple-auth-calls.ts` · `components/simple-auth/DocBox.tsx` · `components/simple-auth/view.ts` · 시험 2 · 문서.
- 검증: 고치기 전 실패 → 고친 뒤 통과(시험 19). 실제 화면 부품에 합성 자료를 넣어 PC·폰에서 전후 8가지 비교(기준 연도 없음 / 2027). 운영 자료로는 NOT_RUN.
- 이미 한 해 밀려 저장된 업체정보가 있는지는 확인하지 않음(운영 자료 조회 안 함).
- 미완료: 병합·배포(belie 확인 뒤).
- [plan](../plans/completed/simple-auth-asked-year.md)
