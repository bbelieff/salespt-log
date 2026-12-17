# 경영일지 클릭 효과 v5.1

2026-12-17 사용자 선택표. 합성 목업 9397761f, 구현 기준 0d9fe966. UI에서만 선택된 동작을 재생한다.

- PC 10건. nav.old / company.a / schedule.c / filter.c / progress.b / receipt.a / money.b / loading.b / delete.a / drag.b.
- 모바일 9건. mobile.e / call.b / date.b / days.a / first.a / save.b / next.b / login.a / modal.b.
- 미선택 기기, 입력 오류, 소개용 효과 제외. 서버·저장·상태 판단·권한·수치 유지. 저장 성공과 인증 확인 이전에 성공 표시 금지.
- 합성 PC·320/375/430 화면에서 취소·연속 선택·동작 줄이기·성공·실패를 검증한다. 정상 커밋 검사, production build, 독립 검증, CI와 배포 후 공개 상태를 확인한다.
