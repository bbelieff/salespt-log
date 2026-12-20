# 미팅·진행건 저장 체감 속도 (2026-12-18)

목적: belie 「미팅 저장 속도 개선 + 진행건 저장 속도 제대로」. 읽는 대상: 저장 경로를 고치는 개발자.

## 실측 (운영 api_timing, 12/19 이후 성공 요청)
- meeting PATCH p50 75ms / p95 207ms (시트 호출 0, 41/41)
- contract-payment/[row] PATCH p50 85ms
- 반면 화면은 저장 뒤 목록 다시 읽기(contract-payment GET p50 117ms·p95 1.4s, 시트 기수 1~2s)를 기다렸다.

## 변경
1. `lib/query/meeting-cache.ts` + `usePatchMeeting` onMutate: 주·하루·달 캐시 속 그 미팅을 저장 즉시 고친다(날짜 바뀌는 저장 제외), 실패 시 되돌림.
2. 미팅 저장 뒤 계약 목록·발굴 피커 다시 읽기는 관련 칸(상태·업체명·미팅날짜·수임비·계약조건·업체정보)이 바뀔 때만.
3. `usePatchContractPayment` onSuccess: 보낸 행을 목록 캐시에 바로 넣고 다시 읽기는 뒤에서.
4. 폰 실무/수납 `save` 가 `await list.refetch()` 로 전체 목록을 기다리던 것 제거.
5. 시트 기수 `updateMeeting`: id 열을 두 번 읽던 것(findRowById + findById) 한 번으로.

## 수용 조건
- tests/query/meeting-cache.test.ts 4개, 관련 묶음 통과. check.sh 통과. 배포 후 health 200.
