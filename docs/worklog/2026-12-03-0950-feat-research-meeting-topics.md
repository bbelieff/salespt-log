## 2026-12-03 · 맞춤검색엔진 — 미팅 재료 뉴스 칸(이 회사·정부 시각·원가 부담·위험 신호·여론·소비자), 웹문서 검색 빼기
- 브랜치 `feat/research-meeting-topics`. belie 「깃허브·국외 정보는 의미 없고 사업자명·업계·정부 시각·원자재·인건비·범죄·국민의식 같은 미팅 재료가 필요」 → 제안 보고서 뒤 「이 방안으로 만들어」.
- 원인: 깃허브·해외 결과 = 사업자번호 웹문서 검색(네이버 webkr·다음). 공개 대기업 번호 3개 실측 60건 중 회사 관련 3건 → 뺐다(`lib/repo/web-search.ts` 삭제, 사업자정보는 국세청·국민연금·바로가기만).
- 변경: `lib/types/research.ts`(RESEARCH_NEWS_TOPICS·분야 11개·ResearchFetch 9개, ResearchWeb 삭제) · `lib/config/research.ts`(NEWS_TOPICS·윗말·FOREIGN_TITLE·NEWS_SAME_STORY·RESEARCH_TOPIC_COUNT/MIN) · `lib/analytics/research.ts`(topicNewsPlan·pickHeadlines·sameStory·distinctStories·isForeignTitle, 업계 동향도 해외·같은 사건 거르기) · `lib/service/research.ts`(companyNews·topicNews·regionNews) · `lib/query/research-hooks.ts`(분야마다 요청) · 화면 `research-view.ts`·`ResearchParts.tsx`(아이콘 6개, 웹 검색 칸 삭제, 「넓혀서 ○○」)·`ResearchWorkbench.tsx`(묶음 구분선) · 합성 목업 · 시험.
- 운영 실측(이 브랜치 service 코드를 묶어 운영 서버 키로 실행, 키 값 미출력, 4업종): 칸마다 5건 안팎 · 금속 가공 원가 0 → 뿌리산업 5 · 베이커리 정부 칸 같은 기사 5건 → 하나 · 호출 11~18번/조회, 1.7~3.9초.
- 화면: 합성 목업(`tests/browser/research-live`) PC 1440·폰 390 — 11칸·묶음 선·넓혀서 줄·긴 제목 줄바꿈, 가로 넘침 0.
- 계획: `docs/plans/active/research-engine.md` 「미팅 재료 뉴스 칸」.
