# 사이드탭 업무도구 — 쓰는 때 순서·묶음 이름 (2026-12-03)

- 요청(belie): 업무도구 안내 페이지처럼 사이드탭도 사용 시점 순서와 묶음 이름을 적용.
- 변경: DesktopNav `WorkTools` 를 `WORK_TOOL_GROUPS`(lib/config/work-tools.ts)로 그린다 — 미팅 전 준비(맞춤검색엔진·정책자금뉴스) → 계약 후 실무(간편인증·사업계획서·구글드라이브) → 배우고 묻기(트레이닝일지·업무매뉴얼·카페).
  펼침은 작은 묶음 이름, 축소는 가는 선. 드라이브 연결 규칙(`feedbackDriveUrl`)·새 탭 ↗ 약속은 그대로.
- 수용: desktop-glass-shell(순서·묶음 이름·묶음 안 줄), desktop-nav(새 탭 약속), work-tools-directory(같은 목록) 시험. 라이브 셸 PC 1440 펼침·축소 실화면.
