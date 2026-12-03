## 2026-12-04 · 맞춤검색엔진 — 주제 칸·지역이슈에서 오래된 기사와 같은 사건 거르기
- 브랜치 `fix/research-news-recent-dedupe`. #1492(지역이슈 좁히기) 배포 뒤 운영 화면 실측에서 발견.
- 원인: ① 정확도순 100건에서 제목으로 고르니 몇 년 전 기사가 남았다(지역이슈 2016~2018년, 여론 칸 2014년). ② 같은 사건 판정이 제목 겹침 0.35 하나라, 언론사만 다른 같은 사건이 한 칸에 여러 번 남았다(베이커리 위험 신호 5건 중 4건).
- 변경: `lib/config/research.ts`(NEWS_NEAR_DAYS·NEWS_SAME_STORY_NEAR·RESEARCH_TOPIC_MAX_DAYS) · `lib/analytics/research.ts`(sameEvent — 날짜 이틀 안이면 검색어를 뺀 겹침 0.15·같은 숫자, distinctStories 에 검색어, topicNewsSince) · `lib/service/research.ts`(headlineNews 가 최근 1년만, researchNews 에 today) · 시험 · 문서(plan·data-model).
- 검증: 단위·서비스 시험 + 운영 제목 다시 돌리기(베이커리 5 → 2, 124억 3 → 1). 남는 한계: 표현이 아주 다른 같은 사건은 둘 다 남는다.
- 계획: `docs/plans/active/research-engine.md` 「오래된 기사·같은 사건 거르기」. #1492 체크 표시도 이 PR에서 [x].
