## 2026-11-30 · 배포 때 맞춤검색엔진 키 4개를 VPS .env 에 자동 주입
- 브랜치 `chore/deploy-inject-research-keys`. 요청(belie): 「VPS .env 정확한 주소 알려줘 안 열려」 — `.env` 는 서버 안 파일이라 브라우저로 안 열린다. 저장소 정해진 절차(deploy-vps.md 「Secret 추가 절차」)대로 GitHub Secrets 에 넣으면 배포가 넣어 주게 한다.
- 변경: `deploy.yml` INJECT_KEYS 에 `DATA_GO_KR_SERVICE_KEY` · `NAVER_API_HUB_CLIENT_ID` · `NAVER_API_HUB_CLIENT_SECRET` · `KAKAO_REST_API_KEY` + env 매핑. 미설정 키는 기존처럼 경고만 하고 스킵(배포 비차단).
- 값은 belie 가 GitHub Settings → Secrets → Actions 에 직접 입력. 대화·로그·커밋에 값 없음.
- 쓰는 곳: 맞춤검색엔진 PR #1479(`lib/repo/nts-business.ts`·`nps-workplace.ts`·`naver-news.ts`·`web-search.ts`). 이 PR 단독 병합도 무해(쓰는 코드 없으면 값만 들어감).
- 검증: `bash scripts/check.sh`. 실제 주입은 병합 뒤 배포 run 의 「Inject secrets」 단계 로그(값 미출력, 「주입 OK」 줄)로 확인.
- 미완료: 시크릿 등록(belie) · 병합(「병합해줘」 대기) · 배포 후 실제 응답 확인. 계획은 #1479 의 `docs/plans/active/research-engine.md`.
