> **📄 이 문서는 무엇인가요?**
> - **한 줄 요약**: 영업 4단계를 3단계로 — STEP 1 DB관리(= DB생산 + DB 목록) · STEP 2 일정·계약 · STEP 3 실무/수납. 콜·지·기·소 영업기회는 DB 목록에서만 등록하고, 그 유입이 생산도 함께 옮긴다.
> - **누가 읽나요**: 개발자 / PM / 운영(belie)
> - **어떤 기능·작업과 연결?**: `components/TabBar.tsx` NAV_STEPS, `components/DbManagementTabs.tsx`, `lib/analytics/db-import/model.ts` stepBadgeOf, `lib/repo/db/db-sheet.ts` applyDeltas, `app/(app)/db/_components/DbChannelWorkspace.tsx`
> - **읽고 나면 알 수 있는 것**: 무엇을 바꿨나 / 왜 / 무엇을 그대로 두나 / 아직 안 한 것
> - **관련 문서**: [ADR-0037](0037-step2-db-management.md) · [ADR-0029](0029-lead-inflow-equals-production.md) · [ADR-0024](0024-direct-production-inflow-sum.md) · [ADR-0036](0036-mobile-nav-drawer.md) · [components.md](../design/components.md)

# ADR-0040 · 영업 3단계 (2026-12-06 목업 → 2026-12-07 운영)

## 상태
채택. ADR-0037 의 단계 번호(STEP 1 DB생산 · STEP 2 DB관리 · STEP 3 일정·계약 · STEP 4 실무/수납)를 대체한다.
ADR-0029 의 「정본 writer = `writeProductionCell` 하나뿐」을 DB 전환 기수에 한해 대체한다(아래 2).
메뉴 모양(ADR-0036)·단계 색·주소는 그대로.

## 맥락
DB생산(구매·제작 기록)은 DB 목록과 같은 일의 앞부분인데 따로 한 단계를 차지해 건너뛰기 쉬웠다(belie 2026-12-06).
ADR-0037 이 「다음 단계」로 남긴 것도 남아 있었다 — 콜·지·기·소 접수를 DB 목록으로.
같은 업체를 03 DB생산 콜·지·기·소 목록과 DB 목록에 두 번 적으면, 03 집계가 유입을 덮어써 DB 목록 기여(`_dbSheetInflow`)와 어긋날 수 있었다.

## 결정
1. **영업 3단계**: STEP 1 DB관리 = [DB생산 | DB 목록 | (혼용 기간) 일별 기록] 탭, STEP 2 일정·계약, STEP 3 실무/수납.
   - 배지 숫자만 바뀐다. DB 한 줄의 단계 키(1.5·2·3·4)와 정렬은 저장 호환으로 그대로 두고 `stepBadgeOf` 가 1·1·2·3 으로 보여 준다.
   - 주소는 그대로(/db, /db-sheet, /contact, /schedule, /payment).
2. **콜·지·기·소 영업기회는 DB 목록에서만 등록**(DB 전환 기수). DB생산의 콜·지·기·소 칸은 옛 기록 보기만 하고 DB 목록으로 안내한다.
   DB 목록 유입이 그 날짜·채널의 **생산도 같은 만큼** 옮긴다(`applyDeltas` — 직접생산과 같은 규칙). 유입 = 생산(ADR-0029)은 그대로 지킨다.
   DB 목록이 없는 기수(DB 전환 전)는 지금처럼 DB생산 칸에서 접수하고 03 집계가 E:F 를 쓴다.
3. **일별 기록은 1~2주 혼용 뒤 뺀다**(belie 2026-12-07). `DAILY_RECORD_TAB_OPEN` 하나로 탭·옛 주소 이동을 함께 바꾼다.
   뺄 날은 숫자 저장 이벤트의 `source`(daily-record / today-activity)로 아직 쓰는지 보고 정한다.
4. DB 목록 머리줄 「＋ DB 추가」 바로 앞에 「DB생산」 단추(탭과 같은 이름·같은 빈 공급처 배지).

## 그대로 두는 것
- 숫자 계산·저장 경로, 시트 미러, 직접생산 생산개수(ADR-0024), 현수막(ADR-0025).
- 과거 기록 소급 정정 없음 — 이미 저장된 날짜의 생산·유입은 그대로. 그 날짜의 DB 목록 기여가 바뀔 때 그 날짜만 「생산 = 유입」으로 맞춰진다.
- 새소식 과거 글, 완료된 계획·작업 기록의 옛 단계 이름(역사 기록).

## 아직 안 한 것
- **미팅이 잡힌 DB 의 유형(채널) 바꾸기**: 목업에서는 「바꾸기」 확인 뒤 미팅·실적 숫자를 함께 옮겼으나, DB·미팅·일별 숫자·시트 미러를 한 번에 옮기는 서버 명령이 없다. 운영은 잠금(「🔒 미팅이 잡혀 있어 유형을 바꿀 수 없어요」)을 유지하고 별도 작업으로 만든다.
- 일별 기록 탭 빼기(위 3의 날짜 결정 뒤).
