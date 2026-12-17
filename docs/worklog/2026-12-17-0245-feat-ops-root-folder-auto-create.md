## 2026-12-17 · 경영일지 운영폴더 · 기수 폴더 자동 생성 (새 조직 도입 1단계)
- 브랜치 feat/ops-root-folder-auto-create. 요청: belie 「권장대로 1단계부터 구현 시작해」(기획 https://claude.ai/artifact/X2P9tz2Uude3EQ4X9LJkwD).
- 확인한 사실: 13·14기 시트·이름 폴더 소유자는 이미 관리자 OAuth 계정, 최상위 「세일즈PT★」만 세피 계정 소유 → 토큰 재발급 불필요, 위치만 분리.
- 변경: 루트 폴더를 비우고 일반 기수를 만들면 `경영일지 운영폴더 › 조직 › N기` 를 앱이 찾거나 만들고(운영폴더는 appProperties 표식, 서비스계정만 공유), 이름 폴더가 없으면 이름 폴더+01 피드백업체를 만들어 그 안에 복제. 빈 칸이 저장된 템플릿·루트·명단 ID 를 지우던 문제도 막음. 결정 [ADR-0043](../decisions/0043-ops-root-folder.md), [plan](../plans/active/ops-root-folder.md).
- 검증: 새 테스트 18건 + 기존 날짜·모달 테스트 통과, 실제 모달 합성 화면(PC·375px) 확인. 로컬 check 는 CI 와 같게(.next/types 치움, Node 26 은 `--no-experimental-webstorage`) 돌림. check.sh·CI·배포 결과는 아래 줄에 이어 적는다.
- 미완료: 운영 드라이브 실제 생성 확인은 belie 가 다음 기수 만들 때(개발 세션이 운영 드라이브에 시험 폴더를 만들지 않음). 2·3단계는 별도.
