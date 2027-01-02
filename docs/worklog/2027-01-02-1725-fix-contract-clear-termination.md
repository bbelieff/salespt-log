## 2027-01-02 · 지운 계약의 수납액이 새 계약에 붙지 않게, 시트 없는 계정도 계약해지가 저장되게
- `fix/contract-clear-termination`. belie 2027-01-02 「문제해결하자」 1·2번. 새 계약은 DB 가 쓴 적 없는 줄에 넣고(`contract-rows-in-db.ts`), 해지·삭제는 시트 없는 계정에서 시트를 부르지 않는다. 시험 `contract-row-reuse.pglite.test.ts` 14건(고치기 전 5건 실패). 이미 잘못 붙은 계약은 조회하지 않았다 — 찾는 법만 [plan](../plans/completed/contract-row-reuse.md)에.
