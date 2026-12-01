## 2026-12-02 · 맞춤검색엔진 업종이슈 — 아이템이 든 기사만 고르고 모자라면 업종으로 넓혀 채움
- 브랜치 `fix/research-item-news-rank`. belie 「다듬어줘」(#1483 병합 뒤 보고한 제안: 제목에 품목 든 기사 → 요약에만 든 기사 → 부족하면 업종 기사).
- 운영 실측(네이버 API HUB 정확도순 100건, 키 값 미출력): 요약에 낱말이 흩어진 기사는 100건 중 99~100건이라 요약은 구절 그대로일 때만 센다. 제목에 낱말이 다 든 기사 수 — 포장용 필름 33 · 화장품 용기 17 · 베이커리 33 · 산업용 로봇 12 · CNC 부품 2 · 자동차 브래킷 0.
- 변경: `lib/analytics/research.ts` industryNewsPlan·pickTopicNews · `lib/service/research.ts` industryNews(후보 100건, 10건 미만이면 업종 말로 한 번 더) · `lib/repo/naver-news.ts` display 인자 · `lib/config/research.ts` RESEARCH_NEWS_POOL · `lib/types/research.ts` ResearchNewsFill · 화면 `research-view.ts`·`ResearchParts.tsx`(「업종으로 넓혀서 ○○」 줄 아래 따로) · 합성 목업 · 시험.
- 새 규칙을 같은 서버에서 실제 기사에 적용(키 값 미출력): 자동차 브래킷 아이템 1 + 금속 가공 9 · CNC 부품 2 + 8 · 포장용 필름·화장품 용기·베이커리·산업용 로봇 10 + 0. 화장품 용기는 같은 보도자료가 여러 매체로 9건 — 겹침 정리는 이번 범위 아님.
- 계획: `docs/plans/active/research-engine.md` 「업종이슈 기사 고르기」.
