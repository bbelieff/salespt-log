## 2026-12-14 · 사업계획서 예시(예시정밀)를 빌더 v5.3 결과물로 교체
- 브랜치 `feat/bizplan-sample-v53`. belie 「운영반영」(미리보기 아티팩트 21장 승인). 빌더 코드·pickKit 은 변경 없음.
- 변경: `public/bizplan-samples/` PPT(17 → 21장)·설명 워드(16 → 21쪽)·슬라이드 그림 s1–s21·워드 그림 notes-1–21 교체, `lib/config/bizplan-sample.ts` 21장 목록·하이라이트 1·16·17, `BizplanShowcase.tsx` 주석 v4.8 → v5.3. 현장클리닉 보고서 그대로.
- 재료: 기존 예시의 사실·숫자·공장 사진만 사용. v5.3 신규 요구값은 가상값으로 만들고 근거표(저장소 밖)에 표시.
- 검증: 빌더 검사기 0건 · 제목 21/21 = PPT 헤드라인 · 실제 고객 이름 0건 · check.sh · build · 모바일/PC 진열대. [plan](../plans/completed/bizplan-sample-v53.md)
- 위험·복구: 정적 파일·목록만 바뀜 → revert 1커밋으로 원복.
