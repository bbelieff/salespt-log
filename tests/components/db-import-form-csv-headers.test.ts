// 신청 폼 CSV 머리글(「대표님 성함」「사업장 소재지」「최근 1년 매출」「대표자 신용점수」「체납, 연체 이력」) — 합성 데이터만(belie 2026-12-21).
import {describe,expect,it} from 'vitest';
import {analyzeImport} from '@/app/(app)/db-sheet/_components/adaptive-import';
import {headerKey} from '@/app/(app)/db-sheet/_components/model';

const csv=['\uFEFF순번,제출시각,소스,담당자,대표님 성함,연락처,업체명,사업장 소재지,유입경로,업종,상시 근로자,창업한지,최근 1년 매출,대표자 신용점수,"체납, 연체 이력",사업자등록번호,자금조달 외에 추가로 도움받고 싶은 분야가 있나요?,상담희망유형,상담신청시간',
'1,2026-12-16 10:47,api,담당가상,김가상,010-0000-7001,샘플 가상농장,세종,유튜브,도소매업,없음,1년 미만,1억 미만,745점 이상,O (있음),000-00-00003,인건비 지원,정책자금,2026-12-16 10:47',
'2,2026-12-15 8:47,api,담당가상,이가상,010-0000-7002,샘플 가상식당,충청북도,유튜브,숙박·음식점,1~4명,1년 미만,1억 ~ 3억 미만,모름,X (없음),,"절세·세금환급, 무상지원금",정책자금,2026-12-15 8:46'].join('\n');

describe('신청 폼 CSV 머리글',()=>{
 it('칸마다 다 들어가고 묻는 것이 없다',()=>{
  const a=analyzeImport(csv);
  expect(a.header).toBe(true);expect(a.items).toHaveLength(2);
  expect(a.items[0]!.lead).toMatchObject({owner:'김가상',phone:'010-0000-7001',company:'샘플 가상농장',address:'세종',industry:'도소매업',sales:'1억 미만',credit:'745점 이상',arrears:'있음',biz:'000-00-00003',date:'2026-12-16'});
  expect(a.items[1]!.lead).toMatchObject({owner:'이가상',address:'충청북도',sales:'1억 ~ 3억 미만',credit:'모름',arrears:'없음',date:'2026-12-15'});
  expect(a.items.flatMap(i=>i.questions)).toEqual([]);
 });
 it('낱말 맞추기는 짧은 머리글에만',()=>{
  expect(headerKey('대표님 성함')).toBe('owner');
  expect(headerKey('사업장 소재지')).toBe('address');
  expect(headerKey('최근 1년 매출')).toBe('sales');
  expect(headerKey('대표자 신용점수')).toBe('credit');
  expect(headerKey('체납, 연체 이력')).toBe('arrears');
  expect(headerKey('자금조달 외에 추가로 도움받고 싶은 분야가 있나요?')).toBeUndefined();
  expect(headerKey('상시 근로자')).toBeUndefined();
  expect(headerKey('담당자')).toBeUndefined();
 });
});
