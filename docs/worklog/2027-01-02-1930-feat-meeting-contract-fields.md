## 2027-01-02 · feat/meeting-contract-fields — 계약을 저장할 때 수임비를 단추로 고르고 첫 할 일도 함께 잡는다

- 요청: belie 가 고른 목업(「목업 크기 32px로 맞춰서」)대로 미팅 결과 창의 「계약」을 만든다. 병합·배포는 belie 확인 뒤. 「다음은?」(완료·취소)은 다음 PR.
- 변경(창): 수임비 칸(단추 3개 + 최근 금액 + 읽어 주기), 첫 할 일 칸(글·날짜·단추), 연필로 단추 고치기, 메모 32→56px. 이 창의 한 줄 칸과 단추는 대시보드·일정·계약·캘린더 모두 32px(`meeting-pop.css`).
- 변경(저장): 계약 → 실무/수납 줄 → 첫 할 일. 할 일만 실패하면 알림에 「다시 저장」이 남는다. 할 일 id 를 미팅 id 에서 계산해 두 번 눌러도 하나다. 예약으로 되돌리면 안 끝낸 첫 할 일도 지운다.
- 바뀐 규칙: 0원 계약을 저장할 수 있다(1만 원 미만은 막음). 남은 할 일이 있으면 「진행기관과 다음 할 일 확인」을 띄우지 않는다 — 이미 있는 계약에도 걸린다. 진행기관이 비고 남은 할 일이 일주일보다 뒤에 있으면 그 계약은 「오늘 챙길 일」에 보이지 않는다.
- 담당 파일: app/(app)/schedule/{_components/{ContractHandoff,DaySection}.tsx,_components/board/{BoardMeetingPop.tsx,ContractFields.tsx,WeekGrid.tsx,meeting-pop.css},_lib/{next-step.ts,use-manual-link-prompt.tsx,useMeetingPatch.ts}} · payment/_components/StandaloneCompanyAdd.tsx · components/{meeting-safety/use-meeting-delete-confirm.tsx,ui/{DateInputCustom,MoneyInput}.tsx} · app/api/{contract-presets,meeting/[id]/first-todo} · lib/{types,service,query,util,repo/db/schedule-notes.ts,format/money.ts,analytics/dashboard-follow-ups.ts}.
- 독립 검토(만든 사람이 아닌 에이전트)가 찾아 고친 것: ① 「다시 저장」이 그사이 고친 할 일을 덮던 것 → 안 끝낸 줄이 있으면 그대로 둔다. ② 「일정 변경 되돌리기」·「되살리기」로 사라진 계약의 첫 할 일이 남던 것. ③ 저장 중 「실무/수납에 아직 없어요」가 잠깐 보일 수 있던 것. ④ 시트만 쓰는 옛 기수에 첫 할 일 칸이 잠깐 보일 수 있던 것.
- 실제 서버로 눌러 보다 찾아 고친 것(전부터 있던 고장): 시트 없는 개인 계정(`local:`)이 계약을 예약으로 되돌리면 미팅만 바뀌고 실무/수납 줄이 남았다. `clearRow` 가 DB 행을 지우기 전에 시트 배치를 읽으려다 멈췄다(`lib/repo/contract-payment.ts`, 시험 `contract-clear-by-link-sync`).
- 따로 볼 것: 같은 까닭으로 해지 저장(`writeTermination`)도 시트 없는 계정에서 막힐 것으로 보인다. 이번에는 고치지 않았다.
- 남은 한계: 계약 미팅을 지우거나 실무/수납에서 계약을 지우면 할 일은 전처럼 남는다. 시트만 쓰는 옛 기수에는 첫 할 일 칸이 없다. 연결한 AI(MCP)에서는 0원 계약을 아직 못 적는다.
- 복구: revert(새 표·마이그레이션 없음). [plan](../plans/completed/meeting-contract-fields.md)
