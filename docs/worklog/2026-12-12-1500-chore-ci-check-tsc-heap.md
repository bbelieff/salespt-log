# 2026-12-12 15:00 — CI check 단계 tsc 힙 4GB

- 목표: GitHub CI `check` 의 tsc 가 기본 힙(약 2GB) 한계에서 OOM(PR #1519 2회, 같은 커밋 rerun 도 실패). master 도 2040MB 근처라 파일 하나 늘면 넘침.
- 변경: `.github/workflows/typecheck.yml` check 단계 env 에 `NODE_OPTIONS=--max-old-space-size=4096`(build 단계와 동일). 검사 내용·범위는 그대로.
- 담당 파일: `.github/workflows/typecheck.yml`.
- 검증: 이 PR 의 CI check 통과, 이후 #1519 재실행 통과로 확인. 로컬 production build 불필요(CI 설정만, NOT_RUN).
- 위험·복구: 러너 메모리 7GB 안. 운영(VPS) 힙과 무관. revert 1번.
