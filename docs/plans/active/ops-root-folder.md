---
slug: ops-root-folder
status: active
created: 2026-12-17
worktree: .claude/worktrees/gyeongnyeong-ilji-dc-c5a230 (feat/ops-root-folder-auto-create)
---

# 경영일지 운영폴더 · 기수 폴더 자동 생성 (새 조직 도입 1단계)

> 기획(belie 승인 2026-12-17 「권장대로 1단계부터 구현 시작해」): https://claude.ai/artifact/X2P9tz2Uude3EQ4X9LJkwD
> 결정: [ADR-0043](../../decisions/0043-ops-root-folder.md)

## Intent (왜)
새 기수 때마다 세피 드라이브에 기수·이름·01 피드백업체 폴더를 손으로 만들고 ID 를 붙여넣던 일을 앱이 한다. 앱이 만드는 파일은 학원 드라이브와 분리된 관리자 계정의 「경영일지 운영폴더」에 조직별로 쌓는다. 2단계(상시형 조직·새 조직 만들기·로고)와 3단계(조직 관리자)의 바탕이다.

## Acceptance Criteria (수용 기준)
- [x] 루트 폴더를 비우고 일반 기수를 만들면 `운영폴더 › 조직 폴더 › N기` 를 찾거나 만들고 그 기수 rootFolderId 로 저장한다 (tests/api/create-cohort-members-ops-folder ①)
- [x] 운영폴더는 앱 표식으로 찾고, 없으면 만들어 서비스계정에만 공유한다 — 링크 공유 없음 (tests/repo/drive-ops-folders)
- [x] 루트 폴더가 저장된 기수는 운영폴더를 만들지 않는다, 빈 칸이 저장값을 지우지 않는다 (② ③)
- [x] 이름 폴더가 없으면 이름 폴더 + 01 피드백업체를 만들고 그 안에 시트를 복제한다. 있으면 그대로 쓴다. 아레나는 예전처럼 루트에 바로 (④, 아레나 테스트, tests/service/ops-folders)
- [x] 조직 폴더 이름이 없으면 예전처럼 「루트 폴더 미등록」 (⑤)
- [x] 결과 창에 기수 폴더 링크·새로 만든 폴더 목록
- [ ] `bash scripts/check.sh` 통과
- [ ] 운영 확인: 배포 후 belie 가 다음 기수를 루트 폴더 없이 만들어 드라이브에 폴더가 생기는지 확인(운영 드라이브 쓰기라 개발 세션이 대신 만들지 않음)

## 범위 밖
- 상시형 조직·새 조직 만들기·로고 설정(2단계), 조직 관리자(3단계) — 기획 페이지 참고
- 지난 기수 폴더 옮기기, 세피 직원 계정 자동 공유(belie 가 드라이브에서 `운영폴더 › 세일즈PT` 공유)
- 카페봇(웹앱·드라이브만 — belie 결정 ④)

## Log
- 2026-12-17 config·repo·service·route·모달 구현, 테스트 18건 추가(기존 날짜·모달 테스트 통과 유지). 드라이브 파일 생성은 구조 검사(ADR-0011/0016)대로 drive-client.ts 에 두고 찾기만 drive-ops-folders.ts 로 분리.
- 2026-12-17 화면 확인: 실제 모달 + 가짜 응답(합성 기수 99·이름 2명·33자 조직 이름)으로 PC·모바일(375px) 입력 칸·안내 문구·결과 줄(기수 폴더 링크·새로 만든 폴더) 확인. 요청 본문에 orgFolderName 이 실리는 것 확인. 회원 칸 안내를 「이름 폴더가 없으면 이름 폴더와 01 피드백업체 폴더를 같이 만들어요」로 고침.
