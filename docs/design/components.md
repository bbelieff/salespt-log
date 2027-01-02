> **📄 이 문서는 무엇인가요?**
> - **한 줄 요약**: 세일즈PT 영업일지의 모든 UI 컴포넌트 카탈로그 (용도, 변형, 구현 예시)
> - **누가 읽나요**: 개발자, UI/UX 디자이너
> - **어떤 기능·작업과 연결?**: 모든 UI 컴포넌트 구현, React 컴포넌트 개발
> - **읽고 나면 알 수 있는 것**:
>   - 각 컴포넌트의 변형(Variants)과 사용법
>   - Tailwind CSS 기반 구현 코드
>   - 접근성과 사용성 가이드라인
> - **관련 문서**: [tokens.md](./tokens.md), [preview.html](./preview.html), [wireframes.md](../domains/wireframes.md)

# 컴포넌트 카탈로그 (Components Catalog)

## 금액 표기 규칙 (2026-11-10)

화면 금액은 공용 `lib/format/money.ts` 하나로 찍는다(직접 `₩`·`toLocaleString`·`/10_000 + "만"` 금지). 저장값·계산·입력 파싱은 바꾸지 않는다.

| 규칙 | 쓰는 곳 | 함수 | 보기 |
|---|---|---|---|
| ① 정확한 금액 | 계약·수납·원장·카드·확인창 | `formatWon(n)` | `1,234,567원` (₩ 없음, 띄어쓰기 없음) · 0 → `0원` |
| ② 좁은 자리 요약 | 대시보드 도넛 가운데·채널 표·남은 돈 표 | `formatMoneyCompact(n, { underMan? })` | `1,234만` · 1억부터 `1.9억` · 0 → `0` · 9,999.5만 → `1억` · 채널 비용/단가 표만 `underMan` 으로 0 아닌 1만 미만 `1만 미만` |
| ②-1 줄이되 정확한 수임비 | 미팅 창 수임비 단추, 칸 오른쪽 읽어 주기 | `feeWords(n)` · `feeRead(n)` | `335만 5,000` · `1억 2,000만` / `50만 원` · `335만 5,000원` · `0원` — 만 원에서 반올림하지 않는다 |
| ③ 음수 | 반환·적자·남은 돈 | (위 두 함수가 처리) | 숫자 앞 진짜 마이너스 `−`(U+2212): `−56만` · `−500,000원`. 빨간 비용 칸은 기존대로 부호 없이 |
| ④ 업체정보 재무 | 매출·재무제표 백만원, 보증금·월세 천원, `약 2.5억`, 문서 자동입력 비교표 | `@/util/company-money` | 그대로. 화면 음수만 `formatTenthsDisplay`·`moneyHint` 로 `−3.2`(저장 글은 하이픈 정본 `formatTenths`) |
| 건수 | 건·장·회·점 | `formatCount(n)` | `1,234` — 금액 함수로 건수를 찍지 않는다 |

- 입력칸은 단위를 라벨(「(원)」)이나 옆 글자로 두고, 금액 입력은 `MoneyInput`(천단위 쉼표, number 방출).
- 공급처가 준 원문 값(DB관리시트 매출·기준, 필요자금 「3억」·「250백만」)은 원문 그대로 둔다.

## 경영일지 기록 흐름 (2026-12-13, ux-plan-v2)
- 휴대폰 768px 미만 실무/수납은 MobileWork에서 업체별로 진행건을 묶고 현재 할 일의 처리 결과와 다음 할 일을 연결한다. 업체와 진행건은 곳·건을 함께 표시하고 미등록 시작 행은 한 건으로 센다. 날짜를 지정한 할 일만 일정에 표시한다. 진행건별 중간 기록과 별도 기록은 완료 처리하지 않는다. 2026-12-18(belie): 진행 기록 화면에 PC 와 같은 칸 두 개 — 업체 이름 아래 노란 「로드맵」(계약 `로드맵메모`, 진행건을 바꿔도 같음), 진행건 제목 아래·이전 기록과 현재 할 일 위에 「진행건 메모」(그 진행건 `메모`). `_mobile/CaseNotes.tsx`, 칸을 벗어나면 그 칸만 바꿔 저장, 실패하면 「다시 저장」. 글이 길면 칸이 늘어난다.
- 업체 정보는 채운 항목에서 시작한다. 기본·전체 보기, 직접 수정과 저장을 지원한다. 본문은 12~20px 사이 2px 간격, 한 줄 필드는 34~50px 사이 4px 간격으로 바뀐다. 긴 값은 줄을 나눈다. 오늘 챙길 일은 다른 탭과 같은 공통 모바일 헤더 위치를 사용한다.
- 기존 기관별 간편 기록은 실무 메뉴로 열고 업체 상세·일정 바로가기는 기존 작업판으로 연결한다. PC 화면은 유지한다.
- 간편·상세 모두 진행률 100%에서 수납 입력을 열 수 있다. 간편 기록은 승인금액과 실제 수납액을 구분하고 받은 날짜를 직접 확인한다. 기존 금액은 진행률 전환으로 지우지 않는다. 실무 저장 뒤 할 일만 실패하면 할 일만 재시도한다.
- 대시보드 연락 메모는 이 화면에서 업체별로 보관한다. 연락 결과를 저장한 뒤 날짜가 실패하면 날짜만 재시도한다. DB 목록은 계정별로 탭 이동 시 조건·위치를 복원한다. DB 추가는 공통 필수칸부터 안내하고 DB 추가와 일별 유입을 구별한다.
- 모바일 상단에 오늘 챙길 일을 배치한다. 주간목표는 DB생산·일별 기록·일정의 모바일 입력 영역에서 숨기고 주간 미팅 결과는 펼쳐 본다. 트레이너 주간 목표는 모바일 카드로 표시한다.

## 수납 모바일 도구·업체정보 표현 (2026-10-17)
- `MobileTools` (`app/(app)/payment/_components/MobileTools.tsx`): 기존 DriveLinkBar/CompanySearchBar를 조합한다. 모바일 앞3각44px·검색잔여폭·gap0, touch2tap/mousehover/keyboard/Escape, query·clear·guardedNav 기존 경계. Drive 연결 요청은 기존 명시 버튼만 수행한다.
- `CompanyInfoContractSection`→`CompanyInfoEditor`의 optional `defaultOpen`은 초기 열림만 지정(생략 시 hideSave 기존값). payment mobile inline은 false, optional `compactMobile`만 mobile compact 도구3/native2와 portal scope에 적용한다. 기본 공용 호출·저장·신원·초안 계약은 불변이다.
  - `CompanyDocAutofillButton`, `CompanyInfoLayoutToggle`, `CompanyInfoViewToggle`은 compactMobile 생략 시 기존 표현을 유지한다. D R6 payment header는 명시 접기 글씨 없이 제목/여백 toggle과 독립 도구를 공간에 맞춰 배치하고 aria-expanded/controls를 연결한다. PC title44·모바일36/38 예외와 시각 정본은 tokens의 수납 Liquid Glass 항목 및 현재 목업 plan을 따른다.
- D R4 작은 기준 수정 목업(사용자 승인 전): 767px 이하 compact 업체정보만 아래 기존 계약정보/서류 제목과 같은 native36px·padding8×12·닫힌 외곽38px로 줄인다. 아래 두 칸은 확대하지 않는다. 일반44 접근성 가이드는 유지하며 이번 세 제목의 사용자 명시 예외 근거는 [목업 plan](../plans/active/payment-mobile-details-mock.md)의 R4를 따른다. 가짜44/음수margin/겹침0, PC/비compact와 열린 도구44px는 보존한다. 기존 화살표·전체 제목 클릭/ARIA/focus·상태24/retry·undo36·전체 요약 카드 토글·고유 입력/linked 별도큐/저장 경계는 불변이다. 합성 목업은 운영 저장 검증이 아니다.

## DB관리시트 틀 고정

- 모바일 client-only B: `MobileViewOptions`는 설정/공급처 성과/보기 항목/기존 정렬·표 전환을 centered popup40에 모으며 Grid 상태는 재마운트하지 않는다. `MobileFilterMenu`는 유입일/상태의 기존 상태와 선택 callback을 anchored menu로 표시한다. focus trap/inert/Escape·중첩 portal·초점 복귀를 보존한다.
- `Grid` 모바일은 48px 두 줄 목록으로 긴 식별정보를 title/접근성 이름에 보존하고 기존 상세 경로만 연다. `InflowStatusCell.iconOnly`는 recorded/count1·excluded/count0의 선택적 아이콘 표시만 바꾼다. C의 투영 누락/오염은 명시 alert·편집/write0이며 정상 제3상태나 추정 미반영이 아니다. 목록 행별 오류 격리 후 정상 행은 유지하고 A/B 레이아웃은 그대로 사용한다.

- 표 내부에서 제목행은 상단, 번호와 사업자명은 왼쪽에 고정한다. 사업자명의 고정 위치는 변경된 번호 열 너비를 따른다. 열 경계 드래그/키보드 너비 조절·저장·기본값 복원은 유지한다.
- 고정 영역을 제외한 표 폭이120px 미만이면 사업자명, 번호 순서로 가로 고정을 해제한다. 모바일 기본 카드 보기는 유지하며 표 보기에서 같은 규칙을 적용한다.
- 헤더/고정 열 교차점이 본문 위에 오고, 불투명 배경과 오른쪽 경계로 겹침을 구분한다.


## PC 실무/수납 워크스페이스 (2026-09-27)

- `ContractListTable`은 업체 보기의 PC·모바일 공통 목록이다. **계약(업체) 한 건당 한 카드**(belie 2026-09-29 — 같은 업체가 진행건마다 두 번 보이던 것을 합침). 카드에 업체명, 진행건마다 `진행 N · 기관 · 상품` 한 줄씩, 계약일·수임비, 수납액 합계·진행률 평균(여러 건이면 「평균 · N건」), 대표 진행의 Todo/History 날짜를 표시한다 — 진행건이 여럿이면 대표는 미완료 Todo 가 가장 임박한(날짜가 이른) 진행건, Todo 가 하나도 없으면 미지정 → 오래된 History 순(`compareRepresentativeActivity`, 2026-11-18 belie — 전에는 다른 진행건의 History 가 앞으로 올 Todo 를 가렸다). 진행기관 보기는 그대로 진행건 단위. 진행이 없는 업체는 `진행 없음`으로 구별한다. 모바일은 선택한 행 바로 아래에 계약 편집기를 열고 해당 진행 슬롯을 연다. PC 선택 행은 불투명한 파란색→상세 배경색 그라데이션으로 구분한다. `WorkActivityBadge`는 업체·진행기관 목록에서 같은 색·문구를 사용하며 조회 중·실패를 `D?`와 구별한다. 칩은 하나다 — 「History/Todo」 글자 칩은 뺐다(2026-11-18 belie 「정보 과다」, 첫 글자 H = History·D = Todo, 풀어 쓴 설명은 title·aria-label). 색은 D-day 부호만 따른다 — `D?` 회색, `D-NN` 노랑(다가오는 일정), `D+NN` 빨강(연체 Todo), `D0` 노랑(오늘 Todo), `H+NN` 회색(마지막 History 이후 일수).
- `PaymentListModeTabs`는 업체/진행기관 표시 기준을 전환하며, 선택한 진행건의 계약·슬롯 연결을 유지한다.
- 목록 상단의 `업체 / 진행기관` 토글은 같은 계약 데이터를 다른 기준으로 읽는다. 업체 보기는 파랑, 진행기관 보기의 토글·그룹 헤더·선택 행·연결부·상세 배너는 빨강 계열로 구분한다. `InstitutionWorkList`는 진행기관을 1뎁스로 펼치고 그 안의 진행건을 PC·모바일 공통 D-day 우선순위로 정렬한다. 상품별 하위 그룹은 만들지 않는다. 예전 자유입력의 `소진공 신취` 같은 값은 보기에서만 기관 `소진공`·상품 `신취`로 나누며 저장된 기관 키는 Todo/캘린더 연결을 위해 보존한다. 업체가 여러 기관에서 진행하면 각 슬롯을 따로 보여 주며, 선택 시 기존 업체 상세의 해당 진행 슬롯을 연다. 기관·상품을 비워 둔 계약도 `기관 미입력`에 남긴다. 검색은 모드에 맞게 업체 또는 기관·상품·업체에 적용하고, 기존 업체 정렬은 업체 모드에서만 표시한다. 데이터 저장 구조와 성과 집계는 바꾸지 않는다.
- PC는 목록과 상세를 항상 2열로 배치하고 중앙 핸들을 드래그해 열 폭을 조절한다. 1뎁스 목록은 처음 열 때와 「기본 너비」 복원 시 최소 너비 300px이며, 드래그 하한도 같은 값을 사용한다. 작업판 높이는 현재 뷰포트의 남은 공간에 맞춘다. 목록과 상세의 업체정보/실무정보 세 열은 각각 휠을 소유하고 끝까지 스크롤해도 문서로 전파하지 않는다. 스크롤바는 얇고 화살표가 없다. `PaymentSelectionBridge`는 선택 박스의 위·아래 직선을 상세 패널 앞까지 그대로 늘이고, 끝에서 박스와 같은 R(업체 12px·기관 8px, 계산값 — 단 틈 폭의 55% 이하)로 바깥쪽으로 뒤집혀 휘어(역라운드, 물방울 모양) 패널 외곽선에 붙는다. 모든 좌표·선 두께·SVG 폭은 기기 픽셀 칸에 맞춰(브라우저 테두리 반올림과 동일, 모니터 배율이 바뀌면 다시 맞춘다) 목록 칸마다 이가 빠지지 않게 한다. 선택 박스 배경은 오른쪽 끝이 흰색으로 끝나고 연결부도 흰색이라 박스·연결부·패널이 한 덩어리로 보인다. 이어지는 구간은 패널 외곽선을 2px 덮어 테두리가 없고, 면은 선택 카드 끝색(파랑/빨강-50)에서 패널 바탕 흰색으로 그라데이션되어 양쪽 이음새에 색 경계가 없다. 곡선 바깥 패널 외곽선은 그대로 둔다. 상세 내부를 침범하지 않으며 선택 행이 스크롤 밖으로 나가면 숨긴다. 진행기관 그룹을 접어 선택 행이 사라지면 활성 기관 헤더에 연결한다. 목록 외곽의 직각 테두리는 제거하고 상세 상단은 선택 업체명 배너로 유지한다. PC 검색·정렬은 한 줄이며 파란 계약 안내 줄은 표시하지 않는다.
- 1280px 이상 실무/수납에서 연결된 Drive 바로가기는 숨긴다. 아레나/이월 매출 보조 카드는 모바일에서도 성과 요약과 중복되어 표시하지 않는다. 미연결 Drive는 사이드바의 연결 필요 링크에서 기존 연결 UI로 이동한다. 상단 배너는 성과 요약 팝오버보다 높은 레이어다.
- 2뎁스는 업체정보와 실무정보 2열이며 기본 너비는 6:4다. 업체정보 열이 55% 이상이면 기업정보와 대표자정보를 병렬로 보여 주고 그보다 좁으면 세로로 쌓는다. 기존 필드와 편집 팝업은 유지한다. 우측은 계약정보, 서류·진행 체크, 노란 로드맵 메모, 노란 실무진행 순서다. PC와 모바일 모두 이 다섯 섹션 제목을 같은 `text-sm font-bold text-slate-800` 단계와 같은 이모지로 표시한다. 모바일의 선택 진행 상세는 해당 목록 행 바로 아래에서 열리고, 계약정보를 펼치면 두 화면 모두 업체명·계약일·수임비 연동 필드와 비고가 바로 보인다. 계약정보와 체크리스트는 접을 수 있다. 진행 슬롯 1/2/3의 카드·번호·진행바·Todo 색상은 에메랄드/파랑/보라로 구별한다.
- `PaymentPerformanceSummary`는 전체·이번 달·이번 주·직접 기간의 계약/매출과 전체 진행건 상태를 병렬로 보여 준다. 기간 칩은 공용 `PeriodPicker`(선택 prop `slidingIndicator` — 선택 바탕이 옆 칩으로 미끄러짐, 대시보드 띠만 켠다·기본 꺼짐), 매출은 `@/util/finance-period` `periodRevenue`(이월·해지 구분 없이 수임비+수납−반환, ADR-0034) — 대시보드와 같은 숫자. 모바일에서는 기간 선택 아래 계약·매출과 업무 현황을 2열로 놓고, PC에서는 기간 선택까지 한 줄에 배치한다. `WorkStatusBar`는 대시보드와 공유하는 진행 상태 바로, 상태 구간을 누르면 해당 업체·진행 목록이 팝오버로 열리고 선택 시 해당 슬롯으로 이동한다. `usePaymentFocus`는 대시보드의 회차 링크와 기존 캘린더 Todo 링크를 받아 해당 상세를 펼친다.
- 실무진행은 진행기관:진행상품을 3.5:6.5로 배치한다. Todo/History 입력은 제목·날짜·시·분을 넓은 열에서는 한 줄로, 좁은 상세 열에서는 입력 묶음 단위로 자연스럽게 접어 가로 스크롤을 만들지 않는다. 추가 후 상세 팝업을 연다. 시간은 09:00~20:00, 분은 00·15·30·45이고 20시는 00분만 허용한다. 캘린더 표시는 기본 ON이다.
- `StandaloneCompanyAdd`(2026-09-28, payment-standalone-company): 업체 모드 목록 맨 위(토글과 첫 업체 사이)·빈 목록 안내 위에 점선 1줄 버튼 「＋ 영업기록 없이 업체추가」. 누르면 제자리 인라인 폼(업체명 필수·계약일 기본 오늘 KST·수임비 천단위 콤마)과 이월 안내 한 줄, 취소/추가. 폼을 열 때 requestKey(uuid) 1개를 만들어 재시도에도 같게 보낸다. 성공 시 목록 재조회 후 새 업체를 선택(PC)하거나 펼친다(모바일, `ContractRow openSignal`). 진행기관 모드에서는 그리지 않는다. 이렇게 만든 업체는 목록·카드에 회색 `영업기록 없음` 배지를 붙인다(AK=`manual:`). Props: `listMode`, `onCreated(row)`, `className`.
- `MeetingLinkPicker`·`MeetingLinkDialog`(2026-09-29, contract-meeting-link): 1뎁스 `영업기록 없음 ＋` 배지(점선·호버 파랑, 행 선택과 분리된 role=button)를 누르면 `MeetingLinkPicker`(연결 가능한 미팅 목록 — 이름 비슷한 미팅 먼저, 나머지 최근 순, 검색)가 열리고, 고르면 `MeetingLinkDialog`(components/payment)로 비교·선택한다. 계약일은 미팅 날짜로 바뀐다는 안내 + 업체명·수임비·업체정보 다른 칸마다 실무/수납↔영업기록 라디오(마지막 저장이 최근인 쪽 기본·「최근」 표시), 빈 칸은 자동 채움. 일정·계약에서 미팅을 계약으로 바꿀 때 같은 이름의 수동 업체가 있으면 같은 팝업이 [따로 등록]과 함께 뜬다(`useManualLinkPrompt`). Props: Picker `row, 업체명, onClose, onLinked(failures)` · Dialog `row, meetingId, onClose, onLinked(failures), onSkip?`. 2026-11-10: Picker 는 AppDialog(Esc·「닫기」, 검색 칸이 있어 바깥 누르기 무시). 2026-11-12: Dialog 도 AppDialog(size lg) — 실무/수납 진입은 Esc·「취소」 = 저장 없이 닫기. 일정·계약 진입(`onSkip`)은 「따로 등록」·「연결하기」 중 하나를 꼭 고른다(Esc·바깥 누르기 무시, 저장 없는 닫기 버튼 없음): 이 창이 뜰 때 미팅은 이미 「계약」으로 저장돼 있어 둘 다 안 하면 장부(계약수납) 행이 빠져 매출이 사라진다.
- `FontScaleControl`(2026-09-29, 글자 크기 단계): `[ − 가 + ]` 둥근 3버튼(버튼 자체는 14px 고정). 지금 크기 기준 3단계(×1.1·1.2·1.3)까지. 상태는 부모가 `useFontStep("company-info")`(components/font-scale — 이 기기 localStorage)로 들고 박스에 `--font-scale` 을 건다. 위치 = `CompanyInfoEditor` 헤더 — 실무/수납(desktopHeading)은 문서로 자동입력 앞, 컨택관리·일정·계약은 헤더 맨 오른쪽(편집 뒤). 편집 팝업에도 같은 단계. 실무/수납 상세 박스 전체용 버튼은 belie 요청으로 제거(2026-09-29). Props: `step, onChange(next), label`.
- `플러그 이관`은 화면과 완료 집계에서 제거한다. 과거 시트 값은 호환을 위해 읽기 스키마에만 남긴다. 모바일 계약 아코디언과 기존 저장 API는 유지한다.

## 일반 입력 자동저장 (2026-09-23)

- **AutosaveStatus** (`components/autosave/AutosaveStatus.tsx`): 기존 제목 옆에 작은 저장 중/저장됨/실패·재시도/직전 변경 되돌리기를 표시한다. 다시 눌러도 안 되는 실패(고친 이름·날짜가 다른 계약과 겹침, `CONTRACT_KEY_TAKEN`)만 아래에 이유를 빨간 글로 보여 준다. 서버 응답을 받기 전에는 저장됨을 표시하지 않는다. `useAutosave`는 대상을 고정한 단일 요청 큐와 최신 입력 보존, 명시적 재시도, 이탈 전 `flush`, 입력 버리기 `discard`를 제공한다. 초기 조회·재조회만으로 쓰지 않는다.
- 금액·날짜는 개별 필드 blur가 아니라 유효한 **입력 묶음 전체를 벗어날 때** 반영한다. 일반 입력은 저장 요청 중에도 편집할 수 있다. 없어지는 저장 버튼의 래퍼·구분선·고정바 여백도 제거하되 스텝바 safe-area는 보존한다.
- **MeetingSlotForm**: 컨택의 공통 예약 필드. 기존 예약은 기본정보 자동저장, 신규 예약은 카드 안의 `예약 등록` 한 번으로 확정한다. 수치 자동저장이 신규 예약을 만들지 않는다.
- **ContractSlots**: 기존 수납 슬롯 입력. 2026-10-31: 진행건 개수 제한 없음 — 「진행 추가 (N회차)」가 늘 보이고 4번부터는 `추가진행`, 색은 1·2·3 색을 되풀이, 맨 뒤 진행건만 지울 수 있다. 유효한 슬롯 묶음을 자동 반영하며 계약 확정·해지·삭제 같은 결과 동작은 별도로 유지한다. 연동 필드는 연결 저장 완료 후에만 저장됨으로 표시한다. 2026-12-06: 폰·태블릿에서 진행건 입력 칸·「진행 추가」·계약해지·삭제는 32px(PC 기존 높이).
- **ExpenseRecurringManager**: 비용 원장의 기존 반복 규칙 관리를 분리한 컴포넌트. 반복 등록·중지·향후 적용·삭제는 명시적 동작이다. 일회성 비용의 자동저장과 함께 실행하지 않는다.
- **ExpenseEntryEditor**: 기존 일회성 비용의 원본 금액·인식 기간 편집 영역. 월별 배분 금액을 원본 금액으로 저장하지 않는다. 반복 발생분은 이 편집기를 사용하지 않는다.
- 공지·업데이트 편집은 관리자별 세션 초안을 보존한다. 공개 게시/게시 반영은 명시적 버튼으로만 수행하며 브라우저 세션을 넘는 영속 보존으로 설명하지 않는다.
- **백그라운드 자동저장 표시** (2026-09-24): 컨택 수치·미팅 자동저장은 `meta.silent` opt-in 으로 전역 차단 오버레이를 띄우지 않고 제목 옆 `AutosaveStatus`로만 표시한다. 그 외 뮤테이션(생성/등록/삭제/옮기기·초기 로딩)은 그대로 차단 표시. 컨택 본문은 백그라운드 refetch 로 dim 하지 않는다.

## 트레이너 등급·권한 편집 (#958)

- **TrainerAccessEditor** (`components/auth/TrainerAccessEditor.tsx`, 스타일 `TrainerAccessEditor.styles.ts`): 관리자 트레이너 페이지에 사용한다. 기본 endpoint `/api/admin/trainer-access`, 선택적 `readOnly`는 표시용이며 서버는 GET/PUT 모두 admin-only.
- 공통 Noto 폰트·rem 밀도·4px 간격 체계를 따른다. 카드 패딩/섹션 간격 1rem, 목록:편집 1:2, 실제 패널 폭 40rem 이하에서 세로 배치. 긴 이름·이메일은 말줄임과 title을 함께 제공한다. 저장 버튼은 nowrap·44px 클릭 영역을 유지하고 안내 문구와 독립적으로 줄바꿈한다.
- 서버 대상목록의 exact 이메일로 선택하며 이름+이메일을 표시한다. 미분류는 grade=null/version=0/모든 권한 false. 등급 변경은 기존 체크를 상한 안에서 유지하고 권한을 자동 부여하지 않는다. write 선택 시 read 활성, read 해제 시 write 해제. 취소/전체 해제/저장 확인 dialog와 키보드 Escape·focus 복귀·beforeunload 보호.
- 실패 시 초안 보존, 409는 최신값 조회로 해결, 401/403 관찰 시 편집 차단. 성공한 PUT 뒤 GET 재조회가 끝나야 저장 완료. 재조회 실패는 중복 PUT을 막고 결과 재조회만 허용한다. endpoint 변경·unmount 시 오래된 응답은 무시한다. 360/390 모바일과 PC는 같은 API/정책을 사용한다.
- 실행 증거 및 공용부 미통합: [trainer-access-settings QA](../qa/trainer-access-settings/README.md).

## 주간 목표 (#947)

- **WeeklyGoalSummary**: dashboard/DB생산/contact/schedule/트레이너의 같은 주간 집계 API를 사용하는 요약. 조회 응답의 `graduated`(수료 후 — 상시형 조직도 참, ADR-0045)가 참이면 PT과제 미리보기 칸과 「정량목표」 소제목을 빼고 목표 링만 한 칸(`.weekly-goals-split--solo`)으로 보이며, 진입 버튼 이름도 「목표 열기」·「주간 목표 상세 보기」로 바뀐다(2026-11-25). 대시보드에서는 생산성 아래 목표 링·기간·PT과제 미리보기, compact 모드는 DB OverallCard/컨택 WeekHeader/일정 SummaryBar 안에 숫자 배지와 목표·PT 진입 버튼을 배치한다. `date`가 없으면 KST 이번 주, 있으면 선택 날짜의 금~목 주간을 기본으로 표시한다. 전체 카드(non-compact)에만 이전/다음/현재 주 탐색 버튼을 둔다. 이전/다음은 서버가 반환한 주 시작일에서 7일씩 이동하며 1주차 이전·기준 주 이후는 막는다. `이번 주`(`date` 제공 시 `선택 주`)로 기준 주에 복귀한다. compact에는 별도 주차 탐색 버튼을 추가하지 않으며, 컨택·일정의 상위 날짜 선택을 그대로 따라가 고정 헤더 높이 증가를 피한다. 조회 중에는 이전/다음 이동을 막고, 실패 시 오류 안내와 `다시 시도`를 제공하며 남은 캐시 숫자를 성공 결과처럼 표시하지 않는다. `student` 또는 기준 `date`가 바뀌면 내부 탐색 상태를 초기화한다(`date` 미제공은 렌더 시 KST 날짜 키 사용). 목표 화면 진입에는 현재 탐색 날짜·학생과 허용된 `returnTo`를 전달하고 `useGuardedRouter`로 업무탭 미저장 입력을 보호한다.
- **CollapsibleGoalCard** (`components/dashboard/CollapsibleGoalCard.tsx`): 수료생 대시보드 전용 접는 주간 목표 카드. 펼치면 WeeklyGoalSummary(`onCollapse` → 제목 줄 「접기」), 접으면 「주간 목표 / 펼치기」 한 줄(수료 후에는 PT과제가 없어 이름에서 뺌, 2026-11-25). 펼침 여부는 localStorage `salespt:dashboard:goals-open:{mobile|pc}` 에 화면 크기별로 기억, 기억이 없으면 모바일 접힘·PC 펼침. 수료생 모바일은 개요 자리 대신 대시보드 맨 아래(`.dashboard-goals-bottom`)에 놓인다.
- **GoalRings**: 생산·유입·컨택완료·미팅완료·계약 실적/목표. null은 미기재, 0은 목표 0, 양수만 달성률. 기존 brand-red/green/gray 토큰.
- **WeeklyGoalPage**, **WeeklyGoalEditor**: 학생/담당 트레이너 공통 화면. 지난 목표·지난 성과·이번 목표(입력)를 '목표달성 및 수립' 한 박스의 한 표로 묶는다. 주차 내비게이터는 1행이며 페이지 배너 바로 아래 sticky로 고정한다. 탭 안 복귀 버튼은 두지 않고 TopHeader 우상단 버튼만 쓴다. 공용 목표·PT과제와 내부 성과·특이사항은 각자의 revision으로 자동저장한다. 최하단 저장 푸터는 없으며 관련 제목 옆에 작은 상태를 표시한다. 모바일390의 다섯 링·입력·주요 버튼 최소44px. DirtyGuard와 revision 충돌 보호, 일시적 읽기 실패는 초안 보존/권한 거부는 내부 편집 제거.
- **GoalTaskRows**: PT과제 1개=1 row 단일행 입력과 '과제 추가'/행 삭제. 행은 기존 text 컬럼에 줄 단위로 저장하므로 행 안에 줄바꿈을 허용하지 않는다. 이번 주 행 수는 지난주 행 수와 연동하지 않는다.
- **GoalDraftTools**: 계약 목표 역산 미리보기와 초안 적용. 역산은 직전 주차가 아니라 해당 수강생 1주차~직전 주차 누적 실적 비율을 쓰고 누적 실적·계약 1건당 비율·제안을 근거 표로 노출한다. 누적 기록이 없는 항목만 승인된 표준 전환율로 폴백한다. dirty 덮어쓰기 확인 후 초안에 적용하고 일반 입력과 같은 자동저장을 사용한다. 승인 비율/올림 계약은 weekly-goals 도메인 문서에만 기록한다.
- **GoalInternalEditor**: 별도 서버 권한을 통과한 내부 특이사항·지난 PT성과. 토글 없이 항상 펼쳐 두되 권한이 있을 때만 마운트한다. 지난 성과는 지난주 과제 행에 위치로 1:1 대응하므로 중간 빈 행을 보존한다. 독립 자동저장 큐와 내부 revision을 사용하며 공용 목표와 연쇄 저장하지 않는다. 명시적 내부 재조회와 generation/abort 경합 보호, 관찰한401/403은 내부 기록·dirty 등록·복사 상태를 제거하고409/5xx는 초안 보존.
- **GoalCopyPanel**: 수료 후(`view.graduated`)에는 WeeklyGoalEditor 가 이 판을 아예 그리지 않는다 — 클립보드 복사·회의록 Notion 열기 없음(2026-11-25). 수강 중에는 저장된 공용 목표·과제를 '클립보드 복사'로 내보내고, 같은 내용을 노션 표 모양의 가로형 미리보기로 항상 보여준다. 복사는 명시적인 복사 클릭으로만 실행한다. 자동저장 완료가 클립보드를 바꾸지 않는다. 복사 형식은 header+value 2행 HTML 표와 같은 모양의 TSV를 함께 실어 노션 표 셀에 붙도록 한다. 내부 회의록 편집 미리보기/14열 복사는 그대로. 선택 가능한 텍스트 대체; Notion 자동 기록 없음.
- **TrainerGoalOverview**: 담당 학생의 공용 저장 목표만 집계. 실제 실적은 선택한 학생에만 요청해 전원 미팅/계약 조회를 방지.
- **TraineeCard/ReservedSection 진입**: admin(`!viewOnly`)·담당 트레이너 카드·유보 목록은 녹색 시트 대신 compact [주간목표] (`rounded-full border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50`, student 인코딩·spreadsheetId 무관). admin `returnTo=/admin/users`, trainer `returnTo=/trainer`. [웹앱 →]·배정·복귀/퇴출·read-only 가드는 그대로.
- 세부 계약과 미검증 운영 경계: [weekly-goals.md](../domains/weekly-goals.md).

## 업체 계정 보관함 (2026-10-08)

- **CompanyVaultSection** (`components/company-info/CompanyVaultSection.tsx`): 업체정보 편집기(패널·팝업) 안 「계정 보관함」 카드. `rounded-xl border border-slate-200 bg-white p-3 shadow-sm`, 머리 「계정 보관함」 + 배지 「잠금 저장」(emerald-50/700). 상태 4가지 — 불러오는 중 / PIN 만들기(4~8자리 2칸) / 잠김(항목 수 + PIN 1칸 + [열기]) / 열림(mm:ss 카운트다운·[PIN 바꾸기]·[지금 잠그기], 항목 카드: 종류·이름·앞값[복사]·가릴값 password[보기][복사]·메모, 점선 [+ 항목 추가]). 편집 800ms 뒤 자동 저장, 401 이면 잠김으로 돌아가 입력값 보존 후 다시 열면 저장. 주 행동만 brand-red 채움. 초안 Muse, 총괄 검수. `incoming`(미팅 메모에서 뽑은 항목)은 열려 있으면 바로, 잠겨 있으면 PIN 입력 뒤 같은 값이 없을 때만 더하고 「메모에서 N건을 넣었어요」를 보여 준다.
- **CompanyInfoViewToggle** (`components/company-info/CompanyInfoViewToggle.tsx` + `view-filter.ts`, 2026-10-09): 업체정보 편집기(패널·팝업) 맨 위 오른쪽 [전체 | 적은 것 N | 안 적은 것 N] (흰 바탕 테두리 상자, 고른 칸 slate-800 채움, 개수 tabular-nums). 전체 = 묶음마다 적은 항목 위·안 적은 항목 아래·자동 비율 맨 끝·기타메모는 늘 맨 아래(2026-11-04), 적은 것/안 적은 것 = 해당 항목만(한 줄 여러 칸은 하나라도 맞으면), 묶음이 비면 「다 적었어요 ✓」/「아직 적은 칸이 없어요」. 보일 칸은 편집기를 열 때·보기를 바꿀 때의 값으로 고정(적는 도중 안 움직임), 개수는 지금 값. 자동 계산 칸 제외, 연도별 매출은 해마다 합계·반기 중 하나라도 있으면 적은 것. 고른 보기는 기기에 기억(localStorage `salespt:company-info-view`).
- **CompanyDocMemoExtras** (`components/company-doc/CompanyDocMemoExtras.tsx`): 「문서로 자동입력」에서 미팅 메모(txt·붙여넣기)를 읽었을 때만 — 계정 보관함으로 보낼 항목(emerald 상자, 기본 체크, 값은 앞 2자 + •• 로 가림)과 「나머지 메모를 업체 기타메모에 붙이기」(기본 꺼짐).

## 배지 수집 (2026-10-24)

- **BadgeMedal** (`components/badges/BadgeMedal.tsx` + `badge-medal.css`): 배지 메달 — Fluent Emoji 3D 그림(`public/badges/<img>.png`, MIT) + 금속 테(conic-gradient) + 리본. 등급(기본 청록·bronze·silver·gold·navy·secret)은 테·리본 색만 바꾼다. 잠긴 배지 = 회색 테 + 흑백 반투명 그림, 아직 못 얻은 숨은 배지 = 그림 대신 보라 「?」. 크기 `sm`(배지판 칸)·`lg`(크게 보기). 글자는 `--font-scale` 배율.
- **BadgeDetailSheet** (`components/badges/BadgeDetailSheet.tsx`): 배지 하나 크게 보기. 모바일 = 아래에서 올라오는 시트, 768px 이상 = 가운데 창(z-[60], slate-900/40 바탕). 얻음 = 얻은 날, 진행 중 = 초록 진행 막대 + 「N일 남았어요」, 준비 중 = 「곧 얻을 수 있게 열어 드릴게요」, 숨은 배지 = 조건 비밀. 버튼은 닫기 + 바로 할 행동 하나(`BadgeDef.cta`). 열면 첫 버튼에 초점, Esc·바깥 누르기로 닫고 초점 복귀, 움직임 줄이기면 올라오는 효과 없음. 2026-11-12: AppDialog(size sm, 안내 창) — 휴대폰·태블릿(<1024px) 아래 서랍, PC 가운데.
- 화면 `/badges`(app/(app)/badges/page.tsx): 모은 개수(금색 막대 + 최근 3개) · 다음 배지(amber 상자, 남은 양 + 행동 버튼) · 그룹 칩(전체/꾸준함/첫 성과/첫 걸음/비서와 함께/졸업생/숨은 배지, 가로 스크롤) · 그룹별 3열(768px 이상 6열) 배지판. 안 본 새 배지는 칸 오른쪽 위 빨간 「NEW」(이 기기 localStorage `badgesSeen:v1:<email>`, 처음 쓰는 기기는 최근 7일 배지만).
- **BadgeChip** (`components/badges/BadgeChip.tsx` + `badge-next.ts`): 2026-12-04 belie 「배지 알림은 배너로」 — 대시보드는 `variant="pill"` 을 맨 위 진행 줄(DashboardProgressBanner `badge` 칸, D-day 바로 앞)에 놓는다. 알약 = 작은 원판 그림(새 배지면 빨간 점) · PC 는 「N/31 · 문구」까지, 폰은 그림만(진행 막대 자리, 폰은 「50% 진행」의 「진행」 글자도 뺀다). 아래는 `variant="row"`(옛 「오늘 챙길 일」 상자 맨 아래 한 줄, 지금 쓰는 곳 없음) 설명 — 대시보드 「오늘 챙길 일」 상자 맨 아래 한 줄 링크(→ /badges, belie 승인 칩 목업 2026-10-24). 금색 작은 원판 그림 + 「배지 N/31 · 문구」 + 진행 막대 + ›. 문구 우선순위 = 안 본 새 배지(가장 최근, 주황 바탕 orange-50/300 + 빨간 점) > 다음 배지까지 남은 양(배지 수집 화면 「다음 배지」와 같은 pickNext, 초록 막대) > 0개면 「첫 배지: 오늘 연락 1건 기록」 > 모두 모음. 좁은 화면은 줄바꿈(남은 양이 잘리지 않게). 불러오는 중·실패면 렌더하지 않음. 챙길 일 0건이어도 남는다.
- TopHeader 로고 메뉴: 새소식 아래 「🏆 배지 수집 N/31」(amber-50 줄), 이 기기에서 배지 화면을 처음 열 때까지 brand-red 「NEW」. 안 본 새 배지가 있으면 로고 옆 빨간 점(새소식 점과 같은 자리). 트레이너 화면(sessionIdentity)에는 없음.

## 대시보드 움직임 (2026-10-09)

- **CountUp** / `useCountUp` (`components/motion/CountUp.tsx`): 숫자를 처음엔 0에서 700ms 동안 올라가며 멈추게, 값이 바뀌면 이전 값에서 이어서 움직인다(easeOutCubic, requestAnimationFrame). 동작 줄이기면 즉시 최종 값, 화면낭독기는 최종 값(aria-label). SVG 글자 안에서는 훅을 직접 쓴다.
- **usePlayOnOpen** (`components/motion/useMotion.ts`): 대시보드를 열 때마다 true(belie 2026-10-09 — 처음 한 번만에서 바꿈). 동작 줄이기면 false.
- 움직임 클래스는 `app/globals.css` 의 `fx-*`(fx-grow-x/y·fx-draw·fx-ring·fx-pop·fx-fade·fx-rise·fx-ping·fx-glow·fx-skeleton, transform·opacity·stroke 만, 1초 안, 동작 줄이기면 끔). 적용: GoalRings(링 차오름·% 올라감·100% 달성 반짝), DashboardProgressBanner(진행바·%·지금 위치 맥박 3번), ProductivityIndicators(막대 차례로·%), FunnelChart(단계 차례로·합계), WeeklyDualChart(막대 차례로·계약수 선 그리기·점), ChannelPerformance(도넛 나타남), FinanceSummaryBoxes(금액 올라감·기간 바꾸면 이전 금액에서 이어짐 — 칸 너비는 최종 금액으로 잡음), MobileChartCarousel(지금 카드 점 길게).
- **이어지는 전환·옮겨 가는 칩 (2026-11-24)**: `useZoneTransition`(View Transitions, 할 일 구역 전용 — `html.tz-vt` 범위)과 `useSlidingThumb`(`components/motion/`, `.slide-thumb`)는 위 「DashboardFollowUps 할 일 구역」 참고. 둘 다 동작 줄이기면 즉시, 전환은 미지원 브라우저에서도 즉시.
- **DashboardSkeleton** (`components/dashboard/DashboardSkeleton.tsx`): 대시보드 숫자를 불러오는 동안 재무 3칸 + 카드 4개 자리를 반짝이는 회색 상자로 먼저 잡아 둔다(`aria-busy`).

## 컨택관리 저장 (2026-10-09)

- **ContactSaveRow** (`app/(app)/contact/_components/ContactSaveRow.tsx`): 컨택관리 숫자 입력 아래 저장 줄. 왼쪽 안내(「숫자는 자동으로 저장돼요」/「저장 안 된 숫자가 있어요」) + AutosaveStatus + **[💾 저장]** 버튼(저장 안 된 숫자가 있으면 brand-red 채움, 없으면 흰 바탕 「저장됨 ✓」). 실패는 줄 아래 `role=alert`. `useFlushOnHide(flush, dirty)` — 화면이 가려질 때(visibilitychange hidden·pagehide) 남은 저장을 바로 보낸다. 날짜·주 이동은 먼저 저장하고 넘어가며, 저장 실패 때만 기존 확인 창(DirtyGuard).

## 1. Buttons

### Primary Button
메인 액션용 버튼 (저장, 제출 등).

**Variants:**
- Default: `bg-blue-500 hover:bg-blue-600 text-white`
- Disabled: `bg-slate-300 text-slate-500 cursor-not-allowed`

**구현 예시:**
```html
<button class="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white font-medium rounded-lg transition-colors">
  💾 저장하기
</button>
```

**현재 사용 위치:** 컨택관리 저장, 미팅 추가, 수납 저장
**접근성:** 터치 타겟 44px, focus:outline-2 focus:outline-blue-500

### Secondary Button
보조 액션용 버튼 (취소, 닫기 등).

```html
<button class="px-4 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 font-medium rounded-lg transition-colors">
  취소
</button>
```

### Ghost Button
텍스트 링크 형태의 버튼.

```html
<button class="px-2 py-1 text-blue-600 hover:text-blue-700 font-medium transition-colors">
  더보기...
</button>
```

### Icon Button
아이콘만 있는 버튼.

```html
<button class="w-11 h-11 rounded-full hover:bg-slate-100 flex items-center justify-center transition-colors">
  ⚙️
</button>
```

### Stepper Button
숫자 증감 버튼 (+/-).

```html
<button class="stepper-btn bg-blue-500 hover:bg-blue-600 text-white">+</button>
<button class="stepper-btn bg-slate-200 hover:bg-slate-300 text-slate-700">-</button>
```

**CSS 정의:**
```css
/* 2026-06-23 모바일 360px 축소: 36/20 → 30/16 (합계 칼럼 복원에 맞춰 스테퍼 폭 양보, 탭타깃은 row py-3). */
.stepper-btn {
  width: 30px; height: 30px; border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
  font-size: 16px; font-weight: 700; cursor: pointer;
  user-select: none; transition: all 0.15s;
}
.stepper-btn:active { transform: scale(0.9); }
```

**현재 사용 위치:** 생산/유입/컨택진행/컨택성공 수치 입력

## 2. Inputs

### Text Input
일반 텍스트 입력 필드.

```html
<input
  type="text"
  class="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500"
  placeholder="업체명을 입력하세요"
>
```

### Number Input (Stepper)
숫자 입력 + 스테퍼 조합.

**원칙 — UI 중복 방지 ⚠️**:
- 증감 수단은 **커스텀 +/- 버튼 하나만** 사용.
- HTML 기본 `<input type="number">`의 **네이티브 스피너(상하 화살표)는 CSS로 반드시 숨긴다.**

```html
<div class="flex items-center gap-2">
  <button class="stepper-btn bg-slate-200 hover:bg-slate-300 text-slate-700">-</button>
  <input type="number" class="stepper-val" value="12" inputmode="numeric">
  <button class="stepper-btn bg-blue-500 hover:bg-blue-600 text-white">+</button>
</div>
```

**CSS 정의 (네이티브 스피너 제거 필수):**
```css
.stepper-val {
  width: 32px; text-align: center; font-size: 16px; font-weight: 700; /* 2026-06-23 모바일 축소 48/20→32/16 */
  border: none; background: transparent; cursor: pointer;
  -moz-appearance: textfield;
}
.stepper-val::-webkit-outer-spin-button,
.stepper-val::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}
.stepper-val:focus {
  outline: 2px solid #3b82f6; border-radius: 8px;
  background: white; cursor: text;
}
```

**접근성**:
- 키보드 방향키(↑/↓)는 브라우저가 여전히 값 증감 지원
- 모바일에서 숫자 키패드 노출: `inputmode="numeric"` 속성 유지

**현재 사용 위치:** 컨택관리 탭 4지표(생산/유입/컨택진행/컨택성공), 수납관리 탭(승인·수납 건수)

### Date Input (커스텀 박스 + **직접 그리는 달력**) ⭐

**컴포넌트**: `components/ui/DateInputCustom.tsx` · props `{ value, onChange, ariaLabel?, min?, max?, placeholder?, id?, className?, compact?, disabled?, required?, name?, ariaInvalid?, ariaDescribedBy?, clearable?, autoFocus?, defaultOpen?, text? }`(text = 칸에 보일 글자를 바꿀 때 — 「1/12 (화)」)

**앱 전체 날짜 칸 = 이것 하나 (2026-11-10 결정 5, 2026-11-12 남은 11곳까지)**: 일정 변경·추가 미팅·미팅 날짜, 수납 계약일·수납일·이전 계약·업체추가, 할 일(팝업·바로 추가·「+ 다음」), 캘린더 일반 일정, DB 목록(셀 편집기 「다음 연락일」·유입일 범위·부재 기록·가져오기 유입일·통화 확인 미팅 날짜), 관리자 공지 시작·종료일, 기수 만들기 수강시작일·시즌 개강일, 비용 원장(발생일·기간·반복 시작/종료·항목 편집), `PeriodPicker` 직접 설정까지 모두 이 컴포넌트다. `app/`·`components/` 에 네이티브 `type="date"` 는 하나도 없다(`tests/components/ui-touch-date.test.ts` 가 예외 없이 잡는다). 값은 그대로 `YYYY-MM-DD` 문자열이라 저장 로직은 안 바뀐다.
- 겉 칸은 진짜 `<button type="button">` — `<label htmlFor={id}>` 나 감싼 `<label>` 을 눌러도 열린다. `disabled` 지원.
- `required`·`name` 을 주면 같은 값을 든 숨은 입력(`.custom-date-proxy`)이 브라우저 필수 검사·FormData 를 받는다(비어 있으면 제출이 막히고 겉 칸으로 초점).
- `compact` = 좁은 칸(일정 130px·할 일 줄 128px)용: 여백 6×8px·13px 글자·📅 숨김. 높이는 `className`(`h-9`·`h-10`)으로 옆 칸에 맞춘다(너비를 줄일 땐 `!w-32` — 기본 `width:100%`).
- Enter/Space 로 열 때·열린 상태 Esc 는 감싼 줄의 Enter=저장/Esc=닫기 단축키로 새지 않는다. 열린 달력의 Esc 는 document 캡처 단계에서 받아 막으므로 감싼 `<dialog>`(cancel)·팝오버도 같이 닫히지 않는다 — 달력만 닫고 초점은 겉 칸으로.
- 달력 안 mousedown 은 초점을 겉 칸에 남긴다 — 감싼 쪽이 blur 로 저장·닫기를 해도 날짜를 누르기 전에 돌지 않는다.
- `ariaInvalid`·`ariaDescribedBy` = 겉 칸의 `aria-invalid`·`aria-describedby`(비용 원장 날짜 검사·미리보기 문구).
- `autoFocus`·`defaultOpen` = 처음 그릴 때 초점·달력 열기. DB 목록 셀 편집기 「다음 연락일」이 둘 다 쓴다: 셀을 누르면 달력이 바로 열리고, 날짜를 누르면 곧 저장(onChange), Enter·Tab = 지금 값 저장 후 다음 칸, Esc = 열린 달력이면 달력만 닫고 한 번 더 누르면 편집 취소, 바깥으로 초점이 나가면 지금 값 저장(예전 blur 저장과 같다).
- 비우기: 기본은 없다(비어 있으면 기본값을 쓰는 곳은 그 값이 처음부터 들어 있다). 빈 값이 뜻이 있는 칸은 `clearable` — 달력 아래 [지우기](값이 없으면 비활성)가 `onChange("")`. 쓰는 곳: 다음 연락일 셀, 유입일 범위·`PeriodPicker`, 가져오기 유입일, 공지 시작(빈값=즉시)·종료(빈값=무제한), 수강시작일(선택), 비용 원장 날짜 칸. 시즌 개강일은 옆의 「비우기」 버튼을 그대로 쓴다.
- 너비: 칩 줄(`PeriodPicker`)·옆 칸이 있는 줄은 `!w-32`·`!w-36` 로 줄인다(기본 `width:100%`). 글자 크기 단계를 키우면 고정 너비에서는 요일이 `…` 로 잘리므로, 할 일 「다음」 날짜 칸(`TodoRow`·`TodoPopover`)과 「바로 추가」 날짜 칸(`TodoSection`)은 `!w-auto shrink-0` — 칸이 날짜 글자 길이에 맞춰지고 좁으면 줄이 바뀐다(2026-11-17). 「바로 추가」 시각 칸(`TimeSelectPair` 감싸는 칸)도 고정 너비(8.5rem) 없이 내용 길이(약 107px)에 맞춘다 — 옆 「추가」와의 빈 틈 제거(2026-11-18). 기존 칸 모양(`sheet-input`·`rounded-md` 등)은 `className` 으로 덮는다.

**왜 커스텀 박스인가**:
- 한국어 UX는 `2026-04-25 (목)` 처럼 **요일 표시**가 필수
- native `<input type="date">`는 표시 형식을 못 바꾼다 (YYYY-MM-DD 고정, 요일 없음)

**왜 달력까지 직접 그리는가 (2026-08-30 전환 — 5번째 재발 후)**:
원래는 투명한 native input 을 박스 위에 깔고 브라우저 기본 달력을 띄웠다. 그 구조가 **네 번 연속으로 죽었다**:

| 사고 | 원인 |
|---|---|
| #654 | `<label>` 이 클릭을 재전달 → `showPicker()` 2차 호출 → 열린 달력이 닫힘 |
| #656 | 0×0 요소에는 iOS Safari·인앱 WKWebView 가 달력을 안 띄움 |
| #730 | 브라우저 기본 클릭-오픈이 조용히 안 먹기 시작 |
| #897 | 크롬이 `opacity:0` 인 입력의 `showPicker()` 를 **예외 없이 무시** — 에러가 안 나서 예외 기반 폴백도 안 켜짐 |

공통점은 **"달력을 여는 주체가 브라우저"** 라서 통제도, 실패 감지도 불가능했다는 것.
그래서 지금은 **평범한 DOM 으로 달력을 직접 렌더**한다 — 모든 브라우저·인앱 웹뷰에서 같게 동작하고, 자동화 테스트가 "실제로 떴는지"를 검증할 수 있다.

> ⚠️ **`<input type="date">` + `showPicker()` 로 되돌리지 마라.** 위 4건이 다시 열린다.
> `tests/components/date-input-picker.test.ts` 의 「네이티브 date picker 회귀 가드」가 기계 검증한다.

**구조:**
```html
<!-- 트리거 박스 -->
<button type="button" class="custom-date-wrapper" aria-haspopup="dialog">
  <span class="custom-date-display">2026-04-25 (목)</span>
  <span class="custom-date-icon" aria-hidden="true">📅</span>
</button>

<!-- 클릭 시 렌더되는 달력 (position:fixed — 부모 overflow 에 안 잘린다) -->
<div class="date-pop" role="dialog">
  <div class="date-pop-head">
    <button class="date-pop-nav" aria-label="이전 달">‹</button>
    <span class="date-pop-title">2026년 4월</span>
    <button class="date-pop-nav" aria-label="다음 달">›</button>
  </div>
  <div class="date-pop-dow"><span>일</span>…<span>토</span></div>
  <div class="date-pop-grid">
    <!-- 42칸 고정(6주) — 달을 넘겨도 높이가 안 흔들린다 -->
    <button class="date-pop-day is-selected" aria-label="2026-04-25">25</button>
  </div>
  <div class="date-pop-foot">
    <button class="date-pop-today">오늘</button>
    <button class="date-pop-close">닫기</button>
  </div>
</div>
```

**클래스:**

| 클래스 | 역할 |
|---|---|
| `.custom-date-wrapper` | 트리거 박스 (hover·focus-within 테두리) |
| `.custom-date-display` | `YYYY-MM-DD (요일)` 표시 |
| `.date-pop` | 달력 컨테이너 · `position:fixed` · `z-index:400` · 288px |
| `.date-pop-head` / `.date-pop-title` / `.date-pop-nav` | 달 이동 헤더 |
| `.date-pop-dow` / `.date-pop-grid` | 요일 헤더 · 7열 그리드 |
| `.date-pop-day` | 날짜 칸 — PC 36px, 폰·태블릿(1024px 미만) 32px(2026-12-06 belie 「캘린더 버튼이 모바일이기에는 크다」). 이전/다음·오늘·닫기는 폰 28px + 세로 44px 누름 영역 — [tokens 터치 타겟](tokens.md#터치-타겟) |
| `.date-pop-day.is-selected` / `.is-today` / `.is-out` | 선택 / 오늘 / 앞뒤 달 |
| `.date-pop-foot` / `.date-pop-today` / `.date-pop-close` | 오늘·닫기 |

**동작 계약:**
- 박스 클릭 또는 `Enter`/`Space` → 달력 표시. 바깥 클릭 · `Esc` · 날짜 선택 시 닫힘
- 날짜 선택 → `onChange(YYYY-MM-DD)` 1회 + 닫힘
- `min`/`max` 밖 날짜는 `disabled`
- 화면 아래 공간이 모자라면 박스 **위로** 띄우고, 좌우는 화면 안으로 물린다
- 날짜는 **문자열로만** 다룬다 — `new Date("2026-08-01")` 은 UTC 파싱이라 KST 에서 하루 밀린다


**브라우저 호환성**:
- `showPicker()` 지원: Chrome 99+, Edge 99+, Safari 16+, Firefox 101+
- 미지원/예외 시: `focus()` 폴백 + native input을 `--fallback`으로 pointer-events 복구해
  브라우저 기본 클릭-오픈에 기대는 최후 경로 + "다시 눌러주세요" 안내 노출(BBE-81)

**현재 사용 위치:** 컨택관리 미팅예약 폼(미팅날짜), 일정·계약 변경 폼

### TimePicker15 (시 select + 15분 segmented) ⭐

components/ui/TimePicker15.tsx — 일정/추가미팅 폼 공용. HH select + [00|15|30|45] 4 버튼.

### Time Input (시 + 분 select 분리) ⭐

**왜 select 분리가 필요한가**:
- iOS Safari가 `<input type="time" step="900">`의 `step` 속성을 **무시하고 1분 단위 picker** 띄움
- 15분 단위 강제(0/15/30/45)를 위해 시·분을 별도 select로 분리
- Android·데스크톱은 무관하지만 일관된 UX를 위해 모든 플랫폼에서 동일 구현

**구현 예시:**
```html
<div class="time-select-wrapper">
  <select class="time-hour" id="hourSelect-1">
    <option value="">--</option>
    <option value="09">09</option>
    <option value="10" selected>10</option>
    <!-- 09 ~ 22 (영업시간) -->
  </select>
  <span class="time-separator">:</span>
  <select class="time-minute" id="minuteSelect-1">
    <option value="00" selected>00</option>
    <option value="15">15</option>
    <option value="30">30</option>
    <option value="45">45</option>
  </select>
</div>
```

**CSS 정의:**
```css
.time-select-wrapper {
  display: inline-flex; align-items: center; gap: 4px;
  padding: 6px 10px;
  border: 1px solid #d1d5db;
  border-radius: 8px;
  background: white;
}
.time-select-wrapper:focus-within {
  border-color: #3b82f6;
  outline: 2px solid #dbeafe;
}
.time-hour, .time-minute {
  border: none;
  background: transparent;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  appearance: none;
  -webkit-appearance: none;
  text-align: center;
  padding: 4px 2px;
}
.time-hour { width: 36px; }
.time-minute { width: 36px; }
.time-hour:focus, .time-minute:focus { outline: none; }
.time-separator { color: #6b7280; font-weight: 600; }
```

**JS 헬퍼 — 시 옵션 동적 생성:**
```javascript
// 영업 시간 09:00 ~ 22:00 채우기
function fillHourOptions(selectEl, defaultHour = '10') {
  for (let h = 9; h <= 22; h++) {
    const hh = String(h).padStart(2, '0');
    const opt = document.createElement('option');
    opt.value = hh;
    opt.textContent = hh;
    if (hh === defaultHour) opt.selected = true;
    selectEl.appendChild(opt);
  }
}

// 시·분 합쳐서 HH:MM 가져오기
function getTimeValue(hourId, minuteId) {
  const h = document.getElementById(hourId).value;
  const m = document.getElementById(minuteId).value;
  if (!h || !m) return null;
  return `${h}:${m}`;
}
```

**검증 규칙**:
- 분은 **반드시 00/15/30/45** 중 하나 (다른 값은 select에 없음)
- 시는 영업시간 09~22 권장 (사용자 환경에 따라 조정 가능)

**현재 사용 위치:** 컨택관리 미팅예약 폼(미팅시간), 일정·계약 변경 폼

### Select Dropdown
일반 드롭다운 선택 필드.

```html
<select class="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500">
  <option value="purchase">매입DB</option>
  <option value="direct">직접생산</option>
  <option value="banner">현수막</option>
  <option value="referral">콜·지·기·소</option>
</select>
```

### Textarea
여러 줄 텍스트 입력.

```html
<textarea
  class="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500 resize-none"
  rows="3"
  placeholder="특이사항을 입력하세요"
></textarea>
```

**현재 사용 위치:** 미팅 비고, 수납 비고, 미팅사유 입력

## 3. Cards

### Basic Card
기본 카드 컨테이너.

```html
<div class="bg-white rounded-lg p-4 shadow-sm">
  <h3 class="font-semibold text-slate-900 mb-2">카드 제목</h3>
  <p class="text-slate-600">카드 내용</p>
</div>
```

### Highlighted Card
강조된 카드 (선택 상태, 오늘).

```html
<div class="bg-blue-50 border border-blue-200 rounded-lg p-4">
  <h3 class="font-semibold text-blue-900 mb-2">오늘의 기록</h3>
  <p class="text-blue-700">4월 17일 데이터</p>
</div>
```

### Warning Card
주의/경고 카드.

```html
<div class="bg-amber-50 border border-amber-200 rounded-lg p-4">
  <div class="flex items-center gap-2 mb-2">
    <span class="text-amber-600">⚠️</span>
    <h3 class="font-semibold text-amber-900">주의</h3>
  </div>
  <p class="text-amber-700">저장하지 않은 변경사항이 있습니다.</p>
</div>
```

### Info Card
정보 안내 카드.

```html
<div class="bg-blue-50 border border-blue-200 rounded-lg p-4">
  <div class="flex items-center gap-2 mb-2">
    <span class="text-blue-600">ℹ️</span>
    <h3 class="font-semibold text-blue-900">안내</h3>
  </div>
  <p class="text-blue-700">매입DB 채널 데이터를 확인하세요.</p>
</div>
```

## 4. Badges

### 채널 배지 (4종 고정)

**매입DB 배지:**
```html
<span class="badge badge-purchase">매입DB</span>
```

**직접생산 배지:**
```html
<span class="badge badge-direct">직접생산</span>
```

**현수막 배지:**
```html
<span class="badge badge-banner">현수막</span>
```

**콜·지·기·소 배지:**
```html
<span class="badge badge-referral">콜·지·기·소</span>
```

**CSS 정의:**
```css
.badge {
  font-size: 11px; padding: 2px 6px; border-radius: 4px; font-weight: 500;
}
.badge-purchase { background: #dbeafe; color: #1d4ed8; }
.badge-direct { background: #dcfce7; color: #16a34a; }
.badge-banner { background: #fef3c7; color: #d97706; }
.badge-referral { background: #f3e8ff; color: #7c3aed; }
```

### 미팅 상태 배지 (5종) ⭐

미팅의 라이프사이클 5상태와 1:1 매핑. 상세 의미는 [data-model.md](../domains/data-model.md), [sheet-structure.md](../domains/sheet-structure.md) 참조.

> **사용 원칙**: 상태 배지는 **단독으로 잘 안 씀**. 미팅 카드의 **이모지 + 좌측바 색상**으로 상태를 표현하는 게 디자인 표준 (§7 Meeting Card 참고). 배지 형태가 필요한 곳은 일정·계약 탭 헤더의 상태 필터 정도.

| 상태 | 의미 | 배지 색 | 이모지 |
|---|---|---|---|
| 예약 | 액션 미선택 (기본값) | amber | 🟡 |
| 계약 | 미팅 후 계약 체결 | green (진함) | 💵 |
| 완료 | 미팅했으나 계약 X | orange | 🟠 |
| 변경 | 일정 변경됨 (이 카드 무효) | purple | 📅 |
| 취소 | 취소·노쇼 | red | 🔴 |

```html
<span class="px-2 py-1 text-xs font-medium bg-amber-100 text-amber-700 rounded">🟡 예약</span>
<span class="px-2 py-1 text-xs font-medium bg-green-100 text-green-800 rounded">💵 계약</span>
<span class="px-2 py-1 text-xs font-medium bg-orange-100 text-orange-700 rounded">🟠 완료</span>
<span class="px-2 py-1 text-xs font-medium bg-purple-100 text-purple-700 rounded">📅 변경</span>
<span class="px-2 py-1 text-xs font-medium bg-red-100 text-red-700 rounded">🔴 취소</span>
```

**현재 사용 위치:** 일정·계약 탭 상태 필터 (제한적 사용. 카드 본체에는 §7 Meeting Card의 좌측바 패턴 사용)

### NEW 뱃지 (NewBadge) — 새 기능 하이라이트 ⭐

> SoR: `docs/plans/*/new-feature-highlight.md`. 활성 앵커(visible feat 중 anchor 있는 최신 1건, 상한 14일)와 `anchorKey` 가 일치할 때만 "NEW" 필 렌더. 앵커 키 SSOT = `lib/config/anchors.ts` ANCHORS(코드 상수가 정본, 미등록 키는 서버가 무시+경고 로그).

```html
<span class="ml-1 inline-flex shrink-0 items-center rounded-full bg-brand-red px-1.5 text-xs font-bold leading-tight text-white">NEW</span>
```

- **문구 "NEW" 고정** (2~3자, 모바일 잘림 없음). 색 = 기존 `bg-brand-red` 토큰.
- 래퍼 사용: `<NewBadge anchorKey="calendar.gcalCard">{children}</NewBadge>` — children 뒤 인라인 append(레이아웃 밀림 최소).
- 위치 뱃지는 활성 기간 동안 유지(개인 해제 없음). 개인 해제는 **하단 탭 점만**(localStorage `anchorSeen:{key}:{pr}`, 해당 화면 방문 시).
- **팝업/보관함 "새 기능" 뱃지**: UpdateAccordion 이 feat 포함 항목(그룹)에 `bg-red-50 text-brand-red` "새 기능" 필 + `border-red-200` 테두리 강조. fix/perf/chore 는 없음.

**현재 사용 위치:** (배치 예정) 캘린더 탭 구글 캘린더 연동 카드 — feat/gcal-connect. 팝업·보관함 뱃지는 UpdateAccordion 내장.

## 5. Navigation

### 메뉴 서랍 (1024px 미만) — 사이드탭 하나 (ADR-0036, 2026-11-07)

> 결정: [ADR-0036](../decisions/0036-mobile-nav-drawer.md). 하단 TabBar 는 (app) 셸에서 렌더하지 않는다 — 아래 「Bottom Navigation」은 영업 3단계 정의(`NAV_STEPS`, ADR-0040)·아이콘의 정본으로만 남는다.

- **같은 컴포넌트**: `components/desktop/DesktopNav.tsx`. PC(1024px+)는 본문을 밀고 붙어 있음(접기·펼치기, 224px/68px). 1024px 미만은 `fixed` 서랍 `w-72 max-w-[85vw]`, **본문을 덮는다**(`z-[61]`, 덮개 `bg-slate-900/40 z-[60]`).
- **닫힘 = 안 보임**: `invisible -translate-x-full`(초점도 안 감). 열림 200ms ease-out 미끄러짐, 움직임 줄이기 설정이면 바로.
- **여는 곳**: 페이지 배너(TopHeader, 로고 아래 줄) 맨 왼쪽 메뉴 버튼 `PanelLeftOpen` 44×44 — 학생 셸(`.desktop-shell`)의 1024px 미만에서만 보이고 그 자리의 회색 막대는 숨긴다. 관리자·트레이너·PC 는 막대 그대로.
- **닫기**: 서랍 위 「메뉴 닫기」(X, 44×44), 덮개 누르기, Esc, 다른 화면 이동. 열면 닫기 버튼으로 초점, 닫으면 연 버튼으로 돌아간다. 열린 동안 뒤 화면 스크롤 잠금(CSS `body:has(...)`).
- **손가락 밀기**: 화면 어디서든 오른쪽으로 밀면 열림, 열린 채 왼쪽으로 밀면 닫힘(가로 60px+·세로의 2배 초과, 리스너 passive). 입력 칸·`role=separator/slider`·`data-no-nav-swipe`·왼쪽으로 밀린 가로 스크롤 안·다른 `aria-modal` 팝업이 떠 있으면 무시. PC(sticky)는 무시.
- **왼쪽 끝 밀기(2026-11-07 보완)**: 왼쪽 24px 안에서 시작한 터치는 touchstart 기본 동작을 막아 브라우저 「뒤로 가기」 대신 서랍이 받는다(버튼·링크·입력 칸 위는 제외 — 탭 유지). 모바일 터치 화면 `html,body{overscroll-behavior-x:none}` 으로 가로 끝 밀기 뒤로 가기(크롬)도 끔. iPhone 사파리·인앱 브라우저의 시스템 가장자리 제스처는 완전히 막히지 않을 수 있다 — 홈 화면 앱(PWA)은 해당 없음.
- **양쪽 끝 밀기(2026-11-16 보완)**: 오른쪽 24px 안에서 시작한 터치도 막는다(브라우저 「앞으로 가기」 — 일정·계약에서 월 보기로 넘어가던 것). 버튼·링크 위에서 시작해도 막고, 제자리 누르기(10px 이내)로 끝나면 그 버튼을 대신 누른다(`edgeTapTarget`). 입력 칸·손잡이 위는 그대로(`swipeSkipped`). 끝 24px 띠에서 시작하는 세로 스크롤은 되지 않는다.
- **서랍은 늘 펼친 모양**(아이콘만 접힘은 PC 전용). 열림 상태: `components/desktop/mobile-nav.ts`.
- **아래 여백**: `--app-tabbar-height` = 아래 안전 영역만(토스트·「오늘 챙길 일」·새 버전 알림이 따른다).

### PC 머리줄 한 줄 (2026-11-22 belie 확정) — SideIdentity · header-identity

- **로고 브랜드(ADR-0044, 2026-12-17)**: 머리줄·사이드탭(펼침 로고·접힘 아이콘)·`LoadingOverlay` 는 `BRAND_ASSETS[brand]`(`lib/config/brand.ts`). TopHeader 가 내 정보의 기수 라벨로 `brandForCohort` 를 정해 header-identity `brand` 로 넘기고, 본인 접속이면 `rememberBrand` 로 이 기기에 기억한다(`components/ui/brand-memory.ts`, 키 `gy.brand`, 기본 세일즈PT — 세피 화면 불변). 내 정보 전에는 기억한 브랜드. `LoginScene`·`/claim`(머리줄 로고는 TopHeader `brand` prop 으로 고정)은 `PRE_LOGIN_BRAND`(현재 세일즈PT — 첫 조직을 받을 때 경영일지로 바꾸면 환영 글 「경영일지에 / 오신 걸 환영합니다」·바닥 글 「경영일지 · v1.0」·로고 그림자 파랑).

- **PC 학생 화면(.desktop-shell, 1024px+)**: TopHeader 의 로고·이름 줄(`.desktop-glass-header`)은 숨기고(`--app-header-height: 0`) 위는 페이지 배너 한 줄만. 배너와 사이드탭 맨 위 칸은 높이를 맞춘다(사이드탭 `pc:h-12`).
- **`components/desktop/SideIdentity.tsx`**: 사이드탭 맨 위. 펼침 = 로고(`h-4`) | 「12기 ○○○ 대표님」(시트 있으면 시트 링크) · 새소식 점. 접힘 = 앱 아이콘(`/icon`, 28px)만, 점은 아이콘 모서리. 로고·아이콘을 누르면 계정 메뉴가 그 아래 열린다. 폰 서랍에서는 숨김(서랍 머리는 「경영일지」).
- **`components/desktop/header-identity.ts`**: TopHeader 가 계산한 이름·시트 주소·점 이름을 사이드탭에 넘기는 작은 저장소 + `openAccountMenu(anchor)`(계정 메뉴는 TopHeader 가 그린다).
- **접힘일 때**: 이름이 배너 탭 이름 앞으로 온다(`.banner-identity`, 「12기 ○○○ 대표님 ›」, 180ms 흐려졌다 나타남). 펼치기 단추는 메뉴 첫 줄(44×44)로 내려간다.
- **역할 전환**(두 역할 계정): 배너 오른쪽(`.banner-role`). 관리자·트레이너·폰 화면은 바뀌지 않는다.

### Bottom Navigation (모바일) — 4+1 (ADR-0019) — ⚠️ ADR-0036 으로 셸에서 제외, 영업 3단계 정의·아이콘 정본으로만 유지(ADR-0040)

> 정본: `docs/design/prototypes/bottom-nav-4plus1.html`. 결정: [ADR-0019](../decisions/0019-bottom-nav-4plus1.md)(4+1 구조) + [ADR-0027](../decisions/0027-bottom-nav-step-indicator.md)(STEP 배지·탭별 컬러). 변경 시 새 ADR 필요.

**탭 순서 (좌→우)**: DB생산(STEP1) `›` DB관리(STEP2) / **[캘린더 중앙 FAB]** / 일정·계약(STEP3) `›` 실무/수납(STEP4) — 2026-11-07 [ADR-0037](../decisions/0037-step2-db-management.md): STEP 2 라벨 컨택관리 → DB관리(누르면 DB 목록, DB 목록·일별 기록 어디서든 켜짐). 아이콘·순서 그대로.
- **단계 인디케이터(ADR-0027)**: 아이콘 칩 **위 STEP 배지**("STEP 1~4", `text-[9px]`). 점(dots) 폐기. 캘린더는 단계 없음(도구).
- **흐름 화살표**: STEP1·2 사이, STEP3·4 사이에만 `›`(chevron, `text-slate-300`, 좁은 고정폭, 행 높이 중앙). **캘린더 양옆엔 없음**.
- **아이콘 칩**: `h-8 w-9 rounded-lg`. 비활성=`bg-slate-200`+`text-slate-600`, 활성=탭색 채움(`bg-{tab}`)+흰 글리프+`shadow`. STEP 배지·라벨도 같은 탭색(라벨 `font-bold`). **탭색 5종 = tokens.md "탭 단계 색상"**(blue-700/emerald-600/amber-500/violet-600/rose-600).
- **중앙 캘린더 = 작은 유리 원형**: 56×56px, 아이콘24px, 라벨 간격2px. 흰색52% 배경·60% 테두리·약한 내부빛과 그림자. 원은 absolute로 크기만 위로 늘어나며 바 높이를 늘리지 않는다. lift 기본값0px은 원만 이동한다. 다섯 라벨은 공용 글자 크기·행 높이로 수평 정렬하며 원 조절로 움직이지 않는다. 활성은 amber22% 배경·amber700 아이콘/라벨. [2026-09-14 결정](../decisions/2026-09-14-tabbar-glass-capsule.md).
- **유리 바와 본문 공간**: 흰색32% + blur20px/saturate180%. 최소 안전여백8px+추가4px, 70px 행. 모바일 기본 전체83px, 본문 padding도 `--app-tabbar-height` 공유. 라벨 하단 여백18px, 글씨12px 유지.
- **양끝 여백**: 바 내부 `px-5`(20px) + `env(safe-area-inset-*)` 유지 → 아이폰 라운드 모서리 잘림 방지.
- **반응형**: 모바일 전폭(flex-1) / 넓은 화면 `max-w-bottom-nav`(480px) 중앙정렬. **탭타깃 ≥44px**(`minHeight:44`+py).
- **미저장 가드 유지**: 모든 탭/FAB 라우팅은 `useGuardedRouter().push` 경유(절대 제거 금지).
- **a11y**: 활성 탭 `aria-current="page"`, 아이콘 칩·화살표 `aria-hidden`, FAB `aria-label="캘린더"`.
- **새 기능 점(dot)**: 활성 앵커(§4 NewBadge)가 속한 탭의 아이콘 칩 우상단에 `h-2 w-2 rounded-full bg-brand-red` 점. 해당 화면 방문 시 localStorage(`anchorSeen:{key}:{pr}`)로 개인 해제 — 위치 NEW 뱃지는 유지.
- **라벨**: `DB관리 → DB생산`(사용자 노출만). 라우트 `/db`·코드 키·아이콘 SVG는 불변.
- 구현: `TabBar.tsx` 설정 기반(LEFT/RIGHT `Tab[]`{step,color} + CenterFab) + 프리미티브 `TabItem`/`CenterFab`/`FlowArrow`.

#### (legacy 참고) 기존 5탭 평면 구조 — ADR-0019로 supersede됨

**전체 컨테이너:**
```html
<nav class="bottom-nav bg-white border-t border-slate-100 flex">
  <!-- 5개 탭 버튼 (아래 5개 SVG 아이콘 차례로 삽입) -->
</nav>
```

**활성/비활성 색상 규칙**:
- 활성 탭: `text-blue-600` + `font-semibold`
- 비활성 탭: `text-slate-400 hover:text-slate-600`
- SVG의 `fill`/`stroke`는 **반드시 `currentColor`** 사용 (텍스트 색을 따라감)

**CSS 정의:**
```css
.bottom-nav { position: fixed; bottom: 0; left: 0; right: 0; z-index: 50; }
.content-area { padding-bottom: 76px; }
```

#### 탭 버튼 공통 구조
```html
<button class="flex-1 py-2 flex flex-col items-center gap-0.5 text-slate-400 hover:text-slate-600 transition-colors">
  <!-- SVG 아이콘 -->
  <span class="text-xs">탭 이름</span>
</button>
```

활성 상태:
```html
<button class="flex-1 py-2 flex flex-col items-center gap-0.5 text-blue-600">
  <!-- SVG 아이콘 -->
  <span class="text-xs font-semibold">탭 이름</span>
</button>
```

---

#### 탭 아이콘 1 — 컨택관리 (G-3: 수화기 + 우상단 캘린더)
"전화로 미팅을 잡는다"는 의미. 좌하단 수화기 + 우상단 캘린더(일정 점 4개) 조합.

```html
<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="1.7"
     stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24">
  <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"
        transform="translate(-1, 5.5) scale(0.68)"/>
  <rect x="14.5" y="0.5" width="9" height="9" rx="1.4"
        fill="white" stroke="currentColor" stroke-width="1.7"/>
  <line x1="14.5" y1="3.3" x2="23.5" y2="3.3" stroke="currentColor" stroke-width="1.5"/>
  <line x1="16.8" y1="0.5" x2="16.8" y2="2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
  <line x1="21.2" y1="0.5" x2="21.2" y2="2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
  <circle cx="17" cy="5.7" r="0.85" fill="currentColor"/>
  <circle cx="19" cy="5.7" r="0.85" fill="currentColor"/>
  <circle cx="21" cy="5.7" r="0.85" fill="currentColor"/>
  <circle cx="17" cy="7.8" r="0.85" fill="currentColor"/>
</svg>
```

**핵심 좌표 메모**:
- 수화기: `translate(-1, 5.5) scale(0.68)` — 좌하단
- 캘린더: `x=14.5, y=0.5, w=9, h=9` — 우상단
- 갭: 약 0.5 단위 (대각선 분리)

#### 탭 아이콘 2 — 일정·계약 (체크 클립보드)
```html
<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
        d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"/>
</svg>
```

#### 탭 아이콘 3 — 캘린더 (격자 달력, solid)
```html
<svg class="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
  <path fill-rule="evenodd"
        d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z"
        clip-rule="evenodd"/>
</svg>
```

#### 탭 아이콘 4 — 수납 (달러 사인 동그라미)
```html
<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
        d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
</svg>
```

#### 탭 아이콘 5 — DB생산 (E: 카트 + DB박스) — 라우트 `/db` 유지(라벨만 변경, ADR-0019)
"DB를 매입·생산해서 담는다"는 의미.

```html
<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="1.7"
     stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24">
  <circle cx="9" cy="20" r="1.3"/>
  <circle cx="17" cy="20" r="1.3"/>
  <path d="M3 4 L5 4 L7 13 L18 13 L20 6 L7 6"/>
  <rect x="9" y="7.5" width="7" height="4.5" rx="0.5" fill="white"/>
  <line x1="9" y1="10" x2="16" y2="10"/>
  <line x1="11" y1="7.5" x2="11" y2="12"/>
</svg>
```

---

**디자인 의도 요약**:
- 컨택관리(1) ~ 수납(4)는 **line-icon** 통일 (stroke 위주)
- 캘린더(3)는 의도적으로 **solid** — 가운데 위치 + 시각적 anchor 역할
- 모든 SVG는 `currentColor` 사용 → 활성/비활성 색 자동 전환

### Tab Navigation (채널 전환)
상단 채널 탭 (4개 채널).

```html
<div class="flex border-b border-slate-200">
  <button class="flex-1 py-2 px-3 text-sm font-medium border-b-2 border-blue-500 text-blue-600">매입DB</button>
  <button class="flex-1 py-2 px-3 text-sm font-medium text-slate-500 hover:text-slate-700">직접생산</button>
  <button class="flex-1 py-2 px-3 text-sm font-medium text-slate-500 hover:text-slate-700">현수막</button>
  <button class="flex-1 py-2 px-3 text-sm font-medium text-slate-500 hover:text-slate-700">콜·지·기·소</button>
</div>
```

### Week Navigator
좌우 화살표 날짜 네비게이션.

```html
<div class="flex items-center justify-between py-3">
  <button class="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center">◀</button>
  <div class="text-center">
    <div class="text-lg font-semibold">4월 17일 (수)</div>
    <div class="text-sm text-slate-500">17주차</div>
  </div>
  <button class="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center">▶</button>
</div>
```

**현재 사용 위치:** 컨택관리, 수납관리 날짜 전환

## 6. Feedback

### Toast
성공/에러 알림 메시지.

```html
<div id="toast" class="toast">저장 완료!</div>
```

**CSS 정의:**
```css
.toast {
  position: fixed; bottom: 80px; left: 50%;
  transform: translateX(-50%);
  background: rgba(17, 24, 39, 0.95); color: white;
  padding: 10px 18px; border-radius: 10px;
  font-size: 13px; font-weight: 500;
  z-index: 100; opacity: 0;
  transition: all 0.3s; pointer-events: none;
}
.toast.show { opacity: 1; transform: translateX(-50%) translateY(-8px); }
```

**현재 사용 위치:** 저장 성공/실패 피드백

### 연결 끊김·서버 무응답 문구 (2026-12-26)
- 화면에서 `/api/*` 를 부를 때는 `fetch` 대신 `lib/util/api-fetch.ts` 를 쓴다. 그러면 `e.message` 를 그대로 보여도 브라우저가 만든 영어 원문이나 `HTTP 502` 가 나오지 않는다.
  - `fetchJSON` — JSON 을 받는 요청. 연결 끊김(`Failed to fetch`), HTML·빈 응답, `HTTP 502`, 5xx 의 영어 이유를 모두 바꾼다.
  - `apiFetch` — 응답을 직접 읽어야 할 때. 연결 끊김만 바꾸므로, 실패한 응답은 `refused(상태, 이유)` · 읽지 못한 본문은 `noAnswer` 로 던진다.
  - 파일을 고를 때 내려받는 코드(`import()`)는 `.catch` 에서 `notLoaded` 로 던진다.
- 한 문장에 안 된 일과 할 일만: 「서버에 연결하지 못했으니 인터넷을 확인하고 다시 시도해 주세요.」 · 「서버가 응답하지 않으니 잠시 뒤 다시 시도해 주세요.」
- 새로고침해야 이어지는 자리는 그 말로 맺는다: 파일 읽기 「파일을 읽지 못했으니 인터넷을 확인하고 새로고침해 주세요.」
- DB 목록의 불러오기·저장은 목록이 따로 정한 말을 쓴다(`recording-client.ts` 「서버에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.」 + 「다시 저장」 단추). 답을 받았는지에 따라 다음 저장을 정하므로 `apiFetch` 로 바꾸지 않는다.
- 서버가 보낸 우리말 이유는 그대로 보인다. 4xx 의 코드(`unauthenticated` 등)는 화면이 판단에 쓰므로 바꾸지 않는다 — 글로 보여 줄 때는 `lib/util/api-error-message.ts` 를 거친다.
- 오류 수집에는 `originalMessage(e)` 로 바꾸기 전 원문을 남긴다.
- 저장·지우기가 안 됐다고 알릴 때는 `failLine("저장하지 못했어요.", e)` 한 줄(2026-12-29). 우리말로 시작하는 이유만 붙이고, 코드·개발용 문구는 「잠시 뒤 다시 해 주세요.」로 바꾼다.
- 글을 적는 칸은 저장된 뒤에만 비운다(2026-12-29). 안 되면 적은 글을 남기고 이유를 누른 자리 곁(저장 단추 위 · 그 줄 아래)에 보인다. 알림은 이유를 보일 칸이 없을 때만 — 같은 말을 알림으로 또 띄우면 휴대폰에서 저장 단추를 가린다.

### Alert (경고)
모달형 경고 메시지.

```html
<div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
  <div class="bg-white rounded-xl p-6 mx-4 max-w-sm w-full">
    <h3 class="font-semibold text-slate-900 mb-2">저장하지 않은 변경사항</h3>
    <p class="text-slate-600 mb-4">변경사항이 손실될 수 있습니다. 저장하시겠습니까?</p>
    <div class="flex gap-2">
      <button class="flex-1 px-4 py-2 bg-blue-500 text-white rounded-lg">저장</button>
      <button class="flex-1 px-4 py-2 border border-slate-300 text-slate-700 rounded-lg">취소</button>
    </div>
  </div>
</div>
```

### Spotlight · 첫걸음 안내 (2026-11-11)
- `components/onboarding/Spotlight.tsx`: 화면 위 한 곳만 밝히고 나머지는 `--ui-scrim` 음영(누르기 막지 않음, `pointer-events-none`). 단계 `{target(CSS 선택자), title, body, advance: click|gone|next, skipIf?}` — 보이는 첫 요소를 0.2초마다 따라가고, 아직 없으면 「안내할 칸이 화면에 나오면…」. 다른 모달(`dialog[open]`·`[role=dialog][aria-modal=true]`)이 떠 있으면 숨는다. 말풍선: 좁은 화면(<640px) 아래 고정, 넓으면 밝힌 곳 아래(공간 없으면 위) 360px. 「나중에」·Esc = 이번만 닫기, 「다시 보지 않기」 = 부르는 쪽이 기억. 끝나면 마무리 말풍선(선택 링크). 음영 z-[1000]·말풍선 z-[1001].
- `FirstStepTourOffer`(DB관리시트 `db-add` · 컨택 `meeting`): 아직 안 한 수강생 본인 화면에만 노란 제안 줄 「처음이시죠? … 30초 안내」 + [안내 보기]·[다시 보지 않기]. 대시보드 카드에서 `?tour=` 로 오면 바로 켠다. 미팅 안내 대상: `컨택진행 증가`(미팅예약 ＋가 잠겼을 때만) → `미팅예약 증가` → `[data-first-steps=new-meeting]`(등록되면 끝).
- `FirstStepsCard`(대시보드 맨 위): 「첫걸음 N / 7」 진행 막대 + 일곱 단계(`@/util/first-steps` FIRST_STEPS), 다음 단계 굵게, 안내 있는 단계는 「해 보기 →」 그 밖은 「바로 가기 →」, 마지막 「차트 보기 →」. 다 하면·「숨기기」면 사라진다. 판정은 대시보드 숫자·계약 행(새 조회 없음). 관리자·트레이너·대리 보기에서는 안 보인다.
- 2차(2026-11-11): 안내 6종 — 구매(/db: 채널 → `[data-first-steps=db-add-row]` → `db-add-form`) · DB 넣기 · 컨택(/contact `컨택진행 증가`) · 미팅 예약(컨택진행이 있을 때만 제안) · 결과(/schedule `meeting-card-toggle`(폰·태블릿 미팅 줄) → `meeting-actions`(미팅 창의 결과 4칸 — 2026-11-15 창이 아래 시트라 좁은 화면 말풍선은 위로), 예약·변경 미팅이 있을 때만) · 수납(/payment `contract-open` → 진행 1 → `수납액 (원)`, 계약이 있을 때만). 문구는 할 일 한 줄(belie 「잡다한 설명 생략」), 빈 설명은 그리지 않는다. 카드 「해 보기」는 모든 안내 단계에 붙는다.
- 기억: 계정별(`/api/first-steps`, DB `first_steps`) — 표가 없거나 실패하면 이 브라우저 localStorage `salespt-first-steps:v1:<이메일>`. 서버 줄이 없고 브라우저 기억이 있으면 한 번 올린다. 대시보드 카드는 끝낸 단계(done)를 올린다.
- 이미 DB 를 넣어 쓰던 수강생 제외(belie 2026-11-12): 대시보드 첫 방문 때 한 번 판정(`startFirstSteps`) — 그때 생산·유입이 있으면 카드·안내 제안 모두 숨김(`hidden`). 0건에서 시작한 새 수강생은 첫 DB 를 넣은 뒤에도 남은 단계 안내를 받는다. 안내 제안 줄은 대시보드에서 시작된 뒤(`started`)에만 뜬다. 숨긴 수강생은 관리 화면 `FirstStepsBadge` 에서도 빠진다(2026-11-12 운영 확인 후 수정: 자동 기록된 「끝낸 안내」를 예외로 보지 않음, 끝낸 단계 보고는 서버 기억을 받은 뒤).
- `FirstStepsBadge`(components/auth): 관리 화면 `TraineeCard` 이름 옆 「첫걸음 N/7」(아직 다 안 한 수강생만, 기록 있을 때만) — `/api/admin/first-steps` 를 화면당 한 번 부른다(모듈 캐시, react-query 없음).
- 측정: `FIRST_STEP_TOUR_STARTED`(from offer|card) · `_FINISHED` · `_DISMISSED`(never) — tour 이름만.

### Bottom Sheet
하단에서 올라오는 모달.

```html
<div class="bottomsheet-overlay" onclick="closeBottomSheet()"></div>
<div class="bottomsheet">
  <div class="w-12 h-1 bg-slate-300 rounded-full mx-auto my-3"></div>
  <div class="px-4 pb-4">
    <h3 class="font-semibold text-lg mb-4">미팅 추가</h3>
  </div>
</div>
```

**CSS 정의:**
```css
.bottomsheet-overlay {
  position: fixed; inset: 0; background: rgba(0,0,0,0.3); z-index: 90;
}
.bottomsheet {
  position: fixed; bottom: 0; left: 0; right: 0; background: white;
  border-radius: 16px 16px 0 0; z-index: 100; transform: translateY(100%);
  transition: transform 0.35s cubic-bezier(0.32, 0.72, 0, 1);
  max-height: 85vh; overflow-y: auto;
}
.bottomsheet.open { transform: translateY(0); }
```

## 7. Data Display

### Stat Card
숫자 지표 표시 카드.

```html
<div class="metric-card">
  <div class="text-2xl font-bold text-slate-900 mb-1">125</div>
  <div class="text-sm text-slate-500">총 생산</div>
  <div class="text-xs text-green-600 mt-1">+12 (+10.6%)</div>
</div>
```

**CSS 정의:**
```css
.metric-card {
  background: white; border-radius: 12px; padding: 16px;
  text-align: center; box-shadow: 0 1px 3px rgba(0,0,0,0.06);
}
```

### Calendar Cell ⭐
캘린더 월간 뷰의 날짜 셀. **시간+업체명 박스** 표시로 한눈에 일정 파악 가능.

**셀 비율**: `1 : 1.7` (정사각형 X, 세로로 길어 미팅 박스 표시 공간 확보)

**기본 셀 (편집 가능 + 미팅 있음):**
```html
<div class="cal-cell">
  <div class="date-num">17</div>
  <div class="meeting-pill ch-banner"><span class="pill-time">10:30</span>○○부동산</div>
  <div class="meeting-pill ch-banner"><span class="pill-time">14:00</span>△△식당</div>
</div>
```

**상태별 변형 (모두 같은 `.cal-cell`에 클래스 추가)**:
- `.is-today` — 오늘 (날짜 숫자에 파란 배경 동그라미)
- `.is-selected` — 선택됨 (셀 배경 하늘색 + 파란 outline 2px)
- `.disabled` — 편집 가능 기간 외 (회색, 클릭 불가)
- `.other-month` — 다른 달의 날짜 (40% 투명도)
- `.is-sun` / `.is-sat` — 일/토 (날짜 숫자 빨강)

**3개 초과 시 더보기 표시:**
```html
<div class="cal-cell">
  <div class="date-num">27</div>
  <div class="meeting-pill ch-purchase"><span class="pill-time">09:00</span>A업체</div>
  <div class="meeting-pill ch-direct"><span class="pill-time">11:00</span>B업체</div>
  <div class="meeting-pill ch-banner"><span class="pill-time">13:00</span>C업체</div>
  <div class="meeting-more">+2</div>
</div>
```

**셀에 표시할 미팅 필터링 규칙** ⚠️:
- 표시 대상: `예약`, `계약`, `완료` (3가지)
- 표시 제외: `변경`, `취소` (2가지)
- 이유: 셀 공간이 좁아 활성 미팅만 우선. 변경/취소 이력은 셀 클릭 → 하단 미팅 요약 카드에서 확인

**CSS 정의:**
```css
.cal-cell {
  aspect-ratio: 1 / 1.7;
  display: flex; flex-direction: column;
  align-items: center; justify-content: flex-start;
  padding: 4px 2px 3px;
  border-radius: 6px;
  cursor: pointer;
  user-select: none;
  transition: all 0.15s;
  position: relative;
  overflow: hidden;
}
.cal-cell:active { transform: scale(0.96); }
.cal-cell.other-month { cursor: default; pointer-events: none; opacity: 0.35; }
.cal-cell.disabled { cursor: not-allowed; background: #f9fafb; }
.cal-cell.disabled:active { transform: none; }

.date-num {
  font-size: 12px; font-weight: 600;
  width: 22px; height: 22px;
  display: flex; align-items: center; justify-content: center;
  border-radius: 50%;
  color: #374151;
  flex-shrink: 0;
}
.cal-cell.is-sun .date-num,
.cal-cell.is-sat .date-num { color: #ef4444; }
.cal-cell.disabled .date-num,
.cal-cell.other-month .date-num { color: #d1d5db; }

.cal-cell.is-today .date-num {
  background: #3b82f6;
  color: white;
  font-weight: 700;
  box-shadow: 0 2px 5px rgba(59, 130, 246, 0.35);
}

.cal-cell.is-selected {
  background: #eff6ff;
  outline: 2px solid #3b82f6;
  outline-offset: -2px;
}

.meeting-pill {
  font-size: 9px;
  line-height: 1.25;
  padding: 1px 3px;
  border-radius: 2px;
  margin-top: 1.5px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  width: 100%;
  text-align: left;
  letter-spacing: -0.2px;
}
.meeting-pill .pill-time {
  font-weight: 700;
  margin-right: 2px;
}
.meeting-pill.ch-purchase { background: #dbeafe; color: #1d4ed8; }
.meeting-pill.ch-direct   { background: #dcfce7; color: #15803d; }
.meeting-pill.ch-banner   { background: #fef3c7; color: #b45309; }
.meeting-pill.ch-referral { background: #f3e8ff; color: #7c3aed; }

.meeting-more {
  font-size: 9px;
  font-weight: 600;
  color: #6b7280;
  text-align: center;
  margin-top: 2px;
  line-height: 1.2;
  width: 100%;
}
```

**현재 사용 위치:** 캘린더 탭 월간 뷰 (calendar-monthly_3.html)

### Meeting Card ⭐
미팅 1건의 정보를 보여주는 카드. **상태별 좌측바 색**으로 5상태를 시각화.

**디자인 원칙**:
- 좌측 4px 색 바 + 카드 배경 연한 색 → 시각적으로 상태 즉시 인식
- 좌측바 색 = 상태 색 (amber/green/orange/purple/red)
- 이모지를 카드 안에 표시 (배지 대신)
- 변경/취소는 추가로 `opacity` 낮춤

#### 풀 카드 (Full Card) — 일정·계약 탭에서 사용

**예약 (기본):**
```html
<div class="card-reserved rounded-lg p-4">
  <div class="flex items-center gap-2 mb-2">
    <span class="text-base leading-none">🟡</span>
    <span class="font-bold">13:00</span>
    <span class="badge badge-banner">현수막</span>
    <span class="font-semibold ml-auto">○○부동산</span>
  </div>
  <div class="text-sm text-slate-500">📍 잠실</div>
  <div class="text-sm text-slate-600 mt-1">📝 견적서 지참</div>
</div>
```

**계약 (가장 좋은 결과):**
```html
<div class="card-contract rounded-lg p-4">
  <div class="flex items-center gap-2">
    <span class="text-base leading-none">💵</span>
    <span class="font-bold">13:00</span>
    <span class="badge badge-banner">현수막</span>
    <span class="font-semibold flex-1">○○부동산</span>
    <span class="text-sm font-bold text-green-700">300만원</span>
  </div>
</div>
```

**완료 (계약 X):**
```html
<div class="card-done rounded-lg p-4">
  <span class="text-base leading-none">🟠</span>
  <!-- ... 동일 구조 ... -->
</div>
```

**변경:**
```html
<div class="card-rescheduled rounded-lg p-4">
  <span class="text-base leading-none">📅</span>
  <!-- ... opacity 낮음 ... -->
</div>
```

**취소 (취소선 + 회색):**
```html
<div class="card-canceled rounded-lg p-4">
  <span class="text-base leading-none">🔴</span>
  <span class="canceled-text font-semibold">○○부동산</span>
</div>
```

#### 미니 카드 (Mini Card) — 캘린더 탭 하단 요약

```html
<div class="card-reserved rounded-lg px-3 py-2 flex items-center gap-2">
  <span class="shrink-0 text-base leading-none">🟡</span>
  <span class="text-xs font-bold text-slate-700 shrink-0">09:00</span>
  <span class="badge badge-purchase shrink-0">매입DB</span>
  <span class="text-xs font-semibold text-slate-900 truncate flex-1">▽▽의원</span>
  <span class="text-xs text-slate-500 truncate shrink-0 max-w-16">서초</span>
</div>
```

#### CSS 정의 (5상태 공통)
```css
.card-reserved    { background: #fffbeb; border-left: 4px solid #fbbf24; }
.card-contract    { background: #dcfce7; border-left: 4px solid #16a34a;
                    box-shadow: 0 1px 4px rgba(22, 163, 74, 0.12); }
.card-done        { background: #fff7ed; border-left: 4px solid #fb923c; }
.card-rescheduled { background: #faf5ff; border-left: 4px solid #a855f7; opacity: 0.85; }
.card-canceled    { background: #fef2f2; border-left: 4px solid #ef4444; opacity: 0.72; }

.canceled-text { text-decoration: line-through; color: #9ca3af; }
```

#### 상태별 시각 강도

| 상태 | 시각 강도 | 이유 |
|---|---|---|
| 계약 💵 | **가장 강함** (그림자 추가) | 가장 좋은 결과, 강조 |
| 예약 🟡 | 보통 | 기본 상태 |
| 완료 🟠 | 보통 | 계약 못한 결과지만 미팅은 진행됨 |
| 변경 📅 | 약함 (opacity 0.85) | 무효화된 카드 (새 카드로 대체) |
| 취소 🔴 | 가장 약함 (opacity 0.72 + 취소선) | 진행 안 됨 |

**현재 사용 위치:**
- 일정·계약 탭: 풀 카드
- 캘린더 탭 하단 요약: 미니 카드

---

## 8. App Shell

대시보드(`/dashboard`)와 업무 탭이 공유하는 최상단 셸. `TopHeader`는 트레이너·주간목표 화면에서도 사용한다.

**구조 (한 컴포넌트, 2 sticky 영역)**:

```text
TopHeader: 모바일 첫 행 로고 | 역할 전환, 정보 행 이름 | 대리접속
  h-app-header = <768px 6rem, >=768px 3.5rem, sticky top-0 z-50
PageBanner: 페이지 이모지·제목 | 선택적 부제
  h-12 = 3rem, sticky top-app-header z-40
날짜·검색·진행 등 페이지별 고정 영역
  sticky top-app-content = 헤더 + 3rem (<768px 9rem, >=768px 6.5rem), z-30
일반 본문
```

- `components/TopHeader.tsx`가 브랜드 바와 페이지 배너를 함께 렌더한다. 별도 `PageBanner` 컴포넌트는 없다.
- 768px 미만은 두 줄 브랜드 바 96px + 배너 48px = 144px이다. 768~1023px은 한 줄 56px + 48px = 104px, PC(1024px+) 루트 13.5px에서는 47.25px + 40.5px = 87.75px이다. `2xl`은 이 저장소에서 768px이며, 전역 반응형 높이 변수를 헤더·배너·모든 sticky 소비자가 공유한다.
- 공용 헤더 정보 영역에 `DDayBadge`와 조건부 `대리 접속 중` 표식을 보존한다. 대리접속 표식은 본인 역할 전환 버튼과 분리한다. 신원 변경 감지·쓰기 보호는 기존 `IdentityGuard`가 담당한다.

**API**:

```tsx
<TopHeader pageEmoji="📞" pageTitle="일별 기록" pageNavigation={<DbManagementTabs current="/contact" />} />
<TopHeader pageEmoji="📊" pageTitle="대시보드" pageSubtitle={`${STATS_WEEKS}주 누적`} />
```

| Prop | 타입 | 필수 | 비고 |
|---|---|---|---|
| `pageEmoji` | string | ✅ | 페이지 배너 이모지. 빈 문자열 허용 |
| `pageTitle` | string | ✅ | 페이지 한글 라벨 |
| `pageSubtitle` | string | — | 우측 회색 부제 |
| `roleMode` | `"student"` 또는 `"trainer"` | — | 역할 전환 표시 힌트. 미제공 시 경로로 판정 |

### TopHeader (슬림 브랜드 바) ⭐

**구조**: 768px 미만은 `h-app-header` 6rem 두 행. 첫 행은 로고 → 자격이 있는 본인 역할 토글, 정보 행은 기수·이름 → 조건부 대리접속 표식 → DDayBadge. `2xl`(768px)부터 3.5rem 한 행으로 로고 → 정보 → 액션 순서를 유지한다.

| 그룹 | 내용 | 데이터와 동작 |
|---|---|---|
| 로고 | `/salespt-logo.png`, `h-5 sm:h-6 w-auto` | 계정 메뉴 열기 버튼, 새소식 점 배지 |
| 사용자 | 기수·이름·대표님 | `useMe()`의 프로필을 표시. `min-w-0` 정보 영역 안에서 이름은 `min-w-8 truncate`; 연결된 시트가 있으면 원본 시트 새 탭 링크. 프로필 이름이 없으면 트레이너 이름으로 보완 |
| 액션 | `RoleViewSwitch` | 역할 전환은 실계정의 수강생·트레이너 두 권한이 모두 있을 때만 표시. 한쪽 역할만 있는 계정은 액션 칸이 빈다(2026-11-16 `← 대시보드` 제거) |

- `← 대시보드` 링크는 모든 화면에서 없앴다(2026-11-16 belie 추가 지시 「다른 화면에서도 없애줘」; `showStudentDashboardLink` 판정도 삭제). 대시보드 복귀는 사이드 메뉴·메뉴 서랍의 「대시보드」 항목으로 한다. 역할 토글 조건(`canStudent && canTrainer`)은 그대로다.
- 로고와 액션은 `shrink-0`. 정보 행의 이름은 `min-w-0 truncate`로 가용 폭에 맞춰 줄이되 표시 폭을 잃지 않아야 한다. 360/390px 긴 이름에서도 이름의 가용 폭과 액션 비겹침을 브라우저로 검증한다.
- 로고·역할 버튼은 `h-11`(모바일 44px). PC에서는 전역 루트 스케일이 적용된다.
- 역할 전환은 기존 미저장 가드와 안전 경로 복원 규칙을 유지한다. 대리접속 표식과 반응형 배치가 권한이나 계정 전환 동작을 바꾸지 않는다.
- 적층은 `sticky top-0 z-50`; 페이지 배너는 `sticky top-app-header z-40`이다.

### DDayBadge

**용도**: 공용 헤더 정보 행 및 기존 대시보드 진행도의 카운트다운 배지. 헤더는 날짜가 없거나 유효한 ISO 달력 날짜가 아니면 `D-—` placeholder를 사용한다.

- 날짜 정본은 `me.graduationISO`, 즉 시트 O2에 저장된 실제 종강총회일(수료일)이다. `courseStart + 57일` 같은 고정 일수로 계산하거나 저장 날짜를 덮어쓰지 않는다.
- 컴포넌트는 브라우저 로컬 날짜와 `graduationISO`의 일수 차이를 계산한다. 초기에는 placeholder를 렌더하고 `useEffect`에서 오늘을 계산하며, 30분마다 갱신한다.

| 상태 | 표시 | 색상 |
|---|---|---|
| 남은 일수 > 7 | `D-N`, 숫자 박스 | 검정 배경·흰 글자 |
| 남은 일수 1~7 | `D-N`, 숫자 박스 | 빨강 배경·흰 글자 |
| 당일 | `D-DAY` | 빨강 강조 |
| 종강일 경과 | `🎓 수료` | emerald |
| 날짜 없음·초기 렌더 | `D-—` | 회색 placeholder |

두 자리 숫자 박스는 남은 일수 표현에 사용한다. 지난 일수는 `D+N`으로 늘리지 않고 수료 상태로 표시한다.

### PageBanner (TopHeader 내부 두 번째 sticky 영역)

- `sticky top-app-header z-40 h-12`: 브랜드 바 아래 3rem 높이의 페이지 식별 영역.
- 바깥 배경은 전체 폭 `bg-slate-100`; 안쪽 `PageContainer width="wide"`가 제목·부제의 본문 정렬을 맞춘다(학생 셸 ≥1024px에서는 `.desktop-shell .page-banner` 스코프가 전폭으로 해제).
- 좌측은 `w-1 h-5 bg-slate-500` 액센트와 이모지·제목, 우측은 선택적 `pageSubtitle`이다.
- 두 헤더 영역의 합은 `app-content`: 768px 미만 9rem, 768px 이상 6.5rem이다. 페이지별 sticky 소비처도 이 토큰을 공유한다. [적층 토큰](./tokens.md#z-index--sticky-적층)을 따른다.

---

## 9. Dashboard

대시보드 페이지(`/dashboard`) 전용 컴포넌트. 과거 핸드오프는 `docs/handoff/inbox/dashboard-2026-05-07/`이며 현재 배치와 props는 아래 구현을 따른다.

```text
app/(app)/dashboard/page.tsx
  TopHeader                                  # 공용 반응형 헤더 + 페이지 배너
  sticky top-app-content z-30 래퍼
    PageContainer > .surface-hero 띠
      [DashboardProgressBanner | PeriodPicker]  # A안(2026-11-13) PC 한 줄: 날짜·주차|진행바|진행률|D-day ‥ 오른쪽 기간 칩
      DashboardShortcuts                        # 폰(<1024px) 전용 바로가기 4칸: STEP 1·2·3(NAV_STEPS) + 캘린더(2026-12-08 목업 A). PC 는 사이드탭이 있어 숨김
      DashboardFinance > FinanceSummaryBoxes    # 폰 3열 숫자만 · PC 4열(매출·비용·영업이익·진행건 FinanceWorkColumn — 늘 펼침) + 칸 아래 미리보기 두 줄
    DashboardFollowUps > DashboardFollowUpsView # 「오늘 챙길 일」 할 일 구역 — 폭 전체(2026-11-24). 줄 = FollowUpRow, 오른쪽 열 = FollowUpsSidePanel
    「성과」 제목(.section-head) + DashboardActionOverview  # PC 주간 목표 | 생산성 2단 · 폰 주간 목표 → 진행건 → 생산성
    MobileChartCarousel > FunnelChart / WeeklyDualChart / ChannelPerformance  # PC 3등분 · <1024px 옆으로 넘기기
  # 폰(1024 미만) 순서(2026-11-24): 진행도 한 줄 띠 → 오늘 챙길 일 → 「기간 칩 + 매출·비용·영업이익」 띠 → 성과 → 차트.
  #   띠를 두 번 그리지 않는다 — .dash-hero 를 display:contents 로 풀고 .dash-hero-money{order:1} · .dash-after{order:2} (dashboard-action-overview.css).
```

**카드 서식 통일(2026-09-28)**: 대시보드 본문 카드 6종(생산성·전체 진행건·주간 목표·퍼널·주차 추이·채널별 성과)은 모두 `rounded-2xl border border-slate-200 bg-white p-3 shadow-sm` 한 가지 틀을 쓴다. 제목 줄이 있는 5종(생산성·주간 목표·퍼널·주차 추이·채널별 성과)은 `h-5 w-1` 색 강조선 + `text-base font-extrabold`로 맞추고(주간 목표는 민트 `teal-400`, 제목 줄에 주차 이동 버튼 포함), 전체 진행건은 한 줄 요약 카드라 `WorkStatusBar`의 인라인 라벨을 그대로 쓴다.

**높이 정렬(2026-09-28)**: PC 그리드는 `pc:items-stretch`로 같은 줄 카드의 바닥선을 맞춘다. 늘어난 높이는 카드 안에서 흡수한다 — 퍼널·주차 추이 차트는 `.chart-fill`(셸 스코프, 차트 영역 최소 14rem)로 카드의 남은 높이를 채운다 — svg를 흐름 밖에 두어 차트 비율이 줄 높이를 키우지 않는다(범례는 바닥), 주간목표 PT과제는 날짜 아래 한 줄로 표시하고 상단 두 열은 콘텐츠 높이에 맞춘다. 고정 px 높이는 쓰지 않는다. 줄 높이는 가장 긴 카드의 내용이 정하고, 차트는 viewBox + meet 스케일·무클리핑·중앙 정렬로 그 높이에 맞춘다. 모바일에서는 카드가 콘텐츠 높이에 맞춰 한 열로 이어진다.

`DashboardWorkStatus`는 실무/수납과 같은 계약·Todo 조회와 상태 분류를 사용한다(자료 훅 `useDashboardWorkItems(todayISO)` — 맨 위 띠의 「진행건」 칸과 같이 쓴다, 같은 조회 키라 새 요청 없음). **A안(2026-11-13)부터 PC(1024~)에서는 이 판(`.dashboard-work-status-slot`)을 숨기고 띠의 네 번째 칸이 대신한다** — 폰은 지금 자리·순서 그대로. 해지·숨김 계약을 동일하게 제외하고(이월은 포함, ADR-0034), 마지막 카드의 상태 목록에서 업체를 선택하면 `/payment?row=<행>&slot=<회차>`로 이동해 그 진행을 연다. 대시보드 팝오버는 마지막 카드 위쪽으로 펼친다.

**DashboardShortcuts (2026-12-08 belie 목업 A 승인)**: `components/dashboard/DashboardShortcuts.tsx`. 폰에서 사이드탭이 ☰ 서랍 안에 숨어 핵심 화면이 2번 눌러야 열리던 것을 1번으로. 진행 띠 바로 밑 4칸 = `NAV_STEPS` 순서·주소·이름·아이콘 그대로(두 벌 금지) + 캘린더(/calendar, lucide `CalendarDays`). 칸 = 흰 바탕 `rounded-xl border-slate-200 shadow-sm`, 아이콘 타일은 단계색 50 바탕, 모서리에 사이드탭 접힘 모드와 같은 번호 동그라미(`STEP_BADGE_CLASS`). 화면 읽기용 이름은 「STEP N 이름」. `pc:hidden`. 목적지는 모두 「다시 열면 마지막 화면」 기억 목록(`lib/util/role-view.ts`, /db-sheet 2026-12-08 추가)에 들어 있다.

### 9-1. DashboardProgressBanner

**용도**: 현재 날짜·수강 주차·진행률·수료일을 표시한다. 재무 금액과 경비장부 진입점은 일반 본문의 `FinanceSummaryBoxes`로 분리한다.

**위치 / 적층**:

- 대시보드 페이지가 전체 폭 `sticky top-app-content z-30` 래퍼를 소유하고 그 안에 `PageContainer`와 본 컴포넌트를 둔다.
- `DashboardProgressBanner` 자체에는 sticky를 중복 지정하지 않는다.
- 날짜가 없거나 조회 중이어도 날짜·일정 확인 안내·D-day placeholder 영역은 표시한다. `dash.data`가 있는 재무 본문은 수강 일정 유무와 별개로 렌더한다.
- `standing`(상시형 조직, ADR-0045): 오늘 날짜(폰도 표시)와 배지 알약만 — 주차·진행바·진행률·D-day·일정 확인 안내 없음. 묶음 이름표 「오늘 날짜」.
- 대시보드 제목 부제·「성과」 옆 글·FunnelChart·ProductivityIndicators·ChannelPerformance 머리 글은 `windowLabel`(기본 「N주 누적」, 조직은 고른 기간 「이번 분기」·「2분기」·「3/7~4/2」 — ADR-0046)을 쓴다.
- 상시형 조직(ADR-0046): 「성과」 제목 줄 오른쪽(폰은 아래)에 `OrgPeriodSelect`(‹ N분기 › + 「기간 직접 정하기」, 기본 이번 분기 — 기간은 막대에 보여서 제목 옆 기간 글은 뺀다). 고르면 `useDashboard(pick)` 이 `/api/dashboard?q=|from=&to=` 로 다시 읽고(앞 화면 유지), 퍼널·생산성·채널별 성과·주별 추이가 그 기간으로 바뀐다. 매출·비용 기간 칩(맨 위 띠)은 그대로 따로 움직인다. 기수(세일즈PT) 화면은 바뀌지 않는다.

**Props**:

| Prop | 타입 | 의미 |
|---|---|---|
| `today`, `weekday` | string | 현재 날짜 M/D와 한글 요일. 페이지는 `todayKST()` 기준 |
| `currentWeek` | number | 페이지에서 시작일 앵커로 구한 코스 주차, `1~STATS_WEEKS` 범위 |
| `hasDates` | boolean, 기본 true | 시작·종강일 확보 여부 |
| `graduated` | boolean, 기본 false | 실제 종강일 경과 여부 |
| `startDate`, `graduationDate` | string | 시작일·종강총회일 M/D 표시 |
| `progressPercent` | number | `(오늘 − 시작일) / (종강일 − 시작일) × 100`, 표시 범위 0~100 |
| `graduationISO` | string, 선택 | `DDayBadge`에 전달하는 종강총회일(없으면 수강 종료일) — D-day·수료 판정·진행바 끝이 모두 이 날 기준(2026-10-15 D1) |
| `weeksAfterGraduation` | number, 선택 | 수료 다음 날부터 1·2·…주. 0 이면 표시 안 함(D2) |

- **2026-11-24 한 줄 압축(할 일 구역 개편)**: 어느 폭이든 한 줄(`flex items-center`). PC = 날짜·주차 | 진행바 | 진행률 | D-day, 폰 = 주차 | 진행률 | 진행바 | D-day(오늘 날짜는 PC 에서만). 「M/D 시작」·「🎓 종강총회」 글은 더 그리지 않는다(`startDate`·`graduationDate` prop 은 호환용으로만 남음) — 아래 항목 중 세 줄·하단 세 라벨 설명은 이 규칙이 대체한다.
- 상단 왼쪽: `현재 M/D (요일)`과 `N주차 진행중` 또는 `🎓 수료 후 N주`. 오른쪽: `DDayBadge`. 계산은 `app/(app)/dashboard/_lib/course-banner.ts`.
- 진행바: `h-1.5 bg-slate-100 rounded-full`, 파란 그라데이션과 amber SVG 끝점. 위아래 `mb-3`, 컨테이너 `pt-3 pb-2.5`.
- 하단: 시작일 / 진행률 / `🎓 종강총회일` 세 라벨. 날짜와 기간은 저장된 시작·종강일을 사용하며 고정 57일을 적용하지 않는다.
- A안(belie 2026-11-13): 페이지가 같은 띠 윗줄 오른쪽에 기간 칩(`PeriodPicker`, `data-testid="dashboard-period-chips"`)을 붙인다 — 배너 래퍼 `pc:flex-1 pc:basis-96`, 칩 `pc:ml-auto`(좁으면 칩이 아랫줄로 넘어감). 자리를 내려고 **PC 에서만** 「M/D 시작」·「🎓 종강총회」 글을 숨긴다(`pc:hidden`) — D-day 배지·진행률은 그대로. 폰은 세 줄 그대로, 칩은 선(`border-t`) 아래.
- 수료 뒤(`graduated`)에는 진행바와 하단 세 라벨을 그리지 않는다 — `현재 M/D (요일) · 🎓 수료 후 N주 · DDayBadge` 한 줄만(belie 2026-11-08).
- 진행 배너의 코스 주차(시작일 앵커)와 주간목표의 금~목 주차는 서로 다른 계약이다.

### 9-2. FinanceSummaryBoxes (매출·비용·영업이익 3열 1행 · PC 4열 A안)

**용도**: 매출/비용/영업이익 `grid grid-cols-3 gap-2` 한 행. 일반 본문 상단의 한 section을
구성하며 스크롤 고정하지 않는다. 2026-09-16 개편으로 기존 매출/비용 2열 + 별도
`OperatingProfitCard` 큰 카드를 이 컴포넌트 하나로 통합했다(§9-3 폐지).

**Props**:

- `revenue`, `cost`, `feeIncome`, `commissionIncome`, `refunded?`: 부모 `DashboardFinance`가 고른 기간으로
  계산한 매출·비용·수임비·수수료·반환액(ADR-0034 — 아레나 구분 없음). 반환이 0보다 크면 매출 상세에 줄이 생긴다.
- `dbCostTotal`: 기간 안 DB 비용 합계.
- `additionalCost: number | null`: 추가 비용. null은 조회 실패 안내를 표시하며 0원으로 대신하지 않는다.
- `onOpenExpenseLedger: () => void`: 비용 상세 안 추가 비용 행 클릭 시 같은 페이지의 경비장부 모달 열기.
- `periodLabel?` (기본 「전체」), `contractCount?`: 영업이익 상세의 기간·계약건수 부연.
- `profitDetail?: ReactNode` (2026-10-12 #7): 영업이익 상세에서 기존 줄 아래에 붙는 내용(`ChannelProfitBreakdown`). 없으면 기존 그대로.
- `work?: WorkColumnData` (A안 2026-11-13, `components/dashboard/FinanceWorkColumn.tsx`): `{ items: WorkStatusItem[] | null; failed; onRetry; onNavigate }`.
  주면 네 번째 칸 「진행건」(`[data-finance-work-column]`, `hidden pc:flex` — PC 만)을 더하고 행이 `grid-cols-3 pc:grid-cols-4`(네 칸 균등, 칸 차지 없음)가 된다.
  칸 = 머리 `#fin-col-work`(「진행건」 + `N건`, 불러오는 중·실패 「—」) + 그 아래 **누르지 않아도 늘 보이는** 실무/수납과 같은 `WorkStatusBar`(막대·범례·상태별 목록 팝업, `popoverAlign="end"` — 칸 오른쪽 끝에 맞춰 띠 밖으로 넘치지 않음). 2026-11-16 belie: 요약 두 줄(`workPreviewLines`)과 눌러 펼치기를 없앴다 — 이 칸은 버튼이 아니고 `#fin-detail-panel` 을 쓰지 않는다.
  막대의 「전체 진행건 N건」 글자는 칸 머리와 겹쳐 이 칸에서만 숨긴다(`dashboard-action-overview.css`). 불러오는 중은 뼈대 막대, 실패면 「다시 시도」가 바로 보인다. 높이는 막대 + 범례 여섯 개로 정해져 있어 칸 안 스크롤은 두지 않는다(스크롤 상자는 칸 밖으로 뜨는 팝업을 자른다).
- 2026-10-08 시즌/이월/전체 분리 props·표 삭제 — 기간 선택이 대신한다(ADR-0034).

**DashboardFinance** A안(2026-11-13): props `periodState?`(`useFinancePeriodState()` 반환값)를 주면 칩을 그리지 않고 그 기간으로 계산한다 — 대시보드 페이지가 칩을 진행 줄 오른쪽에 그린다(칩 한 벌). 없으면(시험·합성 화면) 지금처럼 자기 칩. `work?` 는 `FinanceSummaryBoxes` 로 그대로 넘긴다(불러오는 중 뼈대도 PC 네 칸).

**DashboardFinance** (`components/dashboard/DashboardFinance.tsx`, 2026-10-08): 대시보드 매출·비용·영업이익
묶음(slate-100 section) 제목 줄에 `PeriodPicker`(기본 「전체」= 기록된 기간 전체)를 두고, `useContractPayments`·
`useDBOverview`·`useExpenseLedger("all")`를 `@/util/finance-period`로 기간 합산해 `FinanceSummaryBoxes`에 넘긴다.
불러오는 중·실패(다시 시도) 상태를 보인다. 서버 `/api/dashboard` KPI는 쓰지 않는다.
2026-10-12 #7: props `contractChannels?`(`/api/dashboard` 계약별 채널)·`onRefreshChannels?`·`channelsRefreshing?`를
받아 영업이익 상세에 `ChannelProfitBreakdown`을 넘긴다(같은 기간·같은 계약 행, 칩을 바꿔도 새 요청 없음).
`contractChannels`가 없으면(배포 직후 캐시된 옛 응답) 표를 그리지 않는다. 계약 목록에는 있는데 응답에 없는 키가
생기면(방금 추가·AK 없는 계약 이름 변경) 같은 탭의 그 어긋남마다 **한 번만** `onRefreshChannels`(대시보드 다시 불러오기)를 부른다
— `GET /api/dashboard`는 원장 반복 지출을 만드는 쓰기를 포함하므로 반복 호출 금지.
  2026-10-19 구조 개선 ③④: 비용 원장 창(ExpenseLedgerDialog)도 이 컴포넌트가 연다 — 페이지가 합계를 받아 다시 넘기던 `onPeriodTotals`·`onOpenExpenseLedger` props 는 없어졌다. 서버 `/api/dashboard` 는 원장을 계산·생성하지 않는다.

**ChannelProfitBreakdown** (`components/dashboard/ChannelProfitBreakdown.tsx`, 2026-10-12 #7 「채널별 남은 돈」):
영업이익 상세 패널 안, 기존 「기간 · 계약 N건 | 이익률」 줄 아래. 표시만 하고 계산은 `components/dashboard/channel-profit.ts`
(순수 — 버킷·합계·문장·짧은 금액).
- Props: `table: ChannelProfitTable`, `revenue`, `dbCost`, `additionalCost: number | null`, `onOpenExpenseLedger`, `refreshing?`.
- 문장(`mt-2 text-sm font-bold text-slate-800`): 돈 쓴 채널(매입DB·직접생산·현수막 중 비용 > 0) 가운데 매출÷비용이
  가장 큰 채널(같으면 남은 돈, 그다음 채널 순서)이 흑자면 「{채널}에 쓴 돈의 N.N배를 벌었어요」, 모두 적자면 「아직 쓴 돈보다
  더 번 채널이 없어요」, 돈 쓴 채널이 없으면 「이 기간엔 DB에 쓴 돈이 없어요」. 매출·DB 비용·추가 비용이 **모두 0**일 때만
  「이 기간에는 매출·비용 기록이 없어요」 + 표 숨김(추가 비용을 못 읽었으면 빈 기간이라 하지 않는다).
- 표 `data-testid="fin-channel-profit"`(`w-full text-xs tabular-nums pc:max-w-lg`, caption sr-only 「채널별 남은 돈」):
  채널 | 매출 | 비용 | 남은 돈. 4채널 줄은 **채널 순서 고정**(칩을 바꿔도 줄이 움직이지 않음), 색 네모(`ChannelPerformance`의
  `CH_COLOR`) + 이름 + 「계약 N건」. 문장이 고른 채널 줄만 `bg-blue-50`. 비용 0 → 「—」. 남은 돈 0 이상 `text-blue-700`,
  음수 `text-violet-600`(영업이익 칸과 같은 파랑·보라).
- 구분선 뒤 보조 줄(매출이 있거나 기간 안 계약이 있을 때만): 「영업기록 없음 ›」(AK `manual:` 계약만 — `/payment` 링크,
  그곳의 「영업기록 없음 ＋」로 연결) · 「채널 모름」(AK 빈 값·못 찾은 미팅 — 연결할 화면이 없어 설명만) · 「확인 중…/확인 못 함」
  (응답에 아직 없는 계약 — 링크 없음). 「추가 비용 ›」(0이 아니거나 못 읽었을 때) = 같은 페이지 비용 원장 버튼, 못 읽었으면
  비용 칸 「확인 못 했어요」(amber-700)·합계 비용에서 빠짐.
- 합계 줄 「영업이익」(`border-t-2`, bold) = 위 세 칸(매출·비용·영업이익)과 원 단위까지 같다. 칸 숫자는 만원으로 먼저 반올림한 뒤
  0이 아닐 때만 「−」(「−0만」 없음, 0 은 「0」), 1억 이상은 0.1억 단위(「1.9억」) — `formatMoneyCompact`, 320px에서 가로 스크롤 없음. 전체 금액(`formatWon`, 「−500,000원」)은 `title` +
  sr-only 글자. 각주 「추가 비용은 채널에 나누지 않았어요 · 만원 단위로 반올림했어요」.
- 패널 글에 「이월」·「시즌」 없음. 계약 한 건마다의 이익은 만들지 않는다(DB 비용 행에 계약 연결 키가 없다).

**디자인 / 동작**:

- 세 컬럼은 320px 모바일에서도 데스크탑에서도 항상 한 행에 나란히 선다(동일 폭 3등분). A안(2026-11-13): 대시보드 PC 는 「진행건」을 더해 네 칸 균등.
- 미리보기(A안, PC 만 `hidden pc:flex`, `data-finance-preview`): 큰 숫자 아래 늘 보이는 두 줄 — 매출 = 수임비·수수료, 비용 = DB 비용·추가 비용(못 읽으면 「확인 못 했어요」, 0원으로 대신하지 않음), 영업이익 = 이익률(소수 1자리)·계약 N건. `formatWon` 전체 금액, 잘라 숨기지 않고 좁으면 줄을 바꾼다. 버튼 안이라 눌러도 같은 칸 상세가 열린다. 칸을 열면 그 칸의 미리보기는 그리지 않는다(2026-11-16 — 미리보기와 상세가 같은 내용을 두 번 보여 주던 것). 진행건 칸에는 미리보기가 없다. 폰은 지금처럼 숫자만.
  흰색 배경, slate-200 테두리, rounded-xl, ＋/−/＝ 배지를 공유하고, 라벨은 금액 위에 둔다.
- 금액 색: 매출 slate-900, 비용 red-600, 영업이익은 0 이상 파랑 `#1d4ed8`·음수 보라 `#7c3aed`
  (음수도 비용 빨강과 혼동되지 않게 한다). 영업이익 = 매출 − 비용, 기존 음수 부호 유지.
- 각 컬럼은 `button`이며 클릭 시 **그 칸 바로 아래, 그 칸 너비 안에서만** 상세 패널(`#fin-detail-panel`)이
  열린다(2026-11-11 belie — PC 도 균등 세 칸, 매출 2칸 차지 폐지). **예외(2026-11-16 belie)**: 폰·태블릿(1024px 미만, `matchMedia("(min-width: 1024px)")`)의 영업이익 상세만 칸 묶음 바로 아래에 세 칸 전체 폭으로 편다 — 1/3 폭에서는 채널 표가 잘린다. 매출·비용 상세와 PC 의 영업이익 상세는 그대로 누른 칸 아래. 진행건 칸은 누르는 칸이 아니다(늘 펼침). 대시보드는 기간 칩 왼쪽 제목 글자·직접 설정 미완료 안내를 두지 않는다. 한 번에 하나만 열리고 같은 컬럼을 다시 누르면 닫힌다. `aria-expanded`/
  `aria-controls`와 컬럼별 `focus-visible:ring-2`를 둔다. 상세 패널은 버튼의 형제이므로
  중첩 버튼이 생기지 않는다.
- 상세 내용: 매출 = 수임비·수수료(·반환) / 비용 = DB 비용 합계 + 추가 비용 행(기존 경비장부 진입점,
  hover/focus 스타일·접근성 라벨 유지) / 영업이익 = 이익률(소수 1자리)·기간·계약건수 + `profitDetail`(채널별 남은 돈).
- 금액은 `formatWon` 전체 금액(축약·절단 없음, 금액 표기 규칙 ①③). 99,999,999원·−99,999,999원까지
  320px에서도 한 줄(`white-space:nowrap`, `overflow-wrap:normal`)에 전부 보인다.
  `overflow-wrap:anywhere`·줄바꿈·`overflow:hidden`·ellipsis·truncate·축약은 금지.
  좁은 폭 대응은 cqi 유동 글꼴·최소 패딩 + 실측 맞춤(ResizeObserver·font-load ready·
  값 변경에 재측정, 3열(PC 진행건 포함 4열 — 숨은 칸은 폭 0 이라 저절로 빠짐) 동일 최대 폰트·넘칠 때만 축소)이며 DOM 텍스트는 항상 전체
  금액(접근성 유지). SSR 안전·관찰자/이벤트 정리.
- 영업이익 = 매출 − 비용, 이익률 소수 1자리 계산은 그대로다.

### 9-3. OperatingProfitCard (폐지 — §9-2에 통합)

2026-09-16 finance-three-columns 개편으로 별도 큰 카드를 두지 않는다. 영업이익 표시·
이익률(소수 1자리)·기간/계약건수는 `FinanceSummaryBoxes`의 영업이익
컬럼과 그 상세 패널이 그대로 제공한다. 컴포넌트 파일은 삭제됐다.

### 9-4. FunnelChart (6단계 영업퍼널)

**용도**: 6단계 stacked funnel SVG (4채널 × 6단계 = 24 cells stacked bar).

**SVG 좌표 (prototype 기준)**: `viewBox="0 0 358 250"`, 사다리꼴 높이 **15px** (이전 30px 폐기 — 컴팩트 + funnel 시각 균형).

**Props**:
- `stages: Array<{ name: string; total: number; channels: { 매입DB: number; 직접생산: number; 현수막: number; '콜·지·기·소': number } }>` — 6 항목

**채널 색**: tokens.md §채널별 색상 (4종 고정, blue/green/amber/purple)

**전체 전환율 표시**: 하단에 "유입 → 계약 8.2%" (= 계약 ÷ 유입). 생산 제외.

### 9-5. ProductivityIndicators

**용도**: 생산성 지표 5개 — `DB 퀄리티 / 컨택성공률 / 미팅실행률 / 미팅숙련도 / 영업생산성` (사용자 결정 2026-05-08 통일안).

**5지표 정의** ([data-model.md §생산성 지표 5개](../domains/data-model.md) SSOT):

| # | 지표 | 공식 | 의미 |
|---|---|---|---|
| 1 | DB 퀄리티 | `컨택진행 ÷ 유입` | DB가 부재/거절 없이 컨택된 비율 |
| 2 | 컨택성공률 | `미팅예약 ÷ 컨택진행` | 컨택 → 미팅예약 |
| 3 | 미팅실행률 | `미팅완료 ÷ 미팅예약` | 예약된 미팅 실제 진행 비율 (취소·변경 회피) |
| 4 | 미팅숙련도 | `계약 ÷ 미팅완료` | 진행된 미팅 중 계약 비율 (미팅완료 = 영업관리!L) |
| 5 | 영업생산성 | `계약 ÷ 컨택진행` | **종합** — 통화부터 계약까지 |

> **미팅완료 정의** = 계약+완료 (취소·변경 제외). 시트 `01 영업관리!L` 자동 수식 사용.

**그라데이션** (입구 옅음 → 종착 진함, 5단계):
- DB 퀄리티: `bg-indigo-300`
- 컨택성공률: `bg-indigo-400`
- 미팅실행률: `bg-indigo-500`
- 미팅숙련도: `bg-indigo-700`
- **영업생산성**: `bg-gradient-to-r from-indigo-500 to-purple-600` 강조 박스 + "종합" 배지

**섹션 제목 액센트 바**: `w-1 h-5 rounded-full bg-indigo-500` + `font-extrabold`

### 9-6. WeeklyDualChart (8주차 듀얼)

**용도**: 8주차 활동량 + 영업이익 LineChart.

**SVG**: `viewBox="0 0 358 200"`. 영업이익 음수(1~2주차 적자)도 빨강으로 표시.

**섹션 제목 액센트**: `w-1 h-5 rounded-full bg-slate-500` (시간 추이 톤, PageBanner와 동일).

**이번 주·미래 주** (2026-11-10 belie 「추천대로」): Props `currentWeek?: number`(대시보드 진행도 줄과 같은 `computeCourseBanner().currentWeek`, 수료·날짜 없음이면 생략). 이번 주 막대 `fill-brand-red` + 막대 위 9px 「이번 주」, x축 라벨도 brand-red 굵게. 이번 주 뒤(아직 안 온 주)는 값 없이 `#e2e8f0` 점선(3 3) 빈 칸·라벨 `#cbd5e1`, 계약수 선·점은 이번 주에서 끊김(0으로 안 떨어짐), 축 최대값도 지난 주까지만. 최근 8주 보기는 마지막 칸이 이번 주(x축 「이번 주」만, 위 글자 없음). 제목 옆 한 줄 요약 `data-testid="weekly-trend-summary"`: 「N주차까지 계약 M건」 / 최근 8주 「지난 8주 계약 M건」 / 현재 주 모름 「누적 계약 M건」. 머리줄은 `flex-wrap`. 순수 함수 `weekSlots(length, recent, currentWeek)`. 상시형 조직(`period.kind = "org"`, ADR-0046)은 제목 「주별 추이」, 칸 수 = 고른 기간의 주 수(분기 12칸, 직접 설정은 그 길이 — 8칸으로 채우지 않음), 제목 아래 「m/d ~ m/d · 금~목」, 요약 「계약 M건」, 이번 주는 대시보드가 기간 안에서 오늘이 든 주를 `currentWeek` 로 준다(지난 기간이면 없음). x축은 기수처럼 「N주」.

### 9-7. ChannelPerformance

**용도**: 채널별 성과 — 좌·우 대칭 도넛 2개 (`grid-cols-2`) + 채널 표 1개. 높이를 줄이려고(2026-09-28 belie) 도넛 제목을 도넛 **왼쪽**에 붙이고, 도넛별 범례 2개와 계약단가 카드 4개를 채널 표 하나로 합쳤다(채널 색이 같아 범례가 중복이었다).

**구조**:
- **좌**: `채널별 비용` 제목(도넛 왼쪽, 2줄, `break-keep`로 글자 단위 줄바꿈 금지) + 비용 도넛 (3채널 — 매입DB/직접생산/현수막, 콜·지·기·소 제외), 가운데 `−누적 비용` (`formatMoneyCompact` — 「−1,376만」·0 이면 「0」·1억부터 「억」, brand red — 코스 전체 누적이라 위 기간 선택 비용과 구분, 2026-11-10)
- **우**: `채널별 DB유입` 제목 + 유입 도넛 (4채널 — 콜·지·기·소 포함), 가운데 총유입 건수 (blue-700)
- **아래 채널 표**: 채널(색 dot) · 비용(만원 + %, 0 아닌 1만 미만은 「1만 미만」) · DB유입(건 + %) · 계약단가 — 4행

**SVG (각 도넛)**: `viewBox="0 0 116 116"`(여백 없음), `cx=58 cy=58 r=48 stroke=20`, `rotate(-90)` 12시 시작, 표시 `h-24 w-24`(402px 미만 — 360px 폰에서 옆 제목이 쪼개지지 않게) / `md:h-28 md:w-28`. 값이 0이어도 옅은 바탕 고리(`#f1f5f9`)를 그린다.

**섹션 제목 액센트**: `w-1 h-5 rounded-full bg-red-500`.

**Props**:
- `costBreakdown: DashboardCostBreakdown[]` — 3 (cost only)
- `matrix: DashboardChannelMatrix[]` — 4 (matrix.유입 사용)

**제거**: 콜·지·기·소 수임비 별도 박스 (사용자 결정 2026-05-08 — 빼버림).

**채널별 계약단가** (채널 표의 마지막 열, 사용자 결정 2026-05-08 · 표 통합 2026-09-28):
- 공식: `채널 비용 ÷ 채널 계약건수` (1계약당 들어간 비용 — 낮을수록 효율적). 열 제목에 마우스를 올리면 설명이 뜬다
- 비용이 없거나(콜·지·기·소) 계약이 0건이면 "—"
- "비용 ÷ 건수" 보조는 셀에 마우스를 올리면 보인다(`title`)

**기간 기준 채널 매출·남은 돈은 여기 없다** (2026-10-12 #7): 이 카드는 N주 누적 비용·유입·계약단가만 보인다.
위 기간 선택을 따르는 채널별 매출·비용·남은 돈은 §9-2 영업이익 상세의 `ChannelProfitBreakdown`에 있다.
`CH_COLOR`는 그 표도 같은 색을 쓰도록 export 만 했다(화면 변화 없음).

---

## 10. Page-Local Components (탭별 전용)

§1~§7은 재사용 가능 디자인 시스템 (HTML 예시 위주). §8/§9는 App Shell·Dashboard 페이지 셸.
**§10**은 5개 (app) 탭에서만 쓰는 React 구현 컴포넌트 등재 (page-local). 외부 디자이너가 새 화면을
만들 때 중복 생성 방지가 목적.

> 등재 정책: 파일 위치·역할·핵심 props만 1~3줄로. 자세한 디자인 토큰/JSX는 §1~§7 참조.

### 10-1. 공통 (`components/` + `components/ui/`)

| 컴포넌트 | 파일 | 역할 / Props |
|---|---|---|
| **TabBar** | `components/TabBar.tsx` | 모바일 BottomNav **4+1** (§5, ADR-0019). 좌2(DB생산·컨택)·중앙 캘린더 FAB·우2(일정·계약·실무수납). 단계 점(1~4)·중립 입체 FAB·480 캡(`max-w-bottom-nav`). 내부: TabItem/CenterFab/Dots. SVG `currentColor`. |
| **MoneyInput** | `components/ui/MoneyInput.tsx` | 금액 입력 — 타이핑 중 자동 천단위 콤마 + 커서 보정. Props: `value: number` / `onChange: (n: number, raw: string) => void`(raw = 적힌 글 그대로 — 빈칸과 0 을 구별할 때) / `placeholder` / `className` / `disabled` / `aria-invalid` / `aria-describedby`. **표시=콤마 문자열, 방출=number** 를 타입으로 강제(콤마 문자열이 시트로 새면 수식 파괴 — 쓰기는 USER_ENTERED). `type="text"+inputMode="numeric"`(type=number 는 콤마를 invalid 로 보고 0 저장). 유틸: `@/lib/format/money`(formatMoney·formatMoneyInput·parseMoney · 표시 formatWon·formatMoneyCompact·formatCount). `title` 선택 prop(2026-11-10, 비용 원장 항목 편집 금액 칸). 🚫 카운트 스테퍼·만원축약·서술형 매출엔 쓰지 않음 |
| **PhoneInput** | `components/ui/PhoneInput.tsx` | 연락처 입력 — 타이핑 중 자동 하이픈(010-0000-0000 · 02 지역번호 변형). Props: `value: string` / `onChange: (s: string) => void` / `placeholder` / `className` / `disabled`. 하이픈 포함 문자열 저장(시트 USER_ENTERED 가 숫자만 문자열의 선행 0 을 날리므로 하이픈 저장이 안전). 유틸: `@/lib/format/phone`(formatPhone·maskPhoneInput·normalizePhoneDigits). 🚫 `연락처통신사`("010-…(SKT)") 같은 **합본 필드엔 쓰지 않음** — 표시 정규화는 `formatPhone`(선행 숫자만 포맷·접미 보존) |
| **ChannelBadge** | `components/ui/ChannelBadge.tsx` | §4 채널 배지 4종 진입점. Props: `channel: Channel` (4종 enum) |
| **DateInputCustom** | `components/ui/DateInputCustom.tsx` | §2 Date Input — 요일 보이는 버튼 칸 + 직접 그리는 달력(앱 전체 날짜 칸, 2026-11-10) |
| **TimeSelectPair** | `components/ui/TimeSelectPair.tsx` | §2 Time Input — 시·분 분리 select (15분 단위 강제) |
| **AppDialog** | `components/ui/AppDialog.tsx` + `app-dialog.css` | 앱 공용 팝업(2026-11-10 결정 4, app-dialog-unify). 네이티브 `<dialog>.showModal()`(SheetDialog 방식)이라 뒤 화면은 키보드·클릭이 닿지 않고 뒤 스크롤도 잠근다. 닫기 = Esc·✕·「취소」(`AppDialogClose` 버튼 또는 `useAppDialogClose()`), `dirty` 면 닫기 전 `confirmDiscard`. 열리면 `data-autofocus` → 첫 입력 칸 → 브라우저 기본 순서로 초점, 닫히면 연 버튼으로 복귀. 바깥 누르기는 `dismissOnBackdrop`(입력 없는 안내·확인 창)만 닫고 입력 창은 안 닫는다(판 안에서 눌러 바깥에서 뗀 드래그도 무시). 휴대폰·태블릿(<1024px) = 아래 서랍(위 모서리만 둥글게·88vh·안전 영역), PC(lg) = 가운데. 색·글꼴·여백은 각 창이 `className` 으로 그대로. Props: `onClose`, `title`/`labelledBy`, `dirty?`, `dismissOnBackdrop?`, `role?`(alertdialog), `size?`(xs 20 · sm 24 · md 28 · lg 32 · xl 42rem), `className?`. 미저장 가드(DirtyGuard)를 쓰는 창은 `onClose` 에 `guardedNav(onClose)` 를 넘기고 `dirty` 는 쓰지 않는다 — 「저장하지 않고 나갈까요?」도 AppDialog 라 나중에 열린 그 창이 위에 쌓인다. **창 안 포털(2026-11-12 2차)**: 최상단 층 위에는 body 포털이 못 올라온다 → AppDialog 는 `PortalTargetContext` 로 자기 `<dialog>` 를 내려 주고, 포털을 쓰는 부품은 `usePortalTarget()`(창 밖이면 document.body)로 그 안에 그린다(HintTooltip·CompanyDocAutofillDialog·CompanyDocAutofillButton 알림·CompanyInfoEditor 편집 창; SupplierInput 은 `closest('dialog')`). 초점이 창 안 포털 팝업(본판 밖)에 있으면 Esc 는 그 팝업 몫이라 바깥 창은 닫히지 않는다. 열고 닫기·초점·Esc·강제 닫힘 처리는 `components/ui/top-layer.tsx` `useTopLayerDialog` 하나 — 모양을 바꿀 수 없는 창(DbDetail·CallConfirmScreen·ExpenseLedgerDialog·BugReportDialog)은 자기 `<dialog className="… top-layer-plain">` 에 이 훅만 쓴다(`top-layer.css` = 점수 0 으로 브라우저 기본 dialog·popover 모양만 지움). IdentityGuard 는 일부러 닫히지 않는 별도 층이라 쓰지 않는다. |
| **top-layer** | `components/ui/top-layer.tsx` + `top-layer.css` | 최상단 층 창 공용 도구(2026-11-12 app-dialog-unify-2). `PortalTargetContext`·`usePortalTarget()` — 열린 최상단 층 창 안이면 그 `<dialog>`, 아니면 document.body 에 포털을 그린다. `useTopLayerDialog({requestClose, initialFocus})` → `{ref, panelRef, host, onCancel, onClose}` — showModal·뒤 스크롤 잠금·첫 초점·닫히면 초점 복귀·Esc(cancel)·브라우저 강제 닫힘 재열기, 초점이 창 안 포털 팝업(본판 밖)이면 Esc 무시. `.top-layer-plain` = `:where` 점수 0 으로 브라우저 기본 dialog·popover 모양(여백·테두리·최대 크기·배경)만 지운다. AppDialog·DbDetail·CallConfirmScreen·ExpenseLedgerDialog·BugReportDialog 가 쓴다. |
| **CrossTabHintModal** | `components/ui/CrossTabHintModal.tsx` | 탭 간 cascade 안내 모달 (2026-05-17 [DB-1/C-2]). Props: `open`, `title`, `body: ReactNode`, `navLabel`, `onNavigate`, `onClose`. [화면 유지 / 바로가기] 통일 패턴. 2026-11-10 AppDialog 사용(안내 창 — Esc·바깥 누르기 = 화면 유지). |
| **HintTooltip** | `components/ui/HintTooltip.tsx` | 라벨 옆 (?) 설명 버튼(h-4 원, slate 테두리) + 다크 말풍선(bg-slate-800·text-xs·max-w-60). Props: `label`(aria-label "<라벨> 설명 보기"), `text`(`\n` 줄바꿈 표시). 스크롤되면 닫힘(버튼이 가려진 뒤 말풍선만 남지 않게), 입력칸 화면낭독 설명은 사용처가 sr-only + aria-describedby 로 따로 둔다. 마우스 올림·키보드 포커스로 열림, 터치/클릭은 토글 고정, Esc·blur·바깥 누르기로 닫힘, 한 번에 하나만. 말풍선은 body portal + fixed 좌표(가로 8px clamp, 아래 공간 없으면 위로) → overflow 부모에 안 잘림. role=tooltip + aria-describedby/aria-expanded. 첫 사용처: `CompanyInfoEditor` 필드 설명(2026-09-28). 2026-10-28: `trigger` prop — (?) 대신 넘긴 것(예: STEP 배지)을 눌러 연다. 누르면 바깥 줄 클릭·링크로 번지지 않음(preventDefault·stopPropagation). DB관리 「도달 STEP」 배지가 사용(설명 = db-sheet model `STEP_HINTS`). 간편인증 `RequestForm` 재무제표 칩 (i)도 사용(2026-11-12). 2026-11-12: 말풍선 포털 위치 = `usePortalTarget()`(열린 AppDialog·DB정보 안이면 그 dialog 안, 아니면 body). |
| **AppToast** | `components/ui/AppToast.tsx` | 알림 한 줄(2026-10-28 효과 ⑦). `.app-toast` = 휴대폰 아래 탭 위 12px 가운데·PC 아래 24px, 진한 slate 둥근 상자·흰 글자, 0.22초 떠오름, z 450(창 위). `raised` = 화면 아래 고정 버튼 줄 위로(컨택). `solid` = 고르는 칸이 든 알림은 뒤 글자가 비치지 않게 바탕을 꽉 채운다(DB 목록 「건 시각」, 2026-12-26). 사용: 일정·컨택·캘린더·DB·실무/수납·과거계약 등록. 실무/수납 저장 알림(PaymentMobileSaveFeedback)·DB관리 `.sheet-toast` 는 별도 유지. |
| **SkeletonBars** | `components/ui/SkeletonBars.tsx` | 불러오는 동안 글자 대신 회색 줄(`fx-skeleton`) n줄 + 화면 읽기용 `label`(sr-only, role=status·aria-busy). Props: `label`, `rows`(기본 2), `className`. 사용: 대시보드 진행 현황·비용 내역, 업체정보, 공급처 요약. 대시보드 매출 3칸·실무/수납 성과 요약은 같은 클래스로 칸 모양 그대로 자리표시. |
| **LoadingOverlay** | `components/ui/LoadingOverlay.tsx` | 전역 로딩 팝업(loading-overlay/v3 글로우 링). Props: `message?`(기본 "불러오고 있어요"). **라이트 프로스트 글래스 카드**+회전 conic 링(96px)+궤도 점+**세일즈PT 로고 원본 호흡**(`/salespt-logo.png`, 무가공·`alt=""` 장식)+문구 페이드(다크 잉크)+하단 sweep. fixed z-[400] 중앙·dim(어둡게 유지), role=status, prefers-reduced-motion 정적 폴백. `data-board-keep` — 답이 온 뒤 잠깐 남아 있을 때 눌러도 뒤의 미팅 창이 닫히지 않는다(2026-12-29). 스타일=globals.css `.lo-*`(tokens.md overlay 토큰). ※2026-07-15 이전: 다크 카드 + 가운데 'S' 글자. |
| **confirmDiscard** | `components/ui/confirm-discard.ts` | 적던 내용이 있는 창을 닫을 때 한 번 묻는 공용 문구 「작성 중인 내용이 있어요. 저장하지 않고 닫을까요?」(`window.confirm`). 바꾼 게 없으면 묻지 않는다. 쓰는 곳: DB 추가 창(Esc·✕·취소), 통화 정리 확인(닫기·나중에, 고친 게 있을 때), 계약 해지 창(바깥·취소). 창마다 다른 문구를 새로 만들지 말고 이것을 쓴다. |
| **저장 중 문구** | (공통 규칙) | 저장 진행 표시는 앱 전체 「저장중..」 하나로 쓴다(2026-11-10 belie). 「저장 중…」「저장중...」 새로 쓰지 않는다 — `ui-audit-batch-1` 시험이 잡는다. |
| **LoadingProvider** | `components/ui/LoadingProvider.tsx` | 전역 로딩 상태 + `useGlobalLoading()` 훅. providers.tsx(QueryClientProvider 안)에서 1회 마운트, 내부 `<LoadingOverlay>` 렌더. 명령형 show(문구)/hide(카운터) + `useIsMutating()>0` 자동("저장하고 있어요"). useIsFetching 은 안 검(과노출 방지). |

### 10-2. contact 탭 (`app/(app)/contact/_components/`)

| 컴포넌트 | 역할 / Props |
|---|---|
| **WeekHeader** | 컨택탭 주차 네비 (이전/다음 화살표 + 7일 그리드 + 일자 클릭 = 그 day 이동) + 선택 날짜 라벨 + **주차합계 inline** (2026-05-17, WeekFunnelBar 통합). Props: `weekIndex`, `courseStart`, `selectedDate`, `todayISO`, `countsByDay?`, `weekFunnel?: { 생산, 유입, 컨택진행, 미팅예약 }`, `onPrevWeek`, `onNextWeek`, `onSelectDay`, `standing?`(상시형 조직 — 「N주차」 대신 날짜 범위를 제목으로, 7일은 고른 날의 금~목 주, 「이번 주 합계」, 화살표 이름 「이전/다음 주」. 일정 WeekHeader 도 같은 `standing`, ADR-0045). 날짜 라벨 옆에 `주차합계 : 생산 N · 유입 N · 컨택진행 N · 미팅예약 N` 한 줄 표시 (gray/amber/indigo/green 색 강조). 별도 funnel bar 없음. |
| **ChannelTabsAndPanel** | 4채널 전환 탭 + 패널 컨테이너. 탭 전환 시 그 채널의 4지표 폼 표시. 컨택탭 핵심 UI. 2026-12-06(3STEP): `contactProgress` 화면 이름은 DB 목록과 같은 「컨택완료」(`DAILY_METRIC_LABEL`, 저장 키 그대로). `meetingsFromDbSheet` 면 미팅예약은 ＋ 없이 숫자 + [DB 목록에서 잡기]. 직접생산 기간 없음·현수막 재고 0 은 모달·토스트 대신 그 줄 amber 글자 + [생산기간 추가]/[제작목록 추가] |
| **MeetingSlotItem** | 컨택탭 미팅 슬롯 입력 카드 (신규). Props: `slot: NewSlot` / `onSave` / `onRemove`. [등록] 시 미팅 append |
| **MeetingPickerModal** | 미팅예약 -1 시 삭제할 미팅 선택 모달 (Phase 4). Props: `meetings` / `onPick` / `onClose`. 선택 시 cascade 삭제 2026-11-10: AppDialog 로 통일(Esc·✕·바깥 누르기로 닫힘). |
| **LeadPickerModal** | 컨택탭 콜·지·기·소 미팅 슬롯 [발굴에서 가져오기] 피커 (lead-chain PR-3). `useDBOverview().leads`(접수일 desc·검색) 선택 시 부모가 mergeLeadDraft 프리필. Props: `onPick(lead: DBLead)` / `onClose`. matched 필터는 PR-6 2026-11-10: AppDialog 로 통일(검색 칸이 있어 바깥 누르기로는 안 닫힘, Esc·✕). |
| **MeetingSlotList** | 컨택탭 미팅 슬롯 리스트 (page.tsx 분할, 2026-06). 저장 미팅 + 미등록 신규 슬롯을 채널 순서로 렌더. Props: `slots: SlotEntry[]`, `reservationDate`, `onPatchSaved`, `onRemoveSaved`, `onChangeNew`, `onRegisterNew`, `onRemoveNew`. `fromDbSheet`(2026-12-06) = DB 목록이 있는 기수: 제목 「미팅예약」, 빈 상태 「DB 목록에서 미팅예약을 잡으면 여기 보여요」+[DB 목록 열기]. |
| **DirtyGuard** | **미저장 이탈 가드(전역, 2026-06-23)**. `components/DirtyGuard.tsx` — `DirtyProvider`(app/(app)/layout 에서 children+TabBar 감쌈) + 훅 `useDirtyRegister`(입력이 dirty 시 {save,discard,label} 등록)·`useGuardedNav`(인앱 이탈 래핑)·`useGuardedRouter`(TabBar 라우팅 가드)·`useSaveAllDirty`(통합 저장). dirty 면 [저장하고 이동]/[무시하고 이동]/취소 모달 + 브라우저 닫기 beforeunload. (옛 MeetingDirtyGuard 를 대체 — 2026-10-15 삭제). |
| **SaveConfirmModal** | 컨택탭 **저장 전 확인 화면**(2026-09-03 belie). 「이렇게 기록할까요?」 — **기록하는 날짜·채널·예약된 미팅·회사명을 정확히 같은 크기**(`text-base font-bold`)로 보여주고 그날 4지표를 붙인다. 버튼 두 개: [잘못 적었어요] / [저장하기]. 덜 채운 신규 미팅이 있으면 메인 저장이 잠기며 카드별 누락 항목과 확인하기를 표시한다. 확인창에서도 저장만 잠기고 [입력 수정하기]/X로 돌아갈 수 있다. 미팅날짜=기록날짜면 그 칸은 빨강(경고만, 안 막음), 필수 미입력은 노랑이다. 새 미팅 0건이면 호출부가 아예 안 띄운다. Props: `open`, `date`, `slots: NewSlot[]`, `draft`, `saving`, `onFix`, `onSave`, `onClose`. `formatKoreanDate`·`isSlotComplete`·`CHANNEL_TEXT`(채널 4색 정적 매핑) 재수출. |
| **RecordMoveModal** | 컨택탭 **기록 옮기기**(2026-09-03 belie). 「잘못 적었어요」에서 열리는 최대 4단계 — `어느 미팅`(2건 이상일 때만) → `무엇을`(4선다 + 선택지마다 ⟨?⟩ 로 언제 고르는지 펼침) → `어디로`(채널 칩 + 그 주 7일) → `최종 확인·저장`(양쪽 수치 비교). **각 단계에 뒤로가기**. 「같은 날짜에서 채널만 바꾸기」를 고르면 날짜 버튼이 잠긴다. 옮길 자리에 기록이 있으면 「더해집니다」, 콜·지·기·소가 끼면 유입은 원래 날짜·채널에 남고 실제로 이동하는 항목·수량만 명시(유입 제외 부분 이동). 규칙은 `_lib/record-move.ts`, 적용은 `_lib/use-record-move.ts`. Props: `open`, `fromDate`, `candidates: MoveCandidate[]`, `draft`, `onBack`, `onApply(MoveDecision)`. 2026-11-12: AppDialog(size sm) — Esc·×·바깥 누르기 = `dismiss`(고른 게 있으면 묻기, 저장 중·오류 땐 안 닫힘). |
| **ContactResultModals** | 컨택탭 결과 모달 클러스터 (page.tsx 분할, 2026-06): DB불일치 안내(CrossTabHintModal) + DB일치 긍정확인 + 미팅 선택삭제(MeetingPickerModal). Props: `dbMismatch`, `onMismatchNavigate`, `onMismatchClose`, `dbMatchOk`, `onMatchOkClose`, `pickerMeetings`, `onPick`, `onPickerClose`. |
| **SaveBar** | 컨택탭 하단 고정 저장 바 (page.tsx 분할, 500줄 캡). 바 full-bleed + 버튼 6xl 정렬(PageContainer wide). Props: `pending`, `onSave`. |

### 10-3. schedule 탭 (`app/(app)/schedule/_components/`)

| 컴포넌트 | 역할 / Props |
|---|---|
| **WeekHeader** | 일정·계약 주차 네비 (컨택과 변형: 일자 클릭 = `scrollIntoView`, 주차 변경 X) |
| **SummaryBar** | 주간 5칸 카운터 (미팅총건/미팅예정/미팅완료/미팅취소/계약) + 「이번 주 계약」 합계 배너(이번 주 계약 수임비+그 계약 수납액 — 기간 매출 아님, 2026-10-15 이름 변경). WeekHeader와 sticky 부모로 묶고, 1440px 이상에서 이 상단 묶음만 중앙 50% 폭으로 표시한다. 아래 WeekBody는 전폭 2열 유지 |
| **WeekFallback** | 일정·계약 주간 로딩/에러 상태 (schedule/page.tsx 500줄 분리). Props: `state:"loading"\|"error"`, `onRetry`, `retrying`. 에러 시 "다시 시도"(refetch) 버튼 — 네트워크 단절 새로고침 없이 재요청 (2026-06 PostHog P2). 앞서 읽은 주가 있으면 보드와 열어 둔 창을 그대로 두고 그 위에 붙는다(2026-12-29). |
| **DaySection** | 일별 미팅 섹션(태블릿 768~1279px 목록 — 폰은 2026-12-17부터 PhoneDayDeck). 제목 띠는 요일별 바탕색(2026-11-16: 오늘 파랑 bg-blue-100+「오늘」 칩 · 토 bg-sky-50 · 일 bg-red-50 · 평일 bg-slate-100), 띠 오른쪽 = 건수 + `action?`(「＋ 일정」 **DayAddButton**). 미팅은 한 줄(`MeetingRow`: 상태 아이콘·시간·채널·업체명·장소·수임비·오른쪽 화살표)이고, 누르면 줄이 펼쳐지는 대신 아래에서 미팅 창이 올라온다(2026-11-15 — 주간 보드·캘린더와 같은 **BoardMeetingPop**, 창은 page.tsx 가 연다). Props: `date`·`meetings`·`todayISO`·`focusId?`(스크롤+3초 링)·`onOpen(meeting)`·`extra?` · `MeetingRow` 는 내보내서 PhoneDayDeck 도 쓴다(`late?` = 시간이 지났는데 결과가 없는 미팅에 빨간 「결과 대기」) |
| **PhoneWeekTop** | 폰(767px 이하) 일정·계약 윗판(2026-12-17 belie 목업 승인, 시안 `docs/design/prototypes/schedule-phone-deck.html`). 아래 모서리 둥근 흰 판: 「‹ 이번 주 12/14 ~ 12/20 ›」(달력 주 월~일, `weekName` — 지난주·다음 주·n주 전/뒤) · 7일 띠(점 = 미팅 수·상태색 `ST_BAR`, 4개 넘으면 +n · 오늘 = 날짜에 파란 동그라미 · 고른 날 = 진남색 칸 · 결과 대기 = 오른쪽 위 빨간 점 · ←/→ 키) · 결과 5칸 한 줄(누르면 SummaryBar 펼침). 같은 파일 **PhonePendingRow** = 「결과 입력 대기」 한 줄(빨간 테두리·건수 동그라미·가장 이른 미팅 「12/15(월) 16:30 · 업체」·「결과 넣기 ›」 → 그날 카드 펼침, 대기가 없으면 안 그림). Props: `days`·`todayISO`·`now`·`sel`·`onSel`·`title`·`range`·`onPrevWeek`·`onNextWeek`·`summary`·`swipe?` |
| **PhoneDayDeck** | 폰 날짜 카드 7장 덱(2026-12-17). 고른 날(`sel`) 한 장만 펼치고(진남색 머리 44px + 「＋ 일정」, 흰 몸통에 MeetingRow·`dayExtra`, 아래 손잡이 막대) 나머지는 접힌 띠(32px, 남는 높이가 모자라면 24px 까지 — `_lib/phone-deck.ts` `deckLayout`)로 겹치지 않게 위·아래에 둔다. 펼친 카드는 앞 요일 띠 바로 밑, 월요일은 위에 「지난주」·일요일은 아래에 「다음 주」 점선 띠. 높이는 아래 탭바(`.app-tabbar`) 위까지, 그래도 넘치면 덱이 길어져 화면이 내려간다. 위아래로 끌면 **피커 휠(스냅)** — 2026-12-18 belie 「아이폰 알람 숫자처럼」: 손가락 44px·휠 60px 마다 하루씩 바로 넘어가고, 되돌리면 돌아오며, 놓으면 그 날에 멈춘다(지원 폰은 칸마다 짧은 진동). 방향: 아래로 끌면 미래·위로 끌면 과거(2026-12-18 belie, 휠·트랙패드도 손가락과 같은 방향). 덱 끝(월요일 위·일요일 아래)으로 더 끌고 놓으면 `onCross(±1)`(page 가 주를 옮기고 일요일/월요일을 연다, 0.6초에 한 번). 끄는 동안 다음 칸까지 남은 거리만큼 펼친 카드가 살짝 따라오고(±24px) 주를 넘길 띠가 파랗게 켜짐, 처음 한 번 0.7초 뒤 들썩임. 이웃 띠는 흰 바탕·그림자, 멀수록 좁고 흐림. 움직임은 `globals.css` `.deck-move`·`.deck-body`(0.26s 강한 ease-out, 움직임 줄이기면 없음). Props: `days`·`todayISO`·`now`·`sel`·`onSel`·`onCross`·`prevRange`·`nextRange`·`focusId?`·`onOpen`·`dayExtra`·`dayAction`·`dim?` |
| **WeekBoard** | 일정·계약 탭 PC(1280px+) 주간 보드(2026-11-11, `app/(app)/schedule/_components/board/`, 시안 `docs/design/prototypes/schedule-week-board.html` v45). 왼쪽 272px: **BoardTitle**(「11월 2주」·날짜·수강 주차 / 「‹ 이번 주 ›」·「금~목\|월~일」 / 미팅·실무·일반 필터 — 세 줄 같은 트레이 34px·버튼 28px, 높이 = 요일 머리 114+메모 64) + 유리 판 세 장(**SidePanels**: Panel 접기 틀)에 **ResultPanel**(5상태 막대·숫자·결과 입력 대기 목록) · **IssuesPanel**(주간 이슈, 급함/보통·해결, DB `schedule_notes`) · **GoalPanel**(`BoardGoals.tsx`, 접힘 기본 — 정량: 목표별 「실적 / 목표」+막대(달성은 초록)·「달성 n / 5」, 정성: PT 과제 번호 목록, 접힌 제목 줄에 「정량 n/5 · 과제 n」, 값은 `useGoalView`). 오른쪽 **WeekGrid**: 요일 머리(색 점+건수) · 메모 줄(누르면 196px, 0.8초 뒤 저장) · 종일 줄(빈 곳 → 종일 일정) · 07~22시 칸(미팅 1시간 블록·겹치는 투두는 한 칸에 줄로·일반 일정 청록·지금 빨간 선, 빈 칸 → 일반 일정; 한 시간 최소 40px — 낮은 화면·메모 펼침으로 모자라면 요일 머리는 두고 시간 칸 `.wb-hours` 만 세로로 굴린다, 2026-12-07 블록 아랫줄 잘림 수정, 스크롤바 8px 은 격자 오른쪽 여백 8px 자리). 창 **BoardPopover**(PC 옆 창 / 폰 시트, Esc·바깥·X): 미팅 = **BoardMeetingPop**(시안 v44 창 그대로 — `glass` 재질 `.wb-pop` 320px, 머리: 업체명·「11/11 (수) 11:00–12:00 · 장소」·채널/예약 점·「결과 입력 필요」 / 결과 4칸 `.wb-acts`(계약·완료·변경·취소, 색은 점 하나) → 고른 결과의 입력칸 `.wb-form`(계약: 수임비·첫 할 일(**FeeField · FirstTodoField**)·메모, 계약일은 미팅 날짜를 머리 글자로 / 완료: 미팅 결과 / 변경: 새 날짜·새 시각·변경 사유 / 취소: 취소 사유) → 보라 저장 버튼 / 결과가 난 미팅은 요약 상자 `.wb-dsum` + 「결과 고치기」(계약)·「예약으로 되돌리기」·「추가 미팅 잡기」, 결과가 난 미팅은 「업체명·장소 고치기」(**MeetingNameFix**, 2026-11-16 — 계약 미팅은 `useMeetingPatch` 가 실무/수납 장부·업체정보 이름도 함께 옮김, 날짜·시간은 못 바꿈), 예약은 「일정·업체명 고치기」(BasicEditDetails). 폰·태블릿 목록(**DaySection**)도 미팅 줄을 누르면 같은 본문을 아래 시트로 띄운다(2026-11-15, 옛 펼침 카드 MeetingResultCard·DoneForm·CancelForm·RescheduleForm 삭제) — 시트(`.wb-sheet`)에서만 사유 「빠른 선택」 칩 `.wb-presets`(완료·변경·취소, 누르면 「업체명, 사유」 — 옛 카드 폼의 낱말·형식 그대로, PC 칸 옆 창에는 안 보임). `initialAct?` = 예약 미팅을 열 때 미리 골라 둘 결과(폰·태블릿에서 `?focus=…&edit=schedule` 로 들어오면 「변경」). 결과 4칸에 첫 안내 표식 `data-first-steps=meeting-actions`. 머리 아래 **BoardCompanyRoute** 「업체정보 | 길찾기」 트레이: 업체정보 = 업체정보 「기본 보기」와 같은 13항목([대표자] 이름·신용점수·기대출 개인 / [사업자] 개업일·사업자 구분·업종·아이템·연매출·사업자 대출·4대보험 직원·특허 및 인증·소재지·기타메모) 목록 `.wb-qgrp` + 「고치기」로 CompanyInfoEditor 열기(2026-11-16 — 열면 요약 목록은 접히고 입력칸만, PC 창은 `useBoardPopWide` 로 460px, 묶음은 `stacked` 1열), 길찾기 = MapRouteButton 과 같은 검색어·저장 앱(`readApp`·`saveApp`·`launch`), 저장 앱이 있으면 바로 열기, 화상·전화는 「길찾기 없음」. 주소(시안 v45) = `routeCandidates` 후보 순서: 직접 적은 주소 → 미팅 장소(번호까지 있는 주소) → 업체정보 소재지 → 미팅 장소(그 밖), 첫 후보 「추천」·둘 이상이면 고르는 줄 `.wb-qsrcs`, 번호 없는 주소는 주황 안내 + 입력칸, 「주소 직접 적기」→「이 주소로」(이 기기 localStorage `map-route-own` 미팅별 최근 50건)·「업체정보 소재지로 저장」) · **TodoPopover**(완료·결과·다음 할 일, 실무수납과 같은 훅) · **EventPopover**(type 일반, 종일 또는 시작 시각). 투두 종류 아이콘 **glyphs**(`TodoTypeGlyph`, 기타 = 체크 클립보드 — 말줄임표와 구분). 1280px 미만은 기존 목록 + **useMobileExtras**(주간 이슈 판·날짜별 메모/투두/일정 **MobileDayExtra**·시트, 「＋ 일정」은 날짜 제목 띠 오른쪽 `dayAction`, 「삭제한 미팅」은 목록 맨 아래 — 2026-11-16). 요일 순서는 localStorage `schedule-day-order`. 재질은 이 화면 전용 `board/week-board.css`(`.wb-root`·`.wb-backdrop` 빛 번짐 · `.wb-glass`/`.wb-issues`/`.wb-title` 유리 판 · `.wb-block` 블록 · `.wb-mt`/`.wb-mt-nm`/`.wb-mt-tm` 블록 안 글자(위에서부터 정수 px 여백 4·7·4·8, 이름 12px/800/1.25, 아랫줄 10.5px/700 — 줄어들지 않음, 채널 표시 7px 네모) — 시안 v43 값, 흐림 미지원·투명도 줄이기·강제 색은 불투명 대체). 금~목 보기는 일|월 사이 굵은 선. 제목 칸 오른쪽 위 「주 \| 월」(`onMonth`) → 캘린더 한 달 보드(**MonthBoard**)로. 1280px 미만 목록 화면은 페이지 띠 오른쪽 **ViewSwitch**(「주 \| 월」, 주 = 보라·월 = 하늘). BoardPopover `onBack` = 제목 왼쪽 「뒤로」(폰 월 보기). 미팅 창 제목 줄은 **MeetingPopHead**(두 보드 공용), 미팅 저장은 `_lib/useMeetingPatch`(page.tsx 에서 옮김) 2026-12-13: 일반 일정(종류 「일반」) 카드·종일 줄·폰 날짜 목록을 누르면 EventViewPopover(보기 + 「이 일정 고치기」 제목·날짜·시각/종일·메모 → PATCH, 「이 일정 지우기」 한 번 묻고 DELETE, 구글에서 가져온 일정은 지우기만). 시간이 겹쳐 나란히 놓인 카드(`.wb-lane`)는 마우스를 올리면 칸 전체 너비로 펼쳐지고 글이 줄바꿈해 다 보인다(140ms, 마우스 기기만, 움직임 줄이기 존중). 2026-12-29: 미팅 창은 저장된 뒤에만 칸을 비운다(캘린더·대시보드의 같은 창도) — 안 되면 적은 글을 남기고 이유를 저장 단추 위 `.wb-warn` 에 보인다. 저장하는 동안에는 `useBoardPopHold` 로 바깥·Esc·✕ 에 닫히지 않고 뒤 보드도 눌리지 않는다. 변경·추가 미팅에서 만들던 새 미팅은 `useMeetingActions` 가 기억해, 창을 닫았다 열어 다시 눌러도 하나다. |
| **MapRouteButton** | 🧭 길찾기(2026-11-07 belie, `app/(app)/schedule/_components/MapRouteButton.tsx`). 「📍 검색어 · [🧭 길찾기]」 버튼 — 놓여 있던 옛 미팅 펼침 카드가 2026-11-15 사라져 지금 화면에 놓인 곳은 없고, 미팅 창은 같은 함수(`readApp`·`saveApp`·`launch`)를 쓰는 BoardCompanyRoute 로 길을 찾는다. 검색어 = 장소가 주소꼴이면 장소, 아니면 업체정보 소재지(`@/util/map-links` `mapQuery`), 없으면 안 그림. 처음엔 아래에서 올라오는 「어느 지도로 갈까요?」(카카오맵·네이버지도·티맵 + 「다음에도 이 앱으로」 기본 켬, localStorage `map-route-app`), 저장되면 바로 열고 「지도 바꾸기」. 안드로이드 intent(앱 없으면 웹 지도/설치), 아이폰 앱 주소 → 1.5초 뒤 웹 지도/설치. 호박색 amber-50 버튼. Props: `place?`, `address?`. 주간 보드 창은 이 버튼 대신 BoardCompanyRoute(같은 함수 export) |
| **BasicEditDetails** | 기본 정보 편집 폼 (액션 폼 5종 중 하나). 미팅 데이터 patch 2026-12-13: 날짜·시간 아래 「미팅 길이」 고르기(30분·1시간·1시간 30분·2시간, `미팅길이`, gcal 개선 2b). |
| **CancelForm** | 취소 액션 폼 — 취소 사유 입력 (`업체명, 이유` 형식) |
| **ContractForm** | 계약 액션 폼 — 수임비 + 계약조건 입력. 02 계약수납관리 row 자동 생성 트리거 |
| **ContractHandoff** | 계약 저장 뒤 알림 카드(2026-12-06 3STEP, `app/(app)/schedule/_components/ContractHandoff.tsx`). 「계약 저장, 실무/수납에 추가됐어요」 + 「실무/수납에서 열기」 — 미팅 창이 닫혀도 이어 갈 곳이 남게 `AppToast` 자리에 띄운다. 띄우는 쪽 `useManualLinkPrompt`, 10초 뒤·✕·이동하면 닫힘. 계약과 함께 잡은 첫 할 일이 있으면 「첫 할 일 1/12 (화) 서류 수집」 한 줄, 그것만 저장하지 못했으면 「첫 할 일은 저장하지 못했어요」 + 「다시 저장」(이때는 저절로 닫히지 않는다, 2027-01-02). `data-board-keep` = 주간 보드 미팅 창이 닫히지 않게. Props: `handoff:{row,linked,first?}`, `onRetryFirst`, `onClose` |
| **FeeField · FirstTodoField** | 미팅 창 「계약」의 두 칸(2027-01-02, `app/(app)/schedule/_components/board/ContractFields.tsx`, 모양 `meeting-pop.css`). 위는 적는 줄, 아래 띠는 자주 쓰는 단추 3개, 오른쪽 끝 연필로 단추를 고친다(`useContractPresets`, 남의 기록을 볼 때는 연필 없음). 수임비: 미리 채우지 않음(`null` = 고르지 않음, `0` = 0원을 고름), 「최근 335만」 = 가장 최근 계약 금액, 10~9,999를 적으면 「300만 원으로」 단추, 1만 원 미만은 저장하지 않고 까닭을 칸 아래에. 첫 할 일: 첫 단추 글자와 다음 날(주말이면 월요일)이 미리 들어 있고, 지우면 만들지 않음. 날짜를 DB 에 쓰지 않는 옛 기수에는 첫 할 일 칸이 없다. Props: `FeeField{value:number\|null,onChange,dateText,warn}` · `FirstTodoField{text,date,onText,onDate}` |
| **NextPicker · BookRow** | 미팅 창 「완료·취소」와 미팅 뒤의 답에서 다음 할 일을 고르는 칸(2027-01-02, `app/(app)/schedule/_components/board/NextPicker.tsx`, 모양 `meeting-pop.css`, 표 `_lib/next-step.ts`). 줄 하나 = 할 일 + 「오늘 챙길 일」에 다시 뜨는 날, 마지막 줄 「여기서 끝 · 다시 안 뜸」. 누르면 결과·사유·다음 할 일·날짜가 한 번에 저장된다(저장 단추 없음, Enter 로 저장되지 않음). 날짜는 누른 날부터 세고 주말이면 월요일, 「내일」도 「월요일에」로 바뀐다. 「다시 만나기」는 BookRow(날짜·시각 + 「M/D (요) HH:MM 미팅 저장」)로 바뀐다. Props: `NextPicker{options,pending,onPick,onEnd}` · `BookRow{value,pending,onChange,onSave,onBack?}` |
| **NextSaved** | 완료·취소·미팅 뒤의 답을 저장한 뒤 페이지 아래에 뜨는 알림(2027-01-02, `app/(app)/schedule/_components/NextSaved.tsx`, ContractHandoff 와 같은 자리·모양). 「날짜 바꾸기」(날짜만 저장) · 「되돌리기」(새로 잡은 미팅 지우기 → 저장 전 값 한 번에) · 새 미팅만 실패했으면 「다시 잡기」 · 되돌리다 멈췄으면 「다시 되돌리기」. 10초 뒤 닫히고, 날짜를 고르거나 못 끝낸 것이 있으면 닫히지 않는다. 다른 저장이 시작되면 닫힌다. 세 화면 모두 `_lib/useMeetingSaving.tsx` 의 `nextElement` 로 띄운다. |
| **MeetingMoreMenu** | 미팅 창 맨 아래 「더 보기(⋯)」 메뉴(2026-12-06 3STEP, `app/(app)/schedule/_components/board/MeetingMoreMenu.tsx`). 미팅 지우기처럼 드문 동작을 한곳에 — 결과가 난 미팅도 같은 자리에서 지운다. 위로 펼침, Esc·바깥 누르기로 닫힘(Esc 는 미팅 창으로 안 번짐). Props: `disabled?`, `onDelete` |
| **DoneForm** | 완료(미팅했으나 미계약) 액션 폼 — 완료 사유 입력 |
| **RescheduleForm** | 변경(재예약) 액션 폼 — 새 미팅 row 자동 생성 + 기존 row.previousMeetingId 보존 |
| **AddMeetingForm** | 추가 미팅 폼 (2026-05-17 [2b]) — 완료/취소/계약 카드에서 같은 업체로 새 미팅. Props: `vendor`, `defaultDate`, `onConfirm(newDate, newTime)`, `onCancel`, `pending`. 채널/장소 동일, 상태=예약, previousMeetingId 없음 (독립 미팅). 2026-12-29: `onConfirm` 이 이유를 돌려주면 고른 날짜를 그대로 두고 그 이유를 보인다. |

### 10-4. calendar 탭 (`app/(app)/calendar/_components/`)

| 컴포넌트 | 역할 / Props |
|---|---|
| **MonthBoard** | 캘린더 탭 PC(1280px+) 한 달 보드(2026-11-12, `app/(app)/calendar/_components/board/`, 시안 `docs/design/prototypes/calendar-month-board.html` v3). 일정·계약 **WeekBoard** 와 같은 틀·부품(`wb-root`·`wb-glass`·BoardTitle·ResultPanel·BoardPopover·BoardMeetingPop·TodoPopover·EventPopover)에 테마색만 하늘(`.wb-sky`, `board/month-board.css`). 왼쪽 272px: BoardTitle(`unit="달"` `tone="sky"` 「11월」·수강 주차·「‹ 이번 달 ›」·요일 순서·종류 필터·「주 \| 월」) + **DayPanel**(선택한 날: 메모 = 주간 보드 일별 메모와 같은 `schedule_notes` 기록, 일정 줄, 「+ 일정」, 구글 캘린더 담기/빼기) + ResultPanel(이번 달 미팅 결과·계약 수임비·대기 3건까지) + GcalConnectCard(`collapsed`). 오른쪽 **MonthGrid**(board): 줄 = 한 주, 줄 머리 = 수강 주차·그 주 미팅/계약 수(누르면 그 주 주간 보드), 칸 = 날짜 + 일정 줄(미팅 = 상태색 + 채널 점·결과 대기 주황 점, 투두 = 진회색, 일반 = 청록, 변경·취소는 칸에서 숨김) + 넘치면 「+N」(칸 높이로 계산), 메모 있는 날은 연필 표시, 이웃 달 날짜는 흐리게(누르면 그 달로). 데이터·저장은 `board/useMonthData`(PhoneMonth 와 공용). 「+ 일정」 = GeneralEventModal(분류·업체명·시간). 미팅 저장은 `schedule/_lib/useMeetingPatch`(계약 장부 연결 포함)·`useMeetingActions` 를 그대로 쓰고 저장 뒤 주간 목록 캐시(`["week"]`)를 무효화. 일반 일정은 **EventViewPopover**(보기·지우기). 「주 \| 월」·줄 머리 → `/schedule?date=`, 주간 보드의 「월」 → `/calendar?date=`. 1280px 미만은 기존 캘린더 화면 |
| **PhoneMonth** | 캘린더 탭 폰·태블릿 월 보기(1280px 미만, 2026-11-13, `app/(app)/calendar/_components/phone/PhoneMonth.tsx`, 시안 `docs/design/prototypes/calendar-phone.html` v2). 구글 캘린더처럼 달력이 화면 높이를 꽉 채우고 칸마다 일정 이름 3~5줄(칸 높이로 계산, 넘치면 「+N」) — 미팅 = 상태색 바탕(왼쪽 띠 없음 — 2026-11-15 belie, 채널은 그 날 창에서)·결과 대기는 주황 테두리, 투두 = 진회색, 일반 = 청록, 금요일 칸 「N주」 = 수강 주차, 날짜 옆 주황 점 = 메모. 위 필터 줄: 미팅·실무·일반 + 「대기 N」(이번 달 결과·대기 목록 창) + 톱니(요일 순서·GcalConnectCard). 날짜 칸 → 아래에서 올라오는 그 날 창(BoardPopover 시트: 메모 `DayMemo`·전체 일정·「+ 일정」) → 일정을 누르면 같은 자리에서 BoardMeetingPop·TodoPopover·EventViewPopover(`onBack` 으로 목록 복귀). 오른쪽 아래 「+」 = GeneralEventModal. 달 이동·「주 \| 월」(**ViewSwitch**)은 페이지 띠(TopHeader `pageNavigation`)에. 데이터·저장은 MonthBoard 와 같은 `board/useMonthData`. 1024~1279px 는 사이드탭 옆에서 같은 달력을 넓게 쓴다(보드를 그 폭에 넣으면 칸이 56px 쯤) |
| **GeneralEventModal** | 캘린더 일반이벤트 생성 모달 (consultation-log §4-3·4-4). Props: `defaultDate`, `onClose`, `onCreated`. 카테고리(기존/기타)·이벤트명·업체명·상세·날짜·시간 → POST /api/todos(type=일반, contractRef 빈값). 첫 추가 시 경고 모달 + "다시 보지 않기"(localStorage hideGeneralEventHint). teal(#0d9488, tokens). 2026-11-10: AppDialog 로 통일 — Esc·✕ = 미저장 가드 닫기, 바깥 누르기 무시, 첫 추가 안내도 AppDialog(xs).. 2026-11-13: PC 한 달 보드 「+ 일정」과 폰 월 보기 「+」·그 날 창 「+ 일정」이 모두 이 모달을 쓴다 |
| **GcalConnectCard** | 구글 캘린더 연동 카드 (gcal-1/2b, google-calendar-sync §4-1 문구 정본). Props: `collapsed?`(PC 한 달 보드 왼쪽 열 — 접힌 한 줄로 시작, 연결 안 됨·풀림이면 펼침). 그 밖에는 Props 없음 — /api/gcal(GET 상태·POST 설정·DELETE 해제)·/api/gcal/resync fetch. 미연결/연결됨/실패("연결이 풀렸어요") 3상태. 제목·계정·상태를 한 줄에 요약하고 제목 행으로 접고 펼친다(기본 펼침). 연결됨: 캘린더 드롭다운 + [다시 올리기](전체 재푸시) + [연결 해제]를 PC에서는 한 줄에 배치하고 좁은 화면에서 줄바꿈한다. 유형 토글 3종은 폐기(2026-07-09), 일정별 토글은 GcalItemToggle. [연결하기]→/api/gcal/auth. 금지 용어(동기화·토큰·OAuth) 화면 미노출(ADR-0028). 2026-12-13: 캘린더 드롭다운을 바꾸면 서버가 이미 올린 일정을 새 캘린더로 옮기고 「일정 N개를 새 캘린더로 옮겼어요」 토스트(실패 시 「캘린더를 바꾸지 못했어요…」). 2026-12-13: 연결됨 상태에 체크칸 「미팅 30분 전 구글 알림」(`meetingReminder`, gcal 개선 2a). 2026-12-13: 전용 캘린더(ADR-0042) — 권한 있으면 「전용 캘린더 [이름 입력] [만들기]」(`POST /api/gcal/calendar`, 만든 뒤 목록 다시 받음, 토스트 「「이름」 캘린더를 만들고 일정 N개를 옮겼어요」), 예전 연결이면 「…한 번 더 연결하면 만들 수 있어요 [다시 연결]」, 전용 캘린더가 목록에 있으면 숨김. |
| **GcalBrokenNotice** | 구글이 캘린더 연결을 거절했을 때(토큰 만료·해제) 캘린더·일정 화면 왼쪽 아래 고정 한 줄 「구글 연결이 풀렸어요 [다시 연결] ✕」(2026-12-13, `components/gcal/GcalBrokenNotice.tsx`, gcal 개선 1c). Props `show`(= `useGcalImportOnMount()` 반환값, 서버 `/api/gcal/import` 응답 `broken`). 폰은 오른쪽 아래 떠 있는 버튼 자리(96px)를 비운다. ✕ 는 그 화면에서만 닫힘. |
| **GcalItemToggle** | 일정 항목별 구글 캘린더 담기/빼기 토글 (gcal-2b). Props: `kind`(meeting/todo)·`id`·`on`·`onChange`·`onToast`. 제어형 — 부모(캘린더 페이지)가 상태 배치조회(/api/gcal/states) 후 보유. 낙관적 갱신 → POST /api/gcal/toggle, 실패 롤백. 항목 클릭(네비)과 분리(stopPropagation). 캘린더 아이콘(담김=파랑+체크/뺌=회색). 금지 용어 미노출. |

### 10-5. db 탭 (`app/(app)/db/_components/`)

> 4채널 raw log 입력 (매입DB/직접생산/현수막/콜·지·기·소).

| 컴포넌트 | 역할 / Props |
|---|---|
| **ChannelTabs** | DB탭 4채널 전환 탭 (컨택탭과 다른 변형 — raw 모드) |
| **ConfirmModal** | 삭제 확인 모달 (raw row 삭제 시) 2026-11-10: AppDialog 로 통일(Esc·바깥 = 취소, [취소] 기본 초점). |
| **OverallCard** | 4채널 합계 카드 (총 비용 + 채널별 분해) |
| **SummaryCard** | 채널별 요약 카드 (해당 채널의 합계·평균단가) |
| **RowList** | DB row 목록 컨테이너 |
| **RowCard** | DB raw row 표시 카드. 클릭 시 RowForm으로 편집, 펼친 카드는 제목 줄(번호·배지 ▴)이나 × 로 접는다. 기본은 자동저장, `channel.manualSave`(콜·지·기·소)는 자동 전송 없이 「저장」 버튼으로만 저장하고 추가 폼도 「저장」으로 추가한다(2026-10-08) |
| **RowForm** | DB raw row 입력/편집 폼 (4채널 각각 다른 필드 — DBPurchase/DBProduction/DBBanner/DBLead) |
<!-- BannerPostingLog 폐기 — ADR-0025: 현수막 게시=생산은 컨택 게시 스테퍼가 영업관리 E 소유. -->
| **DbNudgeBanner** | 미기록 넛지(C5) — 직접생산 종료일 지난 미완·비용 0 감지 배너(클라 빈도제어). 2026-12-06: 생산개수 0 은 「그 기간 유입을 일별 기록에 적으면 채워져요」+ [일별 기록 열기](채널·유입·기간 첫날) |
| **SupplierCostPanel** | 매입DB 아래 「공급처별 비용」(2026-12-06 3STEP) — 구매목록 공급처(저장 키 업체명) × DB 목록 매입DB 를 `normalizeDbSheetCompany` 로 이어 구매비·DB 수·미팅·계약·DB당·미팅당·계약당(부가세 제외·전체 기간). 계산 `_lib/supplier-cost.ts`. PC 표·폰 줄+3칸. DB 20건 이상 공급처 둘 이상일 때만 가장 싼 곳 파란 바탕·「최저」. DB 목록을 쓰지 않는 기수는 숨김 |

### 10-6. payment 탭 (`app/(app)/payment/_components/`)

> 02 계약수납관리 — 1계약 = 1행, 자동연동 3 + 체크박스 7 + 분할 수납 슬롯 3.

승인 A 현재: payment 헤더는 대표/항목수 요약 없이 업체정보 제목과 짧은 `TXT 생성`을 사용한다(정확한 TXT aria-label/title 유지). `CompanyInfoHeader`가 실제 칸 폭으로 한 줄 도구를 배치하고, 모바일 닫힌 제목36/외곽38 및 열린 도구44를 보존한다. 상세 상단 이월 note/wrapper와 목록·계산은 이번에 바꾸지 않는다. `components/company-info/payment-header.ts`의 `shouldTogglePaymentHeader`는 DOM 내부의 비interactive 공백만 판정하며 포털 DOM 밖은 제외한다.

`CompanyInfoHeader`(`components/company-info/CompanyInfoHeader.tsx`)는 원래 editor의 저장/문서/TXT/팝업/폰트 콜백을 받는 표현 컴포넌트다. payment는 available=실제 칸 폭−저장 상태64px, 560px 이상 텍스트/350px 이상 아이콘3+글자 크기 바로 표시(더보기 없음, 2026-11-05 belie — 더보기 안이 글자 크기뿐이라 한 번 더 누르게 했다)/미만 문서+더보기다. 더보기(가장 좁은 폭만)는 TXT·팝업의 전체 문구·폰트44px를 표시하며 Escape로 닫고 trigger focus를 돌려준다. 상태 문구는 별도 슬롯이므로 도구 첫 항목으로 오인하거나 숨기지 않는다. 닫힌 payment는 모든 도구를 숨기며, non-payment는 원래 도구 배치/요약/닫힌 font를 유지한다. OCR은 원래 body portal, 자동저장/오류/undo와 실제 폰트 설정·다운로드 경로는 그대로다. [출시 plan](../plans/active/payment-header-chevron-release.md).

`DisclosureChevron`(`components/ui/DisclosureChevron.tsx`)은 Lucide ChevronDown 16px/stroke1.75/currentColor의 장식 아이콘이다. `open` false/true는 down/up180, 생략은 실제 native `details > summary.disclosure-summary`의 open CSS에 맡긴다. `.disclosure-summary`에만 native marker를 숨겨 중복을 막고 중첩 group 상태에 의존하지 않는다. 아이콘에 focus/events/aria-expanded를 주지 않고 실제 부모 button/summary가 소유한다. reduced-motion은 transition:none. fold/menu 기존48개소→공통46표시(조건부 대체2쌍 통합)이며 좌우 이동·정렬·download·native select는 교체 대상이 아니다.

D R7 PC bare 상세는 `page.tsx` 기존 제목줄의 `data-payment-pc-status-slot`에 ContractRow의 가용 상태/undo를 portal로 배치한다. idle/undo불가/CI상태 없음이면 null, 본문전용 상태행은 없다. 원래 canUndo/onUndo/retry 소유를 유지하며 exact 현재 owner의 포털 진입만 blur commit 예외다. 실패 사유는 본문에 지속하고 CI-only retry도 명시한다. 이월note와 모바일 R5는 유지하며 source PASS와 R7 PC actual만으로 기존 R6 미확인/전체목업 승인을 대체하지 않는다.

| 컴포넌트 | 역할 / Props |
|---|---|
| **ContractRow** | 1계약 row 표시. 자동연동(C/D/E) + 체크박스 + 슬롯 3 인라인 확장. `highlight?` prop — 업체명에서 검색어 일치 부분 `<mark>`(yellow-100) 표시 (CompanySearchBar 연동). `courseStartISO?` — 이월 판정(isCarryoverContract: 계약일<시작일 OR 깃발)으로 뱃지·배지 표시(흐림은 해지만 — ADR-0034)(arena-start-revenue-split). D R5 승인 대기 목업은 <=767 inline의 일반 저장 rail/예약 margin을 제거하고 PaymentMobileSaveFeedback을 연결한다. 제목·상세 토글은 전체 요약 카드가 맡고 오류 사유·명시 retry는 기존 본문에 지속한다. PC 2뎁스 제목과 >=768 저장 rail은 유지한다. `.payment-sticky-title`은 <=767에서 `top-app-content`, 768~1279에서 기존 상태 높이 아래, 1280 이상 PC 열에서는 맨 위다. **2026-11-05 모바일 업체명 줄**: inline 저장 줄(`data-payment-sticky-bar`, sticky top-app-content)을 폰에서도 보이고 왼쪽에 `업체명 · 진행 N · 기관`(입력 중인 진행건 — `PaymentSlotForm` `data-slot-label`), 폰은 줄 안 상태 글(`data-payment-bar-status`)만 숨김. 키보드가 열려 섹션 제목 고정이 풀려도 이 줄은 남는다. |
| **PaymentMobileSaveFeedback** | D R5 승인 대기 payment 전용 표시층. <=767 선택된 가시 상세만 body portal에 알림1개(`저장중`→실제 ACK `저장완료`)와 별도 undo44를 표시한다. Props: `ownerId/status/savedAt/dirty/ciSaving/ciDirty/ciError/resetEpoch/canUndo/onUndo`. 본문 공간0, 상단 제목 띠 우측·고정88px 알림 슬롯/최소44px 그룹·undo는 왼쪽이다. pending180ms 지연·success1000ms+fade160ms·작은 체크 pop/은은한 초록빛, reduced-motion 정지. 초기 가짜 saved/포커스 이동/오류 transient0, hidden/media/owner/reset/unmount는 이전 timer를 취소한다. `canUndo`는 기존 코어 가용성 그대로이며 저장중·dirty·error 실행은 비활성. 정확한 owner portal로 들어갈 때만 외부 blur commit을 생략하고 portal 밖/타 owner/null은 기존 commit을 보존한다. 전역 Toast·API·큐·linked 별도 저장 소유는 바꾸지 않는다. |
| **TerminationModal** | 계약해지 입력 모달 (contract-termination). 사유(필수 textarea) + 반환 라디오(없음/일부/전액 — 일부=금액 input) + 처리 라디오(해지 상태 보존/카드 숨김 soft delete). 확인 시 POST /api/contract-payment/[row]/terminate. Props: `cp: ContractPayment`, `onClose`, `onDone`. 해지 카드엔 ContractRow 가 "해지" 뱃지+사유·반환액 노출. 2026-11-10: AppDialog 로 통일 — 입력 창: 바깥 누르기로 안 닫힘, Esc·취소는 적은 게 있으면 confirmDiscard. |
| **PostDeleteNavModal** | 계약수납 삭제 후 「일정·계약으로 이동」 팝업 — page.tsx 500줄 캡으로 분리(2026-10-23), 마크업·문구 무변경. Props: `target`({미팅날짜, 업체명}), `onClose`, `onGo`. 2026-11-10: AppDialog 로 통일(Esc·바깥 = 현재 화면 유지). |
| **LongTermToggle** | 업체 상태 「진행 \| 장기관리」 작은 세그먼트(2026-10-23 belie). PC = 상세 배너 오른쪽 끝 「기본 너비」 옆, 모바일 = 펼친 상세 맨 위 「이 업체 상태」 줄. 버튼 20px·10px 글씨·rounded, 선택 = slate-800 채움. 장기관리면 배너가 호박색(amber) 그라데이션. Props: `value`(실제 상태), `onChange`, `pending`. 저장 = `stagePatch`(직접 지정). |
| **DetailSplitToggle** | `app/(app)/payment/_components/DetailSplitToggle.tsx` — 실무/수납 PC 상세 배너의 넓히기 전환(2026-11-01 belie, 예전 「기본 너비」 글자 버튼 자리). 누를 때마다 업체정보 칸 최대(62%) ↔ 진행 칸 최대(38%)를 번갈아 바꾸고 목록 칸은 가장 좁게(MASTER_PANE_MIN_WIDTH). 버튼은 글자 없이 두 칸 그림 — 지금 넓은 칸이 진하게(aria-label·title 로 「…넓게 보는 중 — 누르면 …」). 테두리·높이는 예전 버튼과 같음(h-7 rounded-md border-slate-200 bg-white/80). 한쪽이 확실히 넓으면(55% 이상·45% 이하, 기본 60% 포함) `detailSplitFocus()` → ContractRow 상세 그리드 `data-split-focus`·각 칸 `data-split-col` 로 넓힌 칸만 위로 12px 크게 떠오르고 진한 그림자·안쪽 여백(안 카드 테두리와 안 겹치게)(좁힌 칸은 색·모양 변화 없음, 2026-11-04 — 바탕색 판은 구분 약함, 좁힌 칸 회색 판은 흰 입력 칸만 튀어 폐기), 너비·들림 0.3초 전환(globals.css, 2026-11-01). 2026-12-13: 칸 안 입력칸(글·날짜·고르기·체크·이름표)을 마우스로 누르면 그 칸이 좁을 때 이 버튼을 누른 것처럼 넓어진다(`widenForColumn`·`isFieldTarget`, ContractRow `onWidenColumn`). 이미 넓으면 그대로, 버튼·제목 누르기·프로그램 포커스는 안 바꿈. |
| **ProgressWaitFields** | 진행률 「조건 대기」일 때 진행률 줄 아래에 펼치는 입력 — 「사유」 한 줄 + 칩 「단기관리 (2개월 내)」·「장기관리 (3개월 이상)」(보라 violet, 24px). 함께 내보내는 `WaitBadge` = 「조건 대기 · 단기/장기관리」 보라 배지(접힌 진행 카드·업체 목록 진행 줄, 사유 한 줄 동반). 중도중지는 추가 입력 없음. |
| **DeleteConfirmModal** | 계약수납 삭제 확인 모달(cascade 옵션) — page.tsx 500줄 캡으로 분리(contract-termination PR), 마크업·동작 무변경. Props: `label`, `cascadeOpt`, `onCascadeChange`, `onCancel`, `onConfirm`. 2026-11-10: AppDialog 로 통일(Esc·바깥 = 취소, [취소] 기본 초점). |
| **TerminationArchive** | 해지 보관함 (contract-termination 스펙) — 숨김(soft delete) 해지 계약을 접힌 아코디언에서 열람. 행: 업체명·해지일·사유·반환액(읽기전용). 기본 접힘, 숨김 건 0이면 미표시. Props: `contracts: ContractPayment[]`(숨김 해지만). |
| **nameHighlight** | (컴포넌트 아님·헬퍼 모듈) `renderNameWithHighlight`(업체명 검색어 `<mark>`)·`fmtMoney`·`fmtDate` — ContractRow 500줄 캡으로 분리. |
| ~~**PriorContractSection**~~ | 2026-12-06 3STEP 목업에서 삭제 — 화면에 그리지 않던 칸 정리(목업 「sort-name」). |
| **PriorContractRegister** | 「이전 계약업체 등록」 흐름(버튼 + 2단계 모달 + 토스트). **2026-09-05 belie 요청으로 화면에서 뗐다** — 실무·수납 탭 그 자리는 업무매뉴얼(노션) 버튼이 차지. 기능은 **지우지 않고 통째로 보존**: 되살리려면 `page.tsx` 에 import 한 줄 + `<PriorContractRegister courseStartISO={courseStartISO} />` 한 줄(파일 머리말에 안내). 서버(POST /api/contract-payment/prior · lib/service/contract-payment-add.ts)는 손대지 않아 붙이는 즉시 동작한다. **이미 등록된 이월 계약 데이터는 계약 목록에 그대로 보인다.** Props: `courseStartISO`. |
| **CheckboxList** | 6개 서류·진행 체크. 과거 `플러그이관` 값은 표시·완료 집계에서 제외. Props: `value: ContractPayment` 부분 |
| **PaymentSlotForm** | 분할 수납 1 슬롯 입력 폼 (6필드: 진행기관/진행률/현황/승인금액/수납액/수납일). 슬롯 색 = teal/cyan/fuchsia. 진행기관·진행상품·현황·메모는 입력 중 draft만 보관하고 칸 blur 시 저장한다. 로드맵·계약 비고도 같으며 진행률·체크 선택은 기존 자동저장 유지. 실패·재시도·이탈 보호는 공유 큐를 사용한다. 2026-10-27: 모든 진행건은 접힌 채 시작(belie) — 예외 autoOpen(캘린더·알림·진행기관 목록에서 고른 진행건). 2026-10-31: 비어 있는 진행건도 접힘, 방금 「진행 추가」로 만든 진행건만 펼침(ContractSlots `added`). 업체 목록에서 대표 진행건을 자동으로 펼치던 동작 제거(page.tsx). 2026-10-28: 펼칠 때 본문이 `card-open-anim`(위에서 4px 내려오며 나타남, 0.2초). 2026-10-31: 펼친 진행건의 제목 줄(`.payment-slot-head`, 진행건 색 바탕)이 「실무진행」 제목 바로 아래에 붙어 있다 — 스크롤 중에도 어느 진행건인지 보인다. top = 제목 top + 2.25rem(PC 1.875rem), 휴대폰에서 입력 중이면 제목처럼 풀린다. 2026-10-31: 제목 줄 오른쪽에 그 진행건의 다음 할 일 배지(`WorkActivityBadge`, 목록 카드와 같은 모양) — 미완료 Todo 의 가장 이른 예정일, 지남 D+N 빨강·오늘 D0·앞으로 D-N 노랑. 미완료 Todo 가 없으면 없음. 접혀 있어도 어느 진행건을 챙길지 보인다. 2026-12-12: 승인금액·수납일·수납액 칸은 돈이 나온 뒤에만 — 진행률 100% 이거나 돈 값이 하나라도 있으면 보이고, 그 전엔 「＋ 승인·수납 적기」로 연다. 「실무진행」 제목 옆 수납/승인 합계·목록 카드 「수수료」도 0원이면 숨김. 같은 날: 메모 아래 「진행 N 초기화」(적힌 게 있을 때만) → SlotDeleteConfirmModal `action="reset"` 으로 비워질 내용을 보여 주고 한 번 묻는다. 승인하면 칸만 빈 값(진행건·할 일·한 일 기록은 남음), 저장은 기존 「저장」으로. **2026-12-18 칸 순서(belie 목업 승인)**: 펼치면 제목줄이 진행기관(예전 이름 자동완성)·진행상품 입력칸 — 따로 있던 진행기관/진행상품 줄은 없앰. 좁은 PC 칸(220px 안팎)에선 진행상품이 아랫줄로 넘어간다. 본문 순서 = 승인·수납(돈이 나온 건만) → 메모 → 할 일 → 진행률·현황(조건 대기 칸) → 「진행 N 초기화」. 폰은 별도 모바일 화면(_mobile)이라 이 폼을 쓰지 않는다. |
| **CompanyNameEdit** | 실무/수납 PC 상세 제목 옆 ✎(누르면 제목 아래 작은 창: 입력칸·[저장]·[취소], Enter 저장·Esc 취소). 이름이 「(변경)」으로 시작하면 [「(변경)」 떼기] 버튼(옛 계약 정리). 저장 경로 = LinkedFieldsEditor 와 같은 `useEditContractLinkedFields`(연결 미팅 id 로 02·04·06 이름과 할 일(05) 함께 이동). 다른 계약과 이름·날짜가 겹쳐 거절되면 창 안에 그 이유를 보여 준다(`role=alert`). Props: `cp: ContractPayment`. 2026-11-22 belie. |
| **LinkedFieldsEditor** | 계약 핵심필드(업체명·계약일·수임비) 수정 토글(payment_contract_edit_toggle). Props: `cp: ContractPayment`. **평소 = [✎ 계약정보 수정] 버튼만**(값 미표시 — 업체명·계약일·수임비는 ContractRow 헤더가 이미 표시. 중복 박스 제거 2026-07-14; 헤더가 `<button>`이라 버튼 중첩 불가 → 펼침 본문 최상단 우측 배치). 클릭 시 이 카드만 편집모드(input+[저장]/[취소]+배지). 변경 없으면 시트 쓰기 0. 저장 시 연결 미팅 id(AK)로 대상 특정해 02↔04↔06 양방향 연동(업체명→02 D+04 G+06+할 일 / 계약일→02 C+할 일, 미팅날짜·통계 불변 / 수임비→02 E+04 L). 다른 계약과 이름·날짜가 겹치면 저장하지 않고 AutosaveStatus 가 이유를 보여 준다. `useEditContractLinkedFields`, DirtyGuard(편집중 변경 시), 일부 시트 실패 시 시트명 안내+save throw. contract-edit-linked-fields. |
| **DriveLinkBar** | Drive 바로가기 버튼. 미연결 시 재연결 폼. |
| **TodoSection** | 진행 슬롯 내 ToDo 목록 + 한 줄 바로 추가 (Scope 2). (계약×기관) 단위, institutionRef=슬롯 진행기관(빈값이면 추가 비활성). 제목·날짜 Enter/「추가」 = 팝업 없이 저장(날짜 비면 할 일 내일·한 일 오늘, 09:00), 「자세히」 = TodoFormModal. 새 줄 2초 강조·제목 칸 재포커스. Props: `contractRef/institutionRef/companyName/todos/slot`. 2026-10-27: 목록은 흰 판 하나 + 줄 구분선(기록마다 상자 없음), 추가 칸 2줄(Todo/History+제목 / 날짜·시각·추가·자세히, 날짜와 시각 높이는 동일), 제목 누르면 TodoFormModal 수정 모드. 2026-10-28: 목록에 `fx-stagger`(줄마다 40ms씩 늦게 떠오름, 0.3초 안). 2026-12-06: 폰·태블릿 높이 — Todo/History 전환 28px(`hit-44-y`, 상자 포함 32px), 제목·날짜·시각·추가·자세히 32px, 할 일 줄 「+ 결과」「+ 다음」 28px(`hit-44-y`), 「자세히」 창 날짜·시·분·제목 32px. PC 는 기존(`pc:h-9`·`pc:h-10`) — [tokens 터치 타겟](tokens.md#터치-타겟). 2026-12-12: 목록은 할 일·한 일을 섞어 날짜·시각 순(`byWhen`, 시각 없으면 그날 맨 앞, 같은 때는 만든 순서) — 종류끼리 뭉치지 않는다. |
| **TodoRow** | TodoSection 의 기록 한 줄. 완료 토글·삭제·「진행 N 기록으로」. 완료 Todo 는 점선 「+ 결과」 → 한 줄 입력(Enter 저장·Esc/빈 blur 취소), 결과는 초록 「결과 · …」 눌러 고침. 완료 Todo·History 는 점선 「+ 다음」 → 제목+날짜(기본 내일) 한 줄, Enter = 같은 진행건에 새 할 일(prevId=원래 기록). 2026-10-27: 한 줄(체크·[History]·[종류≠기타]·제목(누르면 고치기)·날짜·×), 「+ 결과」·「+ 다음」은 삭제 옆에 두고 좁을 때만 줄바꿈. 아래 줄은 결과 메모·진행건 지정·열린 입력이 있을 때만. 「+ 다음」 입력은 바깥 누르기로 닫히지 않고 저장·취소 버튼(휴대폰 달력 열면 입력칸이 닫히던 버그). 2026-10-28: 방금 완료로 바꾼 체크만 `fx-check-pop`(톡 튐, 처음 그릴 때 완료인 줄은 가만히). 2026-12-12: 끝난 기록은 한 모양 — 완료 Todo·History 모두 같은 자리 파란 체크(History 는 풀 수 없는 체크 표시, `aria-label="한 일"`, 노란 「한 일」 배지 없앰)·회색 글자(취소선 없음)·「+ 결과」·결과 줄·「+ 다음」. 2026-12-29: 완료·결과·진행건 지정·지우기가 안 되면 이유를 그 줄 바로 아래에 보인다(부르는 쪽은 저장 약속을 그대로 넘기고, 지우기는 `useTodoRemoval` 로 한다). 줄이 화면 맨 아래에 있으면 이유가 보일 만큼만 화면을 올린다. 이유와 못 저장한 결과 글은 `useUnsavedTodo` 가 줄 밖에 남겨, 다른 업체를 열었다 돌아와도 다시 보인다. 결과 글이 남은 채 나가려 하면 「저장하지 않고 나갈까요?」가 묻는다. |
| **TodoFormModal** | 실무 ToDo 생성 팝업 (Pluuug 모티브, 담당자 없음). type 4종·제목·예정일자·예정시각(시08~20/분00·30)·상세·캘린더표시 ON. Props: `contractRef/institutionRef/companyName/onClose`. 2026-10-27: `editing` 이면 수정 모드(만들기와 같은 모양 — 제목 「할 일」·버튼 「저장」, 종류 탭 숨김, 저장 = PATCH type·제목·예정일자·예정시각·상세·showOnCalendar), 목록 밖 시각(예 14:20)도 유지. 날짜·시·분 칸 = 4열 격자(날짜 2칸) 같은 높이 h-10·min-w-0·appearance-none. 2026-10-28: 휴대폰(<768) = 아래에서 올라오는 서랍(`fx-sheet-wrap`·`fx-sheet`, 위 모서리만 둥글게·높이 88vh), PC 는 가운데 창 그대로. 2026-11-10: AppDialog 로 통일 — 서랍/가운데 배치·초점·뒤 스크롤 잠금은 AppDialog(lg 기준, `fx-sheet` 대신 `app-dialog.css`), Esc·× = 미저장 가드, 바깥 누르기로는 안 닫힘. |

> **분할 수납 색 매핑** (tailwind.config.ts safelist 기준):
> 진행1 = teal / 진행2 = cyan / 진행3 = fuchsia. 카드 좌측 보더로 활성 슬롯 시각 구분.

### 10-7. 인증·인트로 + 인프라 (`components/auth/` + `components/`)

| 컴포넌트 | 역할 / Props |
|---|---|
| **LoginScene** | 인트로 + Google 로그인 화면 (client component). 로고 중심 + Aurora 배경 + 글래스 도넛 + 8 Fluent 3D 이모지 (5탭 + 데코 3). v10 프로토타입 (docs/design/prototypes/login.html) → React. 선택 props `returnTo`: 검증된 내부 경로를 Google 로그인 후 복귀 목적지로 전달. 기본/잘못된 값은 `/`. 화면·권한 부여 변화 없음. 움직임 줄이기 설정이면 모든 애니메이션을 끄고 이모지를 바로 보인다(2026-10-09). |
| **GoogleSignInButton** | 「Google 계정으로 로그인」 버튼 하나(LoginScene 에서 떼어 냄, 2026-12-17). Props: `callbackUrl`(로그인 뒤 갈 내부 경로), `className?`. 누르면 NextAuth Google(계정 고르기 창). LoginScene·`OrgJoinCard`(연결 링크 화면)가 같이 쓴다. |
| **LoginParallaxStage** | LoginScene 로고 무대 + PC 포인터 패럴랙스(2026-10-09, 인터랙션 ③). 마우스(hover+정밀 포인터)가 움직일 때만 `--lp-x/y`(-1~1)를 `<main>`에 쓰고, 층마다 CSS `translate` 로 깊이만큼 움직인다 — 배경 ±6 · 오라 ±10 · 도넛 ±14 · 업무 이모지 ±20 · 장식 이모지 ±26 · 로고 ±4px, 글·버튼은 고정. 터치 기기·움직임 줄이기에서는 움직이지 않는다. `<main>`에는 transform 을 주지 않는다(고정 배경·웹뷰 경고 보존). |
| **AdminUserPicker** | Admin 전용 수강생 관리 (`/admin/users`). PC(1024px+)는 폭 제한 없이 화면 전체 사용(2026-11-03). Props: `users` (trainee + dates enriched), `reservedUsers?` (유보), `pendingUsers?` (승인 대기), `activeTrainers`, `sessionEmail`, `archivedCohorts?`, `viewOnly?`. 섹션: 승인 대기 → 활성 기수(CohortCategoryBoxes 3분류) → 보관 → 유보. 카드 액션: [승인]/[거절]/[유보]/[시트 열기]. POST /api/admin/switch · approve-trainee · reject-trainee · set-trainee-reserved · remove-trainee. **2026-11-16(admin-phase1)**: 머리줄의 「유보 처리」(BulkReserveButton)는 `ADMIN_FEATURES.reserve` 가 켜진 곳에서만 — 기본 꺼짐. 유보 수강생 구역(복귀·퇴출)은 유보 수강생이 있으면 스위치와 상관없이 보인다. 「동기화」(MigrateCacheButton)는 설정 > 진단으로 옮김. 회귀=tests/components/admin-feature-flags.test.ts. |
| **AdminSideNav** | 관리자모드 PC(1024px+) 왼쪽 메뉴(admin-side-nav, 2026-11-03 · **2026-11-16 admin-phase1 다섯 묶음**). `app/admin/layout.tsx` 가 그린다(레이아웃이 마스터·관리부서가 아니면 `/` 로 보낸 뒤). Props: `sessionEmail`, `isMaster`, `pendingTrainees`, `pendingTrainers`. 목록 정본 = `lib/config/admin-nav.ts`(`ADMIN_NAV_GROUPS`·`visibleAdminNavGroups`·`isAdminNavActive`, 폰 메뉴와 공유): **운영 현황**(오늘 할 일 `/admin` · 오류 신고함 `/admin/reports`) · **사람**(수강생 `/admin/users` · 트레이너 `/admin/trainers` · 트레이너 페이지 `/trainer` 마스터만) · **과정**(기수 `/admin/cohorts` · 아레나 `/admin/arena`) · **알림**(공지 · 업데이트 소식 `/admin/popup` 마스터만, 예전 이름 팝업관리) · **설정**(진단 `/admin/settings` 마스터만). 보일 항목이 없는 묶음은 제목도 없다(관리부서 = 운영 현황·사람·과정). 묶음은 `role="group"` + `aria-label`. 지금 화면 `aria-current`(하위 경로 포함, 홈은 `/admin` 만), 승인 대기 수 배지(0이면 숨김). 1024px 미만은 숨김 — 폰은 관리자 홈의 AdminMenuList. 캡쳐용 `/admin/arena/scoreboard`·`share-scores` 는 메뉴 없음. 메뉴 이름(역할 이름 포함)은 admin-nav.ts 한 곳에만 둔다. 회귀=tests/components/admin-side-nav.test.ts. |
| **AdminMenuList** | 폰·태블릿(1024px 미만) 관리자 메뉴(admin-phase1, 2026-11-16). 관리자 홈(`/admin`) 아래에 AdminSideNav 와 같은 다섯 묶음을 줄로 보여 준다(`pc:hidden`, `.surface-panel` + `.section-head`, 줄 높이 44px). Props: `isMaster`, `pendingTrainees?`, `pendingTrainers?`. 지금 화면(`/admin`)은 빼고, 마스터 전용 항목은 관리부서에 안 보인다. 회귀=tests/components/admin-side-nav.test.ts. |
| **AdminTodoList** | 관리자 홈 「오늘 할 일」(admin-phase1, 2026-11-16 — 예전 메뉴 카드 6장 대체). Props: `counts: AdminTodoCounts`(service `getAdminTodoCounts`). 줄 = 숫자 + 그 화면 링크: 승인 대기 수강생 → `/admin/users` · 승인 대기 트레이너 → `/admin/trainers` · 담당 없는 활성 수강생(활성 기수·유보 제외) → `/admin/users` · 기수 생성 실패분 → `/admin/cohorts`(0·모름이면 줄 없음) · 새 오류 신고(최근 7일, status=new) → `/admin/reports`. 0 = 「없음」(회색), 읽지 못함(null) = 「확인 불가」, 있으면 빨강 굵게 + 천 단위 쉼표. `.surface-panel` + `.section-head`. 표시 전용(서버 컴포넌트). 회귀=tests/service/admin-todo-counts.test.ts. |
| **SystemStatusStrip** | 「시스템 상태」 띠(admin-phase1, 2026-11-16 — 예전 관리자 홈의 「DB 파일럿」 띠를 이름만 바꿔 `/admin/settings` 설정 > 진단으로 옮김). Props: `status: DbPilotStatus`. 회색=DB 미설정 · 초록=연결 OK(응답 ms·기록 행수·시트 반영 대기) · 빨강=연결 실패. `role="status"`, 표시 전용. |
| **CohortCategoryBoxes** | 수강생관리 activeGroups 를 상위 카테고리 박스(수강생=blue·아레나=purple·조직=emerald(ADR-0044, 마스터 관리자만)·테스트=gray)로 묶는 표시 래퍼(admin-cohort-category-boxes). Props: `activeGroups: [string,Trainee[]][]` + CohortSection 콜백(busy·nameByEmail·onPick·onReserve·onSetTeam·onReorder·onAssignTrainers·activeTrainers·linkedBySheet·viewOnly·trainerEmailLc?). cohortCategory(types)로 partition, 비어있는 카테고리 박스 숨김. 데이터·정렬 불변. `searching?` 이면 박스를 펼쳐 검색 결과를 보여 준다. 수강생·테스트 박스 안은 CohortSection 그대로, **아레나 박스만 ArenaSeasonGroups 로 위임**해 시즌 우산을 한 겹 더 씌운다(AR-1). **2026-11-12**: 트레이너 화면(`TrainerCohortView`)도 이 래퍼를 그대로 쓴다 — `viewOnly` + `trainerEmailLc`(카드의 [주간목표]·[웹앱] 노출 판단용, CohortSection·ArenaSeasonGroups 로 전달)를 주고 `onReorder`·`onAssignTrainers` 는 주지 않는다. 회귀=tests/components/trainer-roster-shared-layout.test.ts. |
| **SeasonStartInput** | (아레나) **시즌 개강일 입력** — `/admin/cohorts` 의 아레나 시즌 행(label "A{n}")에만 노출(AR-2b). Props: `label`, `initialISO`, `disabled?`. `type="date"` + 변경 시 [저장] → POST `/api/admin/set-season-start` → cohorts **J열 seasonStartISO**. 이 값이 **전광판 시즌 판정 정본** — 비면 전광판이 시즌 번호를 표시하지 않고 집계 스코프도 미적용(데이터 안 감춤), 날짜를 넣으면 그 날부터 해당 시즌 전환. 참가자별 registry K 는 템플릿 O1 스탬프라 출처 불신으로 판정에서 배제. |
| **ArenaSeasonGroups** | 아레나 카테고리 안을 **시즌 collapsible** 로 묶는 표시 컴포넌트(AR-1). Props: `groups: [string,Trainee[]][]` + CohortSection 콜백 일체(ArenaSeasonHandlers). 헤더 = `시즌N · M명 · K개 기수 · 개강~종강 · D-N`, 펼치면 기존 CohortSection 카드 그대로. 그룹핑은 순수함수 `groupArenaBySeason`(components/auth/arena-season.ts — 시즌 파싱은 `arenaCohortLabelParts`(lib/service/cohort-token) **재사용**, 신규 파서 금지). A{n+1} 기수 등장 시 시즌 그룹 **자동** 생성(데이터 파생). 기간·D-day 는 시즌 소속 trainee 의 courseStart(최소)~graduation(최대)에서 파생 — 날짜 하드코딩 금지. 시즌 파싱 실패분은 orphans 로 그대로 노출(유실 방지). PersistentDetails key=`arena-season:{n}`, 기본 접힘(2026-11-03). PC 에선 시즌 박스 3열(펼친 시즌은 한 줄 전체)·안의 기수는 COHORT_GRID 3열, 검색 중(`searching`) 펼침. 회귀=tests/service/arena-season-group.test.ts. |
| **AdminUserPickerSections** | AdminUserPicker 의 CohortSection + ReservedSection + PendingTraineesSection + TraineePrepForm + parseAssigned/fmtDateYY/cohortProgress/groupByTeam 유틸 분리 (500줄 cap). Trainee/Trainer 타입 re-export. CohortSection 내부 CohortBody (팀별 그룹화 — 미배정 카드 먼저, 그 다음 팀 박스). **2026-11-03**: CohortSection `collapsed?`(기본 false) — true 면 처음 들어올 때 기수 박스 접힘(수강생관리 일반·보관·아레나 기수). 안의 팀 박스는 늘 펼침으로 시작(2026-11-03 — 기수를 열면 서울·부산이 바로 보임, 사용자가 접은 팀은 기억). 트레이너 화면은 펼침 유지. `forceOpen?` — 검색 중 기수·팀 박스 펼침(기억은 그대로). `COHORT_GRID` export — 수강생관리 기수 박스 배치: PC(1024px+) 3열 고정(동시에 도는 3기수 나란히, 2026-11-03). 펼쳐도 자기 칸에서 아래로만 길어져 3열 유지. 지나간 기수는 자동으로 숨기지 않고 기수 관리에서 수동 보관. |
| **TraineeCard** | /admin/users + /trainer 공통 수강생 **줄**(2026-10-26 상자 다이어트: 카드 상자 → 줄 + 아래 구분선, 한 사람 2줄 — 1줄 이름·누적 진도, 2줄 담당(글자 버튼)·「팀 변경/팀 정하기」(눌러야 입력칸), 액션은 오른쪽 두 줄 가운데. 폰(<768)은 「N주 누적」 칩과 예정/완료/계약 글자를 숨김. CohortSection 의 팀 묶음은 상자 대신 제목 줄 + 아래 선). Props: `u` (Trainee, optional `stats`), `archived`, `viewOnly`, `busy`, `nameByEmail`, `linkedBySheet?`, `onPick`, `onReserve`, `onSetTeam`, `trainerEmailLc?`. **유보** = admin only(`!viewOnly`), **시트/웹앱** = admin(`!viewOnly`). **트레이너 뷰**(`viewOnly` + `trainerEmailLc` + 본인 담당): 녹색 시트 대신 중립 outlined [주간목표] (`/weekly-goals?student=<encoded>&returnTo=%2Ftrainer`, spreadsheetId 무관, impersonation 미사용) + [웹앱 →] 유지, 미배정은 액션 없음. 인라인 팀명 input (Enter/blur 자동 저장). **Row 1.5** (2026-05-16): `u.stats` 가 있으면 `📅 예정 X · ✓ 완료 Y · 💼 계약 Z` 표시 (시트 01 영업관리!E4/E5/E6 8주 누적 — /schedule funnel 과 동일 SSOT). 500줄 cap 회피로 별도 파일. **2026-11-03 퇴출 트레이너**: 담당 표시는 `activeTrainers`(활성 풀)에 있는 트레이너만 — 퇴출·관리부서 전환은 숨김. 담당을 바꿔 저장할 때 그 수강생의 퇴출 잔재도 함께 뺀다(일괄 재작성 없음). 풀이 비어 있으면 거르지 않음. 회귀=tests/components/trainee-card-retired-trainer.test.ts. |
| **TraineePrepBulkForm** | 일괄 사전 등록 폼. `parsePrepText` 가 `세일즈PT_ N기 이름 수강생 경영일지` 헤더 + URL 페어 또는 TSV 라인 → `PrepItem[]` 파싱. POST /api/admin/bulk-add-trainee-prep. 500줄 cap 회피로 별도 파일. |
| **TrainerCohortView** | 트레이너 메인 (수강생 관리의 read-only 권한축소판, 2026-05-15 개편). Props: `sessionEmail`, `trainerName`, `trainees: Trainee[]`, `activeTrainers: Trainer[]`, `canBackToAdmin`, `archivedCohorts?`. AdminUserPickerSections 의 `CohortSection` 을 `viewOnly + trainerEmailLc` 모드로 재사용 → 기수박스>팀박스>TraineeCard 계층 그대로. 기본 내 담당만 표시하되 본인 담당 trainee 만 [주간목표]/[웹앱] 버튼 노출. 핸들·유보·팀 입력·동기화 UI 미포함. **2026-05-16**: "내 수강생만 보기" 토글 (기본 false=전체, true=본인 담당만 필터). **2026-09-14(수리3)**: "마스터 시트 열기" 외부 링크 카드와 `masterSheetUrl` prop 제거. **trainer-weekly-entry**: 토글 기본 true(내 담당), 라벨 `전체 수강생 보기`/`내 수강생만 보기`, 담당 0명은 자동 전환 없이 안내. `/trainer` 상단 주간 목표 링크·초대 렌더 제거 (초대는 admin 화면 유지, `/trainer/weekly-goals` 라우트 유지). **2026-11-06**: `openActive` prop — 트레이너관리 「활성 수강생 조회」 권한이면 담당 아닌 활성 기수 수강생(아레나·테스트·보관 기수, 관리자·트레이너 본인 페이지 제외)에게도 [주간목표]/[웹앱] 노출(`TrainerOpenContext`, 실제 열기는 서버 `canImpersonate` 가 매번 확인). **2026-11-12(trainer-roster-new-layout)**: 배치를 `/admin/users` 와 같게 — 활성 기수는 `CohortCategoryBoxes`(수강생/아레나/테스트 상자 > 접힌 기수 칩 PC 3열 > 아레나는 시즌 묶음), 보관 기수는 `COHORT_GRID` + `collapsed`. 예전의 기수별 전폭 상자·「아레나 시즌N」 보라 상자는 제거. 폭은 `PageContainer width="xwide"`. 늘 `viewOnly`(끌 수 없음)이고 `onReorder`·`onAssignTrainers` 미전달 → 끌어 정렬·팀 변경·담당 변경 없음, 등록·승인·유보·일괄 도구는 이 컴포넌트에 없다. 제목·토글·검색·데이터·API(`/api/admin/switch` 하나)는 그대로. **2026-11-12(senior-trainer-open-all)**: `openArena`·`openArchived` prop 추가 — 버튼 판단을 `trainer-open.ts` `trainerCanOpen`(서버 분류 순서 보관 → 아레나 → 활성)으로. 수석(senior)은 세 권한 모두라 아레나·보관 기수 수강생 카드에도 [주간목표]/[웹앱]. 일반·견습은 활성만. 값은 `trainerReadGrants`(등급 기본값 ∩ 권한부여). |
| **TrainerMgmtPanel** | Admin 전용 트레이너 관리 패널 (`/admin/trainers`). Props: `sessionEmail`, `pendingTrainers`, `activeTrainers`, `managementStaff`, `trainees`, `viewOnly?`, `accessSlot?`, `inviteSlot?`. **페이지의 단일 루트이며 sticky 헤더를 소유한다** — 헤더는 페이지 최상단 하나뿐이고 모든 섹션이 그 아래 같은 셸 폭(`max-w-3xl pc:max-w-5xl px-6`)에 들어간다. 폭 선언은 여기 한 곳뿐. **6 섹션 순서(2026-09-14 belie 지정)**: ①담당부여(SectionAssign) ②권한부여(`accessSlot`) ③요청관리(SectionPending) ④초대관리(`inviteSlot`) ⑤수강생 명단 ⑥관리부서 명단. 회귀=tests/structural/admin-page-shell.test.ts. **2026-11-16(admin-phase1, belie 승인)**: ⑤ 수강생 명단은 수강생 관리와 겹쳐 «수강생 관리로 가기» 링크(`data-roster-link`, `.surface-panel`)로 대신한다. ① 담당부여는 «한 트레이너에게 여러 수강생 일괄 배정(기수·전체)»·트레이너 정렬·관리부서 이동·내보내기가 수강생 관리에 없어 그대로 둔다. 담당 배정의 주 화면은 수강생 관리. |
| **TrainerMgmtSections** | TrainerMgmtPanel 의 SectionPending / SectionAssign + parseAssigned, groupByCohort, PanelUser 유틸. SectionManagement 는 TrainerMgmtManagement 에서 re-export. SectionTraineeList(수강생 명단확인)는 2026-11-16 admin-phase1 에서 제거 — 수강생 관리로 가는 링크로 대체. |
| **TrainerMgmtManagement** | 관리부서 명단 섹션 (`/admin/trainers` 하단). Props: `staff`, `busy`, `onMoveToTrainer`, `onRemove`. 파일 크기 가드. |
| **LogoutButton** | NextAuth 5 `signOut()` 즉시 호출 클라이언트 버튼 (form POST 우회). Props: `className?`, `label?`. 서버 컴포넌트 페이지(/admin 등)에서 import. |
| **PendingApprovalScreen** | 승인 대기 안내 화면 (트레이너·수강생 공용). Props: `subtitle?` (역할별 안내 한 줄), `title?`·`icon?`(기본 승인 대기 — 보관한 조직원은 「⏸ 접속이 멈춘 계정이에요」, ADR-0046). 사용처: `app/page.tsx` (pending trainee · 보관한 조직원 — 다른 화면으로 들어와도 모두 여기로 온다, 2026-12-26), `app/trainer/page.tsx` (pending trainer), `app/(app)/layout.tsx` (직접 URL 진입 차단). 로그아웃 버튼만 노출. |
| **MigrateCacheButton** | registry I~L 캐시 컬럼 (cohort_label/name_label/course_start_iso/graduation_iso) 일괄 backfill 헤더 버튼 (`/admin/users` 우측 상단). [🔄 동기화] → confirm → POST /api/admin/migrate-registry-cache. props 없음. 빈 캐시 row 만 시트 read → I~L stamp (멱등). PR B-3 (2026-05-13) 추가 — PR B-1 이전 row 일괄 backfill + B-2 시트 read 실패 row retry 용. **2026-11-16(admin-phase1)**: 자리를 `/admin/settings` 설정 > 진단으로 옮김(동작·API 그대로). |
| **BulkReserveButton** | 다수 trainee 일괄 유보 처리 헤더 버튼 (`/admin/users` 우측 상단, 2026-05-17 [A5]). [✋ 유보 처리] → 모달 (활성 trainee 체크박스 리스트) → 선택 → 확정 → 각 email 에 POST /api/admin/set-trainee-reserved 순차 호출. Props: `trainees: {email, name, cohort}[]`, `onDone`. 카드별 유보 버튼 제거 → 헤더 통합. 2026-11-12: 모달은 AppDialog(size md) — Esc·✕·취소·바깥 누르기 = 닫기(처리 중엔 안 닫힘). **2026-11-16(admin-phase1)**: `ADMIN_FEATURES.reserve` 가 켜진 곳에서만 그린다(기본 꺼짐, 서버 라우트는 그대로). |
| **SortableTraineeBox** | 박스(같은 cohort+team) 내 TraineeCard 들을 dnd-kit 로 묶는 어댑터. PR C-1 (2026-05-13). PR C-2 에서 generic SortableList 사용으로 리팩터 — TraineeCard 전용 props 매핑만 담당 (~40줄). Props: `members`, `onReorder?(emails)`, 그 외 BoxCommonProps. |
| **SortableList** | Generic dnd-kit wrapper (render prop). PR C-2 (2026-05-13). Props: `items: T[]`, `getId: (t) => string`, `onReorder?(ids)`, `renderItem: (t, drag) => ReactNode`, `disabled?`. DndContext + SortableContext + 3 Sensors (Pointer 5px, Touch 200ms, Keyboard). 사용처: SortableTraineeBox (/admin/users), SectionAssign (/admin/trainers). disabled / onReorder 없음 → plain 렌더 (dnd 비활성). 정렬 전략 `rectSortingStrategy` + `CSS.Translate` (2026-11-03 — 여러 열 격자에서도 드래그, 세로 목록은 그대로). |
| **TrainerAssignCard** | /admin/trainers SectionAssign 의 단일 트레이너 카드. 카드 헤더(이름·email·담당 N명) + [관리부서]·[퇴출] 버튼. 펼침: 기수별 수강생 다중 체크박스 (optimistic toggle) + 기수/전체 일괄. PR C-2 에서 TrainerMgmtSections.tsx 에서 분리(500줄 cap) + dragRef/dragStyle/dragAttributes/dragListeners/isDragging optional props 추가 → 좌측 [⋮⋮] 핸들 노출 시 SortableList 가 reorder. |
| **UnifiedPrepCard** | 신규 수강생 사전 등록 (단일/일괄 paste 모드 토글 통합 카드). Props: `busy`, `onSubmitSingle`, `onSubmitBulk`. 기존 BulkPrepForm + TraineePrepForm 두 카드 통합 (2026-05-13). 내부 SingleForm / BulkForm 모드 전환. parsePrepText 는 TraineePrepBulkForm 에서 import. **2026-11-06**: 세 번째 탭 「이메일 연결」(`LinkForm`) — 사전등록 줄(기수·이름)에 로그인 이메일을 바로 연결(POST /api/admin/link-prep-email, 본인 /claim 과 같은 claimRegistry). 결과·막힌 이유를 카드 안 한 줄로, 성공 시 목록 새로고침. |
| **IdentityGuard** | (app) 셸 전역. Props 없음. `/api/whoami`(세션+쿠키만 읽는 초경량 라우트)를 마운트·창 포커스·30초 주기로 확인해, **탭이 열릴 때의 사람**과 지문이 달라지면 전체 화면 `<dialog>.showModal()` 오버레이(`z-[20000]` + 브라우저 최상단 층 — 열린 저장 창·SheetDialog 위, Esc 로 안 닫힘)로 조작을 막고, 초점을 [새로고침] 버튼으로 옮겨 Tab 으로 뒤쪽 입력칸에 돌아가지 못하게 한다. 또 같은 사이트 /api 쓰기 요청마다 탭이 처음 본 지문을 `x-salespt-tab-identity` 머리말로 실어, 서버가 지금 신원과 다르면 저장을 거부한다(30초 확인 사이 공백 차단). 대리접속 신원(`salespt_as`)이 httpOnly 쿠키(브라우저 공용)인데 전환은 새 탭을 여는 방식이라, A 학생 탭이 열린 채 B 를 열면 A 탭도 B 로 동작하고 **저장이 B 기록에 써진다**(2026-09-01 belie 신고). 자동 새로고침은 하지 않는다(입력 유실 방지) — 사람이 버튼을 누른다. 지문을 못 받으면 아무것도 막지 않는다(오탐 금지). |
| **ImpersonationBanner** | Admin 페이지 상단 impersonation 상태 표시 + 해제 버튼. Props: `impersonating: string`. 클릭 → POST /api/admin/switch `{email:null}` → router.refresh. |
| **WebviewWarning** | 카카오톡·네이버·인스타·페북 등 in-app 웹뷰 감지 시 풀스크린 오버레이 노출. Props 없음. KakaoTalk 안드로이드는 `kakaotalk://web/openExternal?url=` scheme 으로 외부 Chrome 점프, 그 외는 단계 안내 + URL 복사. Google OAuth가 webview UA를 차단(disallowed_useragent)하는 문제 우회. |
| **CohortMgmtPanel** | Admin 전용 기수 관리 (`/admin/cohorts`). Props: `sessionEmail`, `cohorts: {label, status, note, traineeCount, type?}[]`, `viewOnly?`, `pendingCreateCount?`. 활성/보관 두 섹션 + 토글 버튼. 헤더에 CohortCreateModal·OrgCreateModal·ArenaCreateModal·CohortPendingRetryButton(admin only). 표시 라벨: 아레나 "A1회" / 일반 "8기" / 상시형 조직 "한빛영업 · 조직"(ADR-0044, 관리부서 보기 전용 화면에는 조직이 안 보임). POST /api/admin/set-cohort-status. **2026-11-16(admin-phase1)**: 활성 기수의 「보관 처리」는 `ADMIN_FEATURES.cohortArchive` 가 켜진 곳에서만(기본 꺼짐). 「보관한 기수」 구역과 「활성화」는 보관한 기수가 하나라도 있으면 늘 보이고, 스위치가 꺼져 있고 보관한 기수가 없으면 구역을 그리지 않는다. 회귀=tests/components/admin-feature-flags.test.ts. |
| **CohortPendingRetryButton** | Admin 전용 "기수 생성 대기 재시도" (`/admin/cohorts` 헤더, R3-5 phase-2b). Props: `pendingCount: number`. Drive 복제 실패로 pending 큐에 쌓인 멤버를 `POST /api/admin/retry-cohort-creates` 로 완주(복제→prep→roster→O1/O2, 멱등). pendingCount 0 이면 숨김. 결과=완료/대기/남음 표시. |
| **CohortCreateModal** | Admin 전용 "기수/참가자 추가" 모달 (`/admin/cohorts` 헤더). Props 없음. 기수 토큰(8/a1) + 모드(생성=템플릿복제 / 연동=기존시트) 토글 + (생성) 템플릿/루트폴더/(아레나)명단 시트 ID + **수강시작일(선택, date)** + 참가자 줄단위 입력 → POST /api/admin/create-cohort-members → 생성/건너뜀/**대기(pending)**/실패 리포트. 수강시작일 넣으면 새 시트 O1/O2 자동 세팅(R3-5). parseCohortToken 으로 클라이언트 토큰 미리보기. **날짜 안전장치(사고 2회 후)**: ① 제출 시 `resolveCourseStartInput` 로 state→input DOM value **ref 폴백**(자동화가 값을 직접 넣어 onChange 가 안 떠도 전송) ② create+날짜 빈값이면 **앰버 확인 1회** 후 재클릭해야 진행 ③ 응답 `dates[]` 를 초록(기록: O1→O2)/앰버(미기록 + 시트 실측 O1·O2·B3) 블록으로 표시. 2026-11-12: AppDialog(size lg) — Esc·✕·닫기, 적은 칸이 있고 결과 전이면 한 번 묻는다, 바깥 누르기로 안 닫힘. |
| **OrgCreateModal** | 마스터 관리자 전용 「새 조직 만들기」 모달 (`/admin/cohorts` 헤더, ADR-0044). Props 없음. 조직 이름(2~20자, 입력 중 검사) + 명단(한 줄에 「이름 부서」, 부서 비워도 됨) → POST /api/admin/create-org-members → 등록/건너뜀/실패, 조직 폴더 링크·새로 만든 폴더, 「조직 관리에서 연결 링크 만들기 →」(`/admin/org?org=…`, ADR-0046 — 이름으로 연결하는 안내는 없앴다). 시트 없음(DB 명단 + 운영폴더 › 조직 › 부서 › 이름 › 01 피드백업체). 같은 조직 이름으로 다시 실행 = 조직원 추가. 버튼 emerald(조직 카테고리 색). AppDialog(size lg) — CohortCreateModal 과 같은 닫기 규칙. |
| **OrgManageView** | 조직 관리 화면 본문(ADR-0046) — 조직 관리자 `/org`, 마스터 관리자 `/admin/org?org=라벨`. Props: `org?`(마스터가 고른 조직 라벨, 조직 관리자는 비움), `pick?`·`onPick?`(OrgHome 이 「현황」과 기간을 함께 쓸 때, 없으면 자기 상태), `tabs?`(머리줄 오른쪽 탭). 머리줄 아래 본문은 `max-w-2xl`(넓은 쪽 화면 안에서도 같은 폭). `useOrgManage(org, pick)`. 맨 위 조직 이름(크게) + 「조직 · N명 · 연결 N명…」 줄, 그 아래 기간(`OrgPeriodSelect`) · 「관리자」 묶음(관리만 하는 관리자, 「담당 N명」) · 부서별 사람 줄(이름·연결 표시·담당 관리자·미팅예정/완료/계약 숫자, 보관한 사람은 접힌 묶음) · 「부서 추가/이름 바꾸기」 · 「사람 추가」 · 최근 변경. 줄을 누르면 `OrgMemberDialog`. 「기록 보기」는 `openOrgMemberView`(새 탭, 보기 전용). 「연결 링크」 단추는 관리자 줄이면 마스터에게만. |
| **OrgPeriodSelect** | 조직 숫자 기간 고르기(ADR-0046) — 조직 관리 화면과 조직원 대시보드 「성과」 줄. Props: `view`(`orgStartISO`·`quarterNo`·`currentQuarterNo`·`periodFrom`·`periodTo`), `onPick(OrgPeriodPick)`, `loading?`. ‹ › 화살표 막대(캘린더 달 이동과 같은 꼴, 가운데 「N분기 · 이번」 + m/d ~ m/d, 1분기에서 ‹·이번 분기에서 › 꺼짐) + 「기간 직접 정하기」 → 시작일·종료일(`DateInputCustom`) 칸과 「분기로 보기」(이번 분기로), 순서가 틀리면 빨간 한 줄. 폰 전체 폭, PC 20rem. |
| **OrgMemberDialog** | 조직 관리의 한 사람 창(AppDialog). Props: `org`, `view`, `member`, `onClose`, `onDone(msg)`. 부서 옮기기 · 담당 관리자 · (마스터만) 관리자 지정/관리만 · 연결 링크 만들기(이미 연결된 사람은 「다른 구글 계정으로 바꾸기」, 만든 링크와 보낼 글 복사) · 기록 보기 · 보관/되돌림. 자기 자신 줄은 연결 링크·보관 없음, 조직 관리자가 연 관리자 줄도 연결 링크·보관 없음. 드라이브를 못 옮기면 서버 경고 글을 그대로 보인다. |
| **OrgDeptDialogs** | 조직 관리의 부서 창 — `OrgDeptPicker`(부서 고르기/새 부서 칸) · `OrgAddDialog` 「사람 추가」(이름 + 부서 고르기/새 부서, 추가하면 연결 링크·보낼 글) · `OrgRenameDeptDialog` 「부서 이름 바꾸기」(같은 이름이 있으면 막음). 빈 부서는 따로 만들지 않는다(사람이 없으면 사라진다). |
| **OrgViewOnlyBanner** | 조직 관리자가 조직원 기록을 볼 때 (app) 셸 맨 위 띠(ADR-0046). 셸 밖 화면인 주간 목표(`app/weekly-goals/page.tsx`)에도 단다(2026-12-26). Props: `name`. 「{이름} 님 기록 · 보기 전용」 + ‹ 「N / M」 ›(앞·뒤 사람, `useOrgViewPeople` — 내 담당 먼저 가나다) + 「사람 바꾸기」(이름 찾기 창, 지금 보는 사람은 「보는 중」) + 「닫기」(POST /api/org/view `{key:null}` → 창 닫기, 안 닫히면 /org). 사람을 바꾸면 `switchOrgView` 가 POST 후 보던 화면을 다시 읽는다. 폰은 글 한 줄 + 단추 한 줄, 768px 부터 한 줄. 볼 사람이 1명이면 화살표·사람 바꾸기 없음. 이 쿠키가 있는 동안 미들웨어가 /api 쓰기 요청을 403 `view_only` 로 막는다. |
| **OrgHome** | 조직 관리 화면 틀(ADR-0046, 2026-12-20) — `/org`(PageContainer wide)·`/admin/org`(`max-w-2xl pc:max-w-6xl`). Props: `org?`. 머리줄 오른쪽 탭 「현황」·「사람 관리」(`nav aria-label="조직 관리 화면"`, `aria-current`) — 기본 현황. 두 탭이 기간(`OrgPeriodPick`)을 함께 쓴다. 현황 = `OrgDashboard`, 사람 관리 = `OrgManageView`. |
| **OrgDashboard** | 조직 관리자 대시보드(「현황」 탭, `components/org/dashboard/`). Props: `org`, `pick`, `onPick`, `tabs`, `onManage`. `useOrgDashboard(org, pick)`. 머리줄(조직 이름 크게 + 「조직 · N명 · 연결 N명 · 관리만 · 보관」) → 기간(`OrgPeriodSelect`) · 보는 범위 칩(`role="group" aria-label="보는 범위"`, `aria-pressed` — 조직 전체 · 내 담당(있을 때) · 부서마다 · 부서 없음) · 「화면 순서」 → PC 왼쪽 `OrgDashRail` + 구역들(폰은 맨 위 `OrgDashStrip`). 구역 = 조직 성과(`OrgDashFunnelSection`) · 챙길 사람(`OrgDashCare`) · 사람별(`OrgDashPeopleSection`) · 이번 주 미팅(`OrgDashWeek`) · 주별 추이(`OrgDashTrend`) · 채널별(`OrgDashChannels`) · 부서별(`OrgDashDepts`, 이름 있는 부서가 없으면 숨김). 주별 추이·채널별이 이어 오면 1280px 부터 나란히. 사람을 누르면 연결한 사람만 `openOrgMemberView`(새 탭 보기 전용), 본인은 /dashboard. 조직원이 없으면 「사람 관리에서 인원 추가」 단추. 기간을 바꾸는 동안 앞 숫자를 흐리게 둔다(`aria-busy`). 구역 공용 조각은 `components/org/dashboard/parts.tsx`(Section 카드·Avatar 머리글자·Chevron·PersonTags 「나」/「내 담당」·canOpen·FOCUS 고리). |
| **OrgDashFunnel** | `OrgDashFunnel.tsx`(기본 내보내기 `OrgDashFunnelSection`). 「조직 성과」 — 숫자 뒤 배경 퍼널. PC = SVG 사다리꼴(제곱근 비율, blue-100/200/300 → 계약 green-200) 위 5칸 숫자(DB 유입·컨택·미팅 예정·미팅 완료·계약) + 아래 전환율(「DB의 / 컨택의 / 예정의 / 미팅의 N%」, 밑이 0이면 —) + 오른쪽 green-50 매출 칸(매출 · 1인당). 폰 = 가운데 정렬 띠 + 오른쪽 전환율 줄 + 매출 칸. 오른쪽 위 글 = 「N주차까지」(지난 기간은 m/d ~ m/d). |
| **OrgDashCare / OrgDashPeopleSection** | `OrgDashPeople.tsx`. 챙길 사람 = 연결한 사람 중 7일 넘게 기록 없음·아직 기록 없음 · 결과 안 적은 미팅(지난 30일) · 기한 지난 할 일(지난 30일) — 기록 없음 먼저. 「마지막 기록」 = 기록을 마지막으로 저장한 날과 DB 목록에 적은 통화 날짜 중 늦은 날(2026-12-26 — 부재·재통화·단순거절·「부재 기록」만 적은 날도 기록한 날, 저절로 들어온 DB 는 안 셈). 카드 6장 뒤 「N명 더 보기」, 없으면 「지금은 없어요.」. 사람별 = PC 표(머리 눌러 정렬 `aria-sort`, 매출 막대 green-700, 이번 주 0·마지막 기록 7일 넘음은 빨강, 맨 아래 합계 줄), 폰 = 카드(정렬 `<select>`, DB·컨택·미팅 완료·계약 4칸 + 매출 막대) + 파란 합계 한 줄. 연결 전 사람은 눌리지 않는다. |
| **OrgDashWeek / OrgDashTrend / OrgDashChannels / OrgDashDepts** | `OrgDashCharts.tsx`. 이번 주 미팅 = PC 금~목 7칸(오늘 blue-50, 이름 4명까지 + 외 N명), 폰 = 날짜 줄 목록. 주별 추이 = 주마다 미팅 완료(blue-500)·계약(green-700) 막대 한 쌍, 이번 주 강조, 올 주는 빈 칸, 16주 넘으면 막대 위 숫자 숨기고 축 글을 솎는다. 채널별 = 채널 4색 점 + DB·계약·전환율(소수 1자리) + 합계. 부서별 = 인원·미팅 완료·계약·매출·1인당 매출 + 조직 전체 줄. |
| **OrgDashRail / OrgDashStrip** | `OrgDashRail.tsx`. PC 왼쪽 사람 목록(w-60) — 이름 찾기, 「내 담당 N」·「그 외 N」 묶음, 줄 = 머리글자 동그라미(기록이 늦으면 빨강) + 「부서 · 관리자 · 마지막 기록」, 맨 아래 「사람 추가 · 부서 이동」(사람 관리 탭으로). 폰 = 맨 위 가로로 넘기는 사람 칩(연결한 사람만). |
| **OrgDashOrderDialog** | 「내 화면 순서」 창(AppDialog md, 폰은 아래에서 올라옴). 구역마다 보이기 스위치(`role="switch"`) · 위로/아래로 단추 · PC 는 끌어 놓기(놓을 자리 파란 테두리). 「처음 순서로」(창 안에서만) · 취소 · 저장(blue-700, 이 기기 localStorage `org-dash-order:v1`). 모두 숨기면 본문에 「「화면 순서」에서 켜 주세요」. |
| **OrgJoinCard** | 연결 링크 화면(`/join`) 카드 모양 — 경영일지 로고 · 「{조직} {이름} 님 자리」 · 로그인 단추(`GoogleSignInButton`) 또는 「연결하기」·「다른 계정으로」 · 오류(쓴 링크·보관·이미 쓰인 계정, `break-keep`). Props: `state: OrgJoinState`(`invite` 조직·이름·로그인한 이메일 / `error` 이유), `busy?`, `onConnect`, `onSwitchAccount`. |
| **OrgJoinEntry** | `/join` 의 클라이언트 본체. 주소의 `#oi_…` 를 읽어 주소에서 지우고(이 탭의 sessionStorage `gy_org_invite` 에만 둠) POST /api/org/join `peek` → 로그인했으면 「연결하기」(`connect` → 관리만 하는 관리자는 /org, 나머지 /dashboard). 401 이면 다시 미리 보기, 410 이면 링크를 잊는다. 「다른 계정으로」 = 로그아웃 후 /join. |
| **ArenaCreateModal** | Admin 전용 "아레나 추가" 모달 (`/admin/cohorts` 헤더, ADR-0012). Props 없음. 시즌 번호 + (최초 1회) 템플릿/시트폴더/업체부모폴더 ID + 명단 줄단위 입력 → POST /api/admin/create-arena-members → 생성/건너뜀/실패 리포트. buildArenaSheetTitle/buildArenaCompanyFolderName 로 제목·폴더명 미리보기. 산출물: `세일즈PT_A{시즌}_0기 {이름}_대표님 경영일지` 시트 + `…_대표님 업체관리` 폴더. 2026-11-12: AppDialog(size lg) — CohortCreateModal 과 같은 닫기 규칙. |
| **ArenaCaptainToggle** | Admin "아레나 관리"(`/admin/arena`)에서 참가자를 기수 회장으로 지정/해제. Props: `email`, `cohort`(정규화 `A1-1`), `initialOn`. POST /api/admin/set-arena-captain { email, cohort, on } → registry R(captain_of) 토글. 미클레임(email 없음)은 "미클레임" 배지로 비활성. role 불변(회장도 플레이어). §6/ADR-0014. |
| **ArenaCohortBoard** | Admin "아레나 관리"(`/admin/arena`) 시즌(A{n}) 컨테이너 + 기수 박스 DnD 재정렬. Props: `seasons: ArenaSeason[]`({season, cohorts:[{key,label,members:[{email,name,nameLabel,captainOf}]}]}). 시즌별 박스 안에서 SortableList(dnd-kit)로 기수 박스 드래그 정렬 — 순서 저장 안 함(클라 order state 만, 새로고침 시 시즌·기수 asc 복귀). 멤버 행은 ArenaCaptainToggle·ArenaCarryoverButton 유지. arena-admin-dnd §P6. |
| **ScoreboardRefreshButton** | 전광판(`/admin/arena/scoreboard`) 수동 새로고침. Props 없음. GET /api/admin/scoreboard?refresh=1 (revalidateTag 30분 캐시 무효화) → router.refresh(). §6. |
| **AwardPodium** | 전광판 캡쳐 탭 지표별 시상대 (arena-scoreboard-v2). Props: `metric`(라벨), `unit`, `color: "blue"\|"purple"\|"teal"\|"amber"\|"rose"`, `entries: RankingEntry[]`. 1·2·3등 큰 카드(이름 공개·큰 숫자, 1등 중앙·강조) + 4~6등 리스트. 색만 지표별로 바꿔 재사용(미팅=blue·계약=purple·매출=teal·앱사용량=amber·공유왕=rose). |
| **CohortSummaryBoard** | 전광판 메인 종합요약 보드 (arena-scoreboard-v2, 1안). Props: `cohorts: {cohort,paidMembers,total:{생산,유입,컨택,미팅,계약}}[]`, `week`. 기수별 5지표 평균을 계약 평균 desc 순위로 정렬, 1위 강조. 캡쳐 친화 고정폭·큰 숫자. |
| **ScoreboardView** | 전광판 클라이언트 뷰 (arena-scoreboard-v2). Props: `data: {byCohort, rankings, seasonWeek, season}`. 상단 [관리자 대시보드]/[캡쳐 모드] 토글. 대시보드=기수 평균 표+5지표 개인 랭킹 표 밀도형. 캡쳐=탭(메인 종합/미팅/계약/매출/앱사용량/공유왕), 메인=CohortSummaryBoard·지표탭=AwardPodium, 공통 헤더 `"아레나 시즌N · M주차 · {지표}왕"` — **시즌 번호는 SSOT(`lib/service/arena-season-config`)가 준 `data.season` 만 사용, 하드코딩 금지**(AR-2b). 표기=`seasonDisplayLabel`(미상 0 이면 "아레나"), 주차 미상(0)이면 주차 칸 생략. 표·랭킹·공유왕 모수도 같은 SSOT(`isInSeason`)로 현재 시즌만 — 헤더/데이터 시즌 불일치 금지. **시즌 정본 = cohorts 탭 J열 `seasonStartISO`**(admin 입력, SeasonStartInput): 개강일이 오늘(KST) 이하인 활성 아레나 시즌 중 최대. 더 높은 시즌의 개강일이 **미입력**이면 옛 시즌으로 고정하지 않고 0 → 라벨 "아레나" + 스코프 미적용(새 시즌 참가자를 숨기지 않음). 참가자별 registry K 는 템플릿 O1 스탬프라 판정에서 배제. 탭 전환=hydration 후 useState(스트리밍 중 display:none 아님). |
| **CompanyInfoEditor** | 헤더 「편집」 왼쪽에 「문서로 자동입력」(`CompanyDocAutofillButton`, 2026-09-28 — 체크한 칸만 같은 set 경로로 반영). **2026-12-21 업체 드라이브 폴더(ADR-0047, 목업 `docs/design/mockups/company-drive-folder.html`)**: 「TXT 생성」 오른쪽 「폴더생성」(`components/company-info/CompanyDriveButton`, `data-payment-ci-action="drive"`, 업체명 있을 때만) — 누르면 `POST /api/company-drive` 로 내 「01 피드백업체」 안 업체명 폴더 보장 + `업체정보_업체명.txt` 덮어쓰기, 이 기기에 폴더 주소를 기억해 다음부터 초록 「폴더 열기」(`data-drive-ready`, 누르는 순간 새 탭을 열고 TXT 갱신 뒤 폴더로). 폰 짧은 글자 「폴더」. 결과 문구는 본문 맨 위 `role=status`(TXT 문구와 같은 줄, 결과가 오면 본문을 연다). 「문서로 자동입력」 창은 `companyName` 이 있으면 「읽은 서류를 드라이브 업체 폴더에도 저장」 체크칸(기본 꺼짐, localStorage `company-doc-to-drive`) — 켜면 사진·PDF 원본을 파일마다 `POST /api/company-drive/file`, 줄마다 「드라이브 저장중.. / 저장됨 / 저장 실패 · 다시」. 체크칸·업로드·줄 상태는 `components/company-doc/doc-drive.tsx`(`useDocDrive`·`DocDriveToggle`·`DocDriveStatus`), 결과 한 줄은 `CompanyDriveButton` 의 `ResultLine`. 미팅 업체정보(04 T~AN + AQ~AS + AU~CD, 59필드) 드롭다운+팝업 편집 — 필드 정의는 `components/company-info-defs.ts`(대표자_ITEMS·기업정보_ITEMS·재무_ITEMS = EditorItem 목록: field·bizType·ownership·row·pair·hidden·money·ratio·sales, `salesDefs(baseYear)`·`companyInfoFieldList(baseYear)`), 항목 그리기는 `components/company-info/CompanyInfoItem`(→ CompanyInfoField·CompanyInfoChoiceFields·CompanyInfoFinanceFields·CompanyInfoSalesFields). **2026-09-28 company-finance-won-grid**: [재무] 금액 = 백만원(칸 옆 "백만원"·"약 2.5억"·옛 자유 글 안내+「백만원으로 바꾸기」), 연도별 매출 = 상반기·하반기·합계 표(반기별 매출 묶음 삭제), Y 줄 연도 = 저장 가능한 매출 기준 연도, 부채비율·이자보상배율·당기순이익률 자동(읽기 전용). [기업정보] 업종 줄을 등록번호 뒤·4대보험 직원을 소유여부 뒤로, [대표자] 생년월일 칸 삭제(값 유지) + 이름·주민등록번호 / 신용점수·연락처 한 줄(375px 에서도, 입력칸 아래 정렬). 저장 경로 `apply()` = `deriveCompanyInfo`(lib/service/company-finance.ts — 합계·증가율·비율·기준 연도·주민등록번호 앞자리, 덮이는 옛 합계는 기타메모로), TXT 내보내기 = `companyInfoForExport`. **2026-09-28 재구성(company-info-restructure)**: 섹션 순서 [대표자] → [기업정보](옛 [업체], 커스텀 저장 키 "업체" 유지) → [재무], 2xl 좌우 2단 = [대표자]\|[기업정보]. 사업자구분·과세유형 한 칸 조합 select, 법인등록번호는 법인일 때만(이미 값이 있으면 늘 보임), 소유여부·대표소유여부 자가/임차 select + 임차 한 줄(보증금 원·월세 원·면적 ㎡), 업종·업태·주생산품목 한 줄, 매출·기대출(사업자)은 [재무]. 저장 경로 `apply()` 가 매출증가율 3칸을 연도 매출에서 다시 계산(PR-7 부터 `deriveCompanyInfo` — lib/service/company-finance.ts) — 직접 입력·문서 자동입력 공통, TXT 내보내기도 계산값 포함. 2026-09-28 확장2: [업체]·[대표자]에 새 칸 + 두 그룹 아래 전폭 **[재무]** 섹션(같은 카드·그리드, 사용자 필드 추가 없음, `role=group`), 주민등록번호 앞자리는 입력 중 6자리 초과분 즉시 절단·blur 에 `NNNNNN-` 마무리. 혼합 그리드(2026-06-11 §3-2 확정: 기본 1열 → sm 2열 short=span1/long=span2 → 2xl [업체]\|[대표자] 좌우 2단, 모달 2xl:max-w-3xl). placeholder 확정 문구, 기대출 2필드 textarea 자동높이(
 저장). Props: `value?: CompanyInfo`, `onSave(ci)`, `busy?`, `txtCompanyName?`(있으면 [📄 업체정보생성] — POST /api/company-info/export 로 O 폴더 TXT 1본 덮어쓰기 + 성공/실패 메시지·파일 링크, §3-3/ADR-0016). [업체]12+[대표자]8+커스텀(필드추가+). 사용처: schedule BoardMeetingPop(일정·계약 미팅 창)·contact SavedItem+NewItem(미팅예약+1 신규 슬롯 — 예약비고 자리 교체, 등록 시 04 포함)·payment(CompanyInfoContractSection 경유). consultation-log §3. |
| **CompanyDocAutofillButton** | `components/company-doc/CompanyDocAutofillButton.tsx` — CompanyInfoEditor 헤더(「편집」 왼쪽)의 「문서로 자동입력」 버튼(`aria-haspopup=dialog`, 편집 버튼과 같은 회색 테두리 xs). Props: `current: CompanyInfo`, `onApply(patch)`. 누르면 `CompanyDocAutofillDialog` 를 React.lazy 로 내려받아 연다 — 업체정보를 열기만 하면 OCR 코드는 받지 않는다. 편집기는 onApply 를 기존 `apply()`(자동저장 update / 임베드 stage)에 연결 — 새 저장 경로 없음. company-doc-autofill 2026-09-28. **2026-11-01 msc-document-upload-port**: 적용 뒤 바닥 알림(`role=status`, body portal, 진회색 `bg-slate-900`) "문서로 N칸 채웠어요 (노란 칸)" + 「되돌리기」(이번 묶음 중 아직 문서 값 그대로인 칸만 이전 값으로, `lib/document-ocr/undo.ts`) + ✕(알림만 닫음). 문서로 채운 칸은 손대기 전까지 `amber-50`(#fffbeb) 바탕. |
| **CompanyDocAutofillDialog** | `components/company-doc/CompanyDocAutofillDialog.tsx` — 「문서로 자동입력」 팝업(포털 `usePortalTarget()` — 보통 body, DB정보·AppDialog 안에서 열면 그 dialog 안(2026-11-12), `fixed inset-0 z-50`, `max-w-2xl`, 375px 1열). Props: `current`, `onApply(patch)`, `onClose`. 머리말 "파일은 이 기기 안에서만 읽고 저장하지 않아요." · 점선 끌어놓기 칸 + [파일 고르기](JPG/PNG/WebP/PDF, 15MB, PDF 글자층 10쪽·스캔 6쪽, 여러 개) · 파일 행 = 이름 + 문서 종류 고르기 상자(자동 판별, 바꾸면 다시 해석) + 진행 막대(role=progressbar)/오류(role=alert)/모르는 문서 안내("어떤 서류인지 알아보지 못했어요…")/참고 정보(상호·금액 단위 등, 저장 안 함) · `CompanyDocDiffTable` · 바닥 "N개 선택" 「취소」「선택 항목 적용」(0개면 비활성). OCR 은 한 번에 한 파일, `@/lib/document-ocr/ocr-client` 를 읽는 순간 dynamic import, 닫으면 진행 중 OCR 취소. 파서(2026-09-28 company-doc-parsers): 사업자등록증·부가세 과세표준증명·재무제표·신분증·임대차계약서 5종 모두 `lib/document-ocr/registry.ts` PARSERS 등록 — "곧 지원돼요" 상태 없음. 신분증은 가린 원문(주민등록번호 `앞6-*******`·운전면허번호 통째 가림)으로 읽는다. 접근성: role=dialog·aria-modal·aria-labelledby/-describedby, 열리면 제목 포커스, Tab 순환, Esc 닫기, 닫히면 여는 버튼으로 포커스 복귀. **2026-11-01 msc-document-upload-port**: PDF 는 쪽별로 읽어 합본이면 서류마다 한 줄(이름 "파일.pdf (3~5쪽)", `lib/document-ocr/bundle.ts`), 스캔 PDF 는 최대 6쪽(120초 안, 못 다 읽으면 "N쪽 중 M쪽까지 읽었어요 — 나머지 쪽은 따로 올려 주세요"), 깨진 글자층 PDF 는 OCR 로. 사업자등록번호가 업체정보(없으면 서류 다수)와 다른 서류는 파일 줄에 "다른 회사 서류 같아요(사업자등록번호 …)" 경고 + 그 서류에서만 나온 칸 기본 체크 해제(`otherCompanyFiles`). |
| **CompanyDocDiffTable** | `components/company-doc/CompanyDocDiffTable.tsx` — 비교표 `table-fixed text-xs`: 항목 \| 지금 값 \| 문서에서 읽은 값 \| 정확도(높음 emerald·보통 amber·낮음 red 칩) \| 적용 체크(라벨=항목명). 행·기본 체크는 `lib/document-ocr/diff.ts` 가 정함(빈 칸만 체크, 지금 값 있으면 해제+"지금 값이 있어 기본으로 안 덮어요", 검증 실패 번호 해제, 빈 읽은 값은 행 없음). 충돌(문서마다 다른 값)은 값 칸이 amber 고르기 상자(`<값> (<파일명>)`), 기본은 정확도 높은 값. 경고는 ⚠ amber 줄. |
| **CompanyInfoField** | `components/company-info/CompanyInfoField.tsx` — 업체정보 편집기 한 칸(default) + `FieldLabel`(라벨 + (?) HintTooltip + sr-only 설명, 버튼은 label 밖, 선택 `tag` = 라벨 옆 회색 "(자동)" — 칸 이름엔 안 들어감) + `inputCls`·`readOnlyCls`·`hintIdOf`. Props: `def: FieldDef`, `value`, `onChange(k, v)`, `id`(패널·모달 구분 고유 id), `className`. 여러 줄 칸 = textarea 자동높이, 연락처통신사 = blur 에 formatPhone, 주민등록번호 = 입력 중 6자리 초과분 절단·blur `NNNNNN-`·자른/비운 이유 role=status(amber), placeholder 없음. **이메일(2026-11-10 company-info-email-v2)** = [대표자] 확장보기 연락처 줄 바로 아래 전폭 한 칸(기본보기 없음), blur 에 `tidyContactEmail`(공백·전각 ＠·mailto: 정리, 대소문자 유지), 모양이 아니면 막지 않고 포커스 밖에서 amber `EMAIL_SHAPE_MSG`(role=status), type=text + inputMode=email + autoComplete=off·autoCapitalize=none·spellCheck=false. company-info-restructure 2026-09-28 에 CompanyInfoEditor 에서 분리. 여러 줄 칸(기대출 개인·사업자 대출·기타메모 등 `multi`)은 내용 높이에 맞춰 자동으로 늘고 줄어든다(2026-11-17 `useAutoGrow` — 줄바꿈 없이 길게 적어 접힌 줄도 포함, 칸 너비가 바뀌면 다시 맞춤, 안쪽 스크롤 없음). 칸 아래 테두리 손잡이 `ResizeGrip`(`role=separator`, 높이 12px 가운데 짧은 회색 줄)을 위아래로 끌면 높이를 직접 정한다(최소 두 줄 `gripMinOf` ~ 800px, 그때는 칸 안 스크롤) · 두 번 누르면 최소 ↔ 최대(내용 전체, 자동 높이로 복귀) · 키보드 ↑↓ 20px·Enter. 정한 높이는 칸 종류마다 이 기기(브라우저 `localStorage` `ci-field-height:<칸>`)에 기억한다(2026-11-17 — 어느 업체·화면에서 열어도 같은 높이, 최대로 되돌리면 기억을 지우고 자동 높이, 서버 저장 없음). |
| **CompanyInfoChoiceFields** | `components/company-info/CompanyInfoChoiceFields.tsx` — 업체정보 선택형 칸 두 개(named export). **BizTypeField**: 사업자구분 · 과세유형 한 칸 select(선택 · 개인·일반과세 / 개인·간이과세 / 개인·면세 / 법인·일반과세 / 법인·면세) — 고르면 두 저장 키를 함께, 옛 값(과세유형 빈칸·목록 밖 글)은 disabled "지금 값" 선택지로 선택된 채 표시("개인 · 과세유형 선택"), 목록 밖 글은 바꿀 때 기업정보 기타메모로 옮김. **OwnershipField**(Props `spec: OwnershipSpec`·`draft`·`onPatch`·`idBase`·`className`): 소유여부 선택/자가/임차 select, 임차면(또는 임차 칸에 값이 있으면) `role=group aria-label="임차 조건"` 한 줄 `grid-cols-1 xs:grid-cols-3`(360px 미만 세로) — 보증금·월세(숫자만 친 값은 칸을 떠날 때(blur) 천 단위 쉼표 — 입력 중 커서 튐 방지, 옆에 "원")·면적(옆에 "㎡"), 단위가 이미 적힌 옛 값("1,000만")엔 단위 안 붙임. 옛 자유 글은 선택을 짐작 + 아래 `role=note` "이전에 적은 내용: … · 선택하면 기타메모로 옮겨 둬요" + 짐작한 선택이 있으면 「임차로 확정」(「자가로 확정」) 버튼(같은 값을 다시 고르면 change 가 안 나므로 — 누르면 선택값 저장 + 원문을 기타메모로). 기업정보(소유여부)·대표자(대표소유여부) 공용. company-info-restructure 2026-09-28. |
| **CompanyInfoSalesFields** | `components/company-info/CompanyInfoSalesFields.tsx` — 업체정보 [재무] 「연도별 매출」 표(company-finance-won-grid 2026-09-28). Props: `draft`, `onField`, `onPatch`, `idBase`, `today`(기준 연도가 비었을 때), `className`. 제목 줄 "연도별 매출 (?)" + "단위: 백만원", `role=group aria-label="연도별 매출"` **2026-10-09 피벗: 연도가 가로** — `table-fixed` 표(첫 열 `w-11` 줄 이름 연매출·상반기·하반기 + 연도 4열, 줄 높이 자동 맞춤 — 글자 크기를 키워도 "약 …" 줄이 안 잘림, 2026-10-09 보정), 연도 머리 `data-sales-row` 4개·칸 `data-sales-cell`(Y·Y-1·Y-2·Y-3; 머리 = 연도 토큰 + Y 는 네 자리 기준 연도 입력·(?) "기준 연도를 바꾸면 칸 이름만 바뀌어요. 값은 그대로예요.", 그 밖은 연도 숫자), 아래로 연매출(굵게)·상반기·하반기 칸. 칸 안 오른쪽에 옅은 "백만"(`MillionWonInput bare`, slate-300) + 제목 줄 "단위: 백만원"(slate-400). 연도별 안내(한쪽만·읽을 수 없음·이전 합계·옛 글)는 표 아래 `data-sales-note`. 2000~2100 밖이면 저장 안 하고 표 아래 `role=alert`, 칸 라벨은 sr-only "Y(2026) 상반기"·"매출 Y(2026)". 합계 = 반기 칸에 값이 있으면 읽기 전용 반기 합(bg-slate-50) + "자동 · 약 …", 한쪽만이면 줄 아래 "하반기가 비어 있어 상반기만 더했어요", 반기에 읽을 수 없는 글이면 amber 안내 + 합계 직접 입력, 둘 다 비면 합계 직접 입력, 반기 합과 다른 옛 합계는 "이전 합계 … — 반기 합과 달라 저장할 때 업체 기타메모로 옮겨 둬요"(#1068 자동입력의 백만 반올림·반기로 드러나는 6월/12월 표시는 같은 값). 기준 연도 칸은 sr-only 설명 연결, 틀린 연도 `role=alert` 는 Y 줄 바로 아래(칸에 다시 들어가면 거둠). 칸마다 옛 자유 글 안내(MoneyLegacyNote). 아래 매출증가율 `role=group aria-label="매출증가율"` `grid-cols-1 xs:grid-cols-3` 읽기 전용 3칸(줄 합계에서 계산, Y 상반기만이면 Y-1→Y 설명에 안내). 옛 한 칸 반기별매출·매출증가율은 값이 있을 때만 읽기 전용 메모. |
| **CompanyInfoFinanceFields** | `components/company-info/CompanyInfoFinanceFields.tsx` — [재무] 금액·비율 칸(named export, company-finance-won-grid 2026-09-28). **MillionWonInput**(Props `id`·`value`·`signed`·`onChange`·`suffix?`·`describedBy?` — 원 단위 공용 `components/ui/MoneyInput` 과 다른 칸, 값은 글): 백만원 입력 `tabular-nums`(숫자는 오른쪽·옛 글은 왼쪽 정렬), 숫자만 친 값은 소수 한 자리까지(넘치면 자르고 `role=status` "소수는 한 자리까지만 적어요" — blur 에 거둠), 손익 칸만 앞 "-", blur 에 천 단위 쉼표, 칸 아래 "약 2.5억"·"약 3,200만". **MoneyLegacyNote**: 옛 자유 글 `role=note` amber — "글로 적힌 값이에요 — 계산에는 X백만원으로 써요"(1,000,000 이상 숫자는 "원 단위로 적은 숫자 같아요 — …") + 「백만원으로 바꾸기」(표 안에선 `aria-label` "<칸 이름> 백만원으로 바꾸기") / "읽을 수 없어 계산에서 빠져요". **MoneyField**: 라벨+(?)+MillionWonInput+"백만원"+옛 글 안내(영업이익·당기순이익·이자비용·자산총계·부채총계·자본총계·면세 수입금액). **RatioField**: 자동 비율 읽기 전용(bg-slate-50, 라벨 옆 "(자동)" — `FieldLabel` `tag`, 비었으면 placeholder "금액을 적으면 자동 계산") + 저장된 옛 값이 다른 값이면 "이전에 적은 값: …"(숫자가 같고 모양만 다르면 안 보임). |
| **CompanyInfoItem** | `components/company-info/CompanyInfoItem.tsx` — 업체정보 편집기 항목 하나(EditorItem) 그리기, CompanyInfoEditor 에서 분리(500줄 캡). Props: `it`, `draft`, `inline`, `idBase`, `today`, `onField`, `onPatch`. field/row(업종 줄 `xs:grid-cols-3`)/bizRow(개업일·사업자구분·등록번호 — 칸 묶음 330px 이상 3:4:3 한 줄, 좁으면 [개업일 | 등록번호] + 사업자구분 전폭, globals.css `.company-biz-row` 컨테이너 쿼리, 2026-11-04)/pair(늘 한 줄 `grid-cols-2` 또는 2:3 `grid-cols-5`, `items-end`)/bizType/ownership/money/ratio/sales, hidden 은 그리지 않음. 주민등록번호가 비었고 생년월일을 읽을 수 있으면 "880124-" 를 보여 주기만(설명 "생년월일에서 자동으로 채운 값이에요…") — 저장은 편집 때 apply(). 그 값을 통째로 지우면 생년월일도 함께 지워(onPatch) 비운 채로 남는다. |
| **CustomFieldUndo** | `components/company-info/CustomFieldUndo.tsx` — 업체정보 사용자 추가 칸(기타)을 ✕ 로 지운 직후 그 그룹 끝에 보이는 「「라벨」 칸을 지웠어요 · 되돌리기」 줄(role=status, 10초 뒤 자동 닫힘). 되돌리기 = 같은 값으로 원래 순서 자리에 복원(CompanyInfoEditor `restoreCustom`). Props: `label`, `inline`, `onUndo`, `onDismiss`. 2026-10-23 custom-field-undo. |
| **CompanyInfoContractSection** | payment 계약 카드 업체정보 섹션. Props: `계약일`, `업체명`. GET /api/company-info(06 read) → CompanyInfoEditor → POST(04 원본+06 동기화 저장, saveCompanyInfoByContract). §3-1. |
| **CarryoverBadge** | 이월(arena-carryover §5) 표시. Props: `구분?`, `variant?: "badge"\|"note"`. 구분≠"이월"이면 null. badge=회색 "이월" 칩, note="아레나 점수 미포함" 한 줄. 사용처: 일정·계약 미팅 줄(DaySection 뱃지)·미팅 창(BoardMeetingPop note, 흐림 폐지 — ADR-0034)·ContractRow(note). |
| **PeriodPicker** | `components/ui/PeriodPicker.tsx` — 전체·이번 달·이번 주·직접 설정 칩 + 직접 설정 시 시작·종료 날짜(덜 고르면 안내 한 줄). 상태는 부모 소유, 기간 계산은 `@/util/finance-period` `periodBounds`(KST). 실무/수납 성과 요약·대시보드 매출 묶음 공용(2026-10-08) |
| **ArenaCarryoverButton** | admin 아레나 관리 사용자별 "↩ 이월 실행"(backfill, carryover §2-b). Props: `email`. POST /api/admin/arena-carryover — 멱등, 결과(복사/스킵/실패) inline 표시. 미클레임(email 없음)은 미노출. |
| **AnnouncementsGate** | `(app)` layout mount 시 새소식 자동 팝업 게이트 (announcement-popup §3). Props 없음. useAnnouncements(GET /api/announcements, 10분 stale) → 자동 조건: ① localStorage `lastSeenPr` < latestPr ② 아직 닫지 않은 활성 공지(`noticeSeen:{id}` 없음 — 예전 하루 1회 기록 `noticeSeen:{id}:{날짜}`도 닫은 것으로 봄). 둘 다 아니면 안 띄움. **공지는 한 번 닫으면 다시 안 뜸(2026-12-08)**: ✕·[확인]·배경·Esc 어느 쪽이든 표시 공지를 `noticeSeen:{id}` 로 기록, display_mode 무관. 업데이트는 ✕·[확인]만 lastSeenPr 갱신 — 배경·Esc 로 닫으면 다음 접속에 다시 뜸. 수동 재열람 = window `salespt:open-announcements` CustomEvent 수신(TopHeader 발신). **통화 중 미루기(2026-11-07)**: `call-focus.ts` `useCallFocus`(DB관리시트 거는 창·대본·녹음 올리기·통화 정리 확인이 열린 동안)면 자동 팝업을 미뤘다가 `salespt:call-focus-end` 에 띄운다. 수동 재열람은 바로. |
| **NoticePopup** | 새소식 모달 (z-[300], GeneralEventModal 패턴). Props: `notices`, `updates`, `onConfirm`(「본 것」 기록 — ✕·[확인]·링크), `onDismiss`([확인] 없이 닫기 — 배경 탭·Esc. 게이트가 공지는 닫은 것으로, 업데이트는 안 본 것으로 둠). role=dialog·aria-modal, 열리면 팝업에 초점·닫히면 복귀, ✕ 44px. 상단 공지(pinned 우선 — 서버 정렬, 📌, MD 렌더) → 구분선 → "새로워졌어요 ✨" UpdateAccordion → 하단 [확인]. 내용 없으면 "아직 새소식이 없어요". 모바일 우선(max-w-sm). |
| **UpdateAccordion** | 업데이트 묶음 아코디언 (§7-4, grouped-updates 개편). Props: `updates`(행) — groupUpdates 로 항목(그룹=1)화. 접힘=고객용 제목+메타줄(그룹 "개발 M/D~M/D · 적용 M/D"/단건 "적용 M/D"), 펼침="339·340…번째 업데이트" + [전]/[후] 뱃지 문단(`전:`/`후:` 포맷, 없으면 MarkdownView 폴백) + 그룹 내 개별 변경 보조 줄(작게, 단건 생략). 항목은 전부 동일 카드형 평면 나열(종속감 차단), 정렬=그룹 마지막 머지일 최신순 (group-render 정정 2026-06-11). 팝업·보관함 공용. |
| **UpdatesArchivePage** | `/updates` 보관함 (§7-4). visible 업데이트 전체 최신순 — 항목(그룹) 단위 더보기 페이징(GET /api/announcements/archive), 월별 구분선, 항목 형식 팝업과 동일(UpdateAccordion). 헤더 "새소식" 진입점·팝업 "지난 업데이트 모두 보기"가 연결. |
| **MarkdownView** | 공지/업데이트 MD 렌더 래퍼. Props: `markdown`. react-markdown — raw HTML 미렌더(rehype-raw 없음 = sanitize by construction) + 기본 urlTransform(javascript: 차단). 이미지 max-w-full rounded. |
| **NoticeContentView** | 공지 본문 렌더 공용 진입점 (notice-rich-editor/ADR-0017). Props: `content`. `isHtmlContent` 면 RichContentView(소독 HTML), 아니면 MarkdownView(레거시 MD 하위호환). 팝업·보관함·관리자 미리보기 공용. |
| **RichContentView** | 소독된 공지 HTML 렌더 (ADR-0017). Props: `html`. `sanitizeNoticeHtml`(DOMPurify 화이트리스트 — 태그/속성/style color·background-color 만) 후 dangerouslySetInnerHTML, `.notice-rich` 스타일. 렌더 시 한 번 더 소독(심층 방어). |
| **RichNoticeEditor** | 공지 리치 텍스트 에디터 (ADR-0017). Props: `value`(HTML), `onChange(html)`. tiptap v3 headless(@tiptap/react useEditor)+자작 툴바(굵게·기울임·밑줄·삭선·글씨색·형광펜·목록·제목·링크·이미지·서식지움·undo/redo). 이미지=POST /api/admin/notice-image. SSR 비호환 → NoticeManager 가 next/dynamic{ssr:false}+immediatelyRender:false 로 로드. |
| **NoticeManager** | admin 팝업관리(`/admin/popup`) 상단 — 공지 작성/수정 (announcement-popup §4). Props: `initialNotices`. 목록 선택→폼 로드, MD 에디터(편집/미리보기 토글 — MarkdownView 재사용), [🖼 이미지] → POST /api/admin/notice-image(Drive belie OAuth + anyoneWithLink reader) → MD 이미지 문법 자동 삽입. 노출 옵션(audience/start/end/pinned/active) 폼 — 빈도(display_mode) 칸은 2026-12-08 뺌(공지는 한 번 닫으면 다시 안 뜸, 저장값은 보존) → POST /api/admin/announcements(upsert). 새 공지는 꺼짐(active=false)으로 시작 — 「수강생에게 꺼짐/켜짐」 칩 + 「켜기/끄기」 버튼(aria-pressed)으로 켜고 게시해야 수강생에게 뜸, 기존 공지는 저장값 그대로. 머리 「미리보기」 = 지금 입력을 수강생용 `NoticePopup` 그대로 띄움(저장·게시·읽음 기록 없음, ✕·확인·배경·Esc 는 미리보기만 닫음; 제목·본문 모두 비면 비활성) (2026-11-10). |
| **UpdatesManager** | admin 팝업관리 하단 — 자동 수집 업데이트 현황 테이블 (§4). Props: `initialUpdates`. 행별 title_user 인라인 수정·milestone 입력·visible 토글 → PATCH /api/admin/announcements(pr 키, 전달 필드 셀만). 저장 시 수강생 캐시(tag "announcements") 무효화 → 팝업 목록 즉시 반영. |
| **CompanySearchBar** | payment 업체 검색 바 (목록 상단 sticky top-app-content·z-30, feat/payment-company-search). Props: `value`, `onChange`, `matchCount`, `total`. 돋보기 svg + input("업체명 검색") + 입력 시 X 초기화 버튼 + "N개 업체 일치" 카운트. 클라 필터 전용(부분일치 — 대소문자·공백 무시, 서버 호출·데이터 무변경). 0건 빈 상태는 page 가 렌더. |
| **LongTermFold** | `app/(app)/payment/_components/LongTermFold.tsx` (2026-10-31 belie 승인안). 실무/수납 목록(업체·기관 보기, PC·모바일) 맨 아래 「장기관리 업체 N곳」(기관 보기 「장기관리 진행건 N건」) 한 줄 amber 버튼 + `DisclosureChevron`, 누르면 장기관리 목록이 같은 `ContractListTable`(`startIndex`로 번호 이어짐)/`InstitutionWorkList`로 펼쳐진다. 기본 접힘, 펼침은 이 기기 localStorage `payment-long-term-open`(`usePaymentLongTermOpen`). 검색 중·장기관리 업체 선택 중·장기관리로 옮겨진 직후엔 저절로 펼친다. 진행/장기관리 묶음은 각자 정렬. 0곳이면 그리지 않는다. |
| **PaymentSortControl** | payment 업체 보기 정렬 세그먼트(검색바 아래). Props: `value: PaymentSortKey`, `onChange`. 등록 빠른순(기본)·등록 늦은순·D-day순 세 버튼만 표시한다. D-day순은 `D?` → 연체 미완료 Todo(`D+NN`) → 오늘 Todo(`D0`) → History(`H+NN`) → 미래 Todo(`D-NN`)다. 날짜는 그룹 내 오름차순, 동률은 저장 순서이며 업체 대표 진행도 같은 기준이다. 모바일은 버튼을 한 줄에 두고 좁은 화면에서는 가로 스크롤한다. 선택=brand-red pill. 2026-10-31: 「장기관리 N」 칩 제거 — 장기관리 업체는 목록 맨 아래 `LongTermFold` 묶음. `showSort=false`(기관 보기)면 그리지 않는다. 정렬 로직은 `_lib/company-work-view.sortCompanyWorkItems`를 사용한다. |
| **PullToRefresh** | 모바일 당겨서 새로고침 (feat/pull-to-refresh). Props 없음 — (app) layout 마운트. 루트 최상단에서 세로 당김(임계 70px·저항 0.5) → react-query 활성 쿼리 invalidate + router.refresh(전체 리로드 아님 — 폼 값 보존). 가드: pointer:coarse+<1024 만(PC 무변화), 가로 제스처(위클리 스와이프) 세션 취소, `.fixed`(모달/시트) 내부 무시, 당김 중 preventDefault 로 iOS 고무줄 이중 동작 차단. 스피너 = brand-red 원형(당김 회전→animate-spin). |
| **Analytics** | GA4 측정 ID 주입 (PR #107). `next/script` 두 개 inject. props 없음. |
| **PersistentDetails** | `<details>` 래퍼 — 펼침/닫힘 상태를 localStorage(`salespt:admin:collapsed:v2` — 2026-11-03 기본 접힘 전환 때 v2 로 한 번 초기화)에 영구 저장. Props: `persistKey`, `defaultOpen?` (기본 true), `forceOpen?`(검색 중 펼쳐 고정, 저장 안 함), 나머지 native `<details>` 속성 그대로. 사용처: /admin/users 의 CohortSection · 팀 박스 · ReservedSection, CollapsibleSection. SSR 안전 — 첫 paint 는 defaultOpen, mount 후 useEffect 가 저장값 적용. |
| **CollapsibleSection** | 페이지 섹션을 접었다 펼치는 카드(2026-09-14 수리4). Props: `title`, `badge?`, `persistKey`, `defaultOpen?` (기본 **false** — 가끔 쓰는 섹션용), `children`. PersistentDetails 재사용이라 펼침 상태가 localStorage 에 남는다. summary 에 제목 + 선택 뱃지 + 펼치기/접기 표시. **폭·바깥여백을 선언하지 않는다** — 호출부(페이지 셸)가 정한다. 사용처: `/admin/trainers` 권한부여 섹션. |

---

## 접근성 가이드라인

### 터치 타겟
- 최소 44px × 44px 크기 보장
- 버튼 간 최소 8px 간격

### 키보드 네비게이션
```css
button:focus, input:focus, select:focus {
  outline: 2px solid #3b82f6;
  outline-offset: 2px;
}
```

### 스크린 리더 지원
```html
<button aria-label="생산 수량 증가">+</button>
<input type="number" aria-label="생산 수량" />
<div role="alert">저장 완료!</div>
```

### 색상 대비비
- 텍스트: 최소 4.5:1 (WCAG AA)
- 배지/라벨: 최소 3:1

---

💡 **컴포넌트 사용 원칙**
1. **일관성**: 같은 용도에는 같은 컴포넌트 사용
2. **접근성**: 44px 터치 타겟, 키보드 네비게이션 지원
3. **반응형**: 모바일 우선, 375px 기준 설계
4. **성능**: 애니메이션은 transform/opacity 위주로 사용
5. **상태 색상 SSOT**: 미팅 상태 5색은 [tokens.md](./tokens.md)와 1:1 일치

---

## 변경 이력

| 날짜 | 변경 내용 | 출처 |
|---|---|---|
| 2026-04-27 (v2) | §5 Bottom Navigation: 4탭 이모지 → **5탭 SVG** (캘린더 탭 신설) | calendar-monthly_3.html |
| 2026-04-27 (v2) | §4 Badges: 상태 배지 3종 → **5종** | data-model.md |
| 2026-04-27 (v2) | §7 Calendar Cell: 점 표시 → **시간+업체명 박스**, 1:1 → 1:1.7 | calendar-monthly_3.html |
| 2026-04-27 (v2) | §7 Meeting Card: 단순 카드 → **5상태 좌측바 + 이모지** 패턴 | calendar-monthly_3.html, schedule-weekly_5.html |
| **2026-04-27 (v3)** | §2 **Date Input**: native input → **커스텀 박스 + 0×0 hidden native + showPicker()** 패턴 (한국어 요일 표시 위해) | 클로드코드 검증 #3 |
| **2026-08-04** | §2 **Date Input**: 0×0 hidden native → **박스 전체 크기 + 브라우저 기본 클릭-오픈** (iOS Safari/인앱 WKWebView가 크기 0 요소에 picker 미표시, P0-2 #656) | #654·#656 |
| **2026-08-07** | §2 **Date Input**: pointer-events **auto → none**(기본) — 클릭을 항상 JS showPicker로만 보냄. showPicker 실패 시만 `--fallback`로 되살림 + 보이는 안내(브라우저 기본 클릭-오픈 자체가 조용히 안 먹는 사례 재발, 전 수강생 무반응) | BBE-81 |
| **2026-04-27 (v3)** | §2 **Time Input**: `<input type="time">` → **시 select + 분 select** 분리 (iOS Safari step 무시 회피, 15분 단위 강제) | 클로드코드 검증 #4 |
| **2026-04-27 (v3)** | §6 Toast 위치 정정: 상단(top: 20px) → **하단(bottom: 80px)** | 시안과 일치 |
| **2026-04-27 (v3)** | Number Input(Stepper) 사용 위치 라벨 정정: "신규명함/팔로업" → "유입/컨택진행/컨택성공" | 클로드코드 검증 #1 |

---

## 10. 반응형 레이아웃 (Responsive Layout) — 2026-06-02 데스크탑 개선

### 브레이크포인트 (tailwind.config.ts)
모바일 우선 스케일(xs360~2xl768)에 **데스크탑 분기 2종** 추가:

| 이름 | px | 용도 |
|---|---|---|
| `pc` | 1024 | 데스크탑(노트북) 진입 — 폭 제한·중앙정렬·멀티컬럼 시작 |
| `wide` | 1280 | 와이드 데스크탑 — 추가 여백·열 확장 |

> 기존 `lg`/`xl`/`2xl` 은 **폰/태블릿**(430/480/768)이라 데스크탑엔 못 쓴다. 데스크탑 규칙은 반드시 `pc:`/`wide:` 프리픽스 사용.

### ExpenseCategoryPicker (2026-07-24)

- 비용 기록 위치의 접근 가능한 combobox/popover다. 선택 버튼은 `role="combobox"`, `aria-expanded`, `aria-controls`를 제공하고 열린 목록은 검색 가능한 `listbox/option` 구조를 사용한다.
- 같은 popover 안에서 새 카테고리 추가와 선택 카테고리 이름 변경·보관을 수행한다. 사용 이력을 보존해야 하므로 삭제는 실행하지 않고 보관 안내를 반환한다.
- 활성 카테고리만 선택 후보로 보이며 검색·선택·관리 컨트롤은 모바일에서 최소 44px 터치 높이를 유지한다.
- 카테고리 query의 초기 로딩, 성공한 빈 결과, 로그인 만료·권한 부족·일시적 실패를 서로 다른 상태로 표시한다. 실패 원문은 노출하지 않고 안전한 한국어 안내와 `다시 시도`를 제공하며, 실패를 빈 카테고리 목록으로 대체하지 않는다.

### ExpenseLedgerDialog (2026-07-23)

- 2026-11-12(결정 4 2차): 바깥 판이 최상단 층 `<dialog class="top-layer-plain fixed inset-0 …">`(`LedgerFrame`, useTopLayerDialog) — 모양(휴대폰 꽉 찬 화면·PC 가운데 max-w-3xl) 그대로. Esc·× = 닫기(입력은 자동 저장), 바깥 누르기로는 안 닫힘(입력 창), 뒤 화면 inert, 열면 × 에 초점·닫으면 연 버튼으로. 안의 포털 팝업은 이 dialog 안.

- 일반 본문의 FinanceSummaryBoxes 비용 카드는 `비용 추가하기`를 표시하는 버튼이며, 클릭하면 동일 페이지의 경비장부 모달을 연다. 날짜·진행 고정 영역과 분리한다.
- 모바일 Option A(Quick Action Dock)는 상단의 압축된 `DB 비용 / 추가 비용 / 총비용` 요약과 `기록 / 조회 / 관리` 작업 탭, 스크롤 영역, 기록 화면의 하단 고정 저장 CTA로 구성한다. 360px·390px에서도 각 터치 표적은 최소 44px을 유지한다.
- 기록의 카테고리는 접근 가능한 combobox/popover에서 선택·추가·이름 변경·보관할 수 있다. 사용 이력 보존 때문에 삭제는 차단하고 보관을 안내한다.
- 일회성 비용만 당일/기간과 포함 일할 인식 미리보기를 사용한다. 반복비용은 토글과 분리된 `반복 시작일 / 선택 종료일 / 매월 반영일 1~31`을 사용하며, 없는 날짜는 월 말일로 보정한 첫 발생일을 미리 보여 준다.
- 조회는 월별·전체·카테고리 전체 비교를 제공한다. 관리는 반복 규칙과 카테고리를 목록 행의 `상세·관리` disclosure로 펼쳐 작업한다. 임시 생성 직후 전용 알림 박스는 두지 않는다.
- 관리의 카테고리·반복 규칙 query는 로딩·성공 empty·권한/오류를 구분한다. `401/403/503` 및 기타 실패는 0건이나 “등록된 항목이 없음”으로 표시하지 않고 안전한 복구 안내와 명시적 재시도를 제공한다.
- active·paused 반복 규칙의 `삭제/종료`는 물리 삭제가 아니라 서버의 terminal soft archive다. 행 안에서 앞으로의 발생 중단과 과거 비용 기록 보존을 명시하고 재확인한 뒤 실행한다. 실패 시 행과 확인 상태를 유지한 채 안전한 권한·로그인·일시 오류 안내와 재시도를 제공하며, archived 규칙에는 삭제·중지·재개·건너뛰기·미래 금액 변경을 노출하지 않는다.

### ExpenseLedgerTable (2026-07-23)

- `ExpenseLedgerDialog` 내부의 서버 집계 표다. 월별·전체 조회는 모바일 목록 행을 펼쳐 항목의 기간·발생 방식과 관리 이동을 보여 주고, 하단은 서버 계산 카테고리 합계와 추가 비용 합계를 표시한다.
- 카테고리 조회는 선택 필터가 아니다. 현재 전체 범위의 모든 카테고리(보관·미분류 포함)를 총비용 내림차순으로 정렬하고 `카테고리명 / 비중 / 항목 수 / 총비용`을 표시한다. 비용이 없는 카테고리도 0원·0건으로 남긴다.
- 로딩, 오류, 빈 결과를 서로 다른 상태로 표시한다. 오류를 0원 또는 빈 원장으로 대체하지 않는다.

### PageContainer
모든 페이지 루트를 감싸 데스크탑 폭을 제어하는 공용 컨테이너.

| prop | 값 | 중간폭(md↑) 캡 | 데스크탑(pc+) 폭 | 적용 화면 |
|---|---|---|---|---|
| `width="narrow"` | 기본 | `md:max-w-md` | `max-w-2xl` 중앙정렬 | 컨택·일정·DB·로그인·온보딩 (입력 중심) |
| `width="wide"` | — | `md:max-w-2xl` | `max-w-6xl` 중앙정렬 + 내부 멀티컬럼 | 실무수납·대시보드·관리자 (정보 중심) |
| `width="xwide"` | — | `md:max-w-2xl` | `max-w-[120rem]` 중앙정렬 (가장 넓음) | 캘린더 (월 그리드가 화면 대부분 차지) |
| `width="fluid"` | 학생 셸 전용 (desktop-fluid-20260925) | `md:max-w-2xl` (wide 와 동일) | `pc:max-w-none` 전폭 + 균일 `pc:px-6` 거터 | 학생 6탭 본문 (대시보드·DB·컨택·일정·캘린더·수납) |

- 모바일에선 `w-full`(기존 레이아웃 그대로). **중간폭 캡**(dashboard-intermediate-width-cap):
  `md:max-w-*` 는 화면이 그 max-w 보다 클 때만 적용돼, 약 672~1024 구간에서 1단
  카드가 화면 전체로 늘어나지 않게 가운데 폭 제한(그 아래 폭은 풀폭 유지). `md:px-4` 여백.
- 데스크탑(pc+) 폭 제한 + `pc:px-6 wide:px-8` 좌우 여백. fluid 는 `pc:px-6` 고정
  (`wide:px-8` 확장 없음 — 헤더·배너·본문 정렬 일치).
- 정보 중심 화면은 PageContainer(wide) 안에서 카드 리스트를 `pc:grid pc:grid-cols-2 wide:grid-cols-3` 등으로 배치해 가로 공간 활용(세로 스크롤 압박 완화).
- **학생 셸 전폭 규칙** (desktop-fluid-20260925): `TopHeader` 는 admin/trainer와 공유
  컴포넌트라 코드상 `width="wide"` 를 유지하고, 학생 셸 전폭은 `app/globals.css` 의
  `.desktop-shell` 스코프(`.desktop-glass-header > div`, `.page-banner > div`,
  `.weeklygoal-main > div` + `.weeklygoal-main` 거터, `.week-nav-row`,
  차트 훅 `.chart-fill`(퍼널·주차 추이가 카드의 남은 높이를 채움, 최소 14rem),
  `.app-shell-main` 데스크탑 여백 0)가 ≥1024px에서만 해제한다. 전역
  `max-w` 오버라이드는 금지 — admin/trainer/auth 캡이 그대로 보존된다.
  주간목표 공용 Content 에는 무조건 `pc:` 캡·거터 클래스를 두지 않는다(트레이너
  보조 화면 번짐 버그) — 학생 전폭·거터는 셸 스코프가 맡는다. 차트 SVG 는
  viewBox + `preserveAspectRatio="xMidYMid meet"` 유지라 채움 영역 안에서도 종횡비·중앙
  정렬이 보존된다(클리핑·압축 없음). 퍼널·추이 SVG 는 모바일(<1024)에서 무변경.
  채널별 성과 도넛은 모든 폭에서 고정 크기(402px 미만 `h-24 w-24`, 이상 `h-28 w-28`)다.
  구 수납 `min-[1440px]:max-w-none` 특례는 fluid 로 대체(삭제).
  DB ≥1440px 2열은 채널 선택 후(`activeCh !== null`)에만 적용한다.
- 파일: `components/PageContainer.tsx`.


### DesktopNav — PC 좌측 사이드바 (2026-09-25)

`pc`(1024px+) 에서만 뜨는 좌측 고정 메뉴. **폰은 아무것도 바뀌지 않는다.**

- 분기는 **CSS 로만** 한다: 사이드바 `hidden pc:flex`, `TabBar` 루트 `pc:hidden`.
  둘 다 렌더되고 하나만 보인다. `window.innerWidth`·`matchMedia` 로 가르면 서버/클라이언트
  렌더가 갈려 hydration 이 깨지고 첫 화면이 깜빡인다 — **금지**.
- 영업 3단계(DB관리·일정·계약·실무/수납, ADR-0040 — 옛 STEP 1 DB생산은 DB관리 첫 탭)는 `TabBar` 가 export 하는 **`NAV_STEPS` 단일 원천**을
  돌려 그린다. 사이드바가 라벨·색·`match` 를 따로 정의하면 두 벌이 되어 어긋난다.
- 이동은 `useGuardedRouter` 경유 — 사이드바도 미저장 이탈 가드를 받는다.
  그래서 `(app)/layout.tsx` 의 **`DirtyProvider` 안**에 있어야 한다.
- 하단 여백: 셸 `main` 은 `.app-shell-main` 클래스로 `padding-bottom:
  var(--app-tabbar-height)` 를 쓴다(모바일 TabBar + safe-area 그대로).
  데스크탑 TabBar 는 `pc:hidden` 이라 `.desktop-shell` 스코프가 0으로 덮는다
  (중복 `pc:[--app-tabbar-height:2.5rem]` 변수 덮개는 제거됨). 각 페이지는
  자신의 작은 `pc:pb` 만 유지한다.
- 데스크탑은 대시보드 바로 아래 캘린더, 그 아래 영업 3단계, 마지막에 업무도구를 배치한다. 축소 버튼은 224px ↔ 68px 폭을 전환하며 선택을 브라우저에 보관한다. 축소 상태에서도 각 단계의 공통 아이콘과 1~3 숫자 배지, 이동 링크의 전체 이름·키보드 접근을 유지한다.
- **업무도구 상자 제목 줄**(2026-12-03 belie): 「업무도구 · 전체 보기 ›」가 `/work-tools` 안내 페이지 링크(SideLink, 그 페이지에 있으면 흰 바탕·파랑 글자). 접힌 사이드바에서는 상자 맨 위 공구(Wrench) 아이콘 한 칸.
- **업무도구 9개**는 영업 단계 바깥의 음영 라운드 박스로 묶는다(2026-12-03 belie: 안내 페이지와 같은 순서·묶음).
  이름·순서·묶음·주소는 `lib/config/work-tools.ts` `WORK_TOOL_GROUPS` 한 곳 — 사이드바는 종류(`internal`·`external`·`drive`)로만 그린다.
  **메인은 영업 단계**(2026-12-04 belie 「메인은 포스텝」 → 2026-12-06 3STEP, ADR-0040): 단계는 판 하나(`data-step-panel`, `rounded-xl border-slate-200 bg-slate-50 p-1`)에 모아 큰 행(`SideLink step` — min-h-12·text-base·늘 굵게), 지금 단계는 그 색 100 바탕(`STEP_ACTIVE`). 대시보드·캘린더·주간목표는 판 밖 보통 행 그대로.
  업무도구는 바탕 없는 조용한 목록(위 가는 선, 회색 글자). 펼침: 묶음 이름 줄 = 버튼(색 점 + 이름 + 개수 + ›, `aria-expanded`) — 기본 닫힘, 지금 보는 도구가 든 묶음은 늘 열림, 눌러 연 묶음은 브라우저가 기억(`salespt:desktop-nav:tool-groups`). PC 마우스를 업무도구 영역에 0.15초 올리면(또는 Tab 진입) 세 묶음이 미끄러지듯 펼쳐지고(`.nav-tools-fold` — grid 0fr→1fr 220ms + 안쪽 4px 내려오며 나타남, 묶음마다 40ms 차례), 벗어나 0.3초 뒤 접힌다. 닫힌 목록은 `inert`. 터치는 누르기만, 움직임 줄이기는 높이 즉시·글자만 옅게. 묶음 색 = 쓰는 영업 단계 색(2026-12-04 belie: 준비 보라 = STEP 2 · 실무 빨강(rose) = STEP 3 · 배우기 주황), 입체 아이콘 판·안내 페이지 칩도 같은 색. 닫힘 = 점만, 펼침 = 묶음 제목 줄만 같은 색 띠(`bg-{색}-50 ring-1 ring-{색}-200`, 굵게 {색}-800)로 영역 구분(belie 「제목행만」). 축소: 도구 아이콘 전부 + 묶음 사이 같은 색 2px 선. 안내 페이지 묶음 제목은 칩(`.wt-chip[data-group]`, --ui-* 변수).

  | 묶음 | 소탭 | 이동 | 표시 |
  |---|---|---|---|
  | 미팅 전 준비 | 맞춤검색엔진 · 정책자금뉴스 · 간편인증 서류 조회 | 앱 내부 | — |
  | 계약 후 실무 | 공동인증 서류 조회 · 사업계획서 작성도구 | 앱 내부 | — |
  | 계약 후 실무 | 구글드라이브 | 피드백 폴더 있으면 Drive **새 탭**, 없으면 `/payment#drive-link` + 「연결 필요」 | ↗ |
  | 배우고 묻기 | 트레이닝일지 | 앱 내부 `/training-log` | — |
  | 배우고 묻기 | 업무매뉴얼 · 세일즈PT 카페 | **새 탭** | ↗ |

  **↗ 은 장식이 아니라 약속이다.** 새 탭으로 열리는 링크에만 붙인다. 아무 표시 없이 새 탭이
  튀어나오면 사용자는 고장으로 느낀다.
- 관리자 항목은 `useMe()` 가 준 `isAdmin`/`sessionRole` 로만 판정한다. `isAdminEmail` 같은
  **서버 전용 판정을 클라이언트에서 흉내내지 않는다**(판단이 안 서면 숨기는 쪽).
- 파일: `components/desktop/DesktopNav.tsx` · 회귀 테스트 `tests/components/desktop-nav.test.ts`.
- 브랜드 로고는 메인 `TopHeader`에만 표시한다. 사이드바는 펼쳤을 때 `경영일지` 제목과 접기 버튼, 접었을 때 펼치기 버튼만 표시하며 헤더 높이는 모두 `h-16`이다.

### Desktop glass polish — scoped 도장 (2026-09-25)

직접 승인된 데스크탑 사이드바/글래스 목업(`approved-reference.html`은 **참고용**,
그대로 복사하지 않는다)을 기존 셸 위에 얹는 소규모 시각 폴리시. 폰은 무변경.

- 스코프: `>=1024px`이면서 `.desktop-shell` 안쪽에서만. `(app)/layout` 과
  `WeeklyGoalPage` STUDENT 모드가 그 div 에 `desktop-shell` 을 단다.
  전역 `.bg-white` 강제·`main` 전체 필터·폰 prefix(`sm:/md:/lg:/xl:`) 금지.
- `globals.css` 하단 「Desktop glass shell」: 사이드바(`.desktop-nav`) 흰 .55 +
  blur24 saturate150·헤어라인·inset 하이라이트, 헤더(`.desktop-glass-header`)
  흰 .72, 배경은 옅은 blue/lilac/mint. `@supports` 폴백 + reduced-transparency
  평면 도장. 폭은 224px 고정(px — 13.5px 루트에서 `w-60` 은 ~202px 로 준다).
- 드라이브 소탭: 폴더 있음 + 상태 정상(레거시 미설정 포함) → 기존 외부 링크.
  폴더 없음·상태 `error` → 가드 경유 `/payment#drive-link`
  (`DriveLinkBar` 의 `id="drive-link"`+`scroll-mt` 연결 UI 로 스크롤).
  매뉴얼/뉴스 라우팅 그대로(`/payment/news` 내부, 매뉴얼만 새 탭).
- 주간목표 STUDENT 화면도 기존 `DesktopNav` 를 그대로 재사용(중복 구현 금지),
  단일 `DirtyProvider` 안에 사이드바+본문. 트레이너 보조 화면은 1단 유지,
  모바일 TabBar 추가 없음.
- 새 기능 점(dot)은 `TabBar` 를 건드려야 해서 baseline 유지(미추가).
- 회귀: `tests/components/desktop-glass-shell.test.ts` (DOM 렌더 15).
- 직접 승인 사이드바가 기존 「PC에선 하단탭」 결정을 대체한다. 모바일 탭 순서는 그대로.

### /payment/news — 정책자금 데일리 (2026-09-25)

- 앱 안에 **iframe 으로 못 띄운다**: 응답 헤더가 `X-Frame-Options: DENY` 라 브라우저가 막는다
  (2026-09-23 실측 — 앱 루트·`/news/*` 둘 다 DENY).
- 그래서 `POLICY_NEWS_EMBED`(`lib/config/links.ts`) 가 **false 인 동안 iframe 을 렌더하지 않고**
  「새 창에서 열기」 안내만 보여준다. 켜두면 빈 화면이 나와 고장으로 보인다.
- VPS Caddy 에서 **`/news/*` 경로만** `SAMEORIGIN` 으로 바꾼 뒤 그 상수를 true 로 올린다
  (앱 본체는 DENY 유지 — 클릭재킹 방어를 넓히지 않는다). 별도 1줄 PR.

## 컨택관리 저장·이동 확인 (2026-09-10)
- `SaveConfirmModal`: 기존 예약과 이번 신규 예약을 별도 표시. 실제 예정 주의 기존 미팅과 동일 일시 충돌 검사. X는 저장하지 않고 입력 카드로 복귀(입력 보존). 최종 수치 아래 수정 안내는 짧은 문구와 원형 ?로 표시하며, hover/클릭으로 설명 열기·재클릭/Escape로 닫기를 지원한다.
- `MetricComparison`: 채널별 저장 전 / 이번 변경(증감) / 저장 후 최종 4지표 비교.
- `RecordMoveModal`, `record-move-options`: 이동 대상·범위·목적지 선택 후 최종 저장 확인. 저장 전 X/외부 클릭/Esc 는 이동 선택 취소 확인(AppDialog, 2026-11-12); 시간 오기는 카드에서 수정.
- `RecordMoveReview`: 양쪽 날짜 수치 미리보기. 전체 날짜 이동은 남는 미팅별 유입·컨택 1씩 보존, 선택 미팅예약 1건만 이동. 생산·파생 유입 경계 유지.
- `RecordMoveReceipt`: 저장 후 양쪽 날짜 수치를 계속 표시(AppDialog 안내 창 — 확인에 초점, Esc·×·바깥 누르기로 닫힘). 선택 채널의 남는 신규 미팅도 원래 날짜에 함께 저장해 이동 후 카드 유실을 막음. 다른 채널 입력은 보존.

### 2026-09-11 · 컨택관리 QA 보완
- 일정 `WeekBody`: 선택 주 목표 요약과 기존 금토일/월화수목 반응형 두 열을 감싼다. 입력/저장 로직은 기존 schedule page에 유지한다.
- `SaveBar`의 `incompleteCount`로 메인 저장 사전 차단, 누락 건수 및 첫 미완성 카드로 이동 제공.
- `MeetingSlotList`에서 카드 번호별 필수 누락 항목 표시. `slot-validation.ts`를 저장 게이트와 공유. 모두 채우거나 미완성 카드를 삭제하면 즉시 해제.
- `SaveConfirmModal` 미완성 시 [입력 수정하기]로 복귀 가능. 저장 전에는 쓰기 없음.

- **PT과제 성과 동선 (2026-09-11)**: 지난주 비교의 과제 바로 아래에서 트레이너 기록을 열고 성과를 저장한다. 이전 주차 번호를 입력란에 표시하고 저장 완료를 안내한다. 기존 비공개 저장·권한·함께 보기 경계는 유지한다.

### 주간목표 밀도 개선 (2026-09-11)
- `GoalCompactMetrics`: DB/컨택/일정 요약 안에서 기존 STEP 색 배지로 실적/목표/달성률을 표시. 미설정·목표0·달성·초과를 구분하며 대시보드 링과 모양을 분리.
- 대시보드 재무 상세는 기본 접힘(기간 선택 — ADR-0034); 생산성 2열 다음에 목표 링을 배치.
- 회의록 미리보기의 라벨과 달리 HTML/TSV 클립보드는 제목 없는 14열 데이터 한 행.

## Trainer recruitment (#956)
- `RoleViewSwitch`: 최상단 로고 행 오른쪽 끝 수강생/트레이너 44px 세그먼트(2026-11-16 옆의 `← 대시보드` 제거). 실계정 두 권한 확인, 미저장 가드, 역할별 안전 경로 복원; 대리 접속은 저장하지 않음.
- `TrainerApplication`: 동일 신청/초대 계정 확인 카드; 신청 취소 확인(AppDialog alertdialog — 「계속 대기」 초점, Esc·바깥 = 계속 대기)·재신청, 별도 초대 수락. 기존 학생 기록 유지.
- `TrainerInvites`: 관리자 전용 수신 이메일 링크 생성/복사/목록/취소. 링크는 생성 시만 표시, 7일 만료.
- `TopHeader`: 모바일 첫 행은 로고·역할 전환(2026-11-16 `← 대시보드` 제거), 정보 행은 기수·이름·대리접속. D-day는 DashboardProgressBanner에만 표시한다. 768px부터 한 행. 이름의 첫 글자는 표시 가능해야 하며 기존 대시보드 진입 조건은 유지한다.

- `TrainerInvitationEntry`: 공개 고정 초대 경로. URL fragment 토큰을 즉시 제거하고 탭 sessionStorage에서 로그인 동안만 유지; OAuth/마지막 페이지 쿠키에 토큰 전달 금지. 잘못된 링크는 가운데 카드 「초대 링크를 열 수 없어요」 + 「처음 화면으로」(/) 버튼(2026-11-10).

- Header stack: `app-header`는 <768px 6rem / >=768px 3.5rem이며, 배너3rem을 더한 `top-app-content`는 각각9rem /6.5rem. PC 전역 글자 크기에 따라 함께 축소한다. PC 캘린더 패널의 별도 offset은 유지한다.

- 헤더 대시보드와 역할 토글은 red200 테두리/red50 배경/전체 곡률을 공유한다. 역할은 연결된 세그먼트 트랙(시각26px, 터치44px)이며 선택 영역만 red700/흰색. canStudent와 canTrainer 모두 참일 때만 표시한다.

### 2026-09-14 대시보드 정리 / 2026-09-15 헤더 회귀 복원
- PR980의 헤더 단일행·표식 제거는 #956 승인 계약 복원으로 대체한다. 모바일 두 행·대리접속 표식과 공유 sticky offset은 위 TopHeader 계약을 따른다. 대시보드 카드 정리는 유지한다.
- 대시보드 주간 목표는 초과/남음 상태 줄을 숨긴다. PT과제는 민트 구획과 명시적 제목으로 분리. 카드 전체 상세 버튼과 주차/재시도 버튼은 독립 포커스·클릭 영역이다. 업무탭 compact 진입은 유지.

### STEP 1·2 입력 대상 선택 (2026-09-15)
DB생산은 전체 4채널 종합 바로 아래에 채널 선택을 두고, 선택한 채널의 추가 폼을 바로 연다. 방문 채널 폼은 hidden 상태로 유지해 전환 시 초안을 보존한다. 컨택관리는 날짜·채널을 한 카드에 배치하며 입력 상단에 날짜와 채널을 표시한다. 최근 채널은 sessionStorage 선호값, 명시적 URL이 우선이다. 저장 버튼은 해당 날짜의 모든 채널 저장 범위를 표현한다. 날짜 변경의 미저장 보호·미팅 등록 확인은 유지한다.

#### DbChannelWorkspace
채널별 DB 추가·수정 상태와 미저장 등록을 소유한다. 부모가 방문한 인스턴스를 유지하고 비활성 인스턴스는 hidden으로 숨긴다. 신규 등록 ID를 채널별로 분리한다.

채널 선택(네 버튼 바로 아래 선택 채널 설명)→목록 추가 폼(닫으면 추가 버튼)→해당 채널 목록→단독채널 합계→전체 4채널 종합 순서로 읽힌다(2026-11-10). 2026-12-06(3STEP): 추가 뒤 안내는 모달 대신 추가 자리 아래 한 줄(`role="status"`, 직접생산=유입·현수막=게시만, [일별 기록 열기]·✕). 콜·지·기·소는 DB 목록이 있는 기수면 추가 폼 대신 「영업기회는 DB 목록에 등록해요」+[DB 목록에 등록](`/db-sheet?add=콜·지·기·소` → 직접 입력 창)이고 옛 영업기회는 「보기 전용」 줄(RowList `readOnly`). 매입DB 공급처 칸은 DB 목록과 같은 SupplierInput. 채널 설명에는 별도 카드를 쓰지 않는다. 1440px 이상에서는 추가 폼을 왼쪽, 목록·합계를 오른쪽에 둔다(2026-11-10). 좁은 화면은 같은 DOM 순서로 한 열이다. 채널별 목록은 기본 펼침이며 제목 버튼으로 접으면 건수만 남는다. 편집 중 접기는 기존 미저장 이동 보호를 따른다. 채널 안내 배너는 작업대 뒤에 둔다. 입력 필드·자동저장·미저장 이동 보호는 유지한다.

### 추가 비용 원장 진입
FinanceSummaryBoxes의 별도 비용 추가하기 문구를 제거한다. 추가 비용 행 전체를 최소 44px 높이의 버튼으로 사용하고 옅은 강조 배경과 우측 화살표로 원장 진입을 안내한다. 합계 표시와 실제 비용 저장 로직은 유지한다.

### 2026-09-16 공통 헤더·추가 비용
공통 헤더는 모든 폭에서 로고·이름·대시보드·권한 있는 역할 토글 한 줄, 높이 3.5rem. 긴 이름만 말줄임하며 대리접속 문구와 상단 D-day는 표시하지 않는다. 추가 비용 행은 24px 최소 높이·기본 슬레이트 글자와 은은한 hover를 사용한다.

### 2026-09-16 트레이너 관리 위계
트레이너 관리(인원) 안에 담당부여·권한부여·요청관리·초대관리를 같은 접힘 카드로 배치한다. 수강생 명단확인·관리부서 명단은 동일한 상위 카드다. 중복 설명은 생략하고 오류·변경 상태는 유지한다.

### 2026-09-16 목표설정 작업 버튼
역산 제안·과제 추가는 각 제목의 우측. 보조 버튼은 회색 테두리·흰 배경·semibold·44px 최소 높이, 박스 패딩은 p-4로 통일한다.

### ADR-0032 기간 정책
숫자 10기 이후 과정·누적 통계·차트는 12주다. 수강 종료일과 총회일을 분리한다. 기존 기록과 시트 물리 10주 상한은 보존하며 주간목표와 11~12주 기록은 DB를 사용한다. 상세: docs/decisions/0032-twelve-week-courses.md.

### 트레이너 공통 헤더·간격 (2026-09-16)
`app/trainer/layout.tsx`는 실제 접속 계정의 이름·이메일을 `TopHeader.sessionIdentity`에 전달한다. 대리접속 대상의 이름·시트 링크를 접속 계정으로 표시하지 않는다. 로그아웃은 로고 계정 메뉴에 유지하며 본문 계정 헤더는 두지 않는다.
`TrainerCohortView`는 `PageContainer width="xwide"`(2026-11-12 — 수강생관리와 같은 3열 배치라 넓힘, 그 전엔 `wide`), `space-y-4 px-4 py-4`, `text-lg` 제목과 `app-header-pill` 필터를 사용한다. 기존 `CohortCategoryBoxes`·`CohortSection`·`TraineeCard`와 주간목표 경로·권한은 유지한다. Muse 목업과 구현도 이 실제 컴포넌트를 참조한다.

### 재무 요약 제목 크기 (2026-09-17)
FinanceSummaryBoxes의 세 제목은 ProductivityIndicators 제목과 동일한 `text-base`(1rem)를 사용한다. 모바일에서는 장식 화살표를 숨겨 긴 영업이익 제목의 한 줄을 유지한다. 금액 자동 맞춤은 유지한다.

재무 요약 세 제목은 생산성 지표와 같은 `text-base font-extrabold`(1rem/800)를 사용한다(2026-09-17).

### DB생산 RowForm 필드 정렬 (2026-09-24)

4채널 추가·편집 공통 폼은 2열 입력 및 전체 너비 메모를 유지한다. 예시는 실제 placeholder로 표시하며 라벨은 계속 노출한다. 같은 행의 라벨 영역을 flex로 늘려 줄바꿈에도 컨트롤 하단을 정렬하고, 모든 컨트롤은 h-10(PC 공통 rem 축소 적용)을 사용한다. 자동계산 필드는 메모 앞의 독립 2열 그룹으로 함께 표시한다. 렌더 순서만 그룹화하며 계산 순서·필드 키·자동저장 이벤트는 바꾸지 않는다.

### 회의록 전주 PT과제 복사 (2026-09-25)
- GoalCopyPanel의 meetingCells는 pairPriorOutcomes로 전주 과제와 성과를 같은 행에 연결한다. 중간 미입력 성과는 미기재, 연결할 과제가 없는 성과는 과제 미기재로 표시한다. 미리보기와 HTML/TSV 복사가 동일한 내용을 사용하며 Notion 14열 순서는 유지한다.

### PT과제 불릿·줄바꿈 복사 (2026-09-25)
- GoalCopyPanel의 지난주·이번주 PT과제는 한 과제당 • 불릿과 줄바꿈으로 표시하며, HTML은 셀 안의 줄바꿈을 유지한다. 일반 텍스트는 탭·줄바꿈·따옴표가 있는 셀을 인용하는 TSV로 원문을 보존한다.
- GoalInternalEditor 특이사항 입력은 내용별 줄바꿈 안내를 aria-describedby로 연결한다. 기존 저장·권한·레이아웃을 유지한다.

### 회의록 실적 집계 기간 (2026-09-25 사용자 확인)
- GoalCopyPanel 금주미팅·금주계약은 목표를 세우는 선택 주차의 직전 금~목 미팅 기록을 집계한다. 현재 날짜가 금요일로 넘어가도 같은 선택 주차의 결과는 변하지 않는다. 내부 복사 미리보기에는 reporting.start/end 기간을 표시한다. 선택 주차 목표·누적 실적·상태/이월 기준·14열 순서는 유지한다.

### MobileChartCarousel — 대시보드 차트 옆으로 넘기기 (2026-10-09, 인터랙션 ②)
`components/dashboard/MobileChartCarousel.tsx`. 1024px 미만에서 아래 차트 3종(영업 퍼널·주차 추이·채널별 성과)을 한 장씩 멈추는 가로 넘기기(CSS scroll-snap)로 보여 준다. 카드 폭 5/6이라 다음 카드가 살짝 보인다. 위 칩(현재 차트 `aria-pressed`)을 누르면 그 차트로 이동하고, 아래 점이 위치를 보여 준다. 움직임 줄이기 설정이면 즉시 이동한다. PC(≥1024px)에서는 래퍼·스크롤러가 `pc:contents` 로 풀려 기존 그리드 칸·높이 정렬이 그대로다(칩·점 숨김). 재무·생산성·주간 목표 카드는 넘기기에 넣지 않는다. 스크롤바 숨김은 `.chart-snap-scroller`(globals.css).

### 업체정보 다듬기 (2026-10-09 belie)
- **CompanyInfoSalesFields**: 연매출 줄(`data-sales-line="total"`)의 머리·네 칸을 `bg-blue-50` 띠로 강조(머리 굵게 blue-900, 양끝 둥근 모서리). 띠가 끊기지 않게 표는 `border-spacing-x-0`, 칸 사이는 `px-0.5`.
- **CompanyVaultSection**: 항목 첫 줄 = 이름(어디 계정인지, `flex-1`) → 종류 select(`w-24`, inputCls 의 w-full 제거) → 삭제. 종류 칸이 한 줄을 다 쓰던 문제 수정.
- **OwnershipField (2026-11-04 재배치, 아래 줄을 대체)**: 주소지 아래 `[면적 | 소유여부 select(선택·자가·임차·임차(무상)·기타)]` 한 줄, 임차(또는 값이 있으면)면 그 아래 `role=group aria-label="임차 조건"` `[보증금 | 월세]` — 천원으로 보이고 적고 저장은 원(`wonToThousandView`·`thousandToWon`), 단위(㎡·천원)는 칸 안 오른쪽 흐리게. 목록 밖 옛 글은 disabled 「지금 값」 선택지, 다른 값을 고르면 기타메모로 옮김.
- **OwnershipField(옛, 2026-10-09)**: 「선택」 select 폐지 → 글칸. 칸을 누르면 아래 자가·임차 빠른 선택(`aria-label="소유여부 빠른 선택"`), 그 밖(무상사용 등)은 그대로 적는다. 빠른 선택으로 바꿀 때 칸의 다른 글은 기타메모로 옮김. 면적은 자가·임차와 상관없이 늘 보이고, 보증금·월세는 임차(또는 값이 있을 때)만 — `aria-label="면적·임차 조건"`. 기업정보·대표자 공용.
- **기업정보**: 4대보험 직원 | 특허 및 인증 한 줄(`pair`).
- **DesktopNav**: 캘린더 바로 아래 「주간목표」(`/weekly-goals`, Target 아이콘).

### 업체정보 기본보기 / 확장보기 (2026-10-09 belie)
- **SlotDeleteConfirmModal** (`app/(app)/payment/_components/SlotDeleteConfirmModal.tsx`): 진행건 ✕ 를 누르면 바로 지우지 않고 뜨는 확인 팝업(role=alertdialog). 「진행 N번을 지울까요?」 + 적힌 칸(기관·상품·진행률·승인/수납액·수납일·메모)만 회색 상자에, 빈 진행건이면 그렇게 안내. [취소](기본 포커스) · [진행 N 지우기](빨강). 2026-11-10: AppDialog(포털 대신 최상단 층, Esc·바깥 = 취소).
- **CompanyInfoLayoutToggle** (`components/company-info/CompanyInfoLayoutToggle.tsx`): 편집기 본문 위 [기본보기 | 확장보기] 두 칸 버튼(`aria-label="업체정보 보기 범위"`, 고른 칸 slate-800 채움). `useInfoLayout(defaultLayout)` — 화면이 정한 기본값으로 열고, 바꾸면 그 화면 종류(`salespt:company-info-layout:{basic|extended}`)에서만 기억. 팝업에서는 `onScript`·`scriptOn` 으로 세 번째 「대본」 칸이 붙는다(대본을 보는 동안 두 보기 칸은 눌리지 않은 모양, 모바일 select 에도 「대본」).
- **ContactScriptPanel** (`components/company-info/ContactScriptPanel.tsx`): 업체정보 팝업 「대본」 — [컨택 대본]·[문자 양식] 두 흰 카드(빨간 막대 제목). 읽기 모드는 줄바꿈 그대로, 문자 양식 「문자 앱」(흰 테두리 버튼, 2026-11-10 — `smsHref`(`lib/util/sms-link.ts`)로 폰 기본 문자 앱을 본문이 채워진 채 연다, `phone` prop 이 있으면 받는 사람도. 보내기는 본인)·「복사」(slate-800). 칸마다 「수정」(2026-11-06 belie — 문자 양식도 바로 고친다) → 그 칸만 textarea + 저장·취소·「대본·문자 모두 기본으로 되돌리기」(고친 적 있을 때만). 저장은 다른 칸의 지금 글과 함께 PUT. 데이터 `useContactScript`/`useSaveContactScript`(`/api/contact-script`, 로그인 계정 본인 것만).
- **CompanyInfoEditor** `defaultLayout` prop(기본 `basic`): 컨택관리·일정계약 미팅카드 = 기본보기, 실무/수납(`CompanyInfoContractSection`) = `extended`. 기본보기 = `기본_대표자_ITEMS`(이름·신용점수 / 기대출 개인) + `기본_사업자_ITEMS`(개업일 · 사업자구분 · 업종·아이템 · 연매출 4칸 · 사업자 대출 · 4대보험|특허 · 소재지 · 기타메모) — 컨택가이드 순서 그대로(적은 것 위로 올리기·거르기 없음). 확장보기 = 기존 전체 화면 + 「전체/적은 것/안 적은 것」 거르기(확장보기 안에서만). 기본보기에서 안 보이는데 적힌 칸이 있으면 아래 점선 버튼 「▾ 확장보기에 적힌 항목 N개 더 있어요 · 보기」(`hiddenFilledCount` + 사용자 추가 필드).
- **CompanyGrantFields** (`components/company-info/CompanyGrantFields.tsx`, 2026-10-25 맞춤공고 1단계 · 2026-11-05 공고필터 펼침으로 이동): `RegionSelects`(시·도/시·군·구 select, 소재지에서 계산한 값이면 「자동」, 직접 고르면 `지역시도`·`지역시군구` 저장·「자동으로」로 되돌림), `IndustryLine`(대분류 select + 「자동」 + 「제외 업종」 체크), `FeatureChips`(공고 특성 칩 `aria-pressed`, 특허 및 인증 글의 벤처·이노비즈·메인비즈는 「·자동」 고정). [기업정보] 칸 사이에는 더 그리지 않고 **GrantFilterPanel** 안에서만 쓴다(소재지는 일반 입력 칸). 표준산업분류 KsicLine 도 2026-11-06 부터 패널의 업종 줄 아래. 계산은 `lib/analytics/company-grant.ts` `grantProfile`(자동 값 저장 안 함), 행정구역 표 `lib/util/admin-regions.ts`. 설명 문구 없음(belie 원칙 ②).
- **KsicLine** (`components/company-info/KsicLine.tsx`, 2026-11-04 belie 「MSC 벤치마킹」 · 2026-11-06 「고르기·후보·복사 너무 복잡 — 공고필터로」): **GrantFilterPanel 업종 줄 아래** 한 줄 「산업분류 `[코드]` 이름 (자동) … 바꾸기」 — 업태·업종(종목, 비면 아이템)으로 KSIC 11차 세세분류 1순위(「자동」 표시) 또는 고른 값. 버튼은 「바꾸기」 하나: 코드 칩을 누르면 클립보드 복사 + AppToast 「복사됨」, 「바꾸기」를 펴면 [고른 값이 있을 때 맨 위 「자동 추천으로 두기」(빈값 저장)] · 2·3순위 · 「코드나 낱말로 찾기」(8개) — 줄 전체가 버튼이라 누르면 `표준산업분류`(04 CJ · 06 BR)에 "코드 이름" 저장하고 닫힌다. 업태·업종·고른 값이 다 비면 안 그림. [기업정보] 업종 칸 아래엔 더 그리지 않는다. 분류표 `lib/config/ksic11.ts`(220KB, 통계청 11차 xlsx·해설서 예시 낱말 1,205항목 — MSC report 에서 가져옴)은 처음 그릴 때 동적 import, 계산 `lib/util/ksic.ts`(`suggestKsic`·`searchKsic`).
- **GrantReadyChip** (`components/company-info/GrantReadyChip.tsx`): 헤더(`CompanyInfoHeader.badge`, 접기 버튼 바로 뒤 형제) 「맞는 공고 N」(emerald) — 실무/수납에서 맞는 공고(담은 것 제외)가 있을 때만, 누르면 「🎯 맞는 공고」 상자 열고 이동. 없으면 아무것도 그리지 않는다. 옛 「공고필터 n/3」 칩·펼침은 2026-11-05 GrantFilterPanel 로 옮김. `grantReadyLines`(지역·대분류·규모 조건 세 줄)는 이 파일에 남아 공고필터 펼침이 쓴다.
- **GrantFilterPanel** (`components/company-info/GrantFilterPanel.tsx`, belie 2026-11-05 「업종·소재지·공고특성이 앞에 나올 필요 없다 · PC 실무/수납에도 버튼」): 업체정보 펼침 맨 위 보기 줄에서 기본/확장보기 토글 바로 옆에 붙은(같은 높이 상자 — 테두리+p-0.5+py-1 text-xs, 2026-11-05) `GrantFilterButton` 「공고필터 n/3」(amber) / 「공고필터 ✓」(blue) — 세 조건이 다 맞아도 숨기지 않아 모든 화면·PC/모바일·팝업에서 보인다(팝업 「대본」 중엔 숨김). 누르면 보기 줄 아래 `GrantFilterPanel`: 지역(RegionSelects) · 업종(IndustryLine) · 규모(소상공인 여부) · 특성(FeatureChips), 안 된 조건은 사유 + 「채우기 →」(`useFillField` — 업체정보를 펴고 넓힌 보기·전체로 바꾼 뒤 그 칸으로).
- **CompanyInfoSalesTotals** (`components/company-info/CompanyInfoSalesTotals.tsx`): 기본보기 연매출 한 줄 — 올해·Y-1·Y-2·Y-3 합계 칸(`data-sales-totals`, `bg-blue-50` 띠, 375px 이상 4열·그 미만 2열). 반기 칸에 값이 있으면 읽기 전용 자동 합계. 상·하반기·기준 연도는 확장보기.
- **CompanyVaultSection** (2026-10-09 다듬기): 제목 한 줄 「계정 보관함 · 열림 · mm:ss 뒤 잠겨요」 + [PIN 바꾸기] — 「잠금 저장」 배지·[지금 잠그기] 제거. 항목 = ① 이름(flex-1) · 종류 select `w-20` · [삭제](`h-8` 테두리, 누르면 바로 저장 + 「「이름」을 지웠어요 · 되돌리기」 `role=status`) ② 아이디 | 비밀번호(password) 한 줄 + [보기] — 복사 버튼 없음. 메모 칸은 뺐고, 예전에 메모가 적힌 항목만 메모 칸을 보여 준다(값 보존). 열림 유지 30분(`VAULT_UNLOCK_MS`, 쓸 때마다 연장).


## DB관리시트
- 공급처 유형은 `Channel` 4종 드롭다운, 공급처는 출처 이름 자유입력. 새 업체·표·상세·가져오기에 동일 적용. 표 기본 유형/공급처 인접 표시. 미팅이 연결된 DB 의 유형은 DB정보에서만 바꾼다(2026-12-07) — 고르면 유형 칸 아래 `.db-memo-suggest` 확인 줄 「미팅도 함께 옮겨요 · A → B」 [바꾸기 | 취소](실패하면 그 줄에 `role=alert` 이유), [바꾸기] = 서버 `channel` 명령이 DB·이어진 미팅·일별 숫자를 함께 옮긴다. 원래 유형을 다시 고르면 확인 줄이 사라진다. 여러 줄 한꺼번에 바꾸기는 미팅이 잡힌 줄을 「미팅이 잡힌 DB는 DB정보에서 바꿔 주세요」로 건너뛴다. `onChannel` 을 안 넘긴 화면은 예전처럼 잠금(🔒 안내).
- `Grid`: 셀 편집, 제목 정렬/드래그 이동, 모든 열 너비·전체 행 높이 조절, 모바일 카드/표 전환. 2026-10-25: 「현재상태」 칸 제거 — 컨택결과 배지 옆 꼬리표(`resultTag`, `.sheet-result-tag`)로 미팅 뒤 진행(→ 계약·미팅취소…)과 장기관리·진행종료만 보인다(컨택결과를 다시 말하는 미컨택·DB컨택중·상담 중은 숨김). 모바일 카드 배지도 컨택결과 기준. 같은 날 추가: 「진행 단계」 칸(`stepShortcut`, 컨택결과 바로 뒤) — 미팅 잡힌 DB=「STEP 3 일정 →」(그 미팅으로), 계약 연결 DB=「STEP 4 실무/수납 →」(`/payment?row=`), 미팅 전은 「—」. 컨택결과 꼬리표는 장기관리·진행종료만. 보여줄 항목 저장 키 v7. 2026-10-26: 「도달 STEP」 칸(처음 이름 「진행 단계」) = 모든 DB 를 가장 멀리 간 단계로 분류(`stepStage`), 사이드 탭과 같은 `StepBadge` + 탭 이름 — STEP 1.5 DB관리시트(미컨택·부재·단순거절·재통화·AS신청, 회색 글자·링크 없음) · STEP 2 컨택관리(미팅예약·컨택 후 거절, 보라 → /contact) · STEP 3 일정(미팅 연결) · STEP 4 실무/수납(계약 연결). 제목 눌러 정렬(진행 순서 기준).
- `ImportDialog`(2026-12-17, v5.2 E) · PC(1024px 이상)에서 선택한 행에 공급처가 비어 있으면 공통 정보의 공급처 아래에 현재 목록의 유입일 기준 최근 두 공급처를 제안한다. 공백과 중복을 빼고, 후보가 없으면 숨긴다. 선택하면 공통 칸만 채워지고 기존 입력·검증·추가 절차가 유지된다. 행별 원문은 우선한다.
- `ImportDialog`(「＋ DB 추가」, 2026-11-07): 목록 위 버튼 하나로 연다. 첫 화면은 560px 한 줄 쌓기(폰도 가운데 팝업 `.ai-add`) — 파일 칸(엑셀·통화 녹음·통화 글) · 텍스트 붙여넣기 · 구글시트 · 「직접 입력」(`onDirect` → 새 DB 등록 창). 통화 기능이 켜진 사람(`onCallFile`)이 녹음·PDF·통화로 보이는 .txt 를 놓으면 `CallImportStep`(고른 파일 + 「오늘 14:12 · 3분 12초 · 통화 녹음」 · 채널 4개 `.ai-call-channel` · [정리 시작], 이름 속 번호가 목록에 있으면 「목록의 ○○ 통화로 올려요」, 처음이면 AI 고지) — 규칙은 `call-import.ts`(파일 가르기·녹음한 날=유입일·같은 번호). XLSX/XLS(첫 시트, 최대 5MB) 파일선택·끌어놓기, CSV/TSV·엑셀 블록·카카오톡·메타 CSV 미리보기와 검증 후 가져오기. XLSX는 필요한 첫 시트/메타 항목만 압축 해제하며 총 20MiB·10,000 데이터행/200열·변환 결과 5MiB를 제한한다(공유문자열 반복 참조도 출력량에 포함). 표시 서식 문자열은 formatter 호출 전 1,024자로 제한한다. ZIP 크기 불일치·중복 경로·손상된 XML은 저장 전에 차단하고, 한도 초과는 필요한 범위를 새 파일로 저장하도록 안내한다. 실제 등록은 기존 500건 한도를 유지한다. 맨 위 10줄 안의 시트 제목·요약 줄은 건너뛰고 전화번호+(이름·업체·사업자번호) 머리글부터 읽는다. 목록·휴지통에 이미 있는 업체(사업자번호·이름·전화 일치, `isSameLead`)는 「새 DB N건 · 이미 있는 N건 제외」로 접고 표·확인 칸 개수에서 뺀다(「보기」로 펼쳐 「중복 확인 → 따로 추가」 가능, 휴지통은 창을 열 때 1회 조회).
- `DbDetail`: 원본 DB정보와 확인된 업체정보를 구분하는 크기 조절 패널. 2026-11-12: 바깥 판이 네이티브 `<dialog class="sheet-overlay sheet-detail-overlay top-layer-plain">`(showModal) — 모양·배치 CSS 그대로, Esc·✕·어두운 바깥 누르기 = 닫기(유입 반영 저장 중엔 안 닫힘, 패널 안에서 시작한 끌기는 무시), 뒤 화면 inert, 열면 패널에 초점·닫으면 연 줄로. 안의 포털 팝업은 `PortalTargetContext` 로 이 dialog 안에 그린다.
  - 글자 칸(2026-12-03): 상담메모·업체 글자 칸은 `LocalText.tsx`(`LocalTextArea`·`LocalInput`) — 치는 글자는 칸 안에만 두고 0.3초 멈추거나 칸을 떠나거나 창이 닫힐 때 한 번 넘긴다(한 글자마다 목록 전체를 다시 그려 느리던 것). 날짜·선택 칸은 그대로 바로 넘긴다.
- DB 목록 기본 정렬(2026-12-03): `sort-rows.ts` `DEFAULT_SORT` = 도달 STEP 낮은 순(2026-12-04 belie, 12-03 「높은 순」에서 바꿈) → 같은 STEP 은 유입일 최근 순. 「기본 순서」를 고르면 받은 순서 그대로.
- 화면 오류(2026-12-03): `app/(app)/error.tsx` — 흰 「Application error」 대신 「화면을 불러오지 못했어요」 + 새로고침·다시 시도. 배포 직후 옛 조각 파일 실패(ChunkLoadError)는 1분에 한 번 저절로 새로고침, 오류 문장은 오류신고 기록(`recordError`)에 남긴다.
- `SaveFailNotice`(`SaveFailNotice.tsx`, 2026-12-26): 저장하지 못한 업체 안내 줄(빨간 테두리, `role=alert`). 저장은 그 업체만 멈추고 다른 업체는 계속 저장된다. 목록 위 = 「**업체 이름** 외 N곳 저장이 안 됐어요. {이유}」(이유가 다르면 줄을 나눈다), DB정보 창 머리줄 아래 = 그 업체 것만 이름 없이(`DbDetail` `saveFail`, 목록 위 안내는 창에 가린다). [다시 저장]은 다시 보내면 될 수 있을 때(연결 끊김·로그인 풀림, 보내는 동안 「저장중..」), [새로고침]은 다른 화면에서 바뀌었을 때, 값이 틀린 것은 단추 없이 이유만(고치면 저절로 저장). 적은 내용은 화면에 남고, 그 업체를 또 고치거나 창을 닫아도 다시 보낸다. 목록 제목 옆 상태 글자는 「저장 안 됨」. 규칙 = `db-sheet-store.ts` `failed`. 건 시각·미팅 안내 줄(`.sheet-error`, `notice`)도 DB정보 창이 열려 있으면 이 자리에, 닫혀 있으면 목록 위에(2026-12-27).
- `ContactPanel`: 기존 CompanyInfoEditor 재사용, 날짜별 상담 기록 및 미팅 생성. 등록 후 연결 정보는 기존 미팅 편집 경로가 정본. 미팅예약을 골랐거나(`book`) 이번에 날짜·시간을 고치거나 빈 소재지를 채워 칸이 다 차면 1.2초 뒤 스스로 예약 등록(예약비고·업체정보를 적는 동안은 기다리고, 그사이 창을 닫거나 접으면 그때 바로. 그 뒤에 다른 결과·장기관리·진행종료·삭제를 고르면(`picks`) 하지 않는다, 2026-12-27), 아니면 `.db-meeting-pending` 한 줄로 빠진 칸·[예약 등록]을 안내(2026-11-08). 예약을 보내는 동안(`sending`)은 칸을 모두 잠그고 그 줄에 「예약하는 중…」 — 예약되면 칸이 미팅의 값으로 바뀐다. 도달 STEP 칸은 미팅 없는 미팅예약을 「일정 미등록」으로 보인다. 2026-12-06: 「업체정보 수정 →」(일별 기록 이동) 버튼 없음 — 미팅 뒤 업체정보는 이 칸에서 바로 고친다. 미팅이 잡힌 DB 의 공급처 유형 잠금 이유는 title 대신 칸 아래 `.db-lock-hint` 글자.
- `MeetingBookedCard` (`app/(app)/db-sheet/_components/MeetingBookedCard.tsx`, 2026-11-08): 미팅이 이어진 DB 의 미팅예약 칸 아래 확인 카드 — 「STEP 2 일정에 등록돼 있어요」(방금 등록이면 초록 강조·스크롤) · 미팅 날짜·시간·장소·예약비고 · 일별 기록 컨택진행/미팅예약 +1(꺼짐이면 그 안내) · [날짜·시간 고치기](일정 변경 edit=schedule) · [STEP 2 일정에서 보기]. 값은 미팅 정본 투영만. `meetingWhen(date,time)` = 「11/12(목) 15:00」.
- `ContactDbLeads`: 일별 기록의 날짜·채널별 DB 목록 바로가기(「DB 목록 업체 N」). 유입일 이후부터 표시.


## DB관리시트 상단·SupplierSummary (2026-10-13)
- TopHeader의 선택적 pageNavigation에 DB생산/DB관리시트 탭 배치. 기존 호출 화면은 그대로 유지.
  - 2026-11-07(ADR-0037): 이 자리는 **`DbManagementTabs`**(`components/DbManagementTabs.tsx`) — [DB 목록 | 일별 기록] 두 탭, DB 목록(/db-sheet)·일별 기록(/contact) 위 띠에 같이 쓴다. 현재 탭 = 파란 밑줄·`aria-current=page`, 이동은 `useGuardedRouter`(미저장 확인). DB생산 화면 위 「DB생산 · DB관리시트」 탭은 없앴다.
  - 2026-12-06~07(ADR-0040 영업 3단계): 탭 = [DB생산(/db) | DB 목록(/db-sheet) | 일별 기록(/contact)] — 초록 알약(`bg-emerald-700`), 일별 기록은 혼용 기간에만(`DAILY_RECORD_TAB_OPEN`, 빼는 날 false → 옛 /contact 는 DB 목록 「오늘 활동」으로). 구매 기록이 빈 매입DB 공급처 수(`useMissingPurchase`)를 DB생산 탭 옆 호박색 배지로. DB 목록 머리줄 「＋ DB 추가」 바로 앞에 같은 이름·배지의 「DB생산」 단추(`.sheet-make-btn`, 폰은 글자 알약 — 아이콘만이면 못 알아본다).
- 목록 우선: 첫 행 검색·공급처별 보기·보여줄 항목·입력·가져오기. 좁은 폭에서는 필터를 다음 행으로 줄바꿈. 버튼은 공통 app-header-pill, SVG 펼침 아이콘 사용.
- 공급처 패널은 기본 접힘, 명시적인 ?view=suppliers 진입만 펼침. 사용자 펼침 상태를 영구 저장하지 않음.
- SupplierSummary DB 0건 안내는 글만(「목록 위 「＋ DB 추가」로…」) — 별도 「DB 가져오기」 버튼·`onImport` prop 없음(2026-11-10).
- SupplierSummary는 유입일 기간 안의 리드를 공급처별로 DB/상담/미팅/계약/계약률로 비교. 검색·공급처 선택으로 비교 모수가 바뀌지 않음. 행 선택은 기존 공급처 필터와 연결.
- PC 표/모바일 카드, 공급처 미입력은 마지막 비선택 행. 기본 8곳과 선택한 공급처 표시. 20건 이상만 순위 계산하며 요약문에도 표본 기준 표시. 4채널 모두 표시.
- Grid 모바일 정렬: 항목을 한 번씩만 선택, 옆 버튼으로 오름/내림 전환. 기본 순서는 방향 버튼 비활성. 기존 표 정렬·틀고정·크기 저장 유지.
- Grid 빈 목록(2026-11-10): `loading` 이면 「DB 목록을 불러오고 있어요」, 전체 DB 0건(`total===0`)이면 「아직 DB가 없어요 · 첫 DB를 추가해 보세요」 + 「＋ DB 추가」(`onAdd`), 걸러져 0건이면 「조건에 맞는 업체가 없습니다」.
- 합성 화면: tests/browser/db-sheet-supplier-server.mjs, empty/few/many/error 시나리오 지원. 운영 API 접근 없이 PGlite로 저장·조회 검증.


### DashboardFollowUps 할 일 구역 · 2026-11-24 사용자 승인 (아래 「STEP별 표」를 대체)

기획서·목업 https://claude.ai/artifact/48ThjyvvV9mhEmwsThzK9f (1단계). 계획: `docs/plans/completed/dashboard-task-zone.md`. 세는 규칙·정렬·조회는 그대로(`lib/analytics/dashboard-follow-ups.ts`, `useTodayFollowUps`).

- **DashboardFollowUpsView** (`dashboard-task-zone.css`): 화면 폭 전체 구역. 틀은 옛 카드 클래스(`.follow-ups-card.ft-card`) 그대로 — 평소 흰 판, 밀린 일이 있으면 `data-emphasis="flow"` 무지개 테두리 + `.ft-glow`(유지 — 기획서의 「빼기」 권고는 기각).
  - 머리: 제목 「오늘 챙길 일」 → 「**N**건 남았어요」(26px/800). 그 아래 안내 문구(「0건이 되면…」·「가장 급한 일이…」)는 2026-12-04 belie 지시로 없앴다.
  - 비율 막대(10px): 초록 = 오늘 처리, rose-600 = 7일 넘게 밀림, amber-500 = 밀림, blue-500 = 오늘, 회색 = 날짜 확인. 화면을 열 때 `fx-grow-x`.
  - 급한 정도 칩(`aria-pressed` 필터): 전체 / 7일 넘게 밀림 / 밀림 / 오늘 + 건수(날짜 확인은 건수가 있을 때만). 다시 누르면 풀린다. 오른쪽 끝 「✓ 오늘 N건 처리」. 폰도 PC 처럼 칩·보기 전환(단계·종류·이유) 높이 28px, 누르는 영역만 `::after` 로 세로 44px, 칩은 한 줄(넘치면 옆으로 밀기) — `.follow-ups-card button` 44px 규칙보다 강한 카드 범위 선택자로 건다(2026-12-06).
  - 줄 목록: 접힘 PC 6줄·폰 3줄(폰은 CSS `:nth-child(n+4)` 숨김) → 「남은 N건 모두 보기」(좁힌 상태면 「해당 N건…」)로 그 자리에서 펼침 → 「접기」. PC 는 안쪽 스크롤(화면 높이의 70%, 위 한도 44rem). 폰은 안쪽 스크롤 없이 페이지와 함께 내려가고(2026-12-04 belie — 목록 안을 밀면 페이지가 안 내려가던 문제), 접을 때 구역 머리가 화면 위로 지나갔으면 그 자리로 되돌린다.
  - 오른쪽(폰은 아래) 열 = **FollowUpsSidePanel**(2026-11-25): 「단계 · 종류 · 이유」 보기 전환(`.tz-views`, 미끄러지는 표시 `data-tone="paper"`). 한 번에 한 기준만 보이고 줄을 누르면 목록이 좁혀진다(다시 누르면 풀림). 보기를 바꾸면 고른 조건이 풀려, 좁히는 방법은 늘 둘(급한 정도 칩 + 이 열 하나)이다. 고른 조건은 목록 위 `.tz-picked` 「…만 보는 중 · 풀기」. 본 보기는 기기에 기억(`followups-side-view`). 그 아래 「예정된 일 · 7일 안 N건」(누르면 FollowUpsDetailPanel). 「세는 기준」 안내는 없앴다(belie 2026-11-25). PC 열 폭 19rem.
    - 단계 보기(`.tz-flow`): 사이드 탭과 같은 `StepBadge` 를 세로 흐름으로(사이를 잇는 짧은 선). STEP 1·2·3 은 건수 + 급한 정도 막대(길이 = 건수 비례). 「가장 오래 D+NN」 글은 2026-12-04 belie 지시로 뺐다. 폰은 세 칸 가로 타일(STEP 배지·건수 / 이름 / 막대, DB생산 줄·잇는 선 없음), 종류·이유는 두 칸 — 열 전체 높이를 낮췄다. 건수가 혼자 가장 많고 3건 이상이면 「몰림」(`.tz-crowded`). 옛 흐린 DB생산 줄은 3STEP 에서 뺐다(DB생산은 STEP 1 DB관리 안, 2026-12-06).
    - 종류 보기 · 이유 보기(`.tz-pick`): `lib/analytics/follow-up-work-kind` 의 분류별 건수 + 4px 막대. 이유는 한 줄에 둘일 수 있어 합계 안내를 붙인다.
  - 상태(`data-state`): `list` · `done`(0건 — 「오늘 챙길 일을 모두 끝냈어요」 한 줄 + 오늘 처리 건수) · `first`(기록 없음 — DB 등록하기) · `unconfirmed`(조회 실패로 확인된 일 없음 — 「확인 필요」, 0건·완료로 보이지 않는다). 일부 실패는 「확인된 N건」, 확인 못 한 0 은 「—」. 불러오는 중은 `fx-skeleton`(DashboardFollowUps).
  - 용어(승인): 「장기누락」→「7일 넘게 밀림」(7일~), 「경과」→「밀림」(1~6일).
- **FollowUpRow**: 한 줄 = 밀린 날수 배지(`.ft-badge`) · **업체명**(잘리지 않고 줄바꿈) · 해야 할 일 · 「STEP n 단계 · 기준일 MM.DD · 기관」 · 「열기 ↗」(`item.href`, 맨 윗줄만 `.btn-depth-blue`). 글자 부분을 누르면 줄 아래에 이유·세부 정보가 펼쳐진다. `key = item.key`.
  - 줄 안 입력칸(2026-12-03): `inline`(대시보드 페이지가 `renderInline` 으로 넘김)이 있는 줄은 「열기」 대신 「결과 입력」 단추, 폰은 줄 전체(`button.tz-tap`)가 그 단추다. 누르면 줄 아래 `.tz-inline` 에 입력칸이 펼쳐지고 맨 아래 「(STEP 이름) 탭에서 보기 ↗」. 「미팅 결과 입력」 줄(아래 연락 줄도) — `app/(app)/dashboard/_lib/useFollowUpMeetingResult`(**BoardMeetingPop** 을 그대로, 저장은 `useMeetingSaving` — 계약 장부 연결·다음 할 일 포함). 저장하면 줄이 빠지므로 토스트·장부 연결 확인·삭제 확인 창은 페이지가 띄운다(`elements`). `.tz-inline` 안에서는 사유 빠른 선택 칩(`.wb-presets`)이 PC 에서도 보인다. 오늘 미팅은 시작 시각이 지나면 이 줄에서 바로 적을 수 있다(결과를 묻는 줄 이름과 알림은 3시간 뒤 그대로). 미팅 뒤 답을 물을 줄(`next:`, 2027-01-02)은 단추가 「답 고르기」이고 같은 창이 「답이 왔나요?」만 보인다.
  - 연락 줄 입력칸(2026-12-04): 첫 연락·다시 연락 줄(`initial`·`recontact`)도 「결과 입력」 — `app/(app)/dashboard/_lib/useFollowUpLeadContact.tsx` 의 패널이 DB관리 탭 DB정보 창과 같은 입력(대표·전화 걸기 링크 · 컨택결과 6칸 `.wb-acts.tz-lead-acts` · 부재면 「건 시각」 `CallHourSelect`(`.tz-lead-hour`, 지금 시각으로 채움 — 2026-12-26) · 다음 연락일 익일/1주일/1개월 `.tz-lead-picks` · 미팅예약이면 날짜·시간·장소·예약비고 · 상담메모 · 「다음 연락일만 정하기」·장기관리·진행종료)을 보이고, 같은 서버 명령(`POST /api/db-sheet` contact·schedule·save+meeting·stage)으로 저장한다. 맨 아래 링크 글자는 `「{STEP 이름} 탭에서 보기」`.
  - 진행건 줄 입력칸(2026-12-04): 「진행기관과 다음 할 일 확인」·「다음 할 일 정하기」 줄(`stalled`, 진행건 번호 있음)도 「결과 입력」 — `app/(app)/dashboard/_lib/useFollowUpStalledWork.tsx` 의 패널이 실무/수납 탭 진행건 카드와 같은 입력(진행 n · 상품 · 진행률 머리 줄 · 진행기관(비었을 때만, 지난 기관 자동완성) · 다음 할 일 제목·날짜·시각(기본 내일 09:00) · 「중도중지로 바꾸기」)을 보이고, 같은 저장(계약 PATCH 로 그 진행건 기관 → POST /api/todos 로 같은 기관·진행건 번호 할 일)을 쓴다.
  - 할 일 줄 입력칸(2026-12-04): 직접 적은 할 일 줄(`todo:`)도 「결과 입력」 — `app/(app)/dashboard/_lib/useFollowUpTodo.tsx` 의 패널이 실무/수납 탭 할 일 줄과 같은 순서(제목·기관·진행·예정 머리 줄 · 결과 한 줄 · 다음 할 일 제목·날짜·시각 · 「못 했어요 · MM/DD로 미루기」)를 보이고, 같은 저장(PATCH /api/todos/:id 로 완료·결과 또는 예정일·시각 → 다음 할 일은 POST /api/todos, prevId 연결)을 쓴다.
  - 업체 장기관리(2026-12-04 belie 「장기관리 처리 버튼, 일괄은 말고」): 진행건 줄·할 일 줄 입력칸 아래 링크 「업체 장기관리로」(확인 창) — 실무/수납 탭 배너 토글과 같은 값(`stagePatch(cp, "장기관리")`)을 계약 PATCH 로 저장해 그 업체 줄이 모두 빠진다. 줄마다 한 업체씩, 일괄 처리 없음. 컨택 줄은 기존 「장기관리」 단계 버튼.
  - 통화 버튼(`.tz-call`, 2026-12-04 belie 「모든 할 일에 통화 버튼」): 업체 번호가 있는 줄마다 둥근 📞(`tel:`) — 폰에서만 줄 오른쪽 44px(PC 는 전화를 걸 수 없어 숨김, belie 2026-12-04). 번호는 `app/(app)/dashboard/_lib/useFollowUpPhones.ts` 가 DB관리시트 업체에서 찾는다(연락 줄 = 그 업체, 나머지 = 띄어쓰기·(주)를 뺀 같은 업체명). 못 찾으면 버튼 없음.
  - 부 선택 칩(2026-12-04 belie 「밑줄로 덩그러니 있는 것 보기 안 좋아」): 입력칸 아래 `.wb-links`(다음 연락일만 정하기·장기관리로 넘기기·진행종료·중도중지로 바꾸기·업체 장기관리로·미루기)를 점선 아래 둥근 칩으로 — 되돌리기 어려운 것(`data-tone="danger"`)은 붉은 글. 「(STEP) 탭에서 보기 ↗」(`.tz-inline-open`)는 연파랑 바탕 테두리 단추(폭 전체). 일정 탭 원본(week-board.css)은 그대로.
  - 펼친 창의 크기(2026-12-28 belie 「작은 것 기준으로 전부 맞춰」): `.tz-inline` 안의 한 줄짜리 칸·단추는 폰·PC 모두 32px 하나, 여러 줄 메모만 56px(업체정보 편집기 `CompanyInfoEditor` 와 길찾기 펼침은 제외). 폰은 단추만 보이지 않는 누름 영역 44px, 글자 칸 14px·PC 13px. 연락 결과 6칸은 3칸씩 두 줄. 「일정·업체명 고치기」(`BasicEditDetails` 의 `.wb-basic`)의 날짜·시간은 좁으면 두 줄로 바뀐다. 빌려 쓰는 week-board.css 는 바꾸지 않아 일정·캘린더 탭은 그대로.
  - 폰(1024px 미만, 2026-12-02 belie 「모바일은 더 간추려」): 펼침 단추·「열기」·펼친 상세를 숨기고 배지 + `.tz-tap` 링크 하나(줄 전체를 덮음, 44px 이상)만 보인다. 링크 안은 두 줄(2026-12-04 belie 「세 줄 부담·겹치는 정보」): 업체 / 해야 할 일 + 회색 꼬리(`followUpPhoneNote` — 이유·할 일·사실 칸과 겹치지 않는 기관·시각·장소·채널만, 「기관 미정」 제외, 없으면 꼬리 없음), 각 한 줄 말줄임. 이유(「다음 할 일 비어 있음」 등)는 할 일 문구가, 밀린 정도는 D+ 배지가 이미 말하므로 폰 줄에서 뺐다. `followUpPhoneReason` 은 「예정된 일」 창 날짜별 목록만 쓴다. PC 는 그대로.
  - 펼친 상세(`.tz-detail`, 2026-11-25): 두 묶음으로 나눈다 — 「이 일이 뜬 이유」(`.tz-detail-why`, 이유를 한 줄에 하나씩 굵게)와 「정보」(`.tz-detail-info`, 이름표 위·값 아래 칸을 가는 세로선으로 구분). 폰은 위아래, PC 는 좌우(가운데 가는 선). 상세 한 줄(`detail`)은 이유·할 일·정보 칸과 겹치는 조각을 빼고(`followUpDetailNotes`) 남는 것(상품·채널·장소)만 정보 아래 `.tz-detail-note` 로 보인다.
  - 종류 칩(`.tz-kind`, PC 전체): 배지 옆 같은 폭, 색 없이 아이콘 + 두세 글자(연락 · 날짜 · 미팅 · 기록 · 정하기 · 할 일) — 색은 급한 정도만 쓴다. 이유 칩(`.tz-reasons`, 줄 본문 칸 760px 이상): 「열기」 왼쪽에 점선 테두리로 최대 두 개(기관 없음 · 다음 할 일 비어 있음 · N일 넘게 멈춤 …). 좁은 PC 는 이유 칩과 「STEP n 단계」 글자(`.tz-meta-step`)를 빼 「열기」가 늘 같은 줄(PC 줄 격자 다섯 칸, 「열기」 = 다섯째 칸). 폰 줄은 칩 없이 그대로.
- ~~FollowUpsDetailPanel~~: 「예정된 일 · 7일 안」 목록 창 — 2026-12-04 belie 「안 볼 것 같아」로 단추·창·`useFollowUpsPopover` 를 함께 없앴다.
  - 폰(768px 미만, 2026-12-02): 표를 숨기고 날짜별 목록(`.ft-days`)을 보인다. 날짜 제목 `upcomingDayLabel`(「내일 · 11.26 목」·「모레 · …」·「11.28 토」), 줄 = 시간(없으면 「종일」) · 업체 · 해야 할 일 · (있으면) 남는 조각, 줄 전체가 링크(누르면 창이 닫힌다). 펼침 없음.
- **오늘 N건 처리** (`useHandledToday`): 서버 기록 없이 `localStorage["followups-handled-today"] = { date, who, peak }`. 그날 본 남은 건수의 최댓값 − 지금 남은 건수(어림값). 계정이 다르면 새로 센다(`who` = 계정 표시의 짧은 해시), 조회 일부 실패·관리자가 다른 사람 화면을 볼 때는 세지 않는다. 저장소를 못 써도 화면은 그대로.
- **움직임 2가지(belie 2026-11-24)** — 그 밖의 새 애니메이션은 없다.
  1. 이어지는 전환 `useZoneTransition`: View Transitions(`document.startViewTransition` + `flushSync`). 펼침/접기·0건 접힘(과 반대)은 구역 상자까지(`html.tz-vt.tz-vt-zone`), 칩·단계 필터는 줄만(`html.tz-vt`) — 남는 줄은 미끄러지고 빠지는 줄은 사라지고 새 줄은 나타난다. 240ms `cubic-bezier(0.2, 0.8, 0.2, 1)`. 전환 중에만 클래스가 붙고 root 는 전환에서 뺀다(페이지 전체 깜빡임 없음, 다른 화면 영향 없음). 줄 이름 = `followUpTransitionName(item.key)`, 앞쪽 6줄만. 연타하면 앞 전환을 건너뛴다. **미지원 브라우저·동작 줄이기 = 즉시 전환.** 구역 아래 구역들은 전환에 넣지 않아 높이가 바뀌면 즉시 옮겨 간다.
     - 구역 높이가 바뀌는 전환(`tz-vt-zone`)에서는 구역 아래 묶음도 이름을 받아 함께 움직인다(2026-11-25): 대시보드 page 의 `data-tz-after="1~5"`(폰 매출 띠·성과 제목·성과 묶음·차트·수료생 목표) + `.push-prompt`. 순번은 겹치면 안 된다(겹치면 전환 전체 취소 — 시험으로 고정).
     - 좁혀 둔 조건(칩·단계)에 맞던 일이 조회 변화로 하나도 안 남으면 조건을 풀고 목록을 접는다(2026-11-25). 사용자가 직접 고른 0건 조건은 그대로 두고 「전체」 안내를 보여 준다.
  2. 선택 바탕이 옮겨 가는 칩 `useSlidingThumb` + `components/motion/sliding-thumb.css`: 눌린 칩의 자리·크기를 재서 표시(`.slide-thumb`, 장식 `aria-hidden`)를 옮긴다(transform·width·height 220ms, 동작 줄이기 = 즉시). 층 = 칩 흰 바탕(`::before`) → 표시 → 글자, 칩 묶음은 `position:relative; isolation:isolate`. 못 재면 표시 없이 칩이 제 바탕을 쓴다. 적용: 급한 정도 칩(`data-tone="ink"`), 대시보드 기간 칩(`PeriodPicker slidingIndicator`, `data-tone="accent"` — **기본 꺼짐**, 실무/수납·DB관리 유입일은 그대로). 기간 칩(`PeriodPicker slidingIndicator`)은 칩만 제 묶음(`[data-period-chips]`, `relative isolate`)으로 싸고 날짜 입력은 그 밖에 둔다 — 격리된 층 안에 두면 달력(`.date-pop`)이 갇혀 아래 「오늘 챙길 일」 구역에 가린다(2026-12-01 수정).
  - 0건이 된 순간의 체크는 기존 `fx-check-pop`.
- **DashboardActionOverview**: 「성과」 묶음만 — DOM 순서 주간 목표 → 진행건(PC 숨김) → 생산성. PC 2단(`repeat(2, minmax(0,1fr))`). 수료생 예외(목표 카드 접힘·폰은 맨 아래) 유지.

### DashboardFollowUps STEP별 표 · 2026-10-14 사용자 승인 (2026-11-24 할 일 구역으로 대체 — 기록용)

- **DashboardActionOverview**: PC 왼쪽 진행건→오늘 챙길 일, 오른쪽 생산성→주간목표. 두 열 하단을 stretch/flex로 맞추며 내용이 넘치면 함께 늘어난다. 모바일 실제 교육주차별 순서 유지, 모든 카드 처음부터 표시.
- **DashboardFollowUpsView** 글자 크기(2026-11-16 belie 「폰트가 더 커야」, `followups-table.css`): 단계 이름 14px(전 PC 12·폰 11), 건수 15px(전 13), 열 제목 12px(전 11), 「예정된 일」·「날짜 확인」 13px(전 11). 제목 「오늘 챙길 일」·전체 건수는 다른 판 제목과 같은 14px 그대로. 폰 열 폭(`minmax(0,1fr) 3.4375rem 2.6875rem 2.6875rem`)은 그대로다.
- **DashboardFollowUpsView**: 펼친 표는 폰·좁은 창(기준일 열이 숨는 곳)에서 「해야 할 일」 아래 작은 줄로 `MM.DD · 기관/상태`(`.ft-action-sub`)를 보이고, 줄 높이를 줄이려 할 일·「열기」 모양은 34px·누르는 범위는 투명 `::after` 로 44px 유지(2026-11-08). STEP 2(DB관리)/3/4 행(2026-11-07 1.5 행을 STEP 2 로 합침 — 첫 연락·재연락은 kind 로 구분)과 장기누락(7일~)·경과(1~6일)·오늘 열. 정상 0건은 회색 0으로 항상 표시. 데이터 조회·재시도·집계는 기존 DashboardFollowUps 책임.
- STEP 호버/클릭으로 긴급순 표, 숫자는 해당 구간, 전체 숫자는 전체 미처리. 긴급도/업체·진행건/해야 할 일/기준일·기관/바로가기. 행 상세에 이유와 전체 facts. PC 7행 스크롤 없이 표시, 더 많거나 작은 높이는 팝업 내부 스크롤.
- 모바일은 기준일·기관을 행 상세로 옮겨 가로 넘침 방지. click/tap/키보드로 조작 가능. 바깥 클릭·Escape·닫기 및 hover 영역 이탈 닫기. 빈 상세는 “지금 처리할 일이 없어요”.
- 부분 조회 실패는 확인된 건수·재시도, 미확인 0 대신 —. 날짜 확인 항목 및 미래 7일 별도 표시. 기존 DB 미지원·5분 조회·저장 무효화 유지.
- 주간목표 날짜는 제목 영역에서 주차명 옆에 표시, 좁을 때 같은 제목 영역에서 자연 줄바꿈. 주차 이동·화살표·PT과제 유지. 정성목표(PT과제)는 왼쪽, 정량목표(생산→계약)는 오른쪽. 가용 폭에 따라 링48~80px, 좁은 칸은 정성목표 위·정량목표 아래 및 링44~54px.
- PC 오늘 챙길 일 팝업은 카드 오른쪽 공간300px 이상에서 우측10px에 표시. 선택행 높이 기준·뷰포트 내부로 보정. 좁은 표는 열 너비 축소, 420px 이하는 기준일/기관을 펼침으로 확인. 모바일은 화면 내부 배치 유지.
- 진행건 hover 동작은 기존 유지. 표 화면만 바꾸며 실제 집계·DB 저장에는 변경 없음.
- **2026-10-23 카드 옷·강조**: 카드는 영업생산성 상자와 같은 indigo-50→purple-50·indigo-200 테두리·제목 indigo-900·전체 숫자 purple-700. 경과·장기누락이 있으면 `data-emphasis=flow` — 3px 사선(135°) 무지개 테두리가 3.5초 한 바퀴(움직임 줄이기 = 정지). 2026-10-25: 테두리 바깥으로만 같은 무지개 빛이 번짐(두 겹 2px·6px 흐림, 같은 색·속도) — 층 = 카드 배경 무지개 → `::before`·`.ft-glow` 빛 → `::after` 안쪽 면 → 글자. 조회·집계는 `useTodayFollowUps`(카드·빠른 보기 공용 훅).
- **FollowUpsLauncher** / **FollowUpsLauncherView** (2026-10-23): 대시보드 밖 로그인 화면 우하단(2026-10-24 이동) 56px 원형 버튼(indigo→purple, 달력+체크) + 빨간 건수 배지(0이면 숨김). 누르면 버튼에서 원형으로 퍼지는 창(clip-path 0.48s) — 긴급순 5건(배지·업체·할 일·STEP, 「열기」=표와 같은 목적지). 아래 줄(2026-10-25): 왼쪽 「🐞 오류신고」 · 오른쪽 「대시보드에서 N건 더 보기 ↗」(0건이면 「대시보드에서 전체 보기」). ×·Esc 닫기 후 초점 버튼 복귀, 바깥 누르기 닫기, `aria-expanded`/`aria-controls`. 대시보드·관리자 본인 화면은 숨김. 모바일은 탭바 위 오른쪽, PC는 화면 오른쪽 아래(24px). 스타일 `components/dashboard/followups-launcher.css`.
- **BugReportDialog** / **AnnotateCanvas** (2026-10-25, `components/bug-report/`): 오류신고 창(body 포털, z 60). 2026-11-12: 최상단 층 `<dialog class="br-backdrop top-layer-plain">`(useTopLayerDialog, 모양 그대로) — Esc·✕ = 닫기(설명·직접 올린 사진·표시가 있으면 묻는다, 그림판 중 Esc 무시), 바깥 누르기로 안 닫힘(입력 창). 「캡처하러 가기」 동안은 창이 빠지고 돌아오면 다시 모달. 그림 = PC 실제 탭 한 장(「이 탭 공유」 허락, 찍는 순간 개인정보 회색 가림) · 휴대폰·거절이면 「📷 화면 캡처하러 가기」(창 숨김 + 아래 「캡처했어요 · 신고로 돌아가기」 알약 버튼 `.br-return`) / 「🖼 사진 붙이기」(file input)·Ctrl+V. 미리보기(누르면 그림판, 바꾸기·빼기) · 문제 종류 칩 6개(radiogroup, 필수) · 설명 textarea · 보내기 → 「접수했어요」. AnnotateCanvas = 빨간(#dc2626) 박스·펜·글자 + 가리기(진회색 #334155 채움) + 되돌리기·전체 지우기·취소·완료(합친 JPEG 반환). 찍기·가림 `capture.ts`, 최근 오류 `error-log.ts`, 스타일 `bug-report.css`. 터치 화면 누름 영역 44px.
- **FollowUpsLauncher** / **FollowUpsLauncherView** (2026-10-23): 대시보드 밖 로그인 화면 우하단(2026-10-24 이동) 56px 원형 버튼(indigo→purple, 달력+체크) + 빨간 건수 배지(0이면 숨김). 누르면 버튼에서 원형으로 퍼지는 창(clip-path 0.48s) — 긴급순 5건(배지·업체·할 일·STEP, 「열기」=표와 같은 목적지)·나머지 N건·대시보드에서 전체 보기. ×·Esc 닫기 후 초점 버튼 복귀, 바깥 누르기 닫기, `aria-expanded`/`aria-controls`. 대시보드·관리자 본인 화면은 숨김. 모바일은 탭바 위 오른쪽, PC는 화면 오른쪽 아래(24px). 스타일 `components/dashboard/followups-launcher.css`.
- **VersionUpdateBanner** (2026-10-26, `components/app-version/`): 로그인 후 화면 공통 새 버전 알림. 서버 `/api/version` ≠ 화면 버전이면 아래 가운데 남색 알약 「● 새 버전이 나왔어요 · 버전명 · [새로고침] ×」(role=status). 모바일은 탭바·빠른 보기 버튼 위, PC 는 아래 20px. z 50. 좁은 화면(<480px)은 버전명을 둘째 줄로. 스타일 `version-banner.css`.
- **StepBadge** (2026-10-26, `components/ui/StepBadge.tsx`): 「STEP n」 둥근 배지 — 사이드 탭(DesktopNav)과 DB관리시트 「도달 STEP」 칸이 같이 쓴다. 1 blue-100/800 · 2 emerald · 3 violet · 4 rose(1.5 배지는 2026-11-07 ADR-0037 로 없앰 — 「컨택 전」 DB도 STEP 2 배지에 이름 「컨택 전」). text-xs bold, px-1.5 py-0.5.

## DB관리시트 통화 정리 앞단 (2026-11-03, plan call-summary PR-5a)
- 묶음 `CallUi.tsx`(`useCallUi(rows)` → `slot`·`bar`·`layer`) — 페이지는 Grid `callSlot`·DbDetail `callBar` 와 대화상자 층만 꽂는다. `GET /api/calls` 404(스위치 밖)면 아무것도 그리지 않아 카드 모양이 그대로.
- `CallDial`(`CallDial.tsx`): `CallButton`(lucide Phone, 모바일 카드 오른쪽 52px 칸 — 아이콘에 초록 동그라미 green-100/#15803d, DB정보는 「전화 걸기」 `.dbs-call-dial` 진한 초록 바탕·흰 글자(2026-11-05 강조), 번호 없는 줄은 같은 폭 빈칸) · `CallChip`(`.dbs-call-chip` 녹음 필요 slate·정리 중 blue-50·확인 필요 blue-100 굵게·정리 실패 red-50) · `CallDialDialog`(앱 이름 `.dbs-choice-link` — 누르면 바로 걸고(익시오·에이닷은 폰 기본 통화 앱으로 tel:, 처음 한 번 「설정 › … › 익시오」 안내 — PR-9), `.dbs-check` 「다음에도 이 앱으로」 기본 켬. 녹음 앱은 번호를 크게(`.dbs-call-number`) + 한 줄 안내) · `CallUploadDialog`(폰별 안내 한 줄 `.dbs-call-lead`, 아이폰은 「녹음 대신 받아쓴 글 붙여 넣기」 `.dbs-text-button`, Android는 일반 시스템 파일 선택기 「내 파일에서 고르기」(기본 전화 앱: 내 파일 › 내장 저장공간 › Recordings › Call), 녹음은 기존 14MB 제한. 파일 고르기는 녹음과 받아쓴 통화 내용(.txt·.pdf, 글만 뽑아 보냄 — PR-7)을 함께 받음, 고른 녹음 `.dbs-file` + 판정 한 줄(맞아요 green·번호가 달라요/시각 차이 amber·파일 오류 red), 이 폰에서 처음 보낼 때 외부 AI 고지 3줄 `.dbs-call-notice` + 「자세히」 — PR-6). 모두 `SheetDialog`·recording.css 대화상자 부품 재사용, 스타일 `call.css`. **글자 원칙(belie 2026-11-04)**: 50대·디지털 비친숙 기준 — 제목이 한 말은 다시 쓰지 않고, 버튼은 할 일 이름(올리기·그래도 올리기·저장하기), 안내는 한 줄, 드문 설명은 접기. 크기는 토큰 단계 그대로(큰 글씨는 글자 크기 단계 `--font-scale`).
- `CallScriptSheet`(`CallScriptSheet.tsx`, 2026-11-07 모바일 기획 2판 ①②): 📜 대본 창. DB정보 「통화」 줄 끝 `.dbs-call-script` 「대본 보기」(lucide ScrollText, 폰 430px 이하 한 줄 전체)로 열고, 📞 로 실제로 건 뒤 거는 창이 닫히면 열려 있다(전화 앱에서 돌아오면 대본이 먼저). 대본이 열린 동안 「방금 통화하셨나요?」는 미뤘다가 닫으면 묻는다. 내용은 업체정보 「대본」 탭과 같은 `ContactScriptPanel`(그 길도 그대로) — 이 창은 DB 줄 번호를 `phone` 으로 넘겨 「문자 앱」이 받는 사람까지 채운다. `SheetDialog` + 아래 [닫기], 글자 14px `.dbs-call-script-body`.
  - 「정리 기다리는 통화 N건」 줄(`useCallUi().strip`, `.dbs-pending-strip`, 2026-11-07 ③): DB관리시트 목록 맨 위. 최근 7일 통화 중 녹음 필요·정리 실패·확인 필요만 센다(정리 중 제외), 0건이면 없음. 누르면 그 업체만 걸러 보기(`aria-pressed`, 다른 필터 위에 한 겹), 다시 누르면 전체. 파랑 blue-50 바탕·44px.
- 규칙(`call-client.ts`): 파일 이름 번호 ≠ 📞 번호 또는 시각 30분 초과 → 한 번 묻기, 받침 따라 을/를·로/으로. 상태 `use-calls.ts`: 정리 중이면 4초 폴링, 📞 뒤 돌아오면 묻기(sessionStorage).
- `TodayActivity`(`TodayActivity.tsx`, 2026-11-07 belie 「일별 기록을 사이드로」): DB 목록 화면의 「오늘 활동」. 닫혀 있어도 살짝 나와 있다 — 폰·태블릿은 화면 아래 띠(제목·날짜·「펼치기」, 생산›유입›컨택›미팅 흐름 4칸, 「＋ 현수막 게시」 칩(산 현수막이 있을 때만); 목록 아래 여백 `.has-today-activity`), PC 는 1600px 이상에서 오른쪽 아래 288px 카드(목록 표 안쪽 아래 여백 340px로 마지막 줄을 카드 위까지 올림), 1024~1599px 에서는 「오늘 활동 · 흐름 4칸 숫자 · 펼치기」 한 줄 띠 `.ta-pc-pill`(목록 표 높이를 60px 줄여 띠 위에서 끝남, 띠 아무 데나 눌러 펼침; 2026-11-09 belie 「애매하게 줄이면 DB관리시트를 가려버린다」「수치는 보이도록」) — 「오늘 챙길 일」 떠 있는 버튼(오른쪽 24px·56px) 왼쪽 `right: 96px`(같은 4칸 세로 + 버튼 두 개; 폰·태블릿은 그 버튼을 띠 위로 올림, db-sheet.css `body:has(.has-today-activity) .fl-root`, 2026-11-08; PC 에서 그 창(`.fl-pop[data-open=true]`)을 열면 카드가 `right: 396px` 로 0.3초 비켜 가려지지 않음 `.ta-pc-card`). 펼치면 폰은 아래 60dvh, PC 는 사이드 패널 대신 닫힘 카드 자리(오른쪽 끝 `right: 96px`·아래 붙음)에서 min(480px, 100vw−128px) 폭, 내용 높이(최대 min(78dvh,720px), 넘치면 안쪽 스크롤) 카드로 위·왼쪽으로 커짐(2026-11-08 belie 「제자리에서 확장」, `ta-grow` clip-path 0.26초, PC 바깥 어둡게 10%; z 60·61, 머리줄 위·대화상자 아래, 바깥 누르기·Esc·닫기; 폰은 띠를 위로 쓸면 열리고 펼친 머리를 아래로 쓸면 닫힘, 손잡이 막대 표시, 폰은 아래에서 0.28초 미끄러져 들어옴 `.ta-sheet`, 움직임 줄이기면 바로). 펼친 내용 = 흐름 4칸 · 채널별 표(읽기 전용, 네 칸이 모두 0인 채널은 빼고 다 0이면 「아직 오늘 기록이 없어요」) · 매입DB 유입대기 N개(= max(0, inflowWaitBase − 오늘 매입DB 유입), 매입DB 생산이 있거나 대기가 있을 때만, 2026-11-08) · 「목록에 없는 활동」 현수막 게시(제목 옆 「재고 N개」 알약, 0이면 빨강; 닫힘의 「＋ 현수막 게시」 칩에도 「재고 N」) −1 · 장수 칸(직접 입력, Enter·칸 벗어나면 저장, Esc 취소) · ＋1·＋5·＋10(재고 = bannerStockBase − 오늘 게시; 산 현수막이 없으면(`bannerOrderQty` 0 — 재고 base 는 오늘 게시를 더한 값이라 구매 여부로 보지 않음) 이 칸과 「＋ 현수막 게시」를 그리지 않음, 재고보다 많이 늘리면 저장하지 않고 「재고가 N개뿐이에요」; 닫힘의 「＋ 현수막 게시」는 패널을 열고 장수 칸에 커서, 2026-11-08 대량 게시) · 「일별 기록에서 고치기 →」. DB 추가 입구는 목록 위 「＋ DB 추가」 하나 + 빈 목록 안내 버튼뿐 — 이 패널·공급처 성과 창에는 두지 않는다(2026-11-10 belie 「추천대로」, `onAdd` prop 제거). 펼친 머리의 날짜 양옆 ‹ ›(하루 전·하루 뒤, 오늘보다 뒤는 막힘)로 지난 날을 그 자리에서 넘겨 봄 — 제목 「지난 활동」·날짜 초록·「오늘로」 알약, 표·유입대기·현수막 게시도 그날 기준(현수막 게시 저장도 그날로), 읽는 동안 내용 50% 흐림, 그날 기록을 못 읽으면 안쪽에 한 줄 안내, 닫으면 오늘로 돌아옴(2026-11-08 belie). 닫힘 띠·카드는 늘 오늘. 숫자는 `useDay(보는 날)` 그대로(DB 목록 집계 포함), 현수막 게시 수는 `useSaveMetrics` 로 현수막 줄만(읽은 값 그대로 + production) 보낸다. 일별 기록을 못 읽는 계정은 그리지 않는다.
- `CallConfirmScreen`(`CallConfirmScreen.tsx`, PR-5b): 목록 위를 덮는 「통화 정리 확인」(`.dbs-cc`, z 200 → 2026-11-12 최상단 층 `<dialog class="dbs-cc top-layer-plain">` — DB정보 「확인하기」로 열어도 위에 보인다. Esc = 「나중에」 같은 닫기(고친 게 있으면 묻는다), 닫히면 연 버튼으로 초점). 통화 알림(`.dbs-call-toast`)은 `popover="manual"` 로 최상단 층에 띄워 DB정보 위에서도 보이고 눌린다(지원 안 하는 브라우저는 그대로 fixed). 폰 한 줄 · PC(1024~) 왼쪽 440px 요약·미팅·컨택결과 / 오른쪽 업체정보, 아래 고정 줄([나중에]·[저장하기], 막는 이유만 호박색). 못 물어본 질문은 이름으로 한 줄(`.dbs-cc-miss`, 없으면 안 보임). 컨택결과는 DB정보와 같은 드롭다운이고 미팅 카드를 만들면 숨김. 업체정보 줄 `.dbs-cc-row`(체크 · 민감 violet 꼬리표 · 지금 값 amber 「지금: …」 · 들은 말), 지금 값과 같은 칸은 숨김. 사업자구분·과세유형은 업체정보와 같은 5개 선택지(`BIZ_TYPE_OPTIONS`) 드롭다운 한 줄(PR-8). 입력칸 높이는 날짜·시간·글 모두 38px. 규칙은 `call-confirm-model.ts`(칸 상태·기본 체크·업체 기준 연도로 매출 옮기기·확정 본문). 업체명·대표가 빈 줄(「＋ DB 추가」로 녹음부터 올린 새 DB)은 맨 위 「새 DB」 칸(`.dbs-cc-new` — 채널 배지·유입일·전화 + AI가 들은 업체명·대표 입력, 저장 때 빈 칸만 채움).
- 통화 정리 삭제(2027-01-02 belie 「녹음파일 잘못올려서 발생한 녹취분석내용 삭제」): 「통화 정리 확인」 맨 위 오른쪽과 DB정보 「통화」 줄의 빨간 글자 버튼 `.dbs-call-del` 「삭제」. 확인 창 뒤 `POST /api/calls/[id]/discard` — 받아쓴 글·AI 원답·정리 내용·남은 녹음을 비운다. 정리 중에는 버튼이 없고, 이미 저장한 통화는 409 문구. 오늘 올린 수(하루 상한)는 줄지 않는다.
- 합성 화면: `node tests/browser/call-summary-front/server.mjs` → `?s=list|pick|copied|upload|upload-ios|file-ok|file-warn|bar|confirm|confirm-nomeet`.

## DB관리시트 기록 선택·삭제 안전 (2026-10-15)
- `SheetDialog`: 기존 제품 색·폰트·간격을 사용하는 접근 가능한 팝업, 닫기/초점 복귀.
- `SupplierInput`: 계정별 저장된 공급처 선택·부분검색·키보드 이동 및 자유 입력. 선택을 강제하지 않는다.
- `DirectInputDialog`: 직접 등록 — 「STEP 2 유입에 반영」 체크 하나(기본 켬). 상담·미팅은 항상 STEP 2에 기록(2026-10-25 belie: 「상담·미팅 반영 설정」 제거, `RecordingOptions` 삭제 — 유입 토글과 중복, 운영 사용 0건).
- `DuplicateDialog`: 동일 연락처/업체 후보를 알리고 기존 업체 열기 또는 별도 업체 추가를 명시적으로 선택.
- `RecordingDialog`: 서버 계산 미리보기 후 영구삭제 확인(2026-10-25부터 삭제 전용 — 기록 설정 진입 제거). 실패 시 입력 유지, 복잡한 연결건 삭제 차단.
- `InflowStatusCell`: 실제 서버 기여의 반영됨/count1·미반영/count0만 정상 표시. 투영 누락/모순은 새로고침 안내 alert·편집/write0. PC 비편집 목록과 모바일 iconOnly는 기존 열너비/48px 행을 보존하는 경고 아이콘+오류 짧은 표기이며 전체 안내를 aria-label/title에 보존한다. 상세의 오류 안내는 전체 문장을 표시하고 유입 편집 선택지를 만들지 않는다. 정상 목록 배지는 DB정보만 열고, 유일한 편집 토글은 업체명 옆에 배치. preview 차단 사유 확인 후 기존 revision-bound configure를 호출하며 pending 중 중복 입력·닫기 차단, 실패 시 기존 상태를 유지한다.
- DB정보 머리줄(2026-11-01 belie): 왼쪽 「DB정보」·업체명, 오른쪽 끝에 [유입 반영 토글 | ✕ 닫기] 한 줄. 유입 반영은 세로선으로 닫기와 구분하고, 모바일(≤767px)에서는 「유입 반영」 글자를 토글 위에 작게 쌓아 닫기와 같은 줄에 둔다(줄바꿈 없음).
- `InflowRecordingDialog`: 기존 standalone 영향 미리보기·확인 컴포넌트는 보존한다. 현재 DB관리시트의 기본 진입에는 연결하지 않으며, 목록 배지→DB정보의 헤더 편집과 기존 상담·미팅 설정 경로가 현행 UI다.
- `ImportResultNotice`: 저장 성공 후 목록 추가건수·유입 반영건수·날짜/채널별 결과. 닫기 전 유지.
- `ImportDialog`: 가져오기 선택과 유입기록 체크 분리, 기본 전체 체크·부분 체크·전체 해제, 상담/미팅 설정. PC 전체 열·5행 기준, 모바일 라벨 필드.
- `TrashTable`(`app/(app)/trash/_components`, 2026-10-28 앱 휴지통): 지운 할 일·미팅·DB관리시트를 한 표로 — 체크·종류 배지·이름(휴대폰은 내용을 이름 아래)·지운 때. 행을 눌러도 고르기(누름 색), 되살릴 수 없는 줄은 흐리게+이유·선택 불가. 되살리기만(영구 삭제 없음), 아래 붙는 「N개 골랐어요 · 되살리기」 막대. 데이터 `lib/service/trash.ts`, 진입 = 로고 메뉴 「휴지통」.
- `DeletedMeetings`, `MeetingSafetyDialog`, `use-meeting-delete-confirm`: 삭제 전 일정 변경 우선 안내. 삭제된 단순 예약은 원래 ID로 복원; 계약·후속 미팅 이력이 연결된 복합건은 별도 안내로 개별 복원 차단.
- `use-draft-remove-confirm`: 아직 등록 안 한 새 미팅 카드의 「✕ 삭제」. 업체명·장소·시간·비고·업체정보 중 적은 게 있으면 「적던 미팅 카드를 지울까요?」(돌아가기 / 카드 지우기)를 묻고, 빈 카드는 바로 지운다. 컨택 −버튼 동작은 그대로.
- `use-meeting-confirm`(2026-12-06 3STEP): 미팅 화면의 「정말 할까요?」를 브라우저 confirm() 대신 `MeetingSafetyDialog` 하나로. `ask({title, body, confirmLabel})` 가 고른 값을 돌려준다(돌아가기·Esc·바깥 = false). 되돌리기·추가 미팅 지우기처럼 함께 사라지는 게 있는 동작에 쓴다. 모양은 `use-draft-remove-confirm` 과 같다.

- DB관리시트 컨택결과 선택지: 집계 제외 / STEP 2 컨택진행 +1 표시. 활동 기록 OFF는 기록 꺼짐. 저장하는 결과 문자열은 기존값을 유지하고 업체별 하루 1건 안내.


## DB관리시트 자동 가져오기·편의 개선 (2026-10-17 승인)
- 표 기본 너비는 실제 폰트로 제목·정렬/자동 표시와 전체 DB의 가장 넓은 셀을 측정해 결정한다. 유입 반영은 배지·아이콘에 맞추며 사용하지 않는 자동 표시 여백은 추가하지 않는다. 사업자명은 굵은 글씨 기준으로 측정하고 셀 내부 300px 제한을 두지 않는다. 필터로 너비가 바뀌지 않으며 폰트 로드·입력 변경 후 다시 측정한다. 기존 직접 조절 너비는 보존하고 제목 오른쪽 경계 더블클릭/Home은 해당 열을 내용 맞춤으로 전환한다. 전체 보기 초기화도 내용 맞춤 기본값으로 복구한다. 기존 드래그 한계 42~800px·행 높이·틀고정 보존.
- 제목행 없는 파일·텍스트는 같은 분석기를 사용해 첫 고객행부터 배치. 모호한 값은 후보를 확인하며 원문 유지. 양식 기억은 브라우저·계정 범위에서 개인정보 없는 필드 연결 규칙만 보관.
- 유입일(파랑)·상태(보라)는 중립 업무도구 스타일의 두 그룹, PC 한 행·필터 내부 가로 스크롤, 모바일 줄바꿈. label12/600/18, chip12/600/24·높이26·좌우9·pill. `SupplierFilter`는 다중선택 합집합(0선택=전체)이며 검색·기간·상태와 교집합. 제한 시에만 N건 표시.
- `InflowPeriod`: 직접 날짜는 독립 portal로 표시해 필터 행 높이 불변. 공용 `PeriodPicker.showRangeInputs=false`는 날짜 입력만 외부로 분리하며 기본 true의 기존 호출은 불변. portal은 화면 내 clamp·외부 클릭·Escape·초점 복귀.
- DB정보: 좌 기본640/최소360px, 우 기본560/400~680px, 모바일 stack. 좌 바깥 grip은 좌만·우 고정. 중앙 grip 우 확대는 좌 여유를 min360까지 먼저 소모해 total 고정, min 후만 전체 확대·오른쪽 끝 고정; 우 축소는 좌 복구. 각각 px 저장·키보드·viewport clamp·접기 후 복원. 컨택내용 상단10px·표시명 컨택일(최초컨택일), 옆 최초일 안내 badge만 제거하고 실제 최초일 편집 입력 유지. `AS예정`은 저장값으로 유지하되 UI는 `AS신청`, 집계 제외·받은 여부·메모 계약 불변.
- 최초상담일은 수정/비우기 가능하며 실적 이력과 독립. 명시적으로 비운 날짜는 후속 상담에서 자동 복구하지 않음.
- `BulkBar`(+`DeleteUndoBar`, 2026-10-23): DB관리시트 표 위 여러 줄 작업 줄. 체크한 줄이 하나라도 있을 때만 나타난다(2026-11-22, 처리 중·결과 문구가 남아 있으면 유지). 체크한 줄 수 · 「유입 반영」「유입 미반영」「삭제」(기존 `sheet-btn` 크기, 삭제만 빨간 글자) · 선택 해제. 보이는(필터에 걸린) 줄만 대상. 결과는 바꾼 수·이미 그 상태·못 바꾼 줄과 이유 한 줄. 삭제는 확인 팝업 대신 `DeleteUndoBar`(진한 줄, 남은 초, 「되돌리기」) 10초 — 확정 전엔 서버 무변경이라 되돌리면 같은 줄이 같은 자리로 돌아온다. 화면을 떠나면 저장(=확정)/버리기(=되돌리기)를 DirtyGuard 가 묻는다.
- `GridSelection`(`RowCheck`·`SelectAllCheck`·`RecallRow`, 2026-10-23): 번호 칸 앞 30px 체크칸(번호 칸 너비 조절과 별도로 더함)·보이는 줄 전체 선택(일부 선택 시 indeterminate)·표에서 컨택결과를 재통화로 바꿨는데 다음 연락일이 비면 그 줄 아래 주황 안내 줄(DB정보 `db-recall-notice` 와 같은 문구, 「다음 연락일 정하기」는 표의 다음 연락일 칸 편집을 열고 그 칸이 숨겨져 있으면 DB정보를 연다). 표에서 바로 고치는 칸은 컨택결과·다음 연락일(`QUICK_EDIT_KEYS`)뿐, 나머지 칸은 누르면 DB정보.
- `StageControls`(2026-10-23): DB정보 컨택결과 아래 「장기관리로 넘기기」「진행종료」(기존 `sheet-btn`), 장기관리/진행종료 중이면 주황 상자 + 「DB컨택중으로 되돌리기」. 2026-10-31: 장기관리면 상자 안 「다음 연락 [날짜] [1개월 후][3개월 후][6개월 후]」(`DatePicks`, amber) — 날짜만 적어 두고 오늘 챙길 일에는 올리지 않는다(2026-10-31 belie 「안 나오게」, 다시 챙기려면 「다시 챙기기」).
- `DatePicks`(2026-10-31): DB정보 날짜 칸 제목 줄 오른쪽 작은 버튼(20px, 모바일 26px) — 최초상담일 「당일·익일」, 다음 연락일 「익일·1주일·1개월」(뒤)(오늘 기준, `shiftISODate`·`DATE_PICKS`). 같은 날짜면 파랑 채움(aria-pressed). 칸 높이를 늘리지 않는다. 2026-11-01: 최초상담일에 날짜가 있으면 회색 「지우기」가 붙는다(아이폰 달력 「재설정」은 원래 날짜로 돌아가 못 지움). 지운 날짜는 읽을 때 컨택 기록으로 다시 채우지 않는다(`firstCleared`). 날짜 셋은 subgrid(제목·입력·안내 3행)로 입력 칸 높이를 맞추고, 칸이 좁으면 버튼이 제목 아래 줄로 내려간다(넘침 금지). 칸 사이 「›」는 입력 줄 가운데. 미팅 연결 행·AS신청(자동 진행종료) 행에는 없다. 실패 시 이유를 상자 안에 표시.
- `AbsenceLog`(2026-10-23): DB정보 안 「부재 기록」 상자 — 걸었던 날짜·시각(08~21시) 목록(최신 6줄, 「전체 N번 보기」, 줄마다 ×) · 날짜+시각 고르고 「부재 기록」(`sheet-btn`) · 14칸 시간 막대(걸어 본 시각 연빨강, 아래 눈금 08시·12시·21시 — 2026-11-01 가운데 「부재 걸었던 시간」 글자 대신 12시) · 안 걸어 본 시간대 안내 한 줄(`dbSheetAbsenceHint`). 컨택결과·실적은 안 바꾼다. 미팅 연결 행에는 없고, 컨택결과가 「부재」일 때만 보인다(2026-11-05). 2026-10-26: 추가 줄이 맨 위 한 줄(「부재 기록 [날짜][시간][+ 추가]」), 상담메모 아래·컨택결과 상자 위에 놓인다.
- `CallHour`(`CallHourSelect`·`CallHourToast`, 2026-12-26): 컨택결과를 부재로 저장할 때 함께 남기는 「건 시각」. `CallHourSelect` = 「기록 안 함」·08~21시 고르기 칸(대시보드 연락 줄, 저장 전). `CallHourToast` = DB 목록 표에서 부재를 고르면 저장된 뒤 뜨는 알림(`AppToast raised solid`) — 업체 이름 옆 「건 시각」을 그 자리에서 바꾸거나 뺀다. 10초 뒤 닫히고 마우스를 올린 동안·고르는 동안·저장하는 동안은 남는다. 저장하는 사이 또 고르면 마지막에 고른 시각을 이어서 저장한다. 저장하지 못하면 앞 시각으로 되돌리고 이유를 보여 주며, 그 알림이 다른 저장에 밀려나면 이유를 목록 위 안내 줄(`.sheet-error`)로 옮긴다(고칠 곳은 아직 부재인 업체일 때만 알려 준다). 닫거나 다른 업체의 알림으로 바뀐 뒤에도 고른 시각은 저장하고, 그때 실패해도 안내 줄로 알린다. 다른 업체를 부재로 저장하면 그 업체의 알림으로 바뀐다. 이름이 길면 이름만 줄이고 「· 부재」는 남긴다. 같은 업체의 결과를 다시 고르거나 DB정보를 열거나 그 줄이 사라지면 닫힌다. DB정보에서 고른 부재는 `AbsenceLog` 에 줄이 바로 보여 알림이 없다. 아침 8시 전·밤 10시부터는 「기록 안 함」으로 시작한다.
- `MeetingLinkPanel`(2026-10-23): DB정보 안 파란 상자 「따로 잡은 미팅이 있어요」 — STEP 2 에서 직접 잡아 어느 DB 와도 안 이어진 미팅 중 업체명이 같거나 비슷한 것(`isSimilarDbSheetCompany`, (주)·공백 무시) 최대 10건과 「연결」. 연결되면 초록 줄 「STEP 2 미팅과 연결됨」 + 「연결 풀기」. 후보가 없으면 그리지 않는다. 후보는 `GET /api/db-sheet/meeting-candidates?lead=`.
- `DbContactActions`: (2026-10-26) DB정보 맨 아래 상자 — 결과 select·「컨택내용 →」(ChevronRight)·장기관리로 넘기기·진행종료. 결과 기록 날짜는 오늘(todayKST). 상담메모는 DbDetail 의 날짜 묶음 아래(`db-contact-memo`, 한 줄 미만으로 줄지 않음)로 옮겼고 「컨택내용」 제목·컨택일 칸은 없앴다. 이전: 상단 결과 select 한 곳의 각 option에 기존 outcomeLabel 집계 안내. 컨택내용 중복 select·명시적 상담기록 버튼 제거. 선택 컨택일 또는 현재 KST로 기존 명령만 사용하며 날짜만 수정한 기록 트리거는 추가하지 않는다. firstManual·기존 최초일·예약 성공 계약 유지. DB정보 하단의 비파괴 “상담·미팅 반영 설정”은 기존 RecordingDialog(onRecording)로 연결하며 영구삭제와 분리한다. 재통화인데 다음 연락일이 비면 기존 `db-as-box` 안내 상자(`db-recall-notice`)와 「다음 연락일 정하기」 버튼(`db-contact-open` 모양, 누르면 다음 연락일 칸으로 이동·달력 열기)을 띄운다(2026-10-23).
- SupplierSummary는 toolbar 뒤·필터 앞, 검색/선택과 독립된 기간 모수·기존 순위 계산 유지. 다중선택 행 강조와 숨은 선택 행 유지. PC는 공급처·들어온 DB·상담·미팅·계약/계약률의 5열로 수치·유입 대비 비율·막대를 같은 칸에 표시한다(10/6/3/1→100/60/30/10%). 모바일은 카드 안 4개 지표를 병렬 표시한다. 채널색 막대는 왼쪽 정렬, 비율은 진한 slate 글씨이며 20건 미만 표본 안내와 순위 기준은 유지한다. 요약 안내는 제목·기간 옆에 병렬 배치하고 좁은 폭에서 줄바꿈한다.
- DB 경로만 100dvh flex frame을 소유하고 목록 내부 x/y 스크롤·overscroll contain, 성과 panel cap·표 최소140px 확보. 다른 경로의 document scroll과 sticky/freeze/resize/키보드 동작 보존. 모달·필터 portal은 frame 밖 렌더.
- FOLLOWUPS PC 목록은 42px 행·단일 제목/inline 긴급순·STEP별 중복 badge 제거. 긴 값은 줄임+title/기존 펼침으로 보존. 선택 요약 장식 네모 제거·키보드 중립 이중 밑줄. 선택행 중앙점→오른쪽 popup 연결선은 viewport clamp 후 끝점 보정, 모바일은 기존 배치로 선 생략. 집계·정렬 변경 없음.


## 화면 품질 보완·최근 추이 (2026-10-19 승인)
- ImportDialog 확인 화면 스포트라이트(2026-11-10): 공통 3칸은 「① 먼저 정해 주세요」 상자(`fieldset.ai-common`, 수집경로(유형)·공급처·유입일, 빈 칸은 노란 테두리·「필수」만 — 설명 문장 없음, belie 2026-11-11 「잡다한 설명 생략」. 확인 화면 머리 설명 줄도 없음). 추가가 막혀 있으면 지금 볼 한 곳만 `.ai-spot`(바깥 `--ui-scrim` 음영, 누르기는 막지 않음)으로 밝힌다 — ① 공통 3칸 → ② 표(노란 칸·빠진 칸 줄, 나머지 줄 `.ai-dim`) → ③ 표(중복 의심 줄). 안내 `.ai-spot-note`「N / 3 · …」, 발 영역 「확인할 곳으로 →」. 노란 칸 답은 「같은 열의 나머지 줄에도 똑같이 적용」(기본 켬).
- ImportDialog는 닫기 버튼부터 포커스를 시작하고 양방향 Tab을 팝업 안에서 순환한다. Escape/취소 후 진입 버튼으로 복귀한다.
- 생산성 지표는 진한 중립 설명(11px)·분자/분모 실제 건수를 표시한다. 분모 0은 계산 불가 `—`, 분모가 있는 0%와 구별한다. 기존 계산·등장 모션 유지.
- 진행건 목록은 Escape로 닫고 진입 버튼에 초점을 돌린다. 진행 상태 버튼에 펼침 상태·목록 연결을 제공한다. 범례·도움말은 보이는 장식을 키우지 않고 누름 영역을 확보한다.
- 수납 요약은 불러오는 중/조회 실패를 정상 0건과 구별하며 실패 시 다시 읽을 수 있다. 긴 공급처명은 줄바꿈하고 여러 채널은 N채널로 묶어 선택 시 전체를 확인한다.
- 분석 기록이 모두 없으면 빈 차트 세 개 대신 DB 등록 안내를 표시한다. 비용만 있는 경우·최근 활동·조회 실패는 감추지 않는다. app shell main 하나를 정본으로 유지한다.
- 수료 다음 날부터 주차 추이는 이번 주 포함 지난 8주(금~목), 오늘까지의 실제 활동량·계약수로 표시한다. 실제 날짜/기간과 조회 실패를 안내하고 수강 중에는 기존 코스 8/12주 추이를 유지한다. 다른 누적 지표 기간은 바꾸지 않는다.

## 웹 푸시 알림 시범 (2026-10-22 belie 승인)
- `NotificationSettings` (`components/push/`, `/settings/notifications`): 수강생이 직접 고르는 알림 설정. 이 기기 → 알림 받기 전체 스위치 → 종류(아침 「오늘 챙길 일」·저녁 「오늘 마무리·내일 약속」)와 15분 단위 시간 → 요일(평일만·매일 빠른 선택 + 7요일) → 받을 내용 6종 → 업체명 보이기 → 알림 받는 기기 목록·해제 순. 바꾸는 즉시 저장하고 아래 상태 줄에 "저장했어요". 상단 「다음 알림」 미리보기와 [시험 알림 보내기](하루 3회). 스위치는 role=switch 48×28, 누름 영역 44px. 시범 대상이 아니면 안내 카드만.
- `ThisDevicePush`: 기기별 분기 — 안드로이드/PC는 [이 기기에서 알림 받기](탭 안에서 권한 요청), 아이폰 일반 탭은 홈 화면 추가 3단계 안내, iOS 16.4 미만·카톡 인앱(크롬으로 열기)·차단됨·미지원은 각자 해결 방법 한 줄. 권한 요청 전 "잠금화면에 업체명이 보일 수 있어요" 고지.
- `PushPrompt`: 대시보드 「오늘 챙길 일」 아래 초대 카드(시범 대상·이 기기 미수신일 때만). [알림 켜기]는 설정 화면으로 이동(권한 팝업 없음), [나중에]는 7일 숨김(브라우저 저장).
- 다른 사람 화면을 보는 중(관리자 보기 전환·트레이너 담당 수강생 보기)이면 `PushPrompt`·상단 「알림 설정」을 숨기고, 설정 화면 맨 위에 「로그인한 본인 설정이에요」 안내(`push-notice`)를 둔다. 로그아웃(상단 메뉴·`LogoutButton`)은 이 기기 알림만 끈다(2026-10-22 belie).
- `NotificationSettings` 「미리 알림」 구역(2026-10-26): 전체 스위치 + 미팅 전(바로 아래 「미팅 알림 시각」 30분·1시간·2시간)·할 일 15분 전·부재 다시 걸기(같은 시각에 걸 업체는 한 번으로 묶음, 2026-12-26) 스위치. 안내 문구에 하루 6건·밤 9시~아침 7시 미발송.
- 상단 로고 메뉴의 「알림 설정」 항목은 시범 대상에게만 보인다. 스타일은 `components/push/push.css`(대시보드 카드와 같은 slate·16px 라운드·brand red 주 버튼).

## 비서 사서함 (2026-10-26 belie, web-push-notifications §16)
- `InboxList` (`components/inbox/`, `/inbox`): 하루요약 목록. 날짜(오늘·어제·M월 D일 요일)별 카드, 줄마다 해(아침)·달(저녁) 칸 + 「아침 요약/저녁 요약」 + 시각 + 구역별 건수(구역 색, 0은 회색). 안 읽음 = 빨간 점 + 「새 요약」. 빈 상태·다른 사람 화면 안내 포함.
- `DailyReportView` (`/inbox/<id>`): 요약 한 건. 날짜·시각 → 「아침 요약」 → 한 문장 브리핑 → 구역 바로가기 알약 → 구역 카드(아이콘 칸 + 제목 + 건수). 연락할 곳 = 상태 꼬리표, 미팅·내일 약속 = 왼쪽 시간(시간 없는 할 일은 「할 일」), 놓친 일 = 「N일 지남」. 끝에 「대시보드에서 지금 상태 보기」.
- `SECTION_META` (`components/inbox/report-sections.ts`): 구역 짧은 이름·아이콘(lucide)·색·빈 문구. 색은 하단 탭 단계색 — 컨택 emerald, 미팅 violet, 실무 rose, 놓친 일 amber, 남은 일 slate. 스타일 `components/inbox/inbox.css`.
- 상단 로고 메뉴 「비서 사서함」: 알림 대상 본인일 때만, 안 읽은 수 배지(`InboxCount`). 폰 머리줄에도 같은 수. 로고 옆 빨간 점은 새소식만(2026-12-06). PC 사이드탭 이름 줄에는 두지 않는다 — 이름이 잘리고, 하루요약은 「오늘 챙길 일」과 같은 목록이라(2026-12-07 belie).

## 모바일 대시보드 첫 시선 순서 (2026-10-23 belie)
- `DashboardActionOverview`: 모바일(<1024px)은 주차와 상관없이 오늘 챙길 일 → 주간 목표 → 진행건(`dashboard-work-status-slot`) → 생산성 순. CSS `order`·`display: contents`로만 바꾸며 PC grid 배치는 그대로. 대시보드 페이지는 매출·비용을 액션 영역 뒤에 두고 PC에서만 `pc:order-first`로 맨 위에 올린다.

- **GrantMatchBox · GrantChip** (`app/(app)/payment/_components/GrantMatchBox.tsx`, 2026-10-26 맞춤공고 4단계 · belie 승인 목업 ②): 실무 칸 「🗺️ 로드맵 메모」와 「📈 실무진행」 사이 접는 상자 「🎯 맞는 공고 N · 확인 n」 — 줄마다 판정 배지(소진 임박 rose / 맞음 emerald / 확인 필요 amber) · 공고명(원문 링크) · 지역·한도·마감 한 줄 · 확인 필요만 이유 한 줄, 아래 「공고별로 보기 →」(/payment/news). 4b(2026-10-26): 줄마다 「할 일로 담기」(업체 단위 할 일, 분류 "공고:<id>") → 목록에서 빠지고 「담은 공고」 칸에 `TodoRow` 로. 맞는 공고·담은 공고가 둘 다 없으면 그리지 않음. `GrantChip` = 목록 카드 1줄째 「공고 N」(emerald) / 「지역 없음」(slate), 업체정보 없으면 없음. 데이터 `useGrantMatches`(`lib/query/grant-match-hooks.ts`, GET `/api/grant-matches`, 업체정보 저장 이벤트 `company-info:saved` 로 다시 계산).

- **PolicyNewsMatches** (`app/(app)/payment/news/PolicyNewsMatches.tsx`, 2026-10-26 맞춤공고 4c · 목업 ③): 정책자금 데일리 iframe 위 접는 상자 「🎯 내 업체에 맞는 공고 N」. 공고 줄(제목·지역·한도·마감 + 「업체 N」)을 펼치면 맞는 업체 칩(→ /payment?row=, 담았으면 회색 「담음」) + 「공고 원문 →」. 담기는 실무/수납에서만. 맞는 공고 없으면 안 그림. 데이터 `useGrantMatches`·`useAllTodos`·`useContractPayments`.

- **FollowUpsLauncherView 「챙길 일 | 새 공고」** (2026-10-26 맞춤공고 4d · 목업 ④): 맞춤공고를 읽었으면 창 머리 h2 대신 두 칸 `.fl-tabs`(aria-pressed). 새 공고 = `grantInbox`(아직 담지 않은 업체×공고, 급함→맞음→확인) 상위 5줄 — 배지 소진(rose)/맞음/확인 · 업체 · 공고명 · 열기(/payment?row=). 없으면 빈 상태 한 줄. 못 읽으면 예전 머리 그대로. 버튼 숫자는 챙길 일.

- **FeedBar · FeedInflowDialog** (`app/(app)/db-sheet/_components/`, 2026-11-06 belie): DB 시트 자동 확인. 가져오기 창에서 구글시트 주소로 가져오면 「이 시트를 07~21시 매시간 확인해서 새 DB만 자동으로 추가」 체크칸(기본 켬) → 추가 뒤 연결(`feed-client.connectFeed`). 표 위 `FeedBar` = 연결한 시트마다 「<공급처> 시트 · 07~21시 매시간 확인 · 마지막 시각 · 새 DB N건」, 노란 「확인 대기 N건」(누르면 그 시트 주소로 가져오기 창을 열어 애매한 줄만 확인), 「지금 확인」「끄기/다시 켜기」「연결 해제」(남의 화면을 볼 때는 보기만, 3번 연속 실패면 「멈춤」). 자동으로 들어온 DB는 유입 「반영 안 함」으로 들어오고, 시트를 열면 `FeedInflowDialog`(기본 전체 체크 · 「N건 반영」「반영 안 함」「나중에」) — 반영은 기존 여러 줄 「유입 반영」과 같은 길. 스타일 `feed.css`(bulk 줄과 같은 색).
- **TrashDialog · TrashNoticeBar · BulkSupplierDialog** (`app/(app)/db-sheet/_components/`, 2026-10-26 belie): DB관리시트 삭제 = 바로 휴지통(서버 `sheet_rows` tab `db_sheet_trash` 에 DB·상담 기록·이력 보관, STEP 2 기여분은 즉시 정리). 머리 「휴지통」 버튼 → `TrashDialog`(목록·전체 선택 · 「되돌리기」(같은 업체 있으면 「그래도 되돌리기」) · 「영구 삭제」 · 「휴지통 비우기」 — 영구 삭제는 확인 상자). 삭제 직후 `TrashNoticeBar`(건수·정리된 STEP 2 · 「휴지통 열기」). 여러 줄 작업 줄에 「공급처 바꾸기」 → `BulkSupplierDialog`(유형·공급처, 빈 칸은 그대로; 미팅 연결 DB의 유형은 바꾸지 않고 알림). 예전 `DeleteUndoBar`(10초 되돌리기)는 없앰.

- **AbsenceLog `suggested` · DbContactActions `suggestion`** (2026-10-26 belie): 원본 메모(공급처 시트 통화 메모)에서 `memoSuggestion` 이 찾은 날짜 부재를 「메모에서 찾은 부재 [10/14 10시 담기]」 버튼(위에서 고른 시각)으로, 컨택결과가 미컨택일 때 「메모로 보면 ○○ · 날짜 [이 결과로 기록]」 한 줄. 점선 테두리 제안 모양(`.db-absence-suggest`·`.db-memo-suggest`), 기록은 누를 때만.

## 간편인증 서류 조회 (2026-11-09, `components/simple-auth/`)

`/work-tools/simple-auth`(간편인증 탭, 사이드 「미팅 전 준비」) · `/work-tools/cert-docs`(공동인증서 탭, 사이드 「계약 후 실무」) — 같은 화면 `SimpleAuthScreen`(belie 2026-12-04 「페이지 안에선 묶이고 탭에서는 분리」). 들어온 주소가 처음 탭을 정하고, 화면 안에서 탭을 바꾸면 `history.replaceState` 로 주소·제목이 따라간다(입력값 유지). 승인 목업 `tests/browser/simple-auth`(라이브 셸 `simple-auth-live`)과 같은 화면. 2단 — ① 보내기·가져오기 | ② 보낸 인증.

| 컴포넌트 | 설명 |
|---|---|
| **SimpleAuthPanel** | 화면 본문. 목록 읽기·진행 중이면 3초마다 다시 읽기·동작 호출·안내 토스트(실패는 빨간 바탕 10초 + ✕, 성공 3.5초). 요청이 끝나기 전 두 번째 요청은 막고(`inFlight`), 진행 중 취소는 확인을 묻는다. PC ① `pc:w-96`(wide 1/3) + ② 나머지, 좁으면 위아래. |
| **CertPicker** | 「인증서 선택」 한 버튼 → 펼침 창: 찾은 인증서 목록(개인/법인 띠·이름·만료일, 만료는 빨강)이 맨 위, 그 아래 버튼 하나 「내 PC에서 인증서 찾기」(지난번 폴더가 있으면 「허용」 한 번, 없으면 폴더 창, 막히면 폴더 올리기) + 글자 링크 「파일로 고르기(.pfx)」. NPKI 경로·복사는 접힌 「어느 폴더를 고르나요?」 안. 끌어 놓기도 받는다. 고르면 한 줄 요약 + 「바꾸기」(belie 2026-11-09 「너무 복잡」 → 단순화). |
| **RequestForm** | 탭 「간편인증 보내기」(대표 이름·생년월일·휴대폰·인증 수단 아이콘 3열·PASS 통신사) / 「공동인증서로 가져오기」(인증서·비밀번호, 6종 기본). 받을 서류 칩은 발급 기관별 묶음 — 작은 제목 「홈택스」·「정부24」·「4대사회보험 정보연계센터」 아래 칩 가로 줄바꿈(belie 2026-11-09 「홈택스와 기관을 나눠서」). 기관은 config `site`. 지방세를 고르면 주소(+간편인증은 주민번호 뒷자리). 2026-11-12: config `hint` 가 있는 서류(재무제표)는 칩 오른쪽에 amber (i) `HintTooltip`(trigger)로 다사업장 안내 말풍선, config `caution` 은 그 서류를 골랐을 때 기관 묶음 아래 amber 주의 한 줄(휴대폰은 마우스 올림이 없어서). 재무제표를 고르면 홈택스 묶음 아래 「사업자번호 (사업장이 여러 곳일 때만)」 칸 — 쉼표·띄어쓰기로 여러 개(최대 5), 요청에 `bizNos` 로 실어 사업장마다 3년치를 같은 승인으로 요청(belie 2026-11-12 「사업자번호 넣어서 사업장별로」). 공동인증서는 비워 두면 사업자등록증명의 사업장으로 자동. 공동인증서 탭 홈택스 묶음에 「전자세금계산서 목록 전년도·품목」 칩(기본 선택, belie 2026-11-24). |
| **AddressSearch** | 카카오(다음) 우편번호 서비스로 도로명주소 검색 → 「도로명 + 건물번호」·상세주소. 키 없음. |
| **RequestList** | 날짜 → 사람 → 업체 3단 목록. 칸마다 펼침을 고정(저절로 닫히지 않음, 새로 보내거나 다시 보낸 요청만 저절로 열림). 사람 줄 = 이름(고정 폭)·번호·수단 띠 + 상태·버튼(승인 확인·다시·취소 / 다시·기록 삭제) 한 줄. 처리 중(`busy`)엔 이 버튼들이 잠긴다. 업체 줄은 제목행 전체가 여닫기, 업체 1곳이면 바로 펼침, 실패 서류 이름 칩. DB 연결+반영이 끝난 업체는 빠진다. 보낸 인증이 없으면 사용법(미팅 잡고 서류를 못 받았을 때 기준, 단계 → 할 일 2단 목록)을 보여 준다. |
| **DocBox** | 업체 줄 밑 서류함: DB 연결(후보 고르기·「DB 등록」/「새 DB로 등록」·「등록 안 함」·바꾸기) · 서류별 요약·발급일·「원문」 PDF(「사업자명 서류이름.pdf」, 재무제표는 연도별) · 「업체정보에 반영」(CompanyDocDiffTable 재사용, 미팅 연결 DB 는 안내만). 세금계산서는 「원문」 대신 「엑셀」(.xlsx — 거래처 합계(TOP3)·매출·매입 시트, 품목마다 한 줄). |
| **AuthMethodIcon** | 인증 수단 아이콘 — 각 사 공식 앱 아이콘(`public/auth-methods/*.png` 96px, App Store·Galaxy Store 공식 아이콘), 공동인증서만 중립 마크. 목록용 `MethodBadge`(회사색 띠 + 시각). |

## 사업계획서 작성도구 (2026-11-23, `components/bizplan/`)

`/work-tools/business-plan`(업무도구 사이드 행). ADR-0039 · [plan](../plans/active/bizplan-tool.md). PC = 왼쪽 입력 + 오른쪽 `pc:w-96` 패널(`pc:sticky`), 좁으면 위아래. 고객 파일은 브라우저 안에서만 묶는다.

| 컴포넌트 | 설명 |
|---|---|
| **BizplanTool** | 화면 본문. 팩트시트 글자는 이 브라우저에 0.4초 뒤 임시저장(`salespt.bizplan.draft.v1`), 파일은 화면에만. 공식 빌더 정보(`/api/bizplan/kit`) 읽기, 꾸러미 받기·프롬프트 복사·양식 받기, 「새로 시작」(확인 후 전부 비움), 아래 토스트(실패 빨강 8초). |
| **BizplanFiles** | 「1. 자료 올리기」 — 필수 6칸 + 추가 자료(여러 파일, 칸별 목록·빼기). 빈 필수 칸은 점선 회색, 맨 아래 빌더 줄(공식 판 자동 포함 / 준비 중이면 amber 점선). |
| **BizplanOcr** | 「서류에서 숫자 읽기」(2026-11-24) — 사업자등록증·재무제표·부가세 칸의 사진·PDF 를 기존 서류 OCR(`lib/document-ocr`, 브라우저 안)로 읽어 팩트시트 칸 제안 목록(체크박스·지금 적힌 값·경고·파일 이름)을 보여 주고 「고른 N칸 채우기」. 빈칸만 기본 체크, 진행 막대(blue-700)·「그만 읽기」. 같은 파일은 다시 읽지 않는다(WeakMap). 변환 = `lib/document-ocr/bizplan-map.ts`, 실행 = `components/bizplan/ocr-run.ts`. |
| **BizplanFactsForm** | 「2. 팩트시트」 — 회사 7칸, 재무 3개년 + 부가세 과세표준 표(백만원, 1280 미만은 칸 `w-24` 가로 넘김, 매출·과세표준 ▲초록 ▼빨강 증감), 매출처·매입처 TOP3, 신청 자금, 매출 흐름 선택, 주안점. |
| **BizplanKitPanel** | 「사업계획서 만들기」(2026-11-24 개편, 2026-11-25 PC 두 칸: 왼쪽 받기·오른쪽 6단계) — 「추가 비용 0원」 한 줄 + ②③ 준비 중 한 줄, 빠진 것 목록(팩트시트를 하나라도 채웠을 때만), 「자료 꾸러미 받기 (ZIP)」(300MB 넘으면 잠김), Claude·ChatGPT 탭별 번호 6단계(꾸러미 받기→압축 풀기→새 대화→파일 전부 넣기→「실행」→답하기, 5번 강조), 「실행」이 안 먹힐 때 「지시문 복사」 보조 링크, 공식 빌더 판·인터뷰지 양식·관리자 폴더 링크. |
| **BizplanShowcase** | 「이렇게 만들어져요」 예시 진열대(2026-11-24, 2026-11-25 PC 두 칸: 왼쪽 슬라이드 크게·오른쪽 결과물 3개 세로, 한 화면에 들어오게. 2026-11-26 와이드(1280+)는 본문 폭 가득 — 슬라이드·카드 미리보기 확대) — 어두운 띠(slate-950 + 인디고 빛) 위에 공식 빌더로 만든 가상 회사 예시 PPT 슬라이드 그림이 3D 로 겹쳐 자동 넘김(마우스를 좌우로 움직이면 위치에 맞춰 1장→마지막 장 스크러빙·기울임·스와이프·이전/다음·진행 막대·장마다 「왜 이 장」 한 줄), 아래 결과물 카드 3개(PPT·슬라이드별 설명 워드·현장클리닉 보고서 — 실제 문서 그림 + 「받기」, 그림을 누르면 AppDialog 바둑판 미리보기 → 한 장 크게·이전/다음·받기). 움직임 줄이기면 3D·자동 넘김 끔. 목록 `lib/config/bizplan-sample.ts`, 파일 `public/bizplan-samples/`. |
| **pack-client** | 꾸러미 만들기(공식 파일 받아 `zip-store` 로 묶기)·파일 저장·양식 받기. 화면이 쓰는 타입(`KitInfo`·`SlotFiles`). |

## 맞춤검색엔진 (2026-11-30, `components/research/`)

`/work-tools/research`(업무도구 사이드 행 「맞춤검색엔진」, ScanSearch 아이콘) · [plan](../plans/active/research-engine.md). 미팅 전 업체 사전조사 — 조건 하나로 열한 분야(사업자정보 · 뉴스 7칸: 이 회사·업계 동향·정부 시각·원가 부담·위험 신호·여론·소비자·지역이슈 · 공고 3칸: 지자체사업·정부지원사업·정책자금)를 따로 부르고 따로 그린다(뉴스 주제 칸 belie 2026-12-03). 설명 문구 없음(belie 2026-11-30 문구 다이어트 — 「규칙 기반」「심사 결과 아님」「왜 이렇게」 같은 줄을 두지 않는다). 상태 칩은 `rounded px-1.5 py-0.5 text-px-11 font-bold ring-1`(맞음 emerald · 확인 필요 amber · 소진 임박 rose · 멈춤 slate).

| 컴포넌트 | 설명 |
|---|---|
| **ResearchPanel** | 업무도구 화면 본문(시안 B). 위 `surface-panel` = 검색 조건(검색 뒤 한 줄로 접힘), 아래 `surface-panel` = PC 는 ResearchWorkbench, `pc` 미만은 ResearchStack. 서랍의 「전체 화면으로」가 `sessionStorage`(`research:handoff`)에 맡긴 조건으로 시작. 검색 전에는 조건 판만. |
| **ResearchForm · ResearchSummary** | 조건 칸 — 업체명 · 사업자번호(검증식이 틀리면 rose 테두리) · 지역(시·도/시·군·구 select) · 개인/법인(두 칸 토글) · 업종(대분류 select + 종목 글) · 아이템 · 연매출 · 신용점수 · 추가 키워드(칩, Enter/쉼표로 더하고 ✕·Backspace 로 빼기, 모두 AND — PC 는 한 줄 전체). 「DB에서 불러오기」(보조) + 「검색」(`btn-depth-blue`). `narrow` = 서랍 두 칸. Summary = 칩 한 줄 + 「조건 수정」. |
| **ResearchWorkbench** | PC 작업대 — 분야(왼쪽 `w-52`, 이름 + 건수/상태 칩, 도착 전 회전 표시, 업체·뉴스·공고 묶음 사이 가는 선 `GROUP_START`) → 결과(가운데) → 공고 상세(오른쪽 `w-80`/wide `w-96`: 판정·기관·제목·지역·대상·한도·금리·마감·신청·성격, 확인 필요면 「확인할 것」, 「원문」). 한 판 안에서 세로선으로만 나눈다. 기본 분야 = 정책자금. |
| **ResearchStack** | 서랍·폰 — 분야 줄(열한 줄)을 접었다 편다(`DisclosureChevron`), 줄 머리에 건수·상태. |
| **ResearchDrawer** | 시안 C 서랍(오른쪽 `max-w-md`, 280ms 밀려 들어옴·동작 줄이기면 없음). DB정보 창 머리 「사전조사」와 주간보드 미팅 창 「업체정보 \| 길찾기 \| 사전조사」가 연다 — 기록된 업체정보(`queryFromRecord`)로 칸을 채운 채 열리고 「검색」을 누르면 돈다. 「전체 화면으로」·닫기. `role=dialog` + Esc 전파 멈춤(주간보드 창이 함께 닫히지 않게). |
| **ResearchDbPicker** | 「DB에서 불러오기」 창 — `GET /api/db-sheet` 목록(최근 유입순 80곳, 업체명·대표자·사업자번호로 찾기). 고르면 업체정보(미팅이 연결되면 미팅 업체정보) + DB 칸으로 조건을 채우고 닫힌다. |
| **ResearchParts** | 결과 조각 — `ToneChip`·`VerdictBadge`·`GrantRow`(배지·제목·「지역 · 한도 · 마감 D-n」·확인 필요 이유 한 줄)·`NewsRow`(출처 도메인·날짜·제목·요약 2줄, 원문 새 탭 — 뉴스 목록 위 「검색어 ○○」 줄, 넓혀 채운 기사는 가는 선 아래 「업종으로 넓혀서 ○○」(업계 동향)·「넓혀서 ○○」(주제 칸·지역이슈) 줄과 따로 목록)·`BusinessView`(국세청 · 국민연금 가입 사업장 · 기업정보 바로가기 사람인/잡코리아 — 사업자번호 웹 검색은 2026-12-03 뺌)·`MissLine`(멈춘 이유 + 오류면 「다시」)·`DomainContent`. 화면 모델은 `research-view.ts`. 분야 아이콘 — 이 회사 Newspaper · 업계 동향 TrendingUp · 정부 시각 Scale · 원가 부담 Coins · 위험 신호 ShieldAlert · 여론·소비자 MessageCircle. |

## 트레이닝일지 (2026-10-30)

| 컴포넌트 | 설명 |
|---|---|
| **TrainingLogList** | `/training-log` 내 일지 목록(주차 배지·제목, 최신 위). 상태별 빈 안내(연결 전·수강생 아님·기수 DB 없음·불러오기 실패). 비서 사서함과 같은 카드 언어(`training-log.css`). |
| **TrainingLogView** | `/training-log/[id]` 한 편. 「내 일지 목록」 돌아가기 + 주차·제목 + 본문 카드. 404 면 「이 일지는 볼 수 없어요」. 노션으로 가는 링크는 두지 않는다. |
| **LogBlocks** | 서버가 줄인 노션 블록(`LogBlock`) 그리기: 제목 4단·목록(이어진 항목 묶음, 3단까지 기호 구분)·체크(완료는 취소선)·토글(details, 제목 토글은 제목 크기)·인용·콜아웃(아이콘·색)·구분선·표(머리줄·머리칸)·코드(언어 이름표)·이미지·첨부·북마크 카드·단 나눔(카드 폭 520px 이상에서 나란히). **노션 색 9종**(gray·brown·orange·yellow·green·blue·purple·pink·red)을 글자색 `tlog-c-*`·배경색 `tlog-bg-*` 로 조각과 블록 양쪽에 그린다(값은 `--ui-notion-*` 토큰). 형광펜은 `<mark class="tlog-bg-*">`. |

## 업무도구 안내 (2026-12-03)
`/work-tools` — 사이드바 「업무도구」 제목 줄이 여기로 온다. 도구 목록 정본 `lib/config/work-tools.ts`(이름·한 줄 설명·묶음·가는 곳, 사이드바와 같은 이름·주소를 시험이 맞춰 봄).

| 컴포넌트 | 설명 |
|---|---|
| **WorkToolsDirectory** | 묶음 3개(미팅 전 준비 · 계약 후 실무 · 배우고 묻기) 제목 아래 카드. 카드 전체가 링크: 앱 안 도구는 같은 탭 「열기 ›」, 매뉴얼·카페·연결된 드라이브는 새 탭 「새 탭 ↗」, 드라이브 연결 전이면 「연결 필요」 + `/payment#drive-link`. PC 3열(1280px 미만 2열), 640px 미만은 묶음마다 한 장의 목록(줄 64px 이상, 오른쪽 화살표만, 설명은 줄바꿈). `work-tools.css`(색·글자 `--ui-*`). |
| **WorkToolIcon** | 입체 아이콘(SVG, 파일·네트워크 없음). 묶음 색 블록(보라·빨강·주황 — 윗면 빛·두께·바닥 그림자) 위에 도구마다 색칠한 물건(문서+돋보기 · 신문 · 보라 방패 · 인증서+금빛 인장 · 서류 더미+막대 · 폴더 · 공책+연필 · 펼친 책 · 말풍선 둘), 빛은 왼쪽 위. 그라데이션 id 는 `useId` 로 카드마다 다르다. aria-hidden. |
| 라이브 셸 목업 | `node tests/browser/work-tools-live/server.mjs` (NO_DRIVE=1 이면 드라이브 연결 전). |

## AI 앱 연결 (2026-12-13 belie 승인, `components/mcp/`, plan mcp-connector)
- `McpConsent` — `/oauth/authorize` 동의 화면(단독 페이지, 사이드바 없음). 위: AI 앱 타일 ─ 흐르는 점선(`.mcp-link`, `mcp.css`, 허용 중 빨라짐·움직임 줄이기면 멈춤) ─ 경영일지 앱 아이콘. 제목 「{앱}에서 경영일지를 쓸 수 있게 할까요?」 + 돌아갈 호스트, 계정 칩(이니셜·이메일·다른 계정), 「말로 시키면 이런 일을 해요」 STEP 색 배지 묶음(STEP 1 DB관리 · 2 일정·계약 · 3 실무/수납 + 내 기록 보기 — 고치기·지우기와 AI 가 보는 업체정보(신용점수·매출 등)까지 적는다), 방패 한 줄(바로 저장 · 업체 지우기만 한 번 더 확인 · 휴지통 · 남의 기록 없음 — 2026-12-26 실제 동작에 맞춤, 도구를 바꾸면 함께 고친다), [연결 허용] 파랑 큰 버튼 + [취소] 글자 버튼. `break-keep`(한글 낱말 단위 줄바꿈).
- `McpConnections` — 설정 › 연결된 AI 앱. 앱 카드(로고 타일 · 「연결됨」 · 호스트·연결일 · 마지막 사용 · 7일 STEP 별 기록 배지 · [끊기] → 카드 안 빨간 확인 줄), 빈 상태(점선 + 빈 자리), 스위치 꺼짐(「곧 열려요」), 「새 앱 연결」(주소 복사 버튼 + Claude/ChatGPT 탭 번호 순서).
- `AppTile`·`StepBadge`·`STEP_TONE` — 앱 타일 lg 64 · md 44 · sm 20px. Claude·ChatGPT 는 실제 로고(`public/brands/`, 토큰 `bg-partner-claude`·`bg-partner-openai` 위 흰 로고), 그 밖은 이름 첫 글자. 클라이언트가 보낸 원격 logo_uri 는 쓰지 않는다. STEP 색은 TabBar NAV_STEPS 와 같다(emerald·violet·rose).
- `McpConsentForm` — 실제 `/oauth/authorize` 에서 `McpConsent` 를 감싸 [연결 허용]·[취소]를 같은 사이트 POST(`/api/oauth/authorize`)로 보낸다. `McpConnectionsPanel` — `/settings/connections` 에서 `useMcpConnections`·`useDisconnectMcp`(`lib/query/mcp-hooks.ts`)를 `McpConnections` 에 잇는다. 메뉴 이름은 「AI 비서」(2026-12-16) — 사이드탭(폰 ☰ 서랍 포함) 주간목표 아래 + 헤더 계정 메뉴, 둘 다 스위치가 켜진 사람에게만. 화면 순서: 연결된 앱 → 「이렇게 말해 보세요」(물어보기·기록하기·고치기·업무도구 예시 문장 2열 + Claude 바로가기 메뉴 3종) → 새 앱 연결.
- `McpAuthError` — 동의 화면을 열 수 없을 때(등록 안 된 앱·돌아갈 주소 불일치·아직 안 열린 계정) 앱으로 돌려보내지 않고 멈추는 카드: 경영일지 타일 · 제목 · 한 줄 · [경영일지로 가기].
- 목업: `node tests/browser/mcp-connector-live/server.mjs` `?s=consent|consent-busy|consent-error|denied|list|empty|off|chat`.

### 클릭 피드백 v5.1 (2026-12-17)

- DesktopNav의 메뉴 아이콘은 선택 여부와 관계없이 28px 자리(`nav-slot`·`nav-symbol`)에 놓는다 — 커진 선택 배지가 글자에 붙지 않고 글자 위치도 안 바뀐다(2026-12-18).
- DesktopNav의 NavSymbol은 선택된 업무 아이콘 안에서만 재생한다. PC 실무·수납은 승인된 업체 변경 뒤 목록 번호와 상세 제목을 연결한다. 진행률·수납 가능 조건과 금액은 원래 상태를 그대로 쓴다.
- TopHeader는 같은 탭에서 Google 로그인 시도 뒤 인증된 헤더에 도달할 때만 현재 로고를 강조한다. LoginScene에서 인증 요청·이동은 기다리지 않는다. 첫 성공과 실무 진행건의 첫 저장은 각각 브라우저별 1회이고 저장소가 차단되면 생략한다.
- QueryDots는 대시보드·실무·일정·DB의 PC 조회가 지연될 때 점 세 개를 표시한다. LoadingOverlay의 전경 저장 표시는 유지한다. AppToast의 staticNotice는 PC 삭제 및 저장 거절 사유를 움직이지 않고 표시한다. SortableList와 채널 정렬은 순서가 바뀌었을 때만 반동이 있다.
- 동작 줄이기에서는 추가 움직임을 생략한다. [배치와 동작 범위](../plans/completed/approved-motion-v51.md).
