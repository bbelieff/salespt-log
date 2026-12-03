# 2026-12-04 01:40 feat/simple-auth-split-tools

- 목표: 간편인증(미팅 전 준비)·공동인증(계약 후 실무) 서류 조회를 사이드바에서 따로 들어가게, 화면은 하나 유지.
- 담당 파일: lib/config/work-tools.ts, app/(app)/work-tools/{simple-auth,cert-docs}/page.tsx, components/simple-auth/{SimpleAuthScreen,SimpleAuthPanel,RequestForm}.tsx, components/desktop/DesktopNav.tsx, components/work-tools/WorkToolIcon.tsx, tests/components/{simple-auth-split-entry,desktop-glass-shell,work-tools-directory}.test.ts, tests/browser/simple-auth-live/App.tsx, docs/design/components.md.
- 선행: 없음(master eab378fc 기준).
- 검증: 관련 시험 6파일 통과·tsc, 라이브 셸 PC 1440 실화면.
- 위험/복구: 새 주소 추가·표시만, 데이터·API 변경 없음. 문제 시 이 PR revert.
- 추가(같은 PR): 사이드탭 메인은 4STEP — 단계 판·큰 행, 업무도구 묶음 접기(components/desktop/DesktopNav.tsx). 검증: 관련 시험·tsc, 라이브 셸 PC 1440 펼침·축소, 폰 375.
- 추가(같은 PR): 업무도구 마우스 올림 펼침(app/globals.css `.nav-tools-fold`, DesktopNav). 검증: 관련 시험·tsc, 라이브 셸 PC 1440 올림/벗어남.
