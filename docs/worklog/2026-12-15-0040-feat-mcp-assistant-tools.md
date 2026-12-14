## 2026-12-15 · MCP 비서 1차 — 조회·고치기·지우기·일정 변경·바로 저장·바로가기 메뉴
- 브랜치 `feat/mcp-assistant-tools`. 선행: #1538(3934762) belie claude.ai 연결 성공. belie 「각종 조작 편하게」(지우기·고치기 · 조회 · 여러 건 · 확인 단계 줄이기) → 「A~Z 비서」 → 「1차부터 시작해」.
- 담당 파일: `lib/types/mcp.ts` · `lib/service/mcp-assist.ts`(새) · `mcp-edit.ts`(새) · `mcp-prompts.ts`(새) · `mcp-records.ts`(← `mcp-confirm.ts`) · `mcp-server.ts` · `lib/repo/db/mcp-oauth.ts`(미리보기 함수 제거) · 시험 `tests/service/mcp-assist|mcp-write|mcp-server` · `docs/domains/data-model.md` · plan.
- 변경: 조회 4(today_brief·company_detail·my_stats·list_contracts) · 쓰기 4(update_company·delete_company 두 번·reschedule_meeting·remove_todo) · 미팅·결과·계약·수납 바로 저장(confirm 도구 제거) · prompts 3(아침 브리핑·주간 회고·전화 전 준비) · 서버 지시문 「비서」.
- migration 없음(`mcp_previews` 표는 남기고 안 씀). 화면 변화 없음.
- 사용자 변화: 스위치 켠 사람(지금 belie)이 Claude·ChatGPT 에 「오늘 뭐 해?」「이번 주 실적」「방금 거 지워」「미팅 금요일로」를 말하면 된다. 위험·복구: revert 또는 스위치 `off`. [plan](../plans/active/mcp-connector.md)
