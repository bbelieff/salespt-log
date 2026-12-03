## 2026-12-03 · 맞춤검색엔진 — 지역이슈를 주제 칸과 같은 방식으로 좁히기
- 브랜치 `feat/research-region-news`. belie 「지역이슈도 같은 방식으로 좁혀줘」(#1487 미팅 재료 칸 배포 뒤).
- 원인: 지역이슈만 「시·군·구 + 업종 + 키워드」 최신순 10건을 그대로 보여 줘, 제목에 지역·업종이 없는 기사가 섞였다.
- 변경: `lib/config/research.ts`(REGION_NEWS_SEARCH·REGION_NEWS_HITS·REGION_NEWS_SIDO_WORD) · `lib/analytics/research.ts`(regionStem·regionNewsPlan·NewsPick, newsQueries → industryQuery, regionWord 삭제) · `lib/service/research.ts`(topicNews·regionNews 가 같은 headlineNews 로 — 제목으로 5건, 3건 미만이면 넓혀 채움) · 시험 · 문서(plan·data-model·components).
- 규칙: 제목에 지역 말 + 업종 낱말 → 모자라면 지역 말 + 윗말·지역 경제 말. 광역시 구는 시·도를 붙여 찾고, 「경기」「세종」만 고른 경우 「경기도」「세종시」.
- 검증: 단위·서비스 시험(지역 말·계획·고르기·넓혀 채우기·부분 실패). 운영 키 실측은 못 함(운영 서버 키 읽는 실행이 자동 권한 검사에서 거절) — 배포 뒤 운영 화면 확인 필요.
- 계획: `docs/plans/active/research-engine.md` 「지역이슈 좁히기」. #1487 체크 표시도 이 PR에서 [x].
