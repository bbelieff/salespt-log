// 카톡 배정 알림(▶ 항목: 값) 붙여넣기 — 합성 데이터만(belie 2026-12-06).
import {describe,expect,it} from 'vitest';
import {analyzeImport,stripLabelBullets} from '@/app/(app)/db-sheet/_components/adaptive-import';
import {normalizeImportArrears} from '@/app/(app)/db-sheet/_components/model';

const notice=(company:string,owner:string,phone:string)=>`(미소) 띵동~!
고객님이 배정되었습니다.
오늘도 화이팅(최고) 입니다 :)

상담 기본 정보
▶ 상담신청시간:2026-12-04 17:03:55
▶ 상담유형: 정책자금
▶ 회사명: ${company}
▶ 매출: 1억 미만
▶ 소재지: 부산
▶ 고객명 : ${owner}
▶ 연락처: ${phone}
▶유입경로: 유튜브
▶업종 : 기타 서비스업
▶직원수 : 1~4명
▶업력 : 1년 미만
▶신용점수 : 745점 이상
▶국세 체납/연체 : X (없음)
▶사업자등록번호 : 000-00-00001
▶추가상담희망 : 절세·세금환급`;

describe('카톡 배정 알림 붙여넣기',()=>{
 it('한 건을 칸마다 나눠 읽는다',()=>{
  const a=analyzeImport(notice('샘플 가상의류','김가상','01000005001'));
  expect(a.format).toBe('항목별 텍스트');
  expect(a.items).toHaveLength(1);
  expect(a.items[0]!.lead).toMatchObject({company:'샘플 가상의류',owner:'김가상',phone:'010-0000-5001',date:'2026-12-04',sales:'1억 미만',address:'부산',industry:'기타 서비스업',credit:'745점 이상',arrears:'없음',biz:'000-00-00001'});
  expect(a.items[0]!.questions).toHaveLength(0);
  // 칸이 없는 항목은 원문 메모에 남는다.
  for(const v of ['상담유형: 정책자금','유입경로: 유튜브','직원수 : 1~4명','업력 : 1년 미만','추가상담희망 : 절세·세금환급'])expect(a.items[0]!.lead.memo).toContain(v);
 });
 it('알림 여러 개를 이어 붙이면 고객마다 한 건',()=>{
  const a=analyzeImport(notice('샘플 하나상사','이가상','01000005002')+'\n\n'+notice('샘플 둘상사','박가상','01000005003'));
  expect(a.items.map(i=>[i.lead.company,i.lead.phone])).toEqual([['샘플 하나상사','010-0000-5002'],['샘플 둘상사','010-0000-5003']]);
 });
 it('기호는 「항목: 값」 앞에서만 지운다',()=>{
  expect(stripLabelBullets('▶ 회사명: 가\n▶유입경로: 나\n▶ 안내 문장입니다')).toBe('회사명: 가\n유입경로: 나\n▶ 안내 문장입니다');
 });
 it('체납 「X (없음)」·「O (있음)」',()=>{
  expect(normalizeImportArrears('X (없음)')).toBe('없음');
  expect(normalizeImportArrears('O (있음)')).toBe('있음');
  expect(normalizeImportArrears('X')).toBe('없음');
 });
});
