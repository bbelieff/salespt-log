// 목업 보기 틀(frame.html)의 「둘러볼 곳」 목록. step = 점 색(1 DB관리 · 2 일정·계약 · 3 실무/수납, 빈 값 = 공통).
// dev = 그 기기로 바꿔 보여 줌. try = 눌러 볼 곳(아래 알림으로도 잠깐 뜸).
window.ITEMS = [
  // ── 1차: 메뉴와 번호
  { group: "1차 · 영업 3단계로", id: "nav", step: "1", title: "메뉴가 3단계로", what: "STEP 1 DB관리 · 2 일정·계약 · 3 실무/수납. 대시보드 할 일 배지도 새 번호", route: "/dashboard" },
  { group: "1차 · 영업 3단계로", id: "buy", step: "1", title: "DB생산 탭", what: "옛 DB생산이 DB관리의 첫 탭. 일하는 순서대로 DB생산 → DB 목록, 구매 기록이 빈 공급처가 있으면 옆에 숫자", route: "/db-sheet", try: "위 초록 탭 「DB생산」 옆 숫자 → 눌러서 매입DB 아래 공급처별 비용의 「구매 기록 없음」" },
  { group: "1차 · 영업 3단계로", id: "badge", step: "1", title: "DB 한 줄의 단계 칸", what: "「STEP 2 · 컨택 전」 → 「STEP 1 · 컨택 전」", route: "/db-sheet" },

  // ── 2차: 리드와 비용
  { group: "2차 · 리드와 비용을 한 줄로", id: "leads", step: "1", title: "콜·지·기·소가 DB 목록으로", what: "영업기회를 따로 적지 않고 DB 목록 한 곳에 — 올리면 생산·유입이 함께 1씩", route: "/db", try: "DB생산 → 콜·지·기·소 채널 → 「DB 목록에 등록」" },
  { group: "2차 · 리드와 비용을 한 줄로", id: "cost", step: "1", title: "공급처별 DB당·미팅당·계약당 비용", what: "산 비용과 공급처 성과를 이어서", route: "/db", try: "DB생산 → 매입DB 채널 → 아래 공급처별 비용" },
  { group: "2차 · 리드와 비용을 한 줄로", id: "nudge", step: "1", title: "서로 미루는 안내창 정리", what: "「일별 기록으로 가세요」·「DB생산 먼저」 창 대신 그 자리에서", route: "/db", try: "DB생산 → 직접생산에 한 줄 추가 → 아래 안내 줄 「DB 목록에 올리기」(현수막은 「오늘 활동 열기」)" },

  // ── 3차: 계약 넘기기
  { group: "3차 · STEP 2 → 3 넘기기", id: "handoff", step: "2", title: "계약 저장 → 실무/수납에서 열기", what: "저장하면 아래에 카드, 누르면 그 계약이 열린 채로", route: "/schedule", try: "어제 14:00 사랑식품(결과 입력 필요) → 계약 → 수임비 넣고 저장 → 아래 「실무/수납에서 열기」" },
  { group: "3차 · STEP 2 → 3 넘기기", id: "newest", step: "3", title: "급한 업체가 맨 위, 방금 넘긴 계약은 빛나게", what: "기본 정렬 D-day순, 고른 정렬 기억. 방금 넘긴 계약은 정렬과 상관없이 찾아가 빛나요", route: "/payment", try: "정렬 칩 「D-day순 · 최근 계약순 · 오래된 계약순」" },
  { group: "3차 · STEP 2 → 3 넘기기", id: "oneplace", step: "3", title: "계약 정보는 한 곳에서만 고치기", what: "일정의 계약 칸은 읽기만 + 「실무/수납에서 고치기」. 메모는 「계약 메모」 한 칸", route: "/schedule", try: "오늘 10:30 바름물산 계약 미팅을 눌러 보세요" },

  // ── 4차: 일별 기록 탭을 DB 목록 「오늘 활동」으로 (2026-12-06 「시트로 기록하는 기수는 없다」)
  { group: "4차 · 일별 기록을 DB 목록 안으로", id: "tabs2", step: "1", title: "DB관리 탭은 둘(빼는 날부터)", what: "DB생산 · DB 목록. 일별 기록이 하던 일은 DB 목록 아래 「오늘 활동」이 맡음. 혼용 기간엔 일별 기록 탭이 더 있음(5차)", route: "/db-sheet", try: "위 초록 탭" },
  { group: "4차 · 일별 기록을 DB 목록 안으로", id: "week7", step: "1", title: "이번 주 7칸", what: "금~목 요일마다 컨택·미팅 수. 누르면 그날 숫자와 빠진 것", route: "/db-sheet", try: "「오늘 활동」 펼치기 → 요일 칸" },
  { group: "4차 · 일별 기록을 DB 목록 안으로", id: "gaps", step: "1", title: "빠진 것", what: "그날 들어와 결과 없는 DB · 일정 없는 미팅예약 · 구매 기록 없는 공급처. 닫힌 띠에도 수", route: "/db-sheet", try: "「빠진 것」의 업체 이름 → DB정보가 그날 기록일로 열림" },
  { group: "4차 · 일별 기록을 DB 목록 안으로", id: "offlist", step: "1", title: "목록 밖 유입·컨택", what: "명단 없이 한 일만 더하기. 콜·지·기·소 유입은 DB 목록 등록으로만(잠김)", route: "/db-sheet", try: "「오늘 활동」 → 「유입·컨택 더하기」" },
  { group: "4차 · 일별 기록을 DB 목록 안으로", id: "recday", step: "1", title: "지난 날짜로 결과 적기", what: "늦게 적어도 그날 컨택으로 셈", route: "/db-sheet", try: "DB 한 줄 → 컨택결과 아래 「오늘 · 어제 · 그제」" },
  { group: "4차 · 일별 기록을 DB 목록 안으로", id: "cgprod", step: "1", title: "콜·지·기·소 등록 = 생산·유입", what: "DB 목록에 올리면 생산·유입이 함께 1씩", route: "/db-sheet", try: "＋ DB 추가 → 콜·지·기·소 → 「오늘 활동」 숫자" },
  { group: "4차 · 일별 기록을 DB 목록 안으로", id: "oldurl", step: "1", title: "옛 주소는 DB 목록으로(빼는 날부터)", what: "즐겨찾기·알림의 /contact 는 DB 목록, 날짜가 있으면 「오늘 활동」 그날. 혼용 기간엔 일별 기록이 그대로 열림", route: "/contact" },

  // ── 5차: 일별 기록은 1~2주 함께 쓰다 뺀다 (2026-12-07 「아직 없애지 말고 혼용 기간을 거친 후 빼자」)
  { group: "5차 · 일별 기록은 혼용 뒤 빼기", id: "tabs3", step: "1", title: "혼용 기간엔 탭 셋", what: "DB생산 · DB 목록 · 일별 기록. 같은 숫자를 어느 쪽에서 적어도 한 칸에 들어가 두 번 세지 않음", route: "/db-sheet", try: "위 초록 탭 「일별 기록」" },
  { group: "5차 · 일별 기록은 혼용 뒤 빼기", id: "bridge", step: "1", title: "일별 기록 → 그날 「오늘 활동」", what: "일별 기록에서 보던 날짜를 DB 목록 「오늘 활동」으로 바로 열기", route: "/contact", try: "「기록 날짜」 오른쪽 「오늘 활동에서 열기」" },
  { group: "5차 · 일별 기록은 혼용 뒤 빼기", id: "sunset", step: "1", title: "빼는 날 = 4차 모습", what: "1~2주 뒤 아직 쓰는 사람이 없으면 탭을 빼고 옛 주소는 「오늘 활동」으로 넘김(아래 4차 「DB관리 탭은 둘」·「옛 주소」)", route: "/db-sheet" },
  { group: "5차 · 일별 기록은 혼용 뒤 빼기", id: "weektotal", step: "1", title: "「오늘 활동」에 이번 주 합계", what: "주 칸 위에 생산·유입·컨택·미팅 이번 주 합계 한 줄(일별 기록의 주차 합계 줄)", route: "/db-sheet", try: "아래 「오늘 활동」 펼치기 → 「이번 주」" },
  { group: "5차 · 일별 기록은 혼용 뒤 빼기", id: "make-entry", step: "1", title: "「＋ DB 추가」 옆에 「DB생산」, 탭 이름도 같게", what: "DB생산이 DB관리 안으로 들어간 걸 바로 알게. 누르면 DB생산 탭으로 이동, 구매 기록 빈 공급처 수 배지", route: "/db-sheet", try: "목록 위 「DB생산」(폰도 글자로)" },


  // ── 자잘한 개선: 먼저
  { group: "자잘한 개선 · 먼저", id: "toast", step: "2", title: "알림을 쉬운 말로", what: "row·sync·J열 같은 말 대신 결과만", route: "/schedule", try: "아무 미팅이나 결과를 저장해 아래 알림을 보세요" },
  { group: "자잘한 개선 · 먼저", id: "onemeet", step: "1", title: "미팅 만들기는 DB정보 한 곳", what: "미팅은 DB 목록 DB정보에서만. 혼용 기간의 일별 기록에선 미팅예약이 숫자만 보임", route: "/db-sheet", try: "DB 한 줄 → DB정보 컨택결과 「미팅예약」" },
  { group: "자잘한 개선 · 먼저", id: "deljump", step: "3", title: "지운 업체의 미팅 카드로 바로", what: "업체를 지운 뒤 「그 미팅 카드로 이동」이 그 날짜·카드로", route: "/payment", try: "업체 상세 아래 「삭제」 → 미팅도 되돌리기 → 「그 미팅 카드로 이동」" },
  { group: "자잘한 개선 · 먼저", id: "names", step: "1", title: "칸 이름 맞추기", what: "「컨택진행」 → 「컨택완료」, DB 목록·주간목표와 같은 말. 일별 기록에도 같은 말", route: "/db-sheet" },
  { group: "자잘한 개선 · 먼저", id: "phone-nav", step: "", dev: "phone", title: "폰 메뉴 서랍", what: "≡ 메뉴 버튼, 서랍 맨 위에 내 이름·계정", route: "/dashboard", try: "왼쪽 위 ≡ 를 눌러 보세요" },

  // ── 자잘한 개선: 다음
  { group: "자잘한 개선 · 다음", id: "money-up", step: "3", dev: "phone", title: "폰 수납: 돈 칸을 위로", what: "승인금액·수납일·수납액이 먼저, 진행률은 하나로", route: "/payment", try: "업체 하나를 열고 「진행 1」을 펼쳐 보세요" },
  { group: "자잘한 개선 · 다음", id: "inbox", step: "", title: "빨간 점은 새소식만, 사서함은 사이드바에서 뺌", what: "하루요약은 「오늘 챙길 일」과 같은 목록이라 사이드바엔 두지 않음(이름도 안 잘림). 알림을 누르거나 계정 메뉴 「비서 사서함」(숫자)으로", route: "/dashboard", try: "로고를 눌러 계정 메뉴 「비서 사서함」" },
  { group: "자잘한 개선 · 다음", id: "dash-order", step: "", title: "PC 대시보드: 할 일 → 돈", what: "오늘 챙길 일이 매출·비용보다 위", route: "/dashboard" },
  { group: "자잘한 개선 · 다음", id: "more-del", step: "2", title: "미팅 삭제는 「더 보기」 한 곳", what: "미팅 창 오른쪽 아래 ⋯ 하나. 확인창도 앱 창, 계약이면 함께 지워지는 것까지", route: "/schedule", try: "아무 미팅 → 오른쪽 아래 ⋯ → 미팅 삭제" },
  { group: "자잘한 개선 · 다음", id: "todo-undo", step: "3", title: "할 일 지우기 되돌리기", what: "지우면 5초 「되돌리기」, 누르는 칸 44px", route: "/payment", try: "업체 → 진행 펼치기 → 할 일 ✕" },
  { group: "자잘한 개선 · 다음", id: "wait-phone", step: "2", dev: "phone", title: "폰에도 결과 입력 대기 목록", what: "요약 줄 아래 접는 판 「결과 입력 대기 N건」", route: "/schedule" },
  { group: "자잘한 개선 · 다음", id: "counts", step: "2", title: "PC·폰 숫자 칸 하나로", what: "폰도 PC처럼 예약·계약·완료·변경·취소, 지금 상태로 한 번씩", route: "/schedule" },
  { group: "자잘한 개선 · 다음", id: "title-dup", step: "1", title: "DB관리 제목 겹침 빼기", what: "머리 제목·탭·본문 제목이 세 번 → 한 번", route: "/db-sheet" },
  { group: "자잘한 개선 · 다음", id: "edit-btn", step: "1", title: "「업체정보 수정 →」 빼기", what: "바로 위 편집 칸으로 충분", route: "/db-sheet", try: "아무 DB나 열어 보세요" },
  { group: "자잘한 개선 · 다음", id: "lock-why", step: "1", dev: "phone", title: "폰에서도 공급처 잠금 이유", what: "마우스 없이도 보이게", route: "/db-sheet", try: "검색에 「사랑」 → 사랑식품 → 공급처 유형 아래" },
  { group: "자잘한 개선 · 다음", id: "loading", step: "", title: "불러오는 중은 뼈대 하나로", what: "화면을 열 때 「불러오고 있어요」 가림막 없이 뼈대만. 가림막은 저장할 때만", route: "/payment" },
  { group: "자잘한 개선 · 다음", id: "weekly", step: "", title: "주간목표도 앱 틀 안으로", what: "메뉴·새소식·오류신고가 그대로", route: "/weekly-goals" },

  // ── 자잘한 개선: 여유 있을 때
  { group: "자잘한 개선 · 여유 있을 때", id: "josa", step: "1", title: "「영업기회이」 → 「영업기회가」", what: "받침에 맞춘 조사", route: "/db", try: "DB생산 → 채널을 바꿔 가며 빈 목록·추가 알림을 보세요" },
  { group: "자잘한 개선 · 여유 있을 때", id: "nudge-copy", step: "1", title: "DB생산 안내 문구", what: "「생산 수량을 입력해 완료」 대신 「그 기간에 모은 DB를 DB 목록에」 + 그 날짜로 여는 버튼", route: "/db" },
  { group: "자잘한 개선 · 여유 있을 때", id: "last-ch", step: "1", title: "마지막 채널 기억", what: "다시 들어와도 고르던 채널", route: "/db", try: "채널을 바꾸고 다른 메뉴에 갔다 돌아오세요" },
  { group: "자잘한 개선 · 여유 있을 때", id: "sort-name", step: "3", title: "정렬 이름 바로잡기", what: "「등록 빠른순」 → 「오래된 계약순」, 안 보이던 「이전 계약 등록」 칸 정리", route: "/payment" },
  { group: "자잘한 개선 · 여유 있을 때", id: "terms", step: "", title: "용어 하나로", what: "계약수납 → 실무/수납, Todo·History → 할 일·한 일, N회차 → 진행 N, 정책자금 데일리 → 정책자금뉴스", route: "/payment", try: "업체 → 진행 펼치기 → 할 일·한 일 전환" },
  { group: "자잘한 개선 · 여유 있을 때", id: "look", step: "", title: "글자 12px 이상", what: "9·10·11px 글자를 12px로. 일정 보드·업체정보 도구·버전 띠까지", route: "/schedule" },
  { group: "자잘한 개선 · 여유 있을 때", id: "copy", step: "", title: "문구 다이어트", what: "당연한 안내·설명 문장 빼기 (휴지통·대시보드·배지)", route: "/trash" },
];
