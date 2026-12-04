import {readFileSync} from 'node:fs';
import {describe,expect,it} from 'vitest';

/** Reviewed legacy source positions, not dynamic render counts. Two conditional pairs collapse.
 *  2026-11-15: 일정·계약 미팅 카드(펼침)가 아래 시트로 바뀌어 그 한 자리가 목록에서 빠졌다(46→45, 44→43). */
const inventory: Array<[string,number,number]> = [
 ['app/(app)/calendar/_components/GcalConnectCard.tsx',1,1],
 ['app/(app)/contact/_components/MeetingSlotItem.tsx',1,1],
 ['app/(app)/db-sheet/_components/ContactPanel.tsx',1,1],
 ['app/(app)/db-sheet/_components/DbDetail.tsx',1,1],
 ['app/(app)/db-sheet/_components/ImportDialog.tsx',2,2],
 ['app/(app)/db-sheet/_components/ImportResultNotice.tsx',1,1],
 ['app/(app)/db-sheet/_components/SupplierFilter.tsx',1,1],
 ['app/(app)/db-sheet/page.tsx',4,4],
 ['app/(app)/db/_components/DbChannelWorkspace.tsx',1,1],
 ['app/(app)/db/_components/RowCard.tsx',2,2],
 ['app/(app)/payment/_components/ContractRow.tsx',4,4],
 ['app/(app)/payment/_components/DriveLinkBar.tsx',1,1],
 ['app/(app)/payment/_components/InstitutionWorkList.tsx',1,1],
 ['app/(app)/payment/_components/TerminationArchive.tsx',1,1],
 ['app/(app)/payment/_components/PaymentSlotForm.tsx',1,1],
 ['components/CompanyInfoEditor.tsx',1,0],
 ['components/auth/TrainerInvites.tsx',2,1],
 ['components/auth/CollapsibleSection.tsx',2,1],
 ['components/auth/AdminUserPicker.tsx',1,1],
 ['components/auth/AdminUserPickerSections.tsx',2,2],
 ['components/auth/ArenaSeasonGroups.tsx',1,1],
 ['components/auth/TraineeCard.tsx',1,1],
 ['components/auth/TrainerAssignCard.tsx',1,1],
 ['components/auth/TrainerCohortView.tsx',1,1],
 // components/auth/TrainerMgmtSections.tsx(1→1): 2026-11-16 admin-phase1 에서 「수강생 명단확인」 구역째 제거 — 목록에서 뺐다(45→44, 43→42).
 ['components/company-info/CompanyInfoLayoutToggle.tsx',1,1],
 // 2026-11-24 할 일 구역 개편: 옛 세 자리(전체 건수·예정된 일·목록 창 줄 펼침) 중 「전체 건수」는 화면째 없어졌다(44→43).
 // 「예정된 일」은 그대로, 목록 창 줄 펼침은 FollowUpsDetailPanel 로 옮겼다. 새 「모두 보기/접기」도 공용 표시를 써서 이 파일은 2개(합계 42 그대로).
 // 새 줄 컴포넌트(FollowUpRow)의 줄 펼침은 옛 자리가 아니라 목록에 넣지 않는다.
 // 2026-12-04 belie: 「예정된 일 · 7일 안」과 그 목록 창(FollowUpsDetailPanel)을 뺐다 — 두 자리가 목록에서 빠졌다(43→41, 42→40). 「모두 보기/접기」만 남는다.
 ['components/dashboard/DashboardFollowUpsView.tsx',0,1],
 ['components/dashboard/FinanceSummaryBoxes.tsx',3,3],
 ['components/dashboard/expense-ledger/ExpenseCategoryPicker.tsx',1,1],
 ['components/announcements/UpdateAccordion.tsx',1,1],
 ['components/company-info/CompanyInfoHeader.tsx',0,1],
];

describe('approved disclosure migration boundary',()=>{
 it('binds the import raw-settings parent to the same controlled state as its icon',()=>{
  const source=readFileSync('app/(app)/db-sheet/_components/ImportDialog.tsx','utf8');
  expect(source).toContain('aria-expanded={rawOpen} onClick={()=>setRawOpen(!rawOpen)}');
  expect(source).toContain('<DisclosureChevron open={rawOpen} />');
 });
 it('maps exactly 41 legacy positions to 40 shared indicators without forcing alternate pairs',()=>{
  expect(inventory.reduce((sum,[,before])=>sum+before,0)).toBe(41);
  expect(inventory.reduce((sum,[,,after])=>sum+after,0)).toBe(40);
  for(const [file,,after] of inventory){
   const source=readFileSync(file,'utf8');
   expect((source.match(/<DisclosureChevron(?:\s|\/|>)/g)??[]).length,file).toBe(after);
  }
 });
 it('retains the contract selectable-navigation branch rather than treating it as a fold',()=>{
  const source=readFileSync('app/(app)/payment/_components/ContractRow.tsx','utf8');
  expect(source).toContain('selectable ? (<svg');
  expect(source).toContain('${selectable ? "-rotate-90" : ""}');
  expect(source).toContain('<DisclosureChevron open={open}');
 });
 it('limits native marker suppression to the explicit migrated summary class',()=>{
  const css=readFileSync('components/ui/disclosure-chevron.css','utf8');
  expect(css).not.toMatch(/^summary[\s:{]/m);
  expect(css).toContain('details[open]>.disclosure-summary [data-disclosure-native]');
  const header=readFileSync('components/company-info/CompanyInfoHeader.tsx','utf8');
  expect(header).toContain('const available = width - (status ? 64 : 0)');
  expect(header).toContain("mode === 'more' ? actions.slice(0, 1) : actions");
 });
});
