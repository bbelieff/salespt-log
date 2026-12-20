# feat/company-drive-folder — 업체정보 폴더생성·서류 드라이브 저장

- 목표: 업체정보 「폴더생성」으로 업체명 폴더 + 업체정보 TXT, 자동입력 서류 원본(체크 시) 업로드. ADR-0047, plan docs/plans/completed/company-drive-folder.md
- 담당 파일: lib/repo/drive-{client,txt}.ts, lib/service/company-drive.ts, app/api/company-drive/**, components/company-info/{CompanyDriveButton.tsx,company-info-header.css}, components/company-doc/doc-drive.tsx, components/CompanyInfoEditor.tsx, components/company-doc/CompanyDocAutofill{Button,Dialog}.tsx, tests, docs
- 검증: 새 테스트 + 관련 묶음 207개 통과, tsc, 합성 화면 PC·375px(폴더생성→폴더 열기 초록·문구, 체크칸→「드라이브 저장됨」)
- 미완료/위험: 실제 드라이브 쓰기는 운영에서 belie 계정 확인 필요. 관리자 OAuth 토큰 만료·폴더 권한 없음이면 이 기능만 실패(안내 문구). 되돌리기 = PR revert(만든 폴더·파일은 남음).
