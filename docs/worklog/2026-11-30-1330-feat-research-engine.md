## 2026-11-30 · 맞춤검색엔진 1단계 — 검색엔진 중심(업무도구 + DB정보·미팅 서랍)
- feat/research-engine. belie 요청: 미팅 전 업체 사전조사 업무도구 「맞춤검색엔진」. 이번엔 검색엔진 중심(사업자번호·업종·지역 기반), 정책자금 추천(소진공 표준계산법·공고별 조건)은 따로 깊게. 시안 B(작업대)+C(서랍) 함께, 「DB에서 불러오기」 = 기록된 업체정보로 칸 채우고 검색. 문구 다이어트(당연한 안내·면책·「왜 이렇게」 금지).
- 운영: VPS `/etc/cron.d/salespt-news-json`(`15,45 7-23 * * *`) 등록 — belie 「먼저 켜야 할 곳을 켜줘」. DRY → 실행 1회, `/news/data/index.json` 11일치(11-16~11-30) 200, `/news/latest` 200.
- 변경: `lib/types/research.ts` · `lib/config/research.ts` · repo `nts-business`·`nps-workplace`·`naver-news` · `lib/analytics/research.ts`(사업자번호 검증·개인/법인·뉴스 검색어·공고 분류/키워드/정렬·기록→조건) · `lib/service/research.ts` · `POST /api/research` · `components/research/*` · `/work-tools/research` · 사이드 행 · DbDetail 「사전조사」 · BoardCompanyRoute 「사전조사」 · 공고에 대출금리·신청방법 두 칸.
- 사업자정보에 채용사이트 기업정보(belie 「사람인 등에서 긁어 와」): 직접 크롤링은 하지 않음(2017 잡코리아 v. 사람인 DB권 침해·부정경쟁방지법 위험) → 국민연금 가입 사업장 공식 API(업체명, 개인/법인 무관) + 사람인·잡코리아 검색 바로가기.
- 포털(belie 「구글·네이버 둘 다 / 사업자번호로」): 구글 공식 검색 API 는 신규 가입 불가·2027 종료 → 다음(카카오 검색 API) + 네이버 웹문서로 사업자번호 검색. 키 `KAKAO_REST_API_KEY` 추가.
- 정책자금 가늠자 명세(가/부 · 부→가 조건 = 팩트파인딩 질문 · 최소~충족 금액 범위 · 금리는 공고에 있을 때만)를 plan 에 기록 — 로직은 다음에 질의응답으로.
- 검증: 단위·서비스 시험(가짜 fetch, 실제 국세청·국민연금·네이버 호출 없음) · 라이브 셸 목업(`tests/browser/research-live`, 합성 데이터)으로 PC 작업대·서랍·폰·DB 불러오기 확인. check·build·CI 는 PR 에.
- 키(belie 직접 발급·입력, 2026-11-30): NAVER API HUB Application `salespt-research`(뉴스·웹문서) · data.go.kr 국세청·국민연금 활용신청(자동승인) · 카카오 앱 REST API 키 「경영일지 검색」(기존 기본 키와 분리). 넷 다 GitHub Secrets 에 등록 — 이름만 확인, 값은 대화·로그에 없음. 배포가 VPS `.env` 에 넣도록 #1480(`deploy.yml` INJECT_KEYS) 먼저 병합(6b52123b).
- 미완료: 운영 배포 후 실제 응답 모양 확인(국세청·국민연금·네이버·다음). data.go.kr 키는 발급 뒤 활성화까지 시간이 걸릴 수 있음. [plan](../plans/active/research-engine.md)
