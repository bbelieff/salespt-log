> **📄 이 문서는 무엇인가요?**
> - **한 줄 요약**: 리베이스 DB 카톡처럼 「항목: 값」을 「·」로 한 줄에 이은 알림을 DB 추가에서 칸마다 나눠 읽는다.
> - **누가 읽나요**: 개발자
> - **어떤 기능·작업과 연결?**: lib/analytics/db-import/adaptive-import.ts `splitDotLabels`
> - **읽고 나면 알 수 있는 것**: 무엇을 왜 바꿨는지, 남은 한계
> - **관련 문서**: docs/plans/completed/kakao-assign-import.md

# 리베이스 DB 한 줄 알림 인식

- 요청(belie 2026-12-18): `[Rebase DB] 지역: … · 업종: … · 사업자번호: …` 를 붙여넣으면 대표자·전화·주소만 잡히고 사업자번호·업종·매출·신용점수가 빠짐.
- 원인: 한 줄 전체가 「[Rebase DB] 지역」 항목 하나로 읽혀 나머지가 원문 메모로만 감.
- 변경: `splitDotLabels` — 줄 앞 [꼬리표] 제거, 띄어 쓴 ` · `·` • `·` | ` 로 나뉜 「항목: 값」 조각이 둘 이상이면 줄마다 분리(「체납·연체」처럼 붙은 · 는 유지).
- 한계: 이 알림에는 필요자금 항목이 없어 비어 있다(원문에 있으면 채워짐).
- 검증: tests/components/db-import-rebase-inline.test.ts(합성) + 기존 가져오기 시험 + check.sh. 되돌리기: squash revert.
