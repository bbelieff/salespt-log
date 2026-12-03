# 2026-12-03 — 「오늘 챙길 일」 유형 전수 집계 스크립트 (belie 요청)

목적: 대시보드에서 줄마다 바로 끝내는 입력부를 설계하려고, 수강생 전체에 쌓인 「오늘 챙길 일」을 유형별로 센다.

- `scripts/ops/followups-typology.mjs` + `.entry.ts`: 앱 계산(lib/service/push.ts loadFollowUpSources — 매일 알림과 같은 읽기 경로)을
  esbuild 로 /tmp 에 묶어 실행. next/cache·server-only·next/headers 는 스크립트 안에서만 빈 껍데기.
- 출력은 건수만(종류×할 일·급한 정도·밀린 정도·이유·조합). 이름·이메일·업체명·시트 ID 없음 — 공개 저장소 Actions 로그.
- `DB Audit (read-only)` 워크플로 선택지에 `followups-typology` 추가. 쓰기 없음.
- 로컬 확인: 묶음 빌드·실행 진입까지 확인(로컬엔 운영 비밀값이 없어 registry 환경변수 단계에서 멈춤 — 예상대로).
- 되돌리기: 이 PR squash revert.
