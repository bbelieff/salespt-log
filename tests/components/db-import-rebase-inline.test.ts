// 리베이스 DB 카톡(「·」로 이은 한 줄) 붙여넣기 — 합성 데이터만(belie 2026-12-18).
import {describe,expect,it} from 'vitest';
import {analyzeImport,splitDotLabels} from '@/app/(app)/db-sheet/_components/adaptive-import';

const info='[Rebase DB] 지역: 충청북도 · 유입경로: 유튜브 · 업종: 건설업 · 근로자: 없음 · 업력: 1~3년 · 연매출: 1억 ~ 3억 미만 · 신용점수: 745점 미만 · 체납·연체: X (없음) · 사업자번호: 000-00-00002 · 추가 희망: 인건비 지원 · 상담유형: 정책자금 · 신청시간: 2026-12-10 13:43:16';
const expected={company:'샘플 가상건설',owner:'김가상',phone:'010-0000-6001',address:'충청북도',industry:'건설업',sales:'1억 ~ 3억 미만',credit:'745점 미만',arrears:'없음',biz:'000-00-00002',date:'2026-12-10'};

describe('리베이스 DB 한 줄 알림',()=>{
 it('이름·연락처 줄 + 「·」 정보 줄',()=>{
  const a=analyzeImport(`[Rebase DB] 신규 고객\n업체명: 샘플 가상건설\n대표자: 김가상\n연락처: 01000006001\n${info}`);
  expect(a.items).toHaveLength(1);
  expect(a.items[0]!.lead).toMatchObject(expected);
  for(const v of ['유입경로: 유튜브','근로자: 없음','업력: 1~3년','추가 희망: 인건비 지원','상담유형: 정책자금'])expect(a.items[0]!.lead.memo).toContain(v);
 });
 it('모두 한 줄로 와도',()=>{
  const a=analyzeImport(`[Rebase DB] 업체명: 샘플 가상건설 · 대표자: 김가상 · 연락처: 010-0000-6001 · ${info.replace('[Rebase DB] ','')}`);
  expect(a.items).toHaveLength(1);
  expect(a.items[0]!.lead).toMatchObject(expected);
 });
 it('띄어 쓴 · 만 나누고 꼬리표는 항목 앞에서만 뗀다',()=>{
  expect(splitDotLabels('[Rebase DB] 지역: 가 · 체납·연체: X')).toBe('지역: 가\n체납·연체: X');
  expect(splitDotLabels('[공지] 오늘 안내')).toBe('[공지] 오늘 안내');
  expect(splitDotLabels('메모: 가 · 나')).toBe('메모: 가 · 나');
 });
});
